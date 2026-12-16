'use strict';
// Capture Point earned equipment: charge accrual, armory gates, cooldowns, held
// limits, shelter rules, projectile physics, robot grenades, the session
// allowlist and the room host's validation. node tests/capture_equipment_test.js
const assert = require('node:assert/strict');
const {test} = require('node:test');
const sim = require('../games/capture-point/simulation');
const CaptureRoom = require('../games/capture-point/session');
const M = sim.map, G = sim.gear;

const OPEN = {x:16, z:18};   // flat open ground near the bunker, clear for 9 m around
function run(s, seconds) { for (let i = 0; i < Math.round(seconds*45); i++) sim.step(s, 1/45); }
function setup() {
    const s = sim.create({seed:4242}), p = sim.add(s, 'a', 'Tester', 0);
    const send = c => sim.command(s, p.id, c);
    const study = n => { let ok = 0; for (let i = 0; i < n; i++) ok += send({type:'reward', kind:'study'}) ? 1 : 0; return ok; };
    const outside = () => { Object.assign(p, OPEN, {y:0, vx:0, vz:0, vy:0}); assert.ok(sim.exposed(s, p)); };
    const inside = () => { Object.assign(p, {x:sim.bunker.x, z:sim.bunker.z, y:0}); assert.ok(sim.sheltered(s, p)); };
    // Keep the rivals far away so the field tests are deterministic.
    const calm = () => { for (const b of s.bots) Object.assign(b, {x:0, z:-80, down:false}); };
    return {s, p, send, study, outside, inside, calm};
}
const kinds = Object.keys(G.items);

test('each correct answer loads five rifle rounds; charges never touch ammunition', () => {
    const {s, p, study} = setup();
    assert.deepEqual([p.mag, p.reserve, p.charges], [0, 0, 0]);
    for (let i = 1; i <= 200; i++) {
        assert.equal(study(1), 1);
        const r = 5*i;
        assert.deepEqual([p.studyRounds, p.mag, p.reserve, p.answers], [r, Math.min(r, 15), Math.max(0, r-15), i]);
        const e = s.events.filter(x => x.type === 'study').at(-1);
        assert.equal(e.kind, r <= 15 ? 'rifle' : 'reserve');
    }
    assert.equal(study(1), 0, 'full inventories stop study');
    assert.equal(p.charges, G.maxCharges);
    // Claiming spends charges, never rounds.
    assert.ok(sim.command(s, 'a', {type:'claim', kind:'grenade'}));
    assert.deepEqual([p.mag, p.reserve, p.studyRounds], [15, 985, 1000]);
});

test('charge accrual: six correct in a row fill one charge; a miss resets the run, not the stored charge', () => {
    const {p, send, study} = setup();
    assert.equal(G.every, 6);
    study(3);
    assert.deepEqual([p.charges, p.chargeStreak], [0, 3]);
    assert.ok(send({type:'reward', kind:'miss'}));
    assert.deepEqual([p.charges, p.chargeStreak], [0, 0]);
    assert.equal(send({type:'reward', kind:'miss'}), false, 'nothing to reset');
    study(G.every);
    assert.deepEqual([p.charges, p.chargeStreak], [1, 0]);
    study(3);
    send({type:'reward', kind:'miss'});
    assert.deepEqual([p.charges, p.chargeStreak], [1, 0], 'stored charge survives a miss');
    study(G.every*5);
    assert.equal(p.charges, G.maxCharges, 'charges are capped');
    assert.ok(p.chargeStreak < G.every);
});

test('nothing is available at match start', () => {
    const {s, p, send, outside, inside} = setup();
    assert.deepEqual([p.charges, p.gear.grenade, p.gear.flash, p.support, p.heavy, p.weapon], [0, 0, 0, '', '', 0]);
    for (const row of sim.armory(s, 'a')) assert.notEqual(row.block, '', row.kind+' must be locked');
    for (const kind of kinds) assert.equal(send({type:'claim', kind}), false);
    outside();
    assert.equal(send({type:'throw', kind:'grenade', yaw:0, pitch:.3, cook:0}), false);
    assert.equal(send({type:'throw', kind:'flash', yaw:0, pitch:.3, cook:0}), false);
    assert.equal(send({type:'deploy'}), false);
    assert.equal(send({type:'swap', slot:1}), false);
    inside();
    assert.equal(sim.available(s, 'a'), 'study', 'E opens study, never free equipment');
});

