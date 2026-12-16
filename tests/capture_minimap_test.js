'use strict';
// Capture Point minimap: rivals appear only for SEEN seconds after they fire
// (simulation clock) or while the scan streak runs; draw() is safe with a
// fake 2D canvas, with and without an offscreen base layer.
const assert = require('node:assert/strict');
const {test} = require('node:test');
global.CaptureMap = require('../games/capture-point/map');
const sim = require('../games/capture-point/simulation');
const mini = require('../games/capture-point/minimap');

const bots = [{id:'r1', team:'red', x:0, z:0}, {id:'r2', team:'red', x:5, z:5}, {id:'r3', team:'red', x:1, z:1, down:true},
    {id:'b1', team:'blue', x:2, z:2}];
const view = (time, shots = []) => ({time, shots, bots});
const ids = list => list.map(b => b.id).sort();

test('a rival shows only for SEEN seconds after it fires', () => {
    assert(mini.SEEN > 1 && mini.SEEN < 5);
    const mem = mini.memory();
    mini.track(mem, view(10));
    assert.deepEqual(ids(mini.visible(mem, view(10), false)), [], 'nothing fired yet');
    mini.track(mem, view(10, [{id:1, owner:'r1', hostile:true}, {id:2, owner:'b1'}]));
    assert.deepEqual(ids(mini.visible(mem, view(10), false)), ['r1']);
    // Still listed in later snapshots: the same bolt id does not refresh the time.
    const later = 10+mini.SEEN-.05;
    mini.track(mem, view(later, [{id:1, owner:'r1', hostile:true}]));
    assert.deepEqual(ids(mini.visible(mem, view(later), false)), ['r1']);
    const gone = 10+mini.SEEN+.05;
    mini.track(mem, view(gone, [{id:1, owner:'r1', hostile:true}]));
    assert.deepEqual(ids(mini.visible(mem, view(gone), false)), []);
    // A new bolt spots it again.
    mini.track(mem, view(gone+1, [{id:3, owner:'r1', hostile:true}]));
    assert.deepEqual(ids(mini.visible(mem, view(gone+1), false)), ['r1']);
    // A new match (clock went back) forgets everything.
    mini.track(mem, view(0));
    assert.deepEqual(ids(mini.visible(mem, view(0), false)), []);
    assert.equal(mem.last, 0);
});

test('the scan streak shows every standing rival; allies and downed robots never as rivals', () => {
    const mem = mini.memory();
    assert.deepEqual(ids(mini.visible(mem, view(3), true)), ['r1', 'r2']);
    mini.track(mem, view(3, [{id:9, owner:'r3', hostile:true}]));
    assert.deepEqual(ids(mini.visible(mem, view(3), false)), [], 'down robots are hidden');
    assert.deepEqual(ids(mini.visible(null, view(3), false)), []);
    mini.track(null, view(3));    // tolerated
    mini.track(mem, null);
});

test('tracking follows a real simulation: only hostile bolts reveal robots', () => {
    const s = sim.create({seed:3}), p = sim.add(s, 'a', 'Wave', 0);
    Object.assign(p, {x:0, z:-22});   // station B, in the open
    const mem = mini.memory();
    let revealed = 0;
    for (let i = 0; i < 1200 && !revealed; i++) {
        sim.step(s, .05);
        mini.track(mem, s);
        revealed = mini.visible(mem, s, false).length;
    }
    assert(revealed > 0, 'a firing rival appeared');
    for (const b of mini.visible(mem, s, false)) {
        assert.equal(b.team, 'red');
        assert(s.time-mem.spotted.get(b.id) <= mini.SEEN);
    }
});

function fakeContext() {
    const calls = [];
    return new Proxy({calls}, {
        get(target, key) {
            if (key in target) return target[key];
            return (...args) => { calls.push(key); return undefined; };
        },
        set(target, key, value) { target[key] = value; return true; }
    });
}

test('draw() renders with a fake 2D context and never changes the state', () => {
    const s = sim.create({seed:3});
    sim.add(s, 'a', 'Wave', 0);
    sim.add(s, 'b', 'Mate', 1);
    s.zones[0].owner = 'blue';
    s.zones[1].owner = 'red';
    s.zones[2].contested = true;
    s.players.a.scan = 5;
    const before = JSON.stringify(s);
    const ctx = fakeContext();
    const canvas = {clientWidth:160, width:0, height:0, getContext:kind => kind === '2d' ? ctx : null};
    const colors = {hi:'#f0e0c0', glass:'rgba(20,24,28,.84)', ink:'#0c0e10'};
    const mem = mini.memory();
    // No document: the static layer is skipped, the rest still draws.
    assert.equal(mini.draw(canvas, s, 'a', .7, colors, mem), true);
    assert.equal(canvas.width, 160);
    assert(ctx.calls.includes('arc') && ctx.calls.includes('fillText') && ctx.calls.includes('clip'));
    // With a document the static base layer is built once and reused.
    let built = 0;
    global.document = {createElement:() => { built++; return {width:0, height:0, getContext:() => fakeContext()}; }};
    global.devicePixelRatio = 2;
    try {
        assert.equal(mini.draw(canvas, s, 'a', 0, colors, mem), true);
        assert.equal(mini.draw(canvas, s, 'a', 3, colors, mem), true);
        assert.equal(built, 1);
        assert.equal(canvas.width, 320, 'device pixel ratio applied');
        assert(ctx.calls.includes('drawImage'));
    } finally {
        delete global.document;
        delete global.devicePixelRatio;
    }
    assert.equal(JSON.stringify(s), before, 'presentation only');
    // Nothing to draw: missing canvas, player or size.
    assert.equal(mini.draw(null, s, 'a', 0, colors, mem), false);
    assert.equal(mini.draw(canvas, s, 'nobody', 0, colors, mem), false);
    assert.equal(mini.draw({...canvas, clientWidth:0}, s, 'a', 0, colors, mem), false);
});
