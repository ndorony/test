'use strict';
// Capture Point match rules (Harbor Lab 7 Domination): the earned-ammunition
// learning loop, shelter rules, kits, stations and score, team balance and
// bolt hits. Pure simulation: no browser, no clocks, deterministic seeds.
// The equipment system (charges, gear, grenades...) belongs to another suite;
// these tests only rely on the core contracts and tolerate extra fields.
const assert = require('node:assert/strict');
const {test} = require('node:test');
const sim = require('../games/capture-point/simulation');
const M = sim.map;

const OPEN = {x:15, z:0};          // flat open ground east of the centre road
function run(s, seconds, each) {
    for (let i = 0; i < Math.round(seconds*20); i++) { if (each) each(i); sim.step(s, .05); }
}
// A world with one player and (optionally) no robots, so nothing interferes.
function world({bots = false, kit = 0, seed = 7919} = {}) {
    const s = sim.create({seed}), p = sim.add(s, 'a', 'Wave', kit);
    if (!bots) s.bots.length = 0;
    const send = c => sim.command(s, p.id, c);
    const study = () => send({type:'reward', kind:'study'});
    const ammo = () => [p.mag, p.reserve, p.studyRounds];
    return {s, p, send, study, ammo};
}
const count = (s, type, id) => s.events.filter(e => e.type === type && (id === undefined || e.id === id)).length;

test('difficulty presets scale teams, rewards, damage, recovery and protection', () => {
    assert.equal(sim.difficultyKey('__proto__'), 'easy');
    assert.equal(sim.difficultyKey(null), 'easy');
    for (const [difficulty, red, blue, rounds, loss, delay, guard] of [
        ['beginner',2,3,15,6,1,6], ['easy',3,3,10,12,2,2.5],
        ['normal',4,3,5,20,4,2.5], ['hard',6,2,5,24,5,2.5]
    ]) {
        const s = sim.create({difficulty}), p = sim.add(s,'a','Player',0);
        assert.equal(s.bots.filter(b => b.team === 'red').length, red);
        assert.equal(s.bots.filter(b => b.team === 'blue').length, blue);
        const study = () => sim.command(s,p.id,{type:'reward',kind:'study',difficulty:'beginner'});
        assert(study());
        assert.deepEqual([p.mag,p.answers], [rounds,1]);
        while (study()) assert(p.answers <= 200);
        assert.deepEqual([p.mag,p.reserve,p.answers], [15,985,Math.ceil(1000/rounds)]);
        s.bots.length = 0;
        Object.assign(p, OPEN, {armor:0});
        const hit = () => s.shots.push({id:++s.uid, owner:'bot', team:'red', chassis:'striker',
            x:p.x, y:1.25, z:p.z-6, vx:0, vy:0, vz:24, n:20, life:2, hostile:true});
        hit();
        run(s,.35);
        assert.equal(p.hp,100-loss);
        run(s,2.2);
        assert.equal(p.hp,difficulty === 'beginner' ? 100 : 100-loss);
        p.hp = 1; p.calm = 0;
        hit();
        run(s,.35);
        assert(p.recovery > delay-.2 && p.recovery <= delay);
        run(s,delay);
        assert(p.shield > guard-.25 && p.shield <= guard);
    }
});

test('beginner escort stays assigned outside the bunker', () => {
    const s = sim.create({difficulty:'beginner'});
    const p = sim.add(s,'a','Player',0);
    Object.assign(p, OPEN);
    const buddy = s.bots.find(b => b.persona === 'escort');
    run(s,1);
    assert.equal(sim.brain(buddy).buddy, p.id);
    assert.equal(buddy.mode,'escort');
});

test('a player deploys in the bunker with no ammunition at all', () => {
    const {s, p} = world({bots:true});
    assert.equal(sim.ammo.mag, 15);
    assert.equal(sim.ammo.start, 0);
    assert.equal(sim.ammo.max, 985);
    assert.equal(sim.ammo.study, 5);
    assert.deepEqual([p.mag, p.reserve, p.studyRounds, p.answers, p.team], [0, 0, 0, 0, 'blue']);
    assert(M.inBunker(p) && sim.sheltered(s, p) && !sim.exposed(s, p));
    assert.equal(sim.available(s, p.id), 'study');
});

