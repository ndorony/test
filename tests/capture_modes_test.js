'use strict';
// Capture Point match types in the shared simulation (SOLO and TEAM run the
// same rules): Domination, Hardpoint, Data Run and Defense. Rules, win
// conditions, robots that play each objective, the study loop unchanged, team
// pings, and client movement prediction. Run with --fair for the long headless
// fairness sweep (several seeds, two team compositions, every mode).
const assert = require('node:assert/strict');
const {test} = require('node:test');
const sim = require('../games/capture-point/simulation');
const M = sim.map;

function run(s, seconds, each) {
    let last = 0;
    const seen = {};
    for (let t = 0; t < seconds && s.phase === 'live'; t += 1/36) {
        if (each) each(s);
        sim.step(s, 1/36);
        for (const e of s.events) if (e.seq > last) { last = e.seq; seen[e.type] = (seen[e.type] || 0)+1; }
    }
    return seen;
}

test('every mode exists, Domination is the default and the study loop is unchanged in each', () => {
    assert.deepEqual(sim.modeList, ['domination', 'hardpoint', 'datarun', 'defense']);
    assert.equal(sim.create().mode, 'domination');
    assert.equal(sim.create({mode:'nonsense'}).mode, 'domination');
    for (const mode of sim.modeList) {
        const s = sim.create({seed:5, mode});
        const p = sim.add(s, 'p', 'P', 0);
        assert.deepEqual([p.mag, p.reserve], [0, 0], mode+': empty start');
        assert(M.inBunker(p));
        assert.equal(sim.available(s, 'p'), 'study', mode+': study in the bunker, only by request');
        assert(sim.command(s, 'p', {type:'reward', kind:'study'}));
        assert.deepEqual([p.mag, p.studyRounds, p.answers], [5, 5, 1], mode+': five rounds per correct answer');
        run(s, 2, () => sim.command(s, 'p', {type:'input', forward:0, right:0, yaw:0, pitch:0}));
        assert.equal(p.mag, 5, mode+': no free rounds');
        assert.equal(s.limit, sim.modes[mode].limit);
    }
});

test('hardpoint: one live station, it moves on schedule after a warning, and pays only while held in person', () => {
    const s = sim.create({seed:9, mode:'hardpoint'});
    s.bots.length = 0;     // rules only
    const first = s.active, next = s.next;
    assert(first >= 0 && next >= 0 && first !== next);
    // Dormant stations never belong to anyone.
    const z = s.zones[first];
    const p = sim.add(s, 'p', 'P', 0);
    s.bots.length = 0;
    Object.assign(p, {x:z.x, z:z.z, y:0});
    const hold = () => sim.command(s, 'p', {type:'input', forward:0, right:0, yaw:0, pitch:0});
    const seen = run(s, 8, hold);
    assert.equal(z.owner, 'blue', 'captured the live station by standing on it');
    assert(s.zones.every((o, i) => i === first || o.owner === ''), 'dormant stations stay neutral');
    const before = s.score.blue;
    run(s, 5, hold);
    assert(s.score.blue >= before+4, 'about a point per second while holding');
    assert(p.pointTime >= 4);
    // Step off: ownership stays, but no points while nobody stands on it.
    Object.assign(p, {x:M.spawns.player.x, z:M.spawns.player.z});
    const off = s.score.blue;
    run(s, 4, hold);
    assert.equal(s.score.blue, off, 'no points without a holder on the point');
    // Warning, then the move.
    run(s, s.moveAt-sim.modes.hardpoint.warn-s.clock+.2, hold);
    assert(s.warned, 'warning before the move');
    const warn = run(s, sim.modes.hardpoint.warn+.2, hold);
    assert(warn.hpmove >= 1 && s.active === next, 'moved to the announced station');
    assert.equal(s.zones[first].owner, '', 'the old station resets');
    assert(!seen.hpmove);
});

test('hardpoint: robots go to the live station', () => {
    const s = sim.create({seed:21, mode:'hardpoint'});
    run(s, 50);
    const z = s.zones[s.active];
    const near = s.bots.filter(b => !b.down && Math.hypot(b.x-z.x, b.z-z.z) < 22).length;
    assert(near >= 3, 'robots converge on the live point: '+near);
});

