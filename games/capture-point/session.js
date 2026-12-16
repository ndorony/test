/* Shared allowlist. A learning item, answer or progress record never belongs on the wire. */
(function (root) {
    'use strict';
    const version = 13; // 13: per-room maps and station elevations. 12: shared room difficulty and variable study rewards. 11: open Team rooms listed in a lobby (join one or open a new one; still no codes). 10: one shared Team match (no room codes), compact snapshots with the pilot's own record, match info and rotating match types; ping marks a world point. 9: earned equipment (claim/throw/deploy/swap commands; a wrong answer sends only a bare streak reset). 8: Harbor Lab Domination (zones, robot teams, loadouts by index; study is the only reward). 7: 7: crouch, slide and jump in the input command and player state. 6: side-door bunker collision map. 5: shared shelter boundaries and combat lock. 4: 15-round magazines, studyRounds and study events. 3: shelter study (one round per answer), empty start; 2: earned ammunition, field caches, intel
    const clamp = (n,limit=1) => Math.max(-limit, Math.min(limit,n));
    const items = ['grenade','flash','shield','storm','launcher','sentry','drone'];
    function clean(c) {
        if (!c) return null;
        const {type, kind} = c;
        switch (type) {
        case 'input':
            if (![c.forward,c.right,c.yaw,c.pitch].every(Number.isFinite)) return null;
            return {type, forward:clamp(c.forward), right:clamp(c.right),
                yaw:c.yaw % (Math.PI*2), pitch:clamp(c.pitch,1.45), fire:c.fire === true, sprint:c.sprint === true,
                ads:c.ads === true, touch:c.touch === true, crouch:c.crouch === true, jump:c.jump === true,
                ...(c.fire===true && Number.isFinite(c.aimYaw) && Number.isFinite(c.aimPitch) ?
                    {aimYaw:c.aimYaw % (Math.PI*2),aimPitch:clamp(c.aimPitch,1.45)} : {})};
        // A correct answer on a trusted device: the host grants rounds according to the room difficulty. A wrong one only resets
        // the equipment streak ('miss'); neither carries the item or the answer.
        case 'reward':
            if (kind === 'study' || kind === 'miss') return {type, kind};
            break;
        // Equipment is spent from charges already earned; the host re-validates everything.
        case 'claim':
            if (items.includes(kind)) return {type, kind};
            break;
        case 'throw':
            if ((kind === 'grenade' || kind === 'flash') && [c.yaw,c.pitch,c.cook].every(Number.isFinite))
                return {type, kind, yaw:c.yaw % (Math.PI*2), pitch:clamp(c.pitch,1.45), cook:Math.max(0,Math.min(3,c.cook))};
            break;
        case 'swap':
            if (c.slot === 0 || c.slot === 1) return {type, slot:c.slot};
            break;
        case 'deploy': return {type};
        case 'protect': case 'ready': return {type,on:c.on === true};
        case 'start': case 'ping': case 'pulse': case 'reload': return {type};
        }
        return null;
    }

    // The Team lobby: the list of open rooms on a server, kept current while
    // the Team panel is open. No slot is taken and nothing is sent but the ask.
    class CaptureLobby {
        constructor({url,onRooms,onStatus}) {
            this.url = url || CaptureRoom.defaultUrl();
            this.onRooms = onRooms;
            this.onStatus = onStatus;
            this.retries = 0;
            this.connect();
        }
        connect() {
            let socket;
            try {
                const url = new URL(this.url);
                if (!['ws:', 'wss:'].includes(url.protocol) || url.username || url.password) throw Error();
                socket = this.socket = new WebSocket(url.href);
            } catch (_) {
                this.stop('error');
                return;
            }
            this.timeout = setTimeout(() => this.drop(), 5000);
            socket.onopen = () => socket.send(JSON.stringify({version,lobby:true}));
            socket.onclose = socket.onerror = () => this.drop();
            socket.onmessage = e => {
                let m;
                try { m = JSON.parse(e.data); } catch (_) { return this.stop('error'); }
                if (!m || m.version !== version) return this.stop('version');
                if (m.error || !m.lobby || !Array.isArray(m.lobby.rooms)) return this.stop('error');
                clearTimeout(this.timeout);
                this.retries = 0;
                if (!this.reached) { this.reached = true; this.onStatus('connected'); }
                const rooms = m.lobby.rooms.filter(r => r && typeof r.id === 'string').map(r => ({
                    id:r.id.slice(0,12), mapId:r.mapId, owner:String(r.owner || '').slice(0,20), mode:String(r.mode || ''), difficulty:String(r.difficulty || 'easy'),
                    next:String(r.next || ''), phase:r.phase === 'break' ? 'break' : 'live', humans:Number(r.humans) || 0,
                    cap:Number(r.cap) || 0, full:r.full === true, left:Number(r.left) || 0}));
                if (!this.closed) this.onRooms(rooms, m.lobby.open !== false);
            };
        }
        // A lost list is fetched again quietly; a server never reached is reported.
        drop() {
            clearTimeout(this.timeout);
            const socket = this.socket;
            if (socket) { socket.onmessage = socket.onopen = socket.onclose = socket.onerror = null; socket.close(); }
            this.socket = null;
            if (this.closed) return;
            if (!this.reached) return this.stop('unreachable');
            if (++this.retries > 5) return this.stop('lost');
            this.retry = setTimeout(() => this.connect(), 800*this.retries);
        }
        stop(status) {
            if (this.closed) return;
            this.closed = true;
            clearTimeout(this.timeout);
            clearTimeout(this.retry);
            const socket = this.socket;
            if (socket) { socket.onmessage = socket.onopen = socket.onclose = socket.onerror = null; socket.close(); }
            this.socket = null;
            this.onStatus(status);
        }
        close() { this.stop('closed'); }
    }

    // One Team room: a continuous shared match. Snapshots arrive at about 12 Hz with only
    // the events and traces since the previous one; this client keeps a short
    // rolling buffer so a frame never misses an event between two snapshots.
    class CaptureRoom {
        constructor({url,name,kit,room,mode,difficulty,mapId,onState,onStatus}) {
            this.url = url || CaptureRoom.defaultUrl();
            // An open room's id, 'new' to open one (starting with `mode`), or none for any room.
            this.room = typeof room === 'string' ? room.slice(0,12) : undefined;
            this.mapId = mapId;
            this.difficulty = typeof difficulty === 'string' ? difficulty.slice(0,16) : undefined;
            this.mode = typeof mode === 'string' ? mode.slice(0,16) : undefined;
            this.name = String(name || '').slice(0,20);
            this.kit = Number.isInteger(kit) ? kit : 0;
            this.onState = onState;
            this.onStatus = onStatus;
            this.seq = this.retries = 0;
            this.pending = [];
            this.events = [];
            this.traces = [];
            this.connect();
        }
        // Same host as the page, port 8787; wss on an https page.
        static defaultUrl(loc) {
            loc = loc || (typeof location !== 'undefined' ? location : {});
            const host = loc.hostname || 'localhost';
            return (loc.protocol === 'https:' ? 'wss://' : 'ws://')+(host.includes(':') ? '['+host+']' : host)+':8787';
        }
        connect() {
            this.onStatus(this.token ? 'reconnecting' : 'connecting');
            let socket;
            try {
                const url = new URL(this.url);
                if (!['ws:', 'wss:'].includes(url.protocol) || url.username || url.password) throw Error();
                socket = this.socket = new WebSocket(url.href);
            } catch (_) {
                this.stop('error');
                return;
            }
            this.timeout = setTimeout(() => this.disconnect(), 6000);
            socket.onopen = () => this.write({version,team:true,name:this.name,kit:this.kit,token:this.token,
                ...(this.token ? {} : {room:this.room,mode:this.mode,mapId:this.mapId,difficulty:this.difficulty})});
            socket.onclose = () => this.disconnect();
            socket.onerror = () => this.disconnect();
            socket.onmessage = e => {
                let m;
                try { m = JSON.parse(e.data); } catch (_) { return this.stop('error'); }
                if (!m || m.version !== version || m.error) {
                    return this.stop(['full','missing','gone','rooms'].includes(m && m.error) ? m.error : m && m.version !== version ? 'version' : 'error');
                }
                if (!m.state || !m.state.players || !m.id || !m.match || (!m.token && !this.token)) return this.stop('error');
                if (m.token) this.token = m.token;
                this.id = m.id;
                const state = m.state;
                if (m.you) state.players[m.id] = m.you;
                if (!this.match || this.match.id !== m.match.id) {
                    // A new match: no blending across it, no events from the last one.
                    this.state = null;
                    this.events = [];
                    this.traces = [];
                }
                this.match = m.match;
                // Rolling event buffer, deduplicated by sequence number.
                const top = this.events.length ? this.events[this.events.length-1].seq : 0;
                for (const ev of state.events || []) if (ev.seq > top) this.events.push(ev);
                if (this.events.length > 160) this.events = this.events.slice(-160);
                state.events = this.events;
                // Rifle traces of this and the previous snapshot (consumers skip seen ids).
                const fresh = (state.shots || []).filter(q => q.trace);
                const seen = new Set(fresh.map(q => q.id));
                state.shots = state.shots.concat(this.traces.filter(q => !seen.has(q.id)));
                this.traces = fresh;
                this.previous = this.state;
                this.state = state;
                this.received = performance.now();
                this.pending = this.pending.filter(p => p.seq > m.ack);
                if (!this.connected) {
                    clearTimeout(this.timeout);
                    this.connected = this.reached = true;
                    this.retries = 0;
                    for (const p of this.pending) this.write(p);
                    this.onStatus('connected');
                }
                if (!this.closed) this.onState(state,m.id,m.match);
            };
        }
        // Blend other players and robots. Never write interpolated positions back to a snapshot.
        sample() {
            if (!this.previous) return this.state;
            const t = Math.min(1,(performance.now()-this.received)/83);
            if (t >= 1) return this.state;
            const blend = (p,a) => {
                if (!a || Math.hypot(p.x-a.x,p.z-a.z) > 4) return p;
                const d = p.yaw-a.yaw;
                return {...p,x:a.x+(p.x-a.x)*t,z:a.z+(p.z-a.z)*t,y:(a.y||0)+((p.y||0)-(a.y||0))*t,
                    yaw:a.yaw+Math.atan2(Math.sin(d),Math.cos(d))*t};
            };
            const players = {...this.state.players};
            for (const [id,p] of Object.entries(players)) if (id !== this.id) players[id] = blend(p,this.previous.players[id]);
            const before = new Map((this.previous.bots || []).map(b => [b.id,b]));
            const bots = (this.state.bots || []).map(b => blend(b,before.get(b.id)));
            return {...this.state,players,bots};
        }
        write(data) {
            if (this.socket?.readyState === 1) this.socket.send(JSON.stringify(data));
        }
        send(command) {
            const c = clean(command);
            if (!c || !this.token || this.closed) return;
            if (c.type === 'input') {
                if (!this.connected || this.socket.bufferedAmount > 16384) return;
                const now = performance.now();
                // Throttle steady input; a trigger, jump or stance change goes at once.
                if (now-this.lastInput < 32 && c.fire === this.firing && c.jump === this.jumping &&
                    c.crouch === this.crouching) return;
                this.lastInput = now;
                this.firing = c.fire;
                this.jumping = c.jump;
                this.crouching = c.crouch;
                this.write({c,seq:++this.seq});
                return;
            }
            if (this.pending.length >= 64) return this.stop('error');
            const p = {c,seq:++this.seq};
            this.pending.push(p);
            if (this.connected) this.write(p);
        }
        detach() {
            clearTimeout(this.timeout);
            clearTimeout(this.retry);
            this.connected = false;
            const socket = this.socket;
            if (!socket) return;
            socket.onmessage = socket.onopen = socket.onclose = socket.onerror = null;
            socket.close();
            this.socket = null;
        }
        // Transient loss: try again for a while; the server keeps the slot.
        disconnect() {
            this.detach();
            if (this.closed) return;
            if (!this.token) return this.stop(this.reached ? 'error' : 'unreachable');
            if (this.retries >= 8) return this.stop('lost');
            this.onStatus('reconnecting');
            this.retry = setTimeout(() => this.connect(), Math.min(4000, 400 * ++this.retries));
        }
        stop(status) {
            if (this.closed) return;
            this.closed = true;
            this.detach();
            this.pending = [];
            this.token = null;
            this.onStatus(status);
        }
        close() {
            this.write({leave:true});
            this.stop('closed');
        }
    }
    CaptureRoom.clean = clean;
    CaptureRoom.version = version;
    CaptureRoom.items = items;
    CaptureRoom.Lobby = CaptureLobby;
    if (typeof module !== 'undefined' && module.exports) module.exports = CaptureRoom;
    else { root.CaptureRoom = CaptureRoom; root.CaptureLobby = CaptureLobby; }
})(typeof window !== 'undefined' ? window : globalThis);