test('unlock gates: one charge for throwables, two for the shield, specials need study and combat', () => {
    const {s, p, send, study} = setup();
    study(G.every);
    assert.equal(send({type:'claim', kind:'shield'}), false, 'shield needs two charges');
    assert.ok(send({type:'claim', kind:'flash'}));
    study(2*G.every);
    assert.ok(send({type:'claim', kind:'shield'}));
    assert.equal(p.support, 'shield');
    // Specials: 25 correct this match AND a capture or three shutdowns since the last redeploy.
    assert.equal(G.special.study, 25);
    assert.equal(sim.claimBlock(s, p, 'storm'), 'study');
    study(G.special.study-p.answers);
    assert.ok(p.answers >= G.special.study && p.charges >= 1);
    const block = k => sim.claimBlock(s, p, k);
    assert.equal(block('storm'), 'combat');
    p.lifeElims = 2;
    assert.equal(block('storm'), 'combat');
    p.lifeElims = 3;
    assert.equal(block('storm'), 'charges', 'specials cost two charges');
    study(G.every);
    assert.equal(block('storm'), '');
    assert.equal(block('sentry'), 'held', 'the shield fills the support slot');
});

test('special weapon claim, its combat condition resets on death, and capture also counts', () => {
    const {s, p, send, study} = setup();
    study(G.special.study);
    assert.equal(p.charges, 3);
    assert.equal(sim.claimBlock(s, p, 'storm'), 'combat');
    p.lifeCaps = 1;
    assert.equal(sim.claimBlock(s, p, 'storm'), '');
    p.lifeCaps = 0; p.lifeElims = 3;
    assert.ok(send({type:'claim', kind:'storm'}));
    assert.deepEqual([p.heavy, p.heavyAmmo, p.charges], ['storm', G.items.storm.ammo, 1]);
    // One special at a time across slots.
    study(G.every);
    assert.equal(sim.claimBlock(s, p, 'sentry'), 'held');
    assert.equal(sim.claimBlock(s, p, 'launcher'), 'held');
    // Losing the pilot drops the special and the combat condition.
    Object.assign(p, {x:OPEN.x, z:OPEN.z, shield:0, hp:1});
    s.nades.push({id:999, kind:'robot', owner:s.bots.find(b => b.team === 'red').id, team:'red', x:p.x, y:.3, z:p.z,
        vx:0, vy:0, vz:0, fuse:0, age:0, bounces:0});
    run(s, .05);
    assert.ok(p.recovery > 0, 'the rival grenade took the pilot down');
    assert.deepEqual([p.heavy, p.weapon, p.lifeElims, p.lifeCaps], ['', 0, 0, 0]);
    assert.ok(s.events.some(e => e.type === 'drop' && e.kind === 'storm'));
});

test('cooldowns, held limits and arming time', () => {
    const {s, p, send, study, outside, inside, calm} = setup();
    calm();
    study(3*G.every);
    assert.ok(send({type:'claim', kind:'grenade'}));
    assert.equal(send({type:'claim', kind:'grenade'}), false, 'per-item cooldown');
    assert.equal(sim.claimBlock(s, p, 'grenade'), 'cooldown');
    const wait = G.items.grenade.cooldown;
    s.time += wait+.01;
    p.cd.flash = 0;
    assert.ok(send({type:'claim', kind:'grenade'}));
    assert.equal(p.gear.grenade, 2);
    s.time += wait+.01;
    assert.equal(sim.claimBlock(s, p, 'grenade'), 'held', 'at most two grenades');
    // Arming: freshly claimed equipment cannot be used straight away.
    study(G.every);
    assert.ok(send({type:'claim', kind:'flash'}));
    outside();
    assert.equal(send({type:'throw', kind:'flash', yaw:0, pitch:.2, cook:0}), false, 'still arming');
    s.time += G.items.flash.arm+.01;
    assert.ok(send({type:'throw', kind:'flash', yaw:0, pitch:.2, cook:0}));
    // Throw pacing.
    assert.equal(send({type:'throw', kind:'grenade', yaw:0, pitch:.2, cook:0}), false, 'throw gap');
    s.time += G.throwGap+.01;
    assert.ok(send({type:'throw', kind:'grenade', yaw:0, pitch:.2, cook:0}));
    inside();
    assert.equal(sim.available(s, 'a'), 'study');
});

