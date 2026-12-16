'use strict';
// Harbor Lab 7 geometry and navigation: the bunker is a real shelter (walls
// stop bodies and sight, the side door is walkable), every objective is
// reachable from the bunker, and there is no position a player can fire from
// that the rival robots cannot reach.
const assert = require('node:assert/strict');
const {test} = require('node:test');
const M = require('../games/capture-point/map');
const sim = require('../games/capture-point/simulation');

function walker(x, z) {
    const s = sim.create(), p = sim.add(s, 'a', 'Wave', 0);
    s.bots.length = 0;
    Object.assign(p, {x, z});
    const walk = (yaw, seconds, extra) => {
        for (let i = 0; i < Math.round(seconds*20); i++) {
            sim.command(s, p.id, {type:'input', forward:1, right:0, yaw, pitch:0, sprint:true, ...extra});
            sim.step(s, .05);
        }
    };
    return {s, p, walk};
}

// Nav nodes a blue player can reach on foot from the bunker (no red-only links).
function blueReach() {
    const g = M.graph(), start = M.nearest(M.bunker.x, 0, M.bunker.z);
    const seen = new Uint8Array(g.nodes.length), stack = [start.i];
    seen[start.i] = 1;
    while (stack.length) {
        const n = g.nodes[stack.pop()];
        for (const l of n.links) {
            const m = g.nodes[l.to];
            if (l.red || m.red || !g.reach[m.i] || seen[m.i]) continue;
            seen[m.i] = 1;
            stack.push(m.i);
        }
    }
    return seen;
}

test('the bunker footprint, roof and exit', () => {
    const k = M.bunker;
    assert.deepEqual({x:k.x, z:k.z, width:k.width, depth:k.depth}, {x:0, z:30, width:8.3, depth:5.7});
    assert(M.inBunker({x:0, z:30}) && M.inBunker({x:4, z:30}));
    assert(!M.inBunker(k.exit), 'the exit point is just outside the shelter');
    assert(M.indoor(0, 30, 0), 'roofed');
    assert.equal(M.floor(k.exit.x, k.exit.z, 0), 0);
    assert.equal(M.solid(k.exit.x, k.exit.z, .4, 0, 'blue'), false, 'exit point is open ground');
});

test('bunker walls stop a sprinting, jumping body on three sides', () => {
    // North (yaw 0 walks to -z), west (-pi/2) and south (pi) are solid walls.
    for (const [yaw, check] of [[0, p => p.z > 27.85], [-Math.PI/2, p => p.x > -3.15], [Math.PI, p => p.z < 32.15]]) {
        const {p, walk} = walker(0, 30);
        for (let i = 0; i < 10; i++) walk(yaw, .2, {jump:i % 2 === 0});
        assert(check(p), 'stayed inside, yaw '+yaw+': '+p.x.toFixed(2)+','+p.z.toFixed(2));
        assert(M.inBunker(p));
    }
});

test('the east doorway is walkable: a player walks out into the open', () => {
    const {s, p, walk} = walker(0, 30);
    walk(Math.PI/2, 1.5);
    assert(p.x > M.bunker.exit.x, 'left through the door: '+p.x);
    assert(!M.inBunker(p) && !sim.sheltered(s, p));
    // And back in again.
    walk(-Math.PI/2, 1.2);
    assert(M.inBunker(p));
});

test('bunker walls block line of sight; the doorway does not', () => {
    assert.equal(M.clear(0, 1.5, 30, 0, 1.5, 18), false, 'north wall');
    assert.equal(M.clear(0, 1.5, 30, -10, 1.5, 30), false, 'west wall');
    assert.equal(M.clear(0, 1.5, 30, 0, 1.5, 38), false, 'south wall');
    assert.equal(M.clear(0, 1.5, 30, 0, 5, 30), false, 'roof');
    assert.equal(M.clear(0, 1.5, 30, 10, 1.5, 30), true, 'through the east door');
    assert(M.ray(0, 1.5, 30, 0, 1.5, 18).t < .3);
});