test('each study answer loads five rounds: magazine first, then reserve, never past 15/985', () => {
    const {s, p, study, ammo} = world();
    for (let i = 1; i <= 200; i++) {
        assert.equal(sim.available(s, p.id), 'study', 'study offered before answer '+i);
        assert.equal(study(), true);
        const r = 5*i;
        assert.deepEqual(ammo(), [Math.min(r, 15), Math.max(0, r-15), r]);
        assert.equal(p.answers, i, 'answers are counted separately from rounds');
        const e = s.events.filter(x => x.type === 'study').at(-1);
        assert.equal(e.id, p.id);
        assert.equal(e.kind, r <= 15 ? 'rifle' : 'reserve');
        assert.equal(e.n, 5);
    }
    // Full: study is no longer offered and a further answer earns nothing.
    assert.notEqual(sim.available(s, p.id), 'study');
    assert.equal(study(), false);
    assert.deepEqual(ammo(), [15, 985, 1000]);
});

test('study grants only the remaining space at the 1000-round cap', () => {
    const {s, p, study} = world();
    Object.assign(p, {mag:14, reserve:984});
    assert.equal(study(), true);
    assert.deepEqual([p.mag, p.reserve], [15, 985]);
    assert.equal(s.events.filter(e => e.type === 'study').at(-1).n, 2);
    assert.equal(study(), false);
});

test('a round earned during a reload goes to the reserve, not the magazine', () => {
    const {p, send, study} = world();
    Object.assign(p, {mag:3, reserve:10});
    assert.equal(send({type:'reload'}), true);
    assert(p.reload > 0);
    assert.equal(study(), true);
    assert.deepEqual([p.mag, p.reserve], [3, 15]);
});

test('only the study reward pays ammunition; legacy kinds are rejected', () => {
    const {p, send, ammo} = world();
    for (const kind of ['supply', 'cache', 'capture', 'shield', 'charge', 'intel', 'armor', 'upgrade', 'boss', 'ammo',
        'STUDY', '', undefined, null, 1, {}]) {
        assert.equal(send({type:'reward', kind, stage:0}), false, 'reward kind '+String(kind));
        assert.deepEqual(ammo(), [0, 0, 0]);
    }
    // A wrong-answer notice (if the equipment system uses one) never pays rounds.
    send({type:'reward', kind:'miss'});
    assert.deepEqual(ammo(), [0, 0, 0]);
    for (const type of ['upgrade', 'teleport', 'score', 'answer', 'resupply', undefined])
        assert.equal(send({type}), false, 'command '+type);
    assert.equal(sim.command(sim.create(), 'nobody', {type:'reward', kind:'study'}), false);
});

test('study is refused outside a shelter, while down and after the match ends', () => {
    const outside = world();
    Object.assign(outside.p, OPEN);
    assert.equal(sim.sheltered(outside.s, outside.p), false);
    assert.equal(sim.available(outside.s, 'a'), '');
    assert.equal(outside.study(), false);
    assert.deepEqual(outside.ammo(), [0, 0, 0]);

    const down = world();
    down.p.recovery = 3;
    assert.equal(sim.available(down.s, 'a'), '');
    assert.equal(down.study(), false);
    assert.deepEqual(down.ammo(), [0, 0, 0]);

    const over = world();
    over.s.zones[0].owner = 'blue';
    over.s.zones[0].progress = 1;
    over.s.score.blue = sim.match.limit-1;
    run(over.s, 2.5);
    assert.equal(over.s.phase, 'over');
    assert.equal(sim.available(over.s, 'a'), '');
    assert.equal(over.study(), false);
    assert.deepEqual(over.ammo(), [0, 0, 0]);
});

test('every tenth correct answer (not round) adds a 10-point armour plate, capped at 50', () => {
    const {s, p, study} = world();
    assert.equal(sim.ammo.plate, 10);
    for (let i = 1; i <= 39; i++) {
        study();
        assert.equal(p.armor, Math.floor(i/10)*10, 'armour after '+i);
    }
    assert.equal(count(s, 'armor', p.id), 3);
    // Spending rounds lets study go on; the plates stop at 50.
    for (let i = 40; i <= 60; i++) {
        p.mag = 0; p.reserve = 0;
        study();
        assert.equal(p.armor, Math.min(50, Math.floor(i/10)*10), 'armour after '+i);
    }
});