test('no equipment use from inside a shelter, and no firing the special from one', () => {
    const {s, p, send, study, outside, inside, calm} = setup();
    calm();
    study(G.special.study);
    p.lifeElims = 3;
    assert.ok(send({type:'claim', kind:'storm'}));
    s.time += 5;
    p.cd.grenade = 0;
    assert.ok(send({type:'claim', kind:'grenade'}));
    s.time += 5;
    assert.equal(send({type:'throw', kind:'grenade', yaw:0, pitch:.3, cook:0}), false);
    assert.ok(send({type:'swap', slot:1}), 'swapping is harmless inside');
    run(s, .6);
    send({type:'input', fire:true, forward:0, right:0, yaw:0, pitch:0});
    run(s, 1);
    assert.equal(p.heavyShots, 0, 'the Storm does not fire from a shelter');
    assert.equal(s.nades.length, 0);
    // Each shelter, including a held station hut.
    s.zones[0].owner = 'blue';
    const hut = M.zones[0].shelter;
    Object.assign(p, {x:(hut.x0+hut.x1)/2, z:(hut.z0+hut.z1)/2});
    assert.ok(sim.sheltered(s, p));
    assert.equal(send({type:'throw', kind:'grenade', yaw:0, pitch:.3, cook:0}), false);
    outside();
    send({type:'input', fire:true, forward:0, right:0, yaw:0, pitch:0});
    run(s, .8);
    assert.ok(p.heavyShots > 0, 'it fires in the open after spinning up');
    assert.equal(p.mag, 15, 'the special never spends studied rounds');
});

test('the Storm drum runs dry and hands back the class rifle; the launcher fires once', () => {
    const {s, p, send, study, outside, calm} = setup();
    calm();
    study(G.special.study);
    p.lifeElims = 3;
    assert.ok(send({type:'claim', kind:'storm'}));
    s.time += 5;
    outside();
    assert.ok(send({type:'swap', slot:1}));
    for (let i = 0; i < 400 && p.heavy; i++) { send({type:'input', fire:true, forward:0, right:0, yaw:0, pitch:.4}); run(s, .05); }
    assert.equal(p.heavy, '');
    assert.equal(p.weapon, 0);
    assert.equal(p.heavyShots, G.items.storm.ammo);
    assert.ok(s.events.some(e => e.type === 'drop' && e.kind === 'storm') || p.heavyShots === 90);
});

test('grenade physics never pass through walls or into the bunker', () => {
    const walls = M.blocks.filter(b => !b.noshot && b.h-b.y0 >= 2 && Math.min(b.w, b.d) <= 1.2 && Math.max(b.w, b.d) >= 2);
    assert.ok(walls.length > 10);
    let checked = 0;
    for (const b of walls) for (const speed of [8, 20, 45]) for (const sideSign of [-1, 1]) {
        const alongX = b.w < b.d;   // thin in x: the wall faces east/west
        const g = {x:b.x, y:b.y0+Math.min(1.2, (b.h-b.y0)/2), z:b.z, vx:0, vy:1, vz:0};
        if (alongX) { g.x = b.x+sideSign*(b.w/2+1.2); g.vx = -sideSign*speed; }
        else { g.z = b.z+sideSign*(b.d/2+1.2); g.vz = -sideSign*speed; }
        const startSide = alongX ? Math.sign(g.x-b.x) : Math.sign(g.z-b.z);
        if (M.ray(g.x, g.y, g.z, g.x, g.y+.01, g.z).t < 1) continue;
        for (let i = 0; i < 90; i++) {
            sim.fly(g, 1/45, false);
            const within = Math.abs(g.x-b.x) <= b.w/2 && Math.abs(g.z-b.z) <= b.d/2 && g.y >= b.y0 && g.y <= b.h;
            assert.ok(!within, 'inside wall '+JSON.stringify(b));
            const across = alongX ? Math.sign(g.x-b.x) : Math.sign(g.z-b.z);
            if (g.y < b.h-.05 && Math.abs(alongX ? g.z-b.z : g.x-b.x) < (alongX ? b.d : b.w)/2-.05)
                assert.equal(across, startSide, 'crossed a wall at speed '+speed);
        }
        checked++;
    }
    assert.ok(checked > 30, 'checked '+checked);
    // A rival grenade lobbed at the bunker door bounces off the shelter perimeter.
    const s = sim.create({seed:5}), red = s.bots.find(b => b.team === 'red');
    s.nades.push({id:1, kind:'robot', owner:red.id, team:'red', x:sim.bunker.exit.x+3, y:1, z:sim.bunker.exit.z,
        vx:-9, vy:1, vz:0, fuse:9, age:0, bounces:0});
    for (let i = 0; i < 120 && s.nades.length; i++) {
        sim.step(s, 1/45);
        if (s.nades[0]) assert.ok(!sim.inBunker(s.nades[0]), 'rival grenade entered the bunker');
    }
});