test('every station and every hut interior is reachable on foot from the bunker', () => {
    const seen = blueReach();
    for (const zone of M.zones) {
        const centre = M.nearest(zone.x, 0, zone.z);
        assert(centre && seen[centre.i], 'zone '+zone.id+' centre');
        assert(Math.hypot(centre.x-zone.x, centre.z-zone.z) < 1.2);
        assert(M.path(M.bunker.x, 0, M.bunker.z, zone.x, 0, zone.z, 'blue'), 'blue path to '+zone.id);
        const hut = M.nearest(zone.spawn.x, 0, zone.spawn.z, n => n.hut === M.zones.indexOf(zone));
        assert(hut && seen[hut.i], 'hut '+zone.id+' interior');
        assert(M.inside(hut.x, hut.z, zone.shelter));
        assert(M.path(M.bunker.x, 0, M.bunker.z, zone.spawn.x, 0, zone.spawn.z, 'blue'), 'blue path into hut '+zone.id);
        // The hut is a real room: one door, walls elsewhere.
        assert(M.indoor(zone.spawn.x, zone.spawn.z, 0));
    }
});

test('no safe sniping spots: every open position a player can reach, robots can reach too', () => {
    const g = M.graph(), seen = blueReach(), B = M.bounds, red = M.spawns.red[0];
    // Surfaces under a point: the ground plus every box top and ramp surface.
    const levels = (x, z) => {
        const out = new Set([0]);
        for (const b of M.blocks) if (b.kind !== 'bound' && Math.abs(x-b.x) <= b.w/2 && Math.abs(z-b.z) <= b.d/2) out.add(b.h);
        for (const r of M.ramps) if (M.inside(x, z, r)) out.add(+M.slope(r, x, z).toFixed(3));
        return [...out];
    };
    // Rivals never enter the bunker; huts are open to them unless blue holds them
    // (and a hut blue holds is a shelter, where the player cannot fire).
    const allow = n => !n.bunker;
    let sampled = 0;
    const unreachable = [];
    // A 1.5 m grid offset by half a cell from the nav grid, so samples fall
    // between nav nodes: narrow spots the coarse grid might skip are tested too.
    for (let x = B.x0+1.75; x < B.x1-1; x += 1.5) for (let z = B.z0+1.75; z < B.z1-1; z += 1.5) {
        for (const y of levels(x, z)) {
            if (Math.abs(M.floor(x, z, y)-y) > .02 || M.solid(x, z, .4, y, 'blue')) continue;
            if (M.inBunker({x, z}) || M.inHangar({x, z})) continue;
            // Reachable by a player: a blue-reachable node nearby can walk here.
            let from = null;
            for (const [dx, dz] of [[0, 0], [-.75, -.75], [.75, -.75], [-.75, .75], [.75, .75]]) {
                const n = M.nearest(x+dx, y, z+dz, n => seen[n.i]);
                if (n && Math.hypot(n.x-x, n.z-z) < 2.2 && M.walk(n.x, n.y, n.z, x, y, z, 'blue', .4) >= 0) { from = n; break; }
            }
            if (!from) continue;
            sampled++;
            // A robot can plan a route here, and stand within 3 m on the same level.
            const route = M.path(red.x, 0, red.z, x, y, z, 'red', allow);
            const close = M.nearest(x, y, z, n => Math.abs(n.y-y) < .6 && allow(n));
            const ok = route && close && Math.hypot(close.x-x, close.z-z) < 3 &&
                M.path(red.x, 0, red.z, close.x, close.y, close.z, 'red', allow);
            if (!ok) unreachable.push([x, y, z].map(v => +v.toFixed(2)).join(','));
        }
    }
    assert(sampled > 2500, 'sampled '+sampled+' player positions');
    assert.deepEqual(unreachable, [], 'positions robots cannot reach');
    assert(g.nodes.length > 3000);
});

test('the rival hangar door lets robots through but not blue players or rounds', () => {
    const door = M.blocks.find(b => b.kind === 'forcefield');
    assert.equal(door.pass, 'red');
    assert.equal(M.solid(door.x, door.z, .4, 0, 'red'), false);
    assert.equal(M.solid(door.x, door.z, .4, 0, 'blue'), true);
    assert.equal(M.clear(0, 1.5, -68, 0, 1.5, -76), false);
});