test('data run: shut-down robots drop cores; carry, bank for points; being shut down drops what you carry', () => {
    const s = sim.create({seed:3, mode:'datarun'});
    const p = sim.add(s, 'p', 'P', 0);
    const rival = s.bots.find(b => b.team === 'red');
    s.bots = [rival];
    Object.assign(rival, {x:6, z:22, y:0, hp:1});
    // A robot shut down at a spot leaves one holographic core there.
    p.mag = 15;
    Object.assign(p, {x:6, z:14, y:0, yaw:0});
    let n = 0;
    while (!rival.down && n++ < 40) {
        const yaw = Math.atan2(rival.x-p.x, p.z-rival.z);
        sim.command(s, 'p', {type:'input', forward:0, right:0, yaw, pitch:0, fire:true, aimYaw:yaw, aimPitch:0});
        sim.step(s, 1/36);
    }
    assert(rival.down, 'rival shut down');
    assert.equal(s.cores.length, 1);
    const core = s.cores[0];
    assert(Math.hypot(core.x-rival.x, core.z-rival.z) < .5 && core.n === 1);
    // Walk over it: picked up, carried, not yet scored.
    s.bots = [];
    Object.assign(p, {x:core.x, z:core.z});
    run(s, .2, () => sim.command(s, 'p', {type:'input', forward:0, right:0, yaw:0, pitch:0}));
    assert.deepEqual([p.cores, s.cores.length, s.score.blue], [1, 0, 0]);
    // Shut down while carrying: one core for the shutdown plus the carried one.
    p.hp = 1;
    p.armor = 0;
    s.bots = [];
    s.shots.push({id:999, owner:'x', team:'red', x:p.x, y:1.2, z:p.z-1, vx:0, vy:0, vz:20, n:20, life:1, hostile:true});
    run(s, .3);
    assert(p.recovery > 0 && p.cores === 0, 'pilot down, nothing carried');
    assert.equal(s.cores.reduce((a, c) => a+c.n, 0), 2, 'dropped the carried core and its own');
    // Pick both up again after redeploying, then bank at the bunker door.
    run(s, sim.match.respawn+.3);
    const pile = s.cores[0];
    Object.assign(p, {x:pile.x, z:pile.z, y:0, shield:0});
    run(s, .2, () => sim.command(s, 'p', {type:'input', forward:0, right:0, yaw:0, pitch:0}));
    assert.equal(p.cores, 2);
    const door = sim.bankSpots(s, 'blue').find(k => k.door);
    Object.assign(p, {x:door.x, z:door.z});
    const ev = run(s, .2, () => sim.command(s, 'p', {type:'input', forward:0, right:0, yaw:0, pitch:0}));
    assert.deepEqual([s.score.blue, p.cores, p.banked], [2, 0, 2], 'banked two cores');
    assert(ev.bank === 1);
    // Cores fade if nobody collects them.
    s.cores.push({id:1e6, x:0, y:0, z:-30, n:1, t:s.time});
    run(s, sim.modes.datarun.life+.5);
    assert(!s.cores.some(c => c.id === 1e6), 'uncollected cores fade');
});

test('data run: robots collect cores and carry them home', () => {
    const s = sim.create({seed:44, mode:'datarun'});
    // Scatter cores in the open in front of the rivals.
    for (let i = 0; i < 6; i++) s.cores.push({id:5000+i, x:-12+i*5, y:0, z:-40, n:1, t:1e9});
    const seen = run(s, 60);
    assert(seen.core >= 2, 'robots picked up cores: '+JSON.stringify(seen));
    assert((seen.bank || 0) >= 1 || s.bots.some(b => b.cores > 0), 'carriers head to a bank');
});

test('defense: blue starts holding every station; waves grow, do not redeploy, and the break comes between them', () => {
    const s = sim.create({seed:12, mode:'defense'});
    assert(s.zones.every(z => z.owner === 'blue'), 'blue holds every station (forward shelters)');
    assert.equal(s.bots.filter(b => b.team === 'red').length, 0, 'quiet before the first wave');
    const seen = run(s, sim.modes.defense.first+.5);
    assert(seen.waveSoon === 1 && seen.wave === 1 && s.waveOn && s.wave === 1);
    const size1 = s.bots.filter(b => b.team === 'red').length;
    assert.equal(size1, sim.rivals(0)-2+1);
    // Clear the wave by hand: shut every rival down.
    for (const b of s.bots) if (b.team === 'red') { b.hp = 0; b.down = true; b.downT = 0; }
    const after = run(s, sim.match.botRespawn+.3);
    assert(after.waveClear === 1 && !s.waveOn, 'wave cleared, nobody redeployed');
    assert.equal(s.score.blue, Math.round(s.limit/s.waves), 'progress bar per wave');
    assert(!after.spawn, 'defense waves never redeploy');
    run(s, sim.modes.defense.gap+.5);
    assert(s.wave === 2 && s.bots.filter(b => b.team === 'red').length === size1+1, 'the next wave is bigger');
});