test('throw preview uses the same physics as the simulation', () => {
    const {s, p, send, study, outside, calm} = setup();
    calm();
    study(G.every);
    send({type:'claim', kind:'grenade'});
    s.time += 3;
    outside();
    const start = sim.launch(p, .4, .35, 'grenade'), out = new Float32Array(3*120);
    const n = sim.trajectory(start, 1.5, out);
    assert.ok(n > 10);
    assert.ok(send({type:'throw', kind:'grenade', yaw:.4, pitch:.35, cook:G.nades.grenade.fuse-1.5}));
    const g = s.nades[0];
    for (let i = 0; i < 15; i++) sim.step(s, 1/30);
    const k = 15;
    assert.ok(Math.hypot(g.x-out[k*3], g.z-out[k*3+2]) < .35, 'flight matches the preview');
});

test('grenade blast neutralises robots in the open, flash blinds without damage, walls block both', () => {
    const {s, p, send, study, outside} = setup();
    study(2*G.every);
    send({type:'claim', kind:'grenade'});
    send({type:'claim', kind:'flash'});
    s.time += 3;
    outside();
    const red = s.bots.filter(b => b.team === 'red');
    for (const b of s.bots) Object.assign(b, {x:0, z:-80});
    Object.assign(red[0], {x:p.x, z:p.z-5, hp:100, spawnT:9, down:false});
    Object.assign(red[1], {x:p.x+2, z:p.z-5, hp:100, spawnT:9, down:false});
    s.nades.push({id:1, kind:'grenade', owner:'a', team:'blue', x:p.x+1, y:.2, z:p.z-5, vx:0, vy:0, vz:0, fuse:0, age:0, bounces:0});
    run(s, .05);
    assert.ok(red[0].hp < 60 && red[1].hp < 80, 'both robots took blast damage');
    assert.ok(red[0].stun > 0 || red[0].down);
    assert.equal(p.hp, 100, 'no friendly fire from your own grenade');
    // Flash: no damage, blinded sensors.
    Object.assign(red[2], {x:p.x-3, z:p.z-6, hp:100, stun:0, spawnT:9, down:false});
    s.nades.push({id:2, kind:'flash', owner:'a', team:'blue', x:p.x-3, y:.3, z:p.z-4, vx:0, vy:0, vz:0, fuse:0, age:0, bounces:0});
    run(s, .05);
    assert.equal(red[2].hp, 100);
    assert.ok(red[2].blind > 3 && red[2].stun > 1);
    assert.equal(p.gearStats.stuns, 1);
    // Behind a wall: nothing.
    const wall = M.blocks.find(b => b.kind === 'bunker' && b.w > 5);
    const s2 = sim.create({seed:9}), b2 = s2.bots.find(b => b.team === 'red');
    sim.add(s2, 'a', 'T', 0);
    Object.assign(b2, {x:wall.x, z:wall.z-1.5, hp:100, spawnT:9});
    s2.nades.push({id:1, kind:'grenade', owner:'a', team:'blue', x:wall.x, y:.3, z:wall.z+1.4, vx:0, vy:0, vz:0, fuse:0, age:0, bounces:0});
    sim.step(s2, 1/45);
    assert.equal(b2.hp, 100, 'the blast does not pass through the wall');
});

