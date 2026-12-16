'use strict';
const assert = require('node:assert/strict');
const base = require('../games/capture-point/simulation');
assert.equal(base.forMap('unknown'), base);
assert.equal(base.map.id, 'harbor');
for (const {id} of base.map.maps) {
    const sim = base.forMap(id), m = sim.map;
    assert.equal(m.id, id);
    assert.equal(sim.create().mapId, id);
    assert.equal(m.zones.length, 3);
    for (const z of m.zones) {
        const name = id+' '+z.id;
        const goal = {x:z.x+1.6, y:z.y, z:z.z};
        assert.equal(m.floor(goal.x,goal.z,goal.y),z.y,name);
        assert(!m.solid(goal.x,goal.z,.45,goal.y,'blue'),name);
        for (const side of ['blue','red']) {
            const p = m.spawns[side][0];
            const route = m.path(p.x,0,p.z,goal.x,goal.y,goal.z,side,
                n => !n.bunker && n.hut < 0 && (side === 'red' || !n.hangar));
            assert(route && sim.onStation(route.at(-1),z),name+' unreachable from '+side);
        }
        const s = sim.create({seed:42});
        sim.add(s,'pilot','QA',0);
        s.bots = [];
        const p = s.players.pilot;
        Object.assign(p,goal);
        for (let i=0; i<190; i++) sim.step(s,1/36);
        const captured = s.zones.find(k=>k.id === z.id);
        assert.equal(captured.owner,'blue',name);
        assert.equal(p.caps,1,name);
        Object.assign(p,z.spawn,{y:0});
        assert(sim.sheltered(s,p),name);
        assert(!m.solid(p.x,p.z,.45,0,'blue'),name);
    }
    console.log('PASS',id,'paths, capture and forward shelters');
}
const rail = base.forMap('rail');
const s = rail.create();
rail.add(s,'u','QA',0);
s.bots = [];
Object.assign(s.players.u,{x:1.6,y:0,z:-23});
rail.step(s,.05);
assert.equal(s.zones[1].blue,0);
assert.equal(s.zones[1].progress,0);
assert(rail.map.direct({x:-13,y:0,z:-23},{x:13,y:0,z:-23},'blue'));
assert.equal(base.create().zones[1].y,0);
assert.equal(rail.create().zones[1].y,5.8);
console.log('PASS overlapping floors and isolated simulations');
