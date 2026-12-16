'use strict';
/* Capture Point team server: open team rooms, no codes.
 * Picking Team shows the rooms already open on this server (a lobby list);
 * a pilot joins one of them or opens a new one. In a room every human plays
 * co-op on the blue team against the Iron Unit robots, and the match runs
 * continuously: results, a short intermission with a countdown, then the next
 * match type in the rotation. A room closes when its last pilot is gone.
 * The server steps the same shared simulation as SOLO at 36 Hz and sends each
 * pilot a compact snapshot at 12 Hz. Study stays on each device: the only
 * learning-related command is the allowlisted, rate-limited study reward. */
const { WebSocketServer } = require('ws');
const { randomBytes, randomInt } = require('node:crypto');
const sim = require('../../games/capture-point/simulation');
const { clean, version } = require('../../games/capture-point/session');

// Minimum milliseconds between accepted gameplay commands of one kind per pilot.
// Rewards are bounded by answer pacing; equipment by its own animation times.
const GAPS = {reward:700, claim:350, throw:550, deploy:900, swap:200, pulse:500, ping:900, reload:250};
const ROTATION = ['domination', 'hardpoint', 'datarun', 'defense'];
const HZ = 36, SEND_EVERY = 3;
// Other pilots only need what draws them and fills the roster.
const PUBLIC = ['id', 'name', 'team', 'kit', 'x', 'y', 'z', 'vx', 'vy', 'vz', 'yaw', 'pitch', 'hp', 'armor', 'recovery',
    'protected', 'crouch', 'slide', 'ground', 'shotAt', 'shield', 'weapon', 'heavy', 'spin', 'swap', 'elims', 'assists',
    'caps', 'defends', 'deaths', 'xp', 'streak', 'studyRounds', 'answers', 'cores', 'banked', 'pointTime'];