test('rival grenades are telegraphed, respect shelters and are scaled by ease', () => {
    const {s, p, outside} = setup();
    outside();
    p.shield = 0;
    // A long fight in the open eventually draws a telegraphed throw.
    let windup = null, thrown = null;
    for (let i = 0; i < 45*90 && !thrown; i++) {
        if (p.recovery) Object.assign(p, OPEN, {recovery:0, hp:100});
        sim.step(s, 1/45);
        for (const e of s.events) {
            if (e.type === 'windup' && !windup) windup = {e, t:s.time};
            if (e.type === 'rthrow' && windup && !thrown) thrown = {e, t:s.time};
        }
    }
    assert.ok(windup, 'a rival wound up a grenade');
    assert.ok(thrown, 'and threw it');
    assert.equal(thrown.e.id, windup.e.id);
    assert.ok(thrown.t-windup.t >= .7, 'at least .7 s of warning before release');
    // Inside a shelter a rival grenade does nothing to the pilot.
    const {s: s2, p: p2, inside} = setup();
    inside();
    const red = s2.bots.find(b => b.team === 'red');
    s2.nades.push({id:1, kind:'robot', owner:red.id, team:'red', x:p2.x, y:.3, z:p2.z, vx:0, vy:0, vz:0, fuse:0, age:0, bounces:0});
    sim.step(s2, 1/45);
    assert.equal(p2.hp, 100);
    // Ease scales the damage.
    const hits = [];
    for (const ease of [1, .5]) {
        const {s: s3, p: p3, outside: out3, calm} = setup();
        calm();
        out3();
        s3.ease = ease;
        p3.shield = 0;
        const r = s3.bots.find(b => b.team === 'red');
        s3.nades.push({id:1, kind:'robot', owner:r.id, team:'red', x:p3.x+2, y:.3, z:p3.z, vx:0, vy:0, vz:0, fuse:0, age:0, bounces:0});
        sim.step(s3, 1/45);
        hits.push(100-p3.hp-0);
    }
    assert.ok(hits[0] > 0 && hits[1] < hits[0], 'ease softens rival grenades '+hits);
});

test('deployables: shield blocks rival bolts, sentry fights and expires, drone reveals', () => {
    const {s, p, send, study, outside, calm} = setup();
    calm();
    study(2*G.every);
    assert.ok(send({type:'claim', kind:'shield'}));
    s.time += 3;
    outside();
    p.yaw = 0;
    assert.ok(send({type:'deploy'}));
    assert.equal(p.support, '');
    const sh = s.gadgets[0];
    assert.equal(sh.kind, 'shield');
    // A bolt flying at the pilot from beyond the shield stops at the panel.
    s.shots.push({id:500, owner:s.bots.find(b => b.team === 'red').id, team:'red', x:sh.x, y:1.2, z:sh.z-6,
        vx:0, vy:0, vz:30, n:20, life:2, hostile:true});
    p.shield = 0;
    run(s, .4);
    assert.equal(p.hp, 100, 'the shield took the bolt');
    assert.ok(sh.hp < G.gadgets.shield.hp);
    run(s, G.gadgets.shield.life);
    assert.equal(s.gadgets.length, 0, 'the shield expires');
    // Drone and sentry need the special gates.
    Object.assign(p, {x:sim.bunker.x, z:sim.bunker.z});
    study(Math.max(2*G.every, G.special.study-p.answers));
    p.lifeCaps = 1;
    s.time += 99;
    assert.ok(send({type:'claim', kind:'sentry'}));
    s.time += 4;
    outside();
    assert.ok(send({type:'deploy'}));
    const sentry = s.gadgets.find(g => g.kind === 'sentry');
    const red = s.bots.find(b => b.team === 'red');
    Object.assign(red, {x:sentry.x, z:sentry.z-10, hp:100, spawnT:9, stun:5});
    run(s, 2.5);
    assert.ok(red.hp < 100 || red.down, 'the sentry engaged the rival');
    run(s, G.gadgets.sentry.life);
    assert.equal(s.gadgets.length, 0, 'the sentry expires');
});

