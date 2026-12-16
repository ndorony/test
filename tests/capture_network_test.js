'use strict';
// Capture Point rooms: the shared allowlist (only 'study' earns rounds, no
// learning data on the wire), client-side interpolation, and the optional
// authoritative ws server run in-process on an ephemeral port.
// Run with --pipe where TCP loopback is unavailable (local IPC instead).
const assert = require('node:assert/strict');
const {test} = require('node:test');
const {once} = require('node:events');
const sleep = require('node:timers/promises').setTimeout;
const Room = require('../games/capture-point/session');
const sim = require('../games/capture-point/simulation');
const {clean, version} = Room;
const PRIVATE = /"(question|answer|options|listName|correct|result|questionIndex|lesson)"/;

async function waitFor(predicate, label) {
    for (let i = 0; i < 250; i++) {
        if (predicate()) return;
        await sleep(20);
    }
    assert.fail('Timed out waiting for '+(label || predicate.toString()));
}

test('protocol version is 12 or later (room difficulty)', () => {
    // Version 8 introduced Domination with study as the only reward. The
    // equipment work bumps it further; the server test below checks that the
    // client and server agree and that any other version is refused.
    assert(Number.isInteger(version) && version >= 12, 'version '+version);
    assert.equal(version, Room.version);
});

test('clean(): input is clamped and stripped of anything else', () => {
    const c = clean({type:'input', forward:5, right:-9, yaw:7, pitch:3, fire:true, sprint:'yes', ads:1, touch:true,
        crouch:true, jump:true, aimYaw:8, aimPitch:-4, answer:'private', question:'q', score:9});
    assert.equal(c.type, 'input');
    assert.deepEqual([c.forward, c.right, c.pitch], [1, -1, 1.45]);
    assert(Math.abs(c.yaw-(7 % (2*Math.PI))) < 1e-12);
    assert.deepEqual([c.fire, c.sprint, c.ads, c.touch, c.crouch, c.jump], [true, false, false, true, true, true]);
    assert(Math.abs(c.aimYaw-(8 % (2*Math.PI))) < 1e-12);
    assert.equal(c.aimPitch, -1.45);
    for (const k of ['answer', 'question', 'score']) assert(!(k in c), k+' dropped');
    assert(!PRIVATE.test(JSON.stringify(c)));
    // Aim angles only travel with a trigger pull; non-boolean flags are false.
    const idle = clean({type:'input', forward:0, right:0, yaw:0, pitch:0, aimYaw:1, aimPitch:1, crouch:'yes'});
    assert(!('aimYaw' in idle) && idle.crouch === false && idle.jump === false && idle.fire === false);
    // Non-finite axes reject the frame.
    for (const bad of [{forward:NaN}, {right:Infinity}, {yaw:undefined}, {pitch:'1'}])
        assert.equal(clean({type:'input', forward:0, right:0, yaw:0, pitch:0, ...bad}), null);
});

test('clean(): a reward is only {type, kind:"study"}; other kinds and unknown types are rejected', () => {
    assert.deepEqual(clean({type:'reward', kind:'study', stage:2, question:'q', answer:'a', correct:true, amount:99}),
        {type:'reward', kind:'study'});
    for (const kind of ['supply', 'cache', 'capture', 'shield', 'charge', 'intel', 'armor', 'upgrade', 'ammo', 'STUDY', '', undefined])
        assert.equal(clean({type:'reward', kind}), null, 'reward kind '+kind);
    for (const type of ['upgrade', 'teleport', 'score', 'answer', 'state', 'kill', '__proto__', '', undefined, 7])
        assert.equal(clean({type}), null, 'type '+type);
    assert.equal(clean(null), null);
    assert.equal(clean(undefined), null);
    assert.deepEqual(clean({type:'protect', on:'yes'}), {type:'protect', on:false});
    assert.deepEqual(clean({type:'ready', on:true, extra:1}), {type:'ready', on:true});
    for (const type of ['start', 'ping', 'pulse', 'reload']) assert.deepEqual(clean({type, kind:'x', n:5}), {type});
});