test('a held station hut is a shelter only for its owner team', () => {
    const {s, p, study} = world();
    sim.zones.forEach((zone, i) => {
        Object.assign(p, zone.spawn);
        for (const owner of ['', 'red']) {
            s.zones[i].owner = owner;
            assert.equal(sim.sheltered(s, p), false, zone.id+' hut owned by "'+owner+'"');
            assert.equal(sim.available(s, p.id), '');
        }
        s.zones[i].owner = 'blue';
        assert.equal(sim.sheltered(s, p), true, zone.id+' hut held by blue');
        assert.equal(sim.sheltered(s, {...p, team:'red'}), false, 'not a shelter for the other team');
        assert.equal(sim.available(s, p.id), 'study');
        assert.equal(study(), true);
        // The shelter is exactly the roofed footprint: one step outside the door is open ground.
        const h = zone.shelter;
        assert.equal(sim.sheltered(s, {...p, x:h.x1+.6, z:(h.z0+h.z1)/2}), false);
        s.zones[i].owner = '';
    });
});

test('no firing from a shelter: the trigger is dropped and no round is spent', () => {
    const {s, p, send} = world();
    Object.assign(p, {mag:15, reserve:30});
    for (let i = 0; i < 40; i++) {
        send({type:'input', forward:0, right:0, yaw:Math.PI/2, pitch:0, fire:true, aimYaw:Math.PI/2, aimPitch:0});
        assert.equal(p.input.fire, false);
        sim.step(s, .05);
    }
    assert.deepEqual([p.mag, p.reserve, p.shots], [15, 30, 0]);
    assert.equal(s.shots.length, 0);
    // The same trigger outside fires.
    Object.assign(p, OPEN);
    send({type:'input', forward:0, right:0, yaw:0, pitch:0, fire:true});
    sim.step(s, .05);
    assert(p.shots > 0 && p.mag < 15);
});

test('robot bolts never hurt a sheltered or protected player, but do hurt an exposed one', () => {
    // A bolt flying west through the open bunker doorway at chest height.
    // dx/dz: the direction the bolt travels; it starts six metres back.
    const bolt = (s, x, z, dx = -1, dz = 0) => s.shots.push({id:++s.uid, owner:'nobody', team:'red', chassis:'striker',
        x:x-dx*6, y:1.25, z:z-dz*6, vx:dx*24, vy:0, vz:dz*24, n:20, life:2, hostile:true});
    const inDoor = world();
    Object.assign(inDoor.p, {x:4, z:30});
    assert(sim.sheltered(inDoor.s, inDoor.p));
    bolt(inDoor.s, 4, 30);
    run(inDoor.s, 1);
    assert.equal(inDoor.p.hp, 100);
    assert.equal(count(inDoor.s, 'hurt', 'a'), 0);

    const guarded = world();
    Object.assign(guarded.p, OPEN);
    guarded.send({type:'protect', on:true});
    assert.equal(sim.exposed(guarded.s, guarded.p), false);
    bolt(guarded.s, OPEN.x, OPEN.z, 0, 1);
    run(guarded.s, 1);
    assert.equal(guarded.p.hp, 100);

    const open = world();
    Object.assign(open.p, OPEN);
    bolt(open.s, OPEN.x, OPEN.z, 0, 1);
    run(open.s, 1);
    assert(open.p.hp < 100, 'control: an exposed player is hit');
    assert.equal(count(open.s, 'hurt', 'a'), 1);
});

test('robots never hurt a player who stays in the bunker through a long match', () => {
    const {s, p} = world({bots:true, seed:31});
    run(s, 90, () => sim.command(s, p.id, {type:'input', forward:0, right:0, yaw:0, pitch:0, fire:true}));
    assert.equal(p.hp, 100);
    assert.equal(p.shots, 0);
    assert.equal(count(s, 'hurt', 'a'), 0);
    assert(M.inBunker(p));
});

test('a fast bolt cannot tunnel through a player between two substeps', () => {
    // 60 m/s moves 1.33 m per 1/45 s substep: the bolt is .67 m west of the
    // body before the substep and .67 m east after it. Only the closest
    // approach of the step segment (0 m) registers the hit.
    const {s, p} = world();
    Object.assign(p, OPEN);
    s.shots.push({id:++s.uid, owner:'nobody', team:'red', x:OPEN.x-.667, y:1.2, z:OPEN.z, vx:60, vy:0, vz:0, n:10, life:2, hostile:true});
    sim.step(s, 1/45);
    assert(p.hp < 100, 'hit by a bolt crossing the body inside one substep');
    assert.equal(s.shots.length, 0);
    // The same fast bolt one metre to the side flies past.
    const miss = world();
    Object.assign(miss.p, OPEN);
    miss.s.shots.push({id:++miss.s.uid, owner:'nobody', team:'red', x:OPEN.x-.667, y:1.2, z:OPEN.z+1, vx:60, vy:0, vz:0, n:10, life:2, hostile:true});
    sim.step(miss.s, 1/45);
    assert.equal(miss.p.hp, 100);
});