const round = (k, v) => typeof v === 'number' && !Number.isInteger(v) ? Math.round(v*100)/100 : v;
const cleanName = n => typeof n === 'string' ? n.replace(/[^\p{L}\p{M}\d _-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 20) : '';

function serve({host='127.0.0.1', port=8787, grace=25000, origins=[], httpServer, cap=sim.match.humans,
    intermission=15000, rotation=ROTATION, length=0, maxRooms=8} = {}) {
    const members = new Map();      // token -> member (live or reserved for `grace`), in any room
    const rooms = new Map();        // id -> room, in opening order
    const watchers = new Set();     // lobby sockets waiting for the room list
    let roomCount = 0, lobbyText = '';
    const stats = {steps:0, stepMs:0, maxStepMs:0, sends:0, bytes:0, maxBytes:0, publishMs:0};
    const server = new WebSocketServer({...(httpServer ? {server:httpServer} : {host, port}), maxPayload:1024, perMessageDeflate:false,
        verifyClient({origin, req}) {
            if (!origin) return true; // Native test clients
            try {
                const local = ['localhost', '127.0.0.1', '[::1]'];
                const source = new URL(origin).hostname;
                const target = new URL('http://'+req.headers.host).hostname;
                return origins.includes(origin) || source === target || (local.includes(source) && local.includes(target));
            } catch (_) { return false; }
        }
    });
    const live = room => [...room.members].filter(m => m.socket);
    const humans = () => [...members.values()].filter(m => m.socket).length;

    // A room is one continuous shared match. `first` picks where its rotation starts.
    function openRoom(owner, first, difficulty, mapId) {
        const start = Math.max(0, rotation.indexOf(first));
        const room = {id:'r'+(++roomCount), owner, difficulty:sim.difficultyKey(difficulty), members:new Set(), start,
            game:{sim:sim.forMap(mapId), id:0, phase:'live', state:null, mode:'', breakUntil:0, lastSeq:0, lastShot:0, events:[], traces:[]}};
        rooms.set(room.id, room);
        newMatch(room);
        return room;
    }
    function closeRoom(room) {
        rooms.delete(room.id);
        for (const m of room.members) members.delete(m.token);
    }
    const modeAt = (room, n) => rotation[(room.start+n) % rotation.length];
    function newMatch(room) {
        const game = room.game;
        game.id++;
        game.mode = modeAt(room, game.id-1);
        game.state = game.sim.create({seed:randomInt(1, 2147483646), mode:game.mode, difficulty:room.difficulty});
        if (length) game.state.length = length;
        game.phase = 'live';
        game.lastSeq = game.lastShot = 0;
        game.events = []; game.traces = [];
        for (const m of room.members) {
            m.saved = null;
            if (m.socket) { game.sim.add(game.state, m.id, m.name, m.kit); m.match = game.id; }
        }
    }
    function send(socket, text) {
        if (socket.readyState === 1 && socket.bufferedAmount < 262144) socket.send(text);
    }
    // The lobby list: who opened each room, what it plays and how full it is.
    // Names are nicknames already shown in the room; nothing about learning.
    function lobby() {
        const now = Date.now();
        const list = [...rooms.values()].map(room => {
            const g = room.game, s = g.state;
            return {id:room.id, owner:room.owner, mapId:g.sim.map.id, difficulty:room.difficulty, mode:g.mode, next:modeAt(room, g.id), phase:g.phase,
                humans:live(room).length, cap, full:room.members.size >= cap,
                left:g.phase === 'break' ? Math.max(0, Math.ceil((g.breakUntil-now)/1000)) :
                    Math.max(0, Math.ceil(s.length-s.clock)), score:s.score};
        });
        return JSON.stringify({version, lobby:{rooms:list, max:maxRooms, open:rooms.size < maxRooms}});
    }
    function announce(force) {
        if (!watchers.size) return;
        const text = lobby();
        if (!force && text === lobbyText) return;
        lobbyText = text;
        for (const socket of watchers) send(socket, text);
    }
    // New events and rifle traces since the last snapshot: a trace lives for
    // only 0.07 s, so it is gathered every step rather than sampled at 12 Hz.
    function gather(game) {
        const s = game.state;
        for (const e of s.events) if (e.seq > game.lastSeq) { game.lastSeq = e.seq; game.events.push(e); }
        for (const q of s.shots) if (q.trace && q.id > game.lastShot) { game.lastShot = q.id; game.traces.push(q); }
        if (game.events.length > 160) {
            // Under a very heavy fight drop cosmetic impacts first, never objectives.
            const keep = game.events.filter(e => e.type !== 'impact' && e.type !== 'spark');
            game.events = keep.length > 160 ? keep.slice(-160) : keep;
        }
        if (game.traces.length > 48) game.traces = game.traces.slice(-48);
    }
    function publish(room, welcome) {
        const t0 = process.hrtime.bigint();
        const game = room.game, s = game.state, group = live(room), now = Date.now();
        const players = {};
        for (const [id, p] of Object.entries(s.players)) {
            const o = {};
            for (const k of PUBLIC) o[k] = p[k];
            players[id] = o;
        }
        const {events:_e, shots, players:_p, ...rest} = s;
        const view = {...rest, players, events:game.events, shots:shots.filter(q => !q.trace).concat(game.traces)};
        const info = {id:game.id, phase:game.phase, mode:game.mode, next:modeAt(room, game.id),
            left:game.phase === 'break' ? Math.max(0, Math.ceil((game.breakUntil-now)/1000)) : 0, humans:group.length, cap,
            room:room.id, owner:room.owner};
        const common = JSON.stringify({match:info, state:view}, round).slice(1);
        for (const m of group) {
            if (welcome && m !== welcome) continue;
            const you = s.players[m.id] ? JSON.stringify(s.players[m.id], round) : 'null';
            const text = '{"version":'+version+',"id":"'+m.id+'","ack":'+m.seq+(m.fresh ? ',"token":"'+m.token+'"' : '')+',"you":'+you+','+common;
            m.fresh = false;
            send(m.socket, text);
            stats.sends++;
            stats.bytes += text.length;
            stats.maxBytes = Math.max(stats.maxBytes, text.length);
        }
        if (!welcome) { game.events = []; game.traces = []; }
        stats.publishMs += Number(process.hrtime.bigint()-t0)/1e6;
    }

    server.on('connection', socket => {
        let member, count = 0, windowStart = Date.now();
        socket.lastSeen = windowStart;
        socket.on('pong', () => socket.lastSeen = Date.now());
        socket.on('error', () => socket.terminate());
        function reject(error) {
            socket.send(JSON.stringify({version, error}));
            socket.close();
        }
        function enter(m) {
            if (m.version !== version) return reject('error');
            if (m.lobby === true) {
                // Room list only: no slot, no match state. Updates follow while it is open.
                watchers.add(socket);
                socket.joined = true;
                return send(socket, lobby());
            }
            watchers.delete(socket);
            let room;
            if (m.token) {
                member = members.get(m.token);
                if (!member || !rooms.has(member.room.id)) return reject('missing');
                room = member.room;
                const game = room.game;
                if (member.socket) member.socket.terminate();
                else if (member.saved && member.match === game.id) {
                    // Resume the same slot: position, rounds and stats intact.
                    game.state.players[member.id] = member.saved;
                    game.sim.rebalance(game.state);
                } else {
                    game.sim.add(game.state, member.id, member.name, member.kit);
                    member.match = game.id;
                }
                member.saved = null;
            } else {
                let name = cleanName(m.name) || 'Pilot';
                if (m.room === 'new') {
                    if (rooms.size >= maxRooms) return reject('rooms');
                    room = openRoom(name, sim.modes[m.mode] ? m.mode : '', m.difficulty, m.mapId);
                } else if (typeof m.room === 'string') {
                    room = rooms.get(m.room);
                    if (!room) return reject('gone');
                    if (room.members.size >= cap) return reject('full');
                } else {
                    // No choice made (older flows, tests): the first room with space, else a new one.
                    room = [...rooms.values()].find(r => r.members.size < cap);
                    if (!room) {
                        if (rooms.size >= maxRooms) return reject(rooms.size ? 'full' : 'rooms');
                        room = openRoom(name, '', m.difficulty, m.mapId);
                    }
                }
                const taken = new Set([...room.members].map(o => o.name));
                for (let i = 2; taken.has(name); i++) name = cleanName(m.name || 'Pilot').slice(0, 17)+' '+i;
                member = {id:randomBytes(6).toString('hex'), token:randomBytes(24).toString('hex'), seq:0, name, room,
                    kit:Number.isInteger(m.kit) && m.kit >= 0 && m.kit < sim.kits.length ? m.kit : 0, match:room.game.id, last:{}};
                members.set(member.token, member);
                room.members.add(member);
                room.game.sim.add(room.game.state, member.id, name, member.kit);
            }
            member.socket = socket;
            member.fresh = true;
            socket.joined = true;
            publish(room, member);
            announce();
        }
        function leave(permanent) {
            watchers.delete(socket);
            if (!member || member.socket !== socket) return;
            const room = member.room, game = room.game;
            member.socket = null;
            const p = game.state.players[member.id];
            if (permanent) { members.delete(member.token); room.members.delete(member); }
            else {
                member.expires = Date.now()+grace;
                member.saved = p || null;
                if (p) { p.input = null; p.protected = false; }
            }
            if (p) game.sim.remove(game.state, member.id);
            if (!room.members.size) closeRoom(room);
            announce();
        }
        socket.on('close', () => leave(false));
        socket.on('message', (data, binary) => {
            if (socket.readyState !== 1) return;
            const now = Date.now();
            if (now-windowStart >= 1000) { count = 0; windowStart = now; }
            if (binary || ++count > 100) return reject('error');
            let m;
            try { m = JSON.parse(data); } catch (_) { return reject('error'); }
            if (!m || typeof m !== 'object') return reject('error');
            if (!member) return enter(m);
            if (member.socket !== socket) return;
            if (m.leave) { leave(true); return socket.close(); }
            if (!Number.isSafeInteger(m.seq) || m.seq <= member.seq) return;
            member.seq = m.seq;
            const c = clean(m.c);
            const game = member.room.game;
            if (!c || game.phase !== 'live') return;
            // Curriculum correctness stays on trusted devices. Bound contributions
            // independently of client clocks and only accept ordered commands. The
            // simulation re-validates every reward, claim, throw, deploy and swap.
            const gap = GAPS[c.type], last = member.last;
            if (gap && now-(last[c.type] || 0) < gap) return;
            if (game.sim.command(game.state, member.id, c) && gap) last[c.type] = now;
        });
    });

    let tick = 0;
    function stepRoom(room, now) {
        const game = room.game;
        if (!live(room).length) return;   // only reservations left: hold the match still
        if (game.phase === 'live') {
            const t0 = process.hrtime.bigint();
            game.sim.step(game.state, 1/HZ);
            gather(game);
            const ms = Number(process.hrtime.bigint()-t0)/1e6;
            stats.steps++; stats.stepMs += ms; stats.maxStepMs = Math.max(stats.maxStepMs, ms);
            if (game.state.phase === 'over') {
                game.phase = 'break';
                game.breakUntil = now+intermission;
                publish(room);
                return;
            }
        } else if (now >= game.breakUntil) {
            newMatch(room);
            publish(room);
            return;
        }
        if (tick % SEND_EVERY === 0) publish(room);
    }
    const timer = setInterval(() => {
        tick++;
        const now = Date.now();
        if (tick % 180 === 0) for (const socket of server.clients) {
            if (!socket.joined || now-socket.lastSeen > 12000) socket.terminate();
            else if (socket.readyState === 1) socket.ping();
        }
        for (const m of members.values()) if (!m.socket && m.expires <= now) {
            members.delete(m.token);
            m.room.members.delete(m);
            if (!m.room.members.size) closeRoom(m.room);
        }
        for (const room of rooms.values()) stepRoom(room, now);
        if (tick % HZ === 0) announce();
    }, 1000/HZ);
    server.on('close', () => { clearInterval(timer); members.clear(); rooms.clear(); watchers.clear(); });
    server.stats = () => {
        const first = rooms.values().next().value;
        return {...stats, avgStepMs:stats.steps ? stats.stepMs/stats.steps : 0, avgBytes:stats.sends ? stats.bytes/stats.sends : 0,
            humans:humans(), rooms:rooms.size, match:first ? first.game.id : 0, mode:first ? first.game.mode : '',
            phase:first ? first.game.phase : ''};
    };
    server.rooms = rooms;
    return server;
}

serve.GAPS = GAPS;
serve.ROTATION = ROTATION;
module.exports = serve;
if (require.main === module) {
    const host = process.env.HOST || '127.0.0.1';
    const picked = (process.env.MODES || '').split(',').map(m => m.trim()).filter(m => sim.modes[m]);
    const server = serve({host, port:Number(process.env.PORT || 8787), origins:(process.env.ORIGINS || '').split(',').filter(Boolean),
        intermission:Number(process.env.INTERMISSION || 15)*1000, length:Number(process.env.LENGTH || 0),
        rotation:picked.length ? picked : ROTATION, maxRooms:Number(process.env.ROOMS || 8)});
    server.on('listening', () => {
        console.log('Capture Point team server ws://'+host+':'+server.address().port+' (open team rooms, protocol '+version+')');
        if (host === '127.0.0.1') console.log('Only this computer can join. For other devices on your network: set HOST=0.0.0.0');
    });
    if (process.env.STATS) setInterval(() => console.log(JSON.stringify(server.stats())), 10000).unref();
}