test('sample() blends robots and other players between snapshots, never the local player', () => {
    const room = Object.create(Room.prototype);
    const player = (x, yaw = 0) => ({x, y:0, z:0, yaw, name:'p'});
    room.id = 'me';
    room.previous = {players:{me:player(0), other:player(0, 3)}, bots:[{id:'r1', x:0, y:0, z:0, yaw:0}, {id:'r2', x:0, y:0, z:0, yaw:0}]};
    room.state = {time:1, players:{me:player(2), other:player(2, -3)}, bots:[{id:'r1', x:2, y:0, z:0, yaw:0},
        {id:'r2', x:9, y:0, z:0, yaw:0}, {id:'r3', x:5, y:0, z:0, yaw:0}]};
    room.received = performance.now()-41.5;    // about halfway through the 83 ms interval
    const v = room.sample();
    assert.equal(v.players.me, room.state.players.me, 'the local player is never interpolated');
    assert(v.players.other.x > .5 && v.players.other.x < 1.8, 'other player blended: '+v.players.other.x);
    assert(Math.abs(v.players.other.yaw) > 2.5, 'yaw blends the short way round the circle');
    const [r1, r2, r3] = v.bots;
    assert(r1.x > .5 && r1.x < 1.8, 'robot blended: '+r1.x);
    assert.equal(r2.x, 9, 'a teleport (respawn) is not smeared');
    assert.equal(r3.x, 5, 'a new robot is shown where it is');
    assert.equal(room.state.bots[0].x, 2, 'snapshots are never written');
    assert.equal(room.state.players.other.x, 2);
    room.received = performance.now()-500;
    assert.equal(room.sample(), room.state, 'past the interval: the latest snapshot');
    room.previous = null;
    assert.equal(room.sample(), room.state);
});

// ---------------- the shared Team match ----------------
function harness(opts = {}) {
    const serve = require('../server/capture-point/server');
    let httpServer;
    if (process.argv.includes('--pipe')) {
        const pipe = process.platform === 'win32' ? '\\\\.\\pipe\\cp-test-'+process.pid+'-'+Math.random() : '/tmp/cp-test-'+process.pid+'.sock';
        httpServer = require('node:http').createServer();
        httpServer.listen(pipe);
        const Client = require(require.resolve('ws', {paths:[require.resolve('../server/capture-point/server')]}));
        global.WebSocket = class extends Client {
            constructor(url) { super(url, {createConnection:() => require('node:net').connect(pipe)}); }
        };
    }
    const server = serve({port:0, grace:1500, httpServer, ...opts});
    const clients = [];
    const ready = httpServer ? Promise.resolve() : once(server, 'listening');
    const url = () => 'ws://127.0.0.1:'+(server.address()?.port || 8787);
    const join = (kit = 0, name, extra = {}) => {
        const c = {frames:0, statuses:[]};
        c.room = new Room({url:url(), name:name || 'Pilot'+clients.length, kit, ...extra,
            onState(s, id, match) { Object.assign(c, {s, id, match}); c.frames++; },
            onStatus(status) { c.status = status; c.statuses.push(status); }});
        clients.push(c);
        return c;
    };
    const lobbies = [];
    const lobby = () => {
        const l = {statuses:[], updates:0};
        l.client = new Room.Lobby({url:url(), onRooms(rooms, open) { Object.assign(l, {rooms, open}); l.updates++; },
            onStatus(st) { l.statuses.push(st); l.status = st; }});
        lobbies.push(l);
        return l;
    };
    const close = () => {
        clients.forEach(c => c.room.close());
        lobbies.forEach(l => l.client.close());
        for (const socket of server.clients) socket.terminate();
        server.close();
        httpServer?.close();
    };
    return {server, clients, ready, url, join, lobby, close};
}