test('three kits with distinct damage, rate, speed, zoom and reload', () => {
    assert.deepEqual(sim.kits.map(k => k.key), ['ranger', 'swift', 'focus']);
    for (const field of ['damage', 'rate', 'speed', 'zoom', 'reload'])
        assert.equal(new Set(sim.kits.map(k => k[field])).size, 3, field+' differs per kit');
    const [ranger, swift, focus] = sim.kits;
    assert(ranger.auto && swift.auto && !focus.auto);
    assert(focus.damage > ranger.damage && ranger.damage > swift.damage);
    assert(swift.rate < ranger.rate && ranger.rate < focus.rate);
    assert(focus.zoom > ranger.zoom && ranger.zoom > swift.zoom);
    // The magazine is the same for everyone: study pays the same.
    for (let kit = 0; kit < 3; kit++) {
        const {p, study} = world({kit});
        assert.equal(p.kit, kit);
        for (let i = 0; i < 4; i++) study();
        assert.deepEqual([p.mag, p.reserve], [15, 5]);
    }
    // An invalid kit index falls back to the first kit.
    const s = sim.create();
    assert.equal(sim.add(s, 'x', 'X', 7).kit, 0);
});

test('the marksman kit is semi-automatic: a held trigger fires once', () => {
    const shotsHeld = (kit, seconds) => {
        const {s, p, send} = world({kit});
        Object.assign(p, OPEN, {mag:15, reserve:0});
        run(s, seconds, () => send({type:'input', forward:0, right:0, yaw:0, pitch:0, fire:true}));
        return {s, p, send};
    };
    const focus = shotsHeld(2, 1.5);
    assert.equal(focus.p.shots, 1, 'focus: one round per press');
    run(focus.s, .3, () => focus.send({type:'input', forward:0, right:0, yaw:0, pitch:0, fire:false}));
    run(focus.s, .5, () => focus.send({type:'input', forward:0, right:0, yaw:0, pitch:0, fire:true}));
    assert.equal(focus.p.shots, 2, 'a fresh press fires again');
    const ranger = shotsHeld(0, 1);
    assert(ranger.p.shots >= 6, 'ranger is automatic: '+ranger.p.shots);
    const swift = shotsHeld(1, 1);
    assert(swift.p.shots > ranger.p.shots, 'swift cycles faster');
});

test('swift moves faster than ranger, ranger faster than focus', () => {
    const distance = kit => {
        const {s, p, send} = world({kit});
        Object.assign(p, OPEN);
        // West along open ground (nothing in the way for several metres).
        run(s, 1, () => send({type:'input', forward:1, right:0, yaw:-Math.PI/2, pitch:0}));
        return OPEN.x-p.x;
    };
    const [ranger, swift, focus] = [0, 1, 2].map(distance);
    assert(swift > ranger && ranger > focus, [ranger, swift, focus].join(' '));
});

test('standing in a station captures it, with capture and captor events', () => {
    const {s, p} = world();
    const B = s.zones[1];
    Object.assign(p, {x:B.x, z:B.z});
    let seconds = 0;
    while (B.owner !== 'blue' && seconds < 10) { run(s, .5); seconds += .5; }
    assert.equal(B.owner, 'blue');
    assert(seconds >= 4 && seconds <= 6, 'one player captures in about five seconds: '+seconds);
    const cap = s.events.find(e => e.type === 'capture');
    assert.deepEqual([cap.kind, cap.team], ['B', 'blue']);
    assert(s.events.some(e => e.type === 'captor' && e.id === 'a' && e.kind === 'B'));
    assert.equal(p.caps, 1);
    // The hut of the captured station is now a forward shelter.
    Object.assign(p, sim.zones[1].spawn);
    assert(sim.sheltered(s, p));
});