test('defense: the base falls when the Iron Unit holds stations long enough; blue wins by surviving the last wave', () => {
    const lose = sim.create({seed:2, mode:'defense'});
    for (const z of lose.zones) { z.owner = 'red'; z.progress = -1; }
    lose.bots = [];
    lose.waveAt = 1e9;
    run(lose, 80);
    assert.equal(lose.phase, 'over');
    assert.equal(lose.winner, 'red');
    const win = sim.create({seed:2, mode:'defense'});
    win.wave = win.waves-1;
    win.waveAt = 0;
    run(win, .5);
    for (const b of win.bots) if (b.team === 'red') { b.hp = 0; b.down = true; }
    run(win, sim.match.botRespawn+.5);
    assert.equal(win.phase, 'over');
    assert.equal(win.winner, 'blue');
});

test('every mode ends with a winner by score or time; robots never enter a held blue shelter', () => {
    for (const mode of sim.modeList) {
        const s = sim.create({seed:77, mode});
        s.length = 60;
        let bad = '';
        run(s, 70, () => {
            for (const b of s.bots) {
                if (M.inBunker(b)) bad = mode+': robot in the bunker';
                if (b.team === 'blue') M.zones.forEach(z => { if (M.inside(b.x, b.z, z.shelter)) bad = mode+': blue robot in a hut'; });
            }
        });
        assert.equal(bad, '');
        assert.equal(s.phase, 'over', mode+' ends');
        assert(['blue', 'red', 'draw'].includes(s.winner));
    }
});

test('team ping: a world marker where the pilot looks, one per pilot, that fades', () => {
    const s = sim.create({seed:1});
    const p = sim.add(s, 'p', 'P', 0);
    Object.assign(p, {x:0, z:10, y:0, yaw:0, pitch:-.2});
    assert(sim.command(s, 'p', {type:'ping'}));
    assert.equal(s.marks.length, 1);
    const m = s.marks[0];
    assert(m.z < p.z-2 && m.owner === 'p' && m.name === 'P', 'ahead of the pilot');
    assert.equal(sim.command(s, 'p', {type:'ping'}), false, 'rate limited in the simulation');
    run(s, 2.1);
    assert(sim.command(s, 'p', {type:'ping'}));
    assert.equal(s.marks.length, 1, 'one marker per pilot');
    run(s, 8.5);
    assert.equal(s.marks.length, 0, 'markers fade');
});

test('predict(): the networked pilot moves with the same movement code, without firing or touching robots', () => {
    const s = sim.create({seed:1});
    const p = sim.add(s, 'p', 'P', 0);
    p.mag = 15;
    Object.assign(p, {x:6, z:24});
    const ghost = JSON.parse(JSON.stringify(p));
    const bots = JSON.stringify(s.bots), events = s.events.length;
    for (let i = 0; i < 30; i++) sim.predict(s, ghost, {type:'input', forward:1, right:0, yaw:Math.PI, pitch:0, fire:true}, 1/30);
    assert(ghost.z > 27, 'moved forward (yaw pi faces +z): '+ghost.z);
    assert.equal(ghost.shots, 0, 'never fires');
    assert.equal(ghost.mag, 15);
    assert.equal(JSON.stringify(s.bots), bots, 'robots untouched');
    assert.equal(s.events.length, events, 'no events in the real state');
    // The real simulation moving the same way ends up in the same place.
    for (let i = 0; i < 30; i++) {
        sim.command(s, 'p', {type:'input', forward:1, right:0, yaw:Math.PI, pitch:0});
        p.reload = 0;
        sim.step(s, 1/30);
    }
    assert(Math.hypot(p.x-ghost.x, p.z-ghost.z) < .6, 'prediction tracks the server: '+p.z.toFixed(2)+' vs '+ghost.z.toFixed(2));
});

if (process.argv.includes('--fair')) test('fairness sweep: no mode where one side always wins', () => {
    for (const mode of sim.modeList) {
        const wins = {blue:0, red:0, draw:0}, rows = [];
        for (const [seed, humans] of [[3, 0], [101, 0], [2024, 0], [17, 1], [555, 1], [9001, 1]]) {
            const s = sim.create({seed, mode});
            for (let i = 0; i < humans; i++) sim.add(s, 'h'+i, 'H', 0);   // idle in the bunker: the worst case for blue
            run(s, s.length+5);
            wins[s.winner]++;
            rows.push(seed+'/'+humans+':'+s.winner+' '+s.score.blue+'-'+s.score.red);
        }
        console.log('# '+mode+' '+JSON.stringify(wins)+' '+rows.join(' '));
        assert(wins.blue > 0 && wins.red+wins.draw > 0, mode+' is not one-sided: '+JSON.stringify(wins));
    }
});