test('server: everyone joins ONE shared match, AI scales, rewards are rate limited, nothing private on the wire', async () => {
    const h = harness();
    try {
        await h.ready;
        assert.equal(h.join(0, undefined, {difficulty:'normal'}).status, 'connecting');
        // Bad endpoints and versions are refused.
        const bad = {};
        new Room({url:'https://example.invalid', onState() {}, onStatus(st) { bad.st = st; }});
        assert.equal(bad.st, 'error');
        const raw = new WebSocket(h.url());
        await once(raw, 'open');
        raw.send(JSON.stringify({version:version-1, team:true}));
        const [reply] = await once(raw, 'message');
        assert.equal(JSON.parse(reply.data || reply).error, 'error', 'an older client is refused');
        raw.close();

        const a = h.clients[0];
        await waitFor(() => a.id, 'first pilot');
        assert.equal(a.match.phase, 'live');
        assert.equal(a.s.bots.filter(r => r.team === 'blue').length, 3, 'one human: three robot allies');
        // A whole class: twelve pilots in the same match, no codes.
        for (let i = 1; i < 12; i++) h.join(i % 3, i === 1 ? 'Pilot0' : undefined);
        await waitFor(() => h.clients.every(c => c.id) && Object.keys(a.s.players).length === 12, 'twelve pilots');
        assert.equal(new Set(h.clients.map(c => c.match.id)).size, 1, 'one shared match');
        assert.equal(a.s.bots.filter(r => r.team === 'blue').length, 0, 'no robot allies with a full class');
        assert.equal(a.s.bots.filter(r => r.team === 'red').length, sim.rivals(12), 'rivals scale with the humans');
        const names = Object.values(a.s.players).map(p => p.name);
        assert.equal(new Set(names).size, names.length, 'duplicate names are made unique');
        for (const c of h.clients) {
            await waitFor(() => c.s && c.s.players[c.id], 'own record');
            const p = c.s.players[c.id];
            assert.deepEqual([p.mag, p.reserve, p.team], [0, 0, 'blue']);
            assert(sim.map.inBunker(p), 'every pilot deploys in the bunker');
        }
        // Others are sent in compact form; the pilot's own record is complete.
        const b = h.clients[1];
        await waitFor(() => b.s.players[b.id].gearStats && !b.s.players[a.id].gearStats, 'compact records');

        // Input moves the player; private fields never leave the client.
        const realWrite = a.room.write.bind(a.room);
        const written = [];
        a.room.write = m => { written.push(JSON.stringify(m)); realWrite(m); };
        for (let i = 0; i < 10 && !(b.s.players[a.id].x > .5); i++) {
            a.room.send({type:'input', forward:0, right:1, yaw:0, pitch:0, answer:'private', question:'q'});
            await sleep(60);
        }
        await waitFor(() => b.s.players[a.id].x > .5, 'movement seen by the other player');
        assert(written.length > 0 && written.every(m => !m.includes('private') && !PRIVATE.test(m)));

        // A study reward loads five rounds; a second within 700 ms is dropped.
        b.room.send({type:'reward', kind:'study', question:'private'});
        b.room.send({type:'reward', kind:'study'});
        await waitFor(() => a.s.players[b.id].answers >= 1, 'study reward');
        await sleep(300);
        assert.equal(b.s.players[b.id].answers, 1, 'rate limited to one per 700 ms');
        assert.equal(b.s.players[b.id].mag, 5, 'five rounds per correct answer');
        await sleep(500);
        b.room.send({type:'reward', kind:'study'});
        await waitFor(() => b.s.players[b.id].answers === 2, 'after the interval');
        await sleep(750);
        b.room.write({seq:++b.room.seq, c:{type:'reward', kind:'supply'}});
        b.room.write({seq:++b.room.seq, c:{type:'upgrade', kind:'speed'}});
        b.room.write({seq:1, c:{type:'reward', kind:'study'}});
        await sleep(300);
        assert.deepEqual([b.s.players[b.id].answers, b.s.players[b.id].mag, b.s.players[b.id].reserve], [2, 10, 0]);

        // A team ping becomes a world marker every teammate sees.
        b.room.send({type:'ping'});
        await waitFor(() => (a.s.marks || []).some(m => m.owner === b.id), 'ping marker');

        // The published state carries no learning data and no tokens.
        for (const c of h.clients) {
            const text = JSON.stringify(c.s);
            assert(!PRIVATE.test(text), 'no learning fields in state');
            assert(h.clients.every(o => !text.includes(o.room.token)), 'no tokens in state');
        }
        const st = h.server.stats();
        assert(st.avgBytes < 24000, 'compact snapshots: '+Math.round(st.avgBytes)+' bytes');
        assert(st.avgStepMs < 8, 'step well under the 27.8 ms budget: '+st.avgStepMs.toFixed(2)+' ms');
        console.log('# 12 pilots: avg snapshot '+Math.round(st.avgBytes)+' B (max '+st.maxBytes+'), avg step '+st.avgStepMs.toFixed(2)+
            ' ms (max '+st.maxStepMs.toFixed(1)+'), avg publish '+(st.publishMs/Math.max(1, st.sends)*12).toFixed(2)+' ms per round');

        // Resume: a dropped socket comes back to the same slot with its rounds.
        const before = b.id;
        b.room.socket.close();
        await waitFor(() => b.statuses.includes('reconnecting') && b.status === 'connected', 'reconnected');
        await waitFor(() => b.s && b.s.players[b.id], 'resumed snapshot');
        assert.equal(b.id, before, 'same slot');
        assert.equal(b.s.players[b.id].mag, 10, 'rounds kept after reconnecting');
        // Leaving releases the slot at once.
        b.room.close();
        await waitFor(() => !a.s.players[before], 'left');
    } finally {
        h.close();
    }
});