test('both teams inside a station contest it: no progress either way', () => {
    const {s, p} = world({bots:true});
    const red = s.bots.find(b => b.team === 'red');
    s.bots = [red];
    const A = s.zones[0];
    Object.assign(p, {x:A.x+1, z:A.z});
    Object.assign(red, {x:A.x-1, z:A.z, stun:1e9});  // a stunned robot neither moves nor fires
    run(s, 3);
    assert.equal(A.contested, true);
    assert.equal(A.progress, 0);
    assert.equal(A.owner, '');
    assert(s.events.some(e => e.type === 'contest' && e.kind === 'A'));
    // The robot leaves: the player captures.
    red.down = true; red.downT = -1e9;
    run(s, 6);
    assert.equal(A.contested, false);
    assert.equal(A.owner, 'blue');
});

test('score ticks once per held station every two seconds', () => {
    const {s} = world();
    for (const i of [0, 2]) Object.assign(s.zones[i], {owner:'blue', progress:1});
    Object.assign(s.zones[1], {owner:'red', progress:-1});
    run(s, 10.1);  // five two-second ticks (a little slack for float accumulation)
    assert.equal(sim.match.tick, 2);
    assert.deepEqual(s.score, {blue:10, red:5});
});

test('the match ends at the score limit with a winner and a win event', () => {
    const {s, p} = world();
    Object.assign(s.zones[0], {owner:'blue', progress:1});
    s.score.blue = sim.match.limit-1;
    run(s, 2.2);
    assert.equal(s.phase, 'over');
    assert.equal(s.winner, 'blue');
    assert.equal(s.score.blue, sim.match.limit);
    assert(s.events.some(e => e.type === 'win' && e.kind === 'blue'));
    assert(s.events.some(e => e.type === 'final'));
    // Nothing moves after the end.
    const t = s.time, x = p.x;
    sim.command(s, p.id, {type:'input', forward:1, right:0, yaw:0, pitch:0});
    run(s, 1);
    assert.equal(p.x, x);
    assert(s.time > t);
});

test('the match ends at its length: higher score wins, equal scores draw', () => {
    for (const [blue, red, winner] of [[3, 5, 'red'], [9, 2, 'blue'], [4, 4, 'draw']]) {
        const {s} = world();
        assert.equal(s.length, sim.match.length);
        s.clock = s.length-.5;
        Object.assign(s.score, {blue, red});
        run(s, 1);
        assert.equal(s.phase, 'over');
        assert.equal(s.winner, winner);
        assert(s.events.some(e => e.type === 'win' && e.kind === winner));
    }
});

test('team balance: robot allies fill blue to four; rivals grow with the humans (a whole class fits)', () => {
    const s = sim.create();
    const sides = () => ['blue', 'red'].map(t => s.bots.filter(b => b.team === t).length);
    // max(0, 4-humans) blue allies; one more rival per extra human up to three
    // humans (4, 5, 6 as before), then +0.8 per human, at most 14.
    const want = humans => [Math.min(sim.roster.blue.length, Math.max(0, 4-humans)), sim.rivals(humans)];
    assert.deepEqual([1, 2, 3].map(sim.rivals), [4, 5, 6], 'small groups keep the original sizes');
    assert.equal(sim.rivals(12), 14);
    assert.deepEqual(sides(), want(0));
    for (let humans = 1; humans <= 16; humans++) {
        assert(sim.add(s, 'h'+humans, 'H'+humans, 0));
        assert.deepEqual(sides(), want(humans), humans+' humans');
        assert.equal(new Set(s.bots.map(b => b.id)).size, s.bots.length);
    }
    assert.equal(sim.add(s, 'h17', 'Extra', 0), false, 'sixteen players at most');
    assert.equal(sim.add(s, '__proto__', 'Unsafe', 0), false);
    assert.equal(sim.add(s, 'h1', 'Duplicate', 0), false);
    for (let humans = 15; humans >= 0; humans--) {
        sim.remove(s, 'h'+(humans+1));
        assert.deepEqual(sides(), want(humans), humans+' humans left');
    }
});

test('the same seed and inputs replay identically', () => {
    const play = () => {
        const {s, p, send} = world({bots:true, seed:4242});
        for (let i = 0; i < 20; i++) send({type:'reward', kind:'study'});
        run(s, 30, i => send({type:'input', forward:i % 80 < 40 ? 1 : 0, right:i % 60 < 30 ? 1 : -1,
            yaw:Math.PI/2+Math.sin(i/30)*.5, pitch:0, fire:i % 7 === 0, sprint:true}));
        return JSON.stringify({p:[p.x, p.z, p.mag, p.reserve, p.hp], bots:s.bots.map(b => [b.x, b.z, b.hp]), score:s.score, seq:s.seq});
    };
    assert.equal(play(), play());
});