test('session allowlist and protocol version', () => {
    const clean = CaptureRoom.clean;
    // 9 added the equipment commands; 10 (the shared Team match) keeps them.
    assert(CaptureRoom.version >= 9, 'version '+CaptureRoom.version);
    assert.deepEqual(clean({type:'reward', kind:'study', question:'x', answer:'y'}), {type:'reward', kind:'study'});
    assert.deepEqual(clean({type:'reward', kind:'miss', item:3}), {type:'reward', kind:'miss'});
    assert.equal(clean({type:'reward', kind:'grenade'}), null);
    for (const kind of kinds) assert.deepEqual(clean({type:'claim', kind, score:9}), {type:'claim', kind});
    assert.equal(clean({type:'claim', kind:'nuke'}), null);
    assert.equal(clean({type:'claim', kind:'__proto__'}), null);
    assert.deepEqual(clean({type:'throw', kind:'grenade', yaw:1, pitch:9, cook:99, progress:1}),
        {type:'throw', kind:'grenade', yaw:1, pitch:1.45, cook:3});
    assert.equal(clean({type:'throw', kind:'grenade', yaw:NaN, pitch:0, cook:0}), null);
    assert.equal(clean({type:'throw', kind:'rocket', yaw:0, pitch:0, cook:0}), null);
    assert.deepEqual(clean({type:'swap', slot:1}), {type:'swap', slot:1});
    assert.equal(clean({type:'swap', slot:2}), null);
    assert.deepEqual(clean({type:'deploy', kind:'sentry'}), {type:'deploy'});
    assert.equal(clean({type:'give', kind:'storm'}), null);
    // Nothing educational leaves through any accepted command.
    const fields = new Set();
    for (const c of [{type:'claim', kind:'grenade'}, {type:'throw', kind:'flash', yaw:0, pitch:0, cook:0},
        {type:'reward', kind:'miss'}, {type:'swap', slot:0}, {type:'deploy'}]) Object.keys(clean(c)).forEach(k => fields.add(k));
    for (const k of fields) assert.ok(['type', 'kind', 'yaw', 'pitch', 'cook', 'slot'].includes(k), k);
});

test('team server validates and rate-limits equipment commands', async () => {
    let WS;
    try { WS = require(require.resolve('ws', {paths:[require.resolve('../server/capture-point/server')]})); }
    catch (_) { return; }   // room dependency not installed: skip the socket half
    const serve = require('../server/capture-point/server');
    const server = serve({port:0});
    await new Promise(r => server.on('listening', r));
    const url = 'ws://127.0.0.1:'+server.address().port;
    const wait = ms => new Promise(r => setTimeout(r, ms));
    // The one shared Team match: no codes, no lobby; each snapshot carries this
    // pilot's own full record as "you".
    function client() {
        const ws = new WS(url), c = {ws, seq:0, state:null, id:null};
        ws.on('message', d => { const m = JSON.parse(d); if (m.state) { c.id = m.id; if (m.you) m.state.players[m.id] = m.you; c.state = m.state; c.started = m.match.phase === 'live'; } });
        c.ready = new Promise(r => ws.on('open', () => { ws.send(JSON.stringify({version:CaptureRoom.version, team:true, name:'T'})); r(); }));
        c.send = cmd => ws.send(JSON.stringify({c:cmd, seq:++c.seq}));
        c.me = () => c.state && c.state.players[c.id];
        return c;
    }
    try {
        const a = client();
        await a.ready;
        for (let i = 0; i < 50 && !a.id; i++) await wait(20);
        const b = client();
        await b.ready;
        for (let i = 0; i < 50 && !b.id; i++) await wait(20);
        assert.ok(a.started && b.started, 'the shared match is live, no ready-up');
        a.send({type:'claim', kind:'grenade'});
        a.send({type:'claim', kind:'storm'});
        a.send({type:'give', kind:'storm'});
        await wait(150);
        assert.equal(a.me().gear.grenade, 0, 'no charge, no grenade');
        assert.equal(a.me().heavy, '');
        // Rewards are paced by the host: four quick ones count once.
        for (let i = 0; i < 4; i++) a.send({type:'reward', kind:'study'});
        await wait(150);
        assert.equal(a.me().answers, 1);
        assert.equal(a.me().studyRounds, 10, 'new rooms default to Easy: ten rounds per answer');
        for (let i = 1; i < G.every; i++) { await wait(720); a.send({type:'reward', kind:'study'}); }
        await wait(150);
        assert.equal(a.me().answers, G.every);
        assert.equal(a.me().charges, 1);
        a.send({type:'claim', kind:'grenade'});
        a.send({type:'claim', kind:'flash'});   // inside the claim gap: dropped
        await wait(150);
        assert.equal(a.me().gear.grenade, 1);
        assert.equal(a.me().gear.flash, 0);
        assert.equal(a.me().charges, 0);
        a.send({type:'throw', kind:'grenade', yaw:0, pitch:.3, cook:0});
        await wait(150);
        assert.equal(a.me().gear.grenade, 1, 'no throwing from the bunker');
        assert.equal(a.state.nades.length, 0);
        // The wire state carries no learning material.
        assert.ok(!/"(question|answer|options|result|listName|questionIndex)"/.test(JSON.stringify(a.state)));
    } finally {
        for (const c of server.clients) c.terminate();
        await new Promise(r => server.close(r));
    }
});