test('server: match end -> shared results -> intermission countdown -> next match type, automatically', async () => {
    const h = harness({length:1.5, intermission:900});
    try {
        await h.ready;
        const a = h.join(0), b = h.join(1);
        await waitFor(() => a.id && b.id, 'joined');
        const first = a.match.id, mode = a.match.mode;
        assert.equal(mode, 'domination', 'the rotation starts with Domination');
        await waitFor(() => a.match.phase === 'break' && b.match.phase === 'break', 'results together');
        assert.equal(a.s.phase, 'over');
        assert(['blue', 'red', 'draw'].includes(a.s.winner));
        assert(a.match.left >= 0 && a.match.next === 'hardpoint', 'countdown and next type');
        await waitFor(() => a.match.id === first+1 && b.match.id === first+1, 'next match');
        assert.equal(a.match.mode, 'hardpoint');
        assert.equal(a.s.mode, 'hardpoint');
        assert.equal(a.s.phase, 'live');
        for (const c of [a, b]) {
            await waitFor(() => c.match.id === first+1, 'own view of the new match');
            const me = c.s.players[c.id];
            assert.deepEqual([me.studyRounds, me.mag, me.reserve], [0, 0, 0], 'fresh, empty start');
            assert(sim.map.inBunker(me), 'back in the bunker');
        }
    } finally {
        h.close();
    }
});

test('server: a full room refuses the next pilot; with no room to open the server is full', async () => {
    const h = harness({cap:2, maxRooms:1});
    try {
        await h.ready;
        const a = h.join(), b = h.join();
        await waitFor(() => a.id && b.id, 'two joined');
        const c = h.join(0, 'Late', {room:a.match.room});
        await waitFor(() => c.status === 'full', 'that room is full');
        const d = h.join();
        await waitFor(() => d.status === 'full', 'no room with space and no new room allowed');
        const e = h.join(0, 'Opener', {room:'new'});
        await waitFor(() => e.status === 'rooms', 'room limit reached');
    } finally {
        h.close();
    }
});

test('lobby: Team lists the open rooms; pilots join one or open a new one; empty rooms close', async () => {
    const h = harness({grace:200});
    try {
        await h.ready;
        const l = h.lobby();
        await waitFor(() => l.rooms, 'first list');
        assert.deepEqual(l.rooms, [], 'no rooms yet');
        assert.equal(l.open, true);
        // Opening a room with a chosen first match type.
        const a = h.join(1, 'Noa', {room:'new', mode:'datarun', mapId:'rail', difficulty:'beginner'});
        await waitFor(() => a.id, 'opened');
        assert.equal(a.match.mode, 'datarun');
        assert.equal(a.match.owner, 'Noa');
        await waitFor(() => l.rooms.length === 1, 'listed');
        const [r] = l.rooms;
        assert.equal(r.id, a.match.room);
        assert.equal(r.owner, 'Noa');
        assert.equal(r.mode, 'datarun');
        assert.equal(r.mapId,'rail');
        assert.equal(r.difficulty, 'beginner');
        assert.equal(r.next, 'defense', 'the rotation continues from the chosen type');
        assert.equal(r.humans, 1);
        assert(r.left > 0 && r.phase === 'live');
        // The list carries nothing but room facts.
        assert.deepEqual(Object.keys(r).sort(), ['cap', 'difficulty', 'full', 'humans', 'id', 'left', 'mapId', 'mode', 'next', 'owner', 'phase']);
        // Joining the listed room puts both pilots in the same match.
        const b = h.join(0, 'Dan', {room:r.id, difficulty:'hard'});
        await waitFor(() => b.id && b.match && b.match.room === r.id, 'joined the listed room');
        await waitFor(() => a.s.players[b.id] && b.s.players[a.id], 'see each other');
        await waitFor(() => l.rooms[0].humans === 2, 'list shows two pilots');
        assert.equal(a.s.difficulty, 'beginner');
        assert.equal(b.s.difficulty, 'beginner');
        assert.equal(b.s.mapId,'rail');
        assert.equal(b.s.zones[1].y,5.8);
        b.room.send({type:'reward', kind:'study'});
        await waitFor(() => b.s.players[b.id].mag === 15, 'room difficulty controls the reward');
        // A second room is independent.
        const c = h.join(2, 'Lior', {room:'new'});
        await waitFor(() => c.id && l.rooms.length === 2, 'second room listed');
        assert.notEqual(c.match.room, r.id);
        assert.equal(c.s.difficulty, 'easy');
        assert.equal(c.s.mapId,'harbor');
        assert.equal(c.match.mode, 'domination', 'default first type');
        assert(!c.s.players[a.id] && !a.s.players[c.id], 'rooms do not share pilots');
        // A room that has closed cannot be joined.
        c.room.close();
        await waitFor(() => l.rooms.length === 1, 'empty room closes after Leave');
        const d = h.join(0, 'Late', {room:c.match.room});
        await waitFor(() => d.status === 'gone', 'gone');
        // Dropped connections close the room once the grace period ends.
        a.room.detach(); b.room.detach();
        await waitFor(() => l.rooms.length === 0, 'abandoned room closes after grace');
        assert.equal(h.server.stats().rooms, 0);
    } finally {
        h.close();
    }
});

test('lobby: an unreachable server reports "unreachable" before any join', async () => {
    const r = {};
    const l = new Room.Lobby({url:'ws://127.0.0.1:9', onRooms() { r.rooms = true; }, onStatus(st) { r.st = st; }});
    await waitFor(() => r.st === 'unreachable', 'unreachable');
    l.close();
    assert(!r.rooms);
});

test('client: an unreachable server reports "unreachable" (the page offers SOLO)', async () => {
    const r = {};
    const room = new Room({url:'ws://127.0.0.1:9', onState() {}, onStatus(st) { r.st = st; }});
    await waitFor(() => r.st === 'unreachable', 'unreachable');
    room.close();
    assert.equal(Room.defaultUrl({protocol:'http:', hostname:'192.168.1.20'}), 'ws://192.168.1.20:8787');
    assert.equal(Room.defaultUrl({protocol:'https:', hostname:'lab.example'}), 'wss://lab.example:8787');
});
