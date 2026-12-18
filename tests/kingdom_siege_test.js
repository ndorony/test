// Kingdom Siege: world rules, targeting and asset registration.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const KingdomWorld = require('../games/kingdom-world.js');
const KingdomView = require('../games/kingdom-view.js');

// Local test supplies do not award learning progress or change the next match.
{
    const test=KingdomWorld.create('domination','easy',true);
    assert.deepStrictEqual(test.stock,[99,99,99,99,99]);
    assert.strictEqual(test.p.mag,99);
    assert.strictEqual(test.magic,99);
    assert.strictEqual(test.renown,0);
    test.select(2);
    assert.ok(!test.select(3));
    assert.strictEqual(test.stock[3],99);
    assert.strictEqual(test.p.shield,12);
}

for(const mode of ['domination','defense']){
    const game=KingdomWorld.create(mode,'easy',true);
    const [z,other]=game.s.zones;
    const enemy=game.s.bots[0];
    game.s.bots=[];
    Object.assign(z,{owner:'',progress:0});
    Object.assign(other,{owner:'',progress:0});
    Object.assign(game.p,{x:z.x+2,z:z.z});
    const advance=n=>{for(let i=0;i<n;i++)game.step(.05,{yaw:0,pitch:0,fire:false});};
    assert.ok(game.select(3) && !game.select(3));
    assert.strictEqual(game.stock[3],98);
    assert.ok(game.sim.onStation(z.standard,z));
    assert.strictEqual(z.standard.until,22);
    advance(10);
    assert.strictEqual(z.blue,2);
    assert.ok(Math.abs(z.progress-.13)<.001);
    Object.assign(game.p,{x:other.x+2,z:other.z});
    advance(10);
    assert.strictEqual(z.blue,1);
    assert.ok(Math.abs(other.progress-.1)<.001);
    assert.ok(game.select(3));
    Object.assign(enemy,{x:z.x+2,z:z.z,y:0,team:'red',stun:1});
    game.s.bots=[enemy];
    advance(8);
    assert.strictEqual(z.standard.hp,3);
    assert.ok(z.contested);
    enemy.stun=0;
    advance(1);
    assert.strictEqual(z.standard.hp,2);
    advance(43);
    assert.strictEqual(z.standard.hp,0);
    assert.strictEqual(other.standard.hp,3);
    assert.strictEqual(z.blue,0);
    assert.strictEqual(game.lostFlag.id,z.id);
    game.s.time=other.standard.until;
    advance(1);
    assert.strictEqual(other.blue,1);
}

// A battle runs, the hero moves and the stations exist.
function earn(world,n) {
    for(let i=0;i<n;i++) world.reward();
}
const w = KingdomWorld.create('domination', 'easy');
assert.strictEqual(w.s.zones.length, 3);
assert.strictEqual(w.s.limit, 100);
const z0 = w.p.z;
for (let i = 0; i < 60; i++) w.step(1/30, {forward:1, right:0, yaw:0, pitch:0, aimYaw:0, aimPitch:0});
assert.ok(w.p.z < z0, 'forward moves north');

// A full stick may already be sprinting before the player opens the sights.
const walk=KingdomWorld.create('domination','easy',true);
const advance=(ads,fire)=>walk.step(.03,{forward:1,right:0,sprint:true,yaw:0,pitch:0,ads,fire});
advance(false,false);
for(let i=0;i<17;i++) advance(true,false);
assert.equal(walk.draw,1);
assert.equal(walk.p.shots,0);
advance(false,false);
assert.equal(walk.draw,0);
assert.equal(walk.p.mag,99);
for(let i=0;i<18;i++) advance(true,true);
const drawnZ=walk.p.z;
assert.equal(walk.p.shots,0);
advance(true,false);
assert.ok(walk.flight && walk.p.z<drawnZ);
assert.equal(walk.p.mag,98);
for(let i=0;i<30;i++) advance(true,false);
assert.equal(walk.p.shots,1);

// Neither weapon works without study. A tap completes a draw, holding waits.
const tick=fire=>w.step(.05,{yaw:0,pitch:0,fire});
function run(n,fire=false) { for(let i=0;i<n;i++) tick(fire); }
for(const slot of [1,0]) {
    w.select(slot);
    run(12,true); run(12);
    assert.strictEqual(w.p.shots,0);
}
assert.ok(!w.select(2) && !w.select(3));
w.reward();
assert.deepStrictEqual(w.stock,[1,0,0,0,0]);
tick(true);
assert.ok(w.draw>0 && w.draw<1);
run(12,true);
assert.strictEqual(w.draw,1);
assert.strictEqual(w.p.shots,0);
tick(false);
assert.strictEqual(w.p.shots,1);
assert.strictEqual(w.p.mag,0);
assert.strictEqual(w.flight.kit,0);
assert.ok(w.flight.ez<w.p.z);
run(15);
earn(w,6);
assert.deepStrictEqual(w.stock,[6,0,0,0,0]);
assert.strictEqual(w.magic,0);
w.reward();
assert.strictEqual(w.stock[1],1);
w.select(1);
tick(true); run(25);
assert.strictEqual(w.flight.kit,1);
assert.deepStrictEqual(w.stock,[7,0,0,0,0]);
tick(true); run(12);
assert.strictEqual(w.p.shots,2);
w.select(0);
assert.strictEqual(w.p.mag,7);
tick(true); w.select(1); w.select(0); run(12);
assert.strictEqual(w.p.shots,2,'switch cancels draw');
earn(w,3);
assert.ok(!w.select(2));
w.reward();
assert.ok(w.select(2) && !w.select(2));
assert.ok(w.p.shield>=12);
earn(w,3);
Object.assign(w.p,{x:w.s.zones[0].x+2,z:w.s.zones[0].z});
assert.ok(w.select(3) && !w.select(3));
assert.ok(w.s.zones[0].standard.until>w.s.time);
assert.deepStrictEqual(w.stock,[14,0,0,0,0]);

w.reward();
assert.strictEqual(w.stock[4],1);
assert.ok(w.select(4));
assert.strictEqual(w.sim.kits[w.p.kit].key,'axe');
run(10,true);
assert.strictEqual(w.stock[4],1);
tick(false);
assert.strictEqual(w.flight.kit,3);
assert.strictEqual(w.stock[4],0);
assert.strictEqual(w.stock[0],15);
assert.ok(w.cast('sword'));
w.strikes=1;
run(27);
run(25,true);
assert.strictEqual(w.sword,null);
assert.strictEqual(w.sim.kits[w.p.kit].key,'axe');
assert.strictEqual(w.p.mag,0);
w.select(0);

const spells=KingdomWorld.create('domination','easy');
const friend=spells.s.bots.find(b=>b.team==='blue');
const enemy=spells.s.bots.find(b=>b.team==='red');
spells.s.bots=[friend,enemy];
Object.assign(enemy,{x:spells.p.x,z:spells.p.z-5,y:0});
earn(spells,9);
assert.strictEqual(spells.cast('frost'),0);
spells.reward();
assert.strictEqual(spells.cast('heal'),0,'no charge spent at full health');
assert.strictEqual(spells.cast('frost'),1);
assert.strictEqual(enemy.stun,5);
assert.ok(!friend.stun);
assert.strictEqual(spells.magic,0);
earn(spells,10);
enemy.z=-40;
for(let i=0;i<105;i++) spells.step(.05,{yaw:0,pitch:0});
assert.strictEqual(spells.cast('frost'),1,'empty ground still creates a circle');
assert.strictEqual(spells.magic,0);
assert.strictEqual(enemy.stun,0);
const circle=spells.frost;
enemy.x=circle.x; enemy.z=circle.z-4;
spells.step(.05,{yaw:0,pitch:0});
assert.ok(enemy.stun>0 && enemy.stun<5);
assert.strictEqual(enemy.frozenUntil,circle.until);
spells.magic=1;
spells.p.hp=20; friend.hp=friend.maxHp-2;
assert.strictEqual(spells.cast('heal'),2);
assert.strictEqual(spells.p.hp,65);
assert.strictEqual(friend.hp,friend.maxHp);
assert.strictEqual(spells.magic,0);
assert.deepStrictEqual(spells.stock,[20,2,1,1,1]);

// The sword forms before it can strike, spends magic once and restores the spear.
const blade=KingdomWorld.create('domination','easy');
assert.strictEqual(blade.cast('sword'),0);
earn(blade,10);
blade.select(1);
assert.strictEqual(blade.cast('sword'),1);
assert.strictEqual(blade.cast('sword'),0);
assert.strictEqual(blade.magic,0);
assert.strictEqual(blade.p.kit,2);
const strike=()=>blade.step(.05,{fire:true,yaw:0,pitch:0});
for(let i=0;i<21;i++) strike();
assert.strictEqual(blade.p.shots,0);
assert.strictEqual(blade.strikes,10);
for(let i=0;i<400;i++) blade.step(.05,{fire:false});
assert.strictEqual(blade.strikes,10,'waiting never wears the sword down');
strike();
assert.strictEqual(blade.strikes,9);
strike();
assert.strictEqual(blade.strikes,9,'cooldown rejects duplicate swings');
blade.select(0);
assert.strictEqual(blade.sword,null);
assert.strictEqual(blade.p.mag,10);
blade.select(1);
assert.ok(blade.cast('sword'),'remaining swings are available without magic');
assert.strictEqual(blade.strikes,9);
const sequence=[];
for(let i=0;i<170;i++) {
    const before=blade.p.shots;
    strike();
    if(blade.p.shots>before) sequence.push(blade.sword.stroke);
}
assert.deepStrictEqual(sequence,[1,2,3,4,0,1,2,3,4]);
assert.strictEqual(blade.p.shots,10,'holding past the last swing cannot throw the spear');
assert.strictEqual(blade.strikes,0);
assert.strictEqual(blade.sword,null);
assert.strictEqual(blade.p.kit,1);
assert.strictEqual(blade.p.mag,1);
assert.ok(!blade.cast('sword'));
earn(blade,10);
assert.ok(blade.cast('sword'));
assert.strictEqual(blade.strikes,10);
assert.strictEqual(blade.magic,0);

// A hit is resolved immediately. Only the presentation follows the target in flight.
const shot=KingdomWorld.create('domination','easy');
const rival=shot.s.bots.find(b=>b.team==='red');
Object.assign(rival,{x:shot.p.x,y:0,z:shot.p.z-7,stun:10,down:false});
shot.reward();
for(let i=0;i<12;i++) shot.step(.05,{yaw:0,pitch:0,fire:i<11});
assert.strictEqual(shot.p.hits,1);
assert.strictEqual(shot.flight.target,rival);
assert.ok(shot.flight.arrival>shot.s.time+shot.flight.release);
assert.ok(Math.abs(rival.z+shot.flight.offset.z-shot.flight.ez)<.001);
assert.strictEqual(shot.flight.surface,false);

// Targeting picks a reachable rival only.
const v = KingdomWorld.create('defense', 'easy');
assert.strictEqual(KingdomView.target(v), null);
const foe = v.s.bots.find(b => b.team === 'red') || null;
if (foe) {
    Object.assign(foe, {x:v.p.x, z:v.p.z-4, down:false});
    assert.strictEqual(KingdomView.target(v), foe);
}

// A full match ends.
const m = KingdomWorld.create('domination', 'easy');
for (let i = 0; i < 30*600 && m.s.phase === 'live'; i++) m.step(1/30, {forward:0, right:0, yaw:0, pitch:0});
assert.strictEqual(m.s.phase, 'over');

// Every browser asset is loaded and cached.
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(root, 'service-worker.js'), 'utf8');
for (const f of ['kingdom-world.js', 'kingdom-landscape.js', 'kingdom-models.js', 'kingdom-architecture.js', 'kingdom-knights.js', 'kingdom-gauntlet.js', 'kingdom-magic.js', 'kingdom-view.js', 'kingdom-siege.js', 'kingdom-siege.css']) {
    assert.ok(fs.existsSync(path.join(root, 'games', f)), f+' exists');
    assert.ok(html.includes('./games/'+f), f+' in index.html');
    assert.ok(sw.includes("'/games/"+f+"'"), f+' in service worker');
}
assert.ok(html.indexOf('kingdom-siege.js') < html.indexOf('tester.js'));
// The optional model loader uses a single uncompressed mesh per GLB.
// Reject network dependencies and make the offline manifest testable.
const models = JSON.parse(html.match(/id="kingdom-assets">([\s\S]*?)<\/script>/)[1]);
assert.ok(sw.includes("navPath.startsWith('/assets/kingdom/')"));
assert.ok(models['medieval-knight-armor']);
for (const [name,url] of Object.entries(models)) {
    assert.strictEqual(url, './assets/kingdom/'+name+'.glb');
    const file = fs.readFileSync(path.join(root,url));
    assert.strictEqual(file.toString('ascii',0,4),'glTF');
    assert.strictEqual(file.readUInt32LE(8),file.length);
    const doc = JSON.parse(file.toString('utf8',20,20+file.readUInt32LE(12)));
    assert.strictEqual(doc.meshes.length,1);
    assert.strictEqual(doc.meshes[0].primitives.length,1);
    assert.ok(doc.images.every(image=>image.bufferView!=null && !image.uri));
    assert.ok(doc.buffers.every(buffer=>!buffer.uri));
    assert.ok(doc.materials[0].pbrMetallicRoughness.baseColorTexture);
}
// The final correct answer still earns ammo. Only an explicit exit may navigate.
{
    const source = fs.readFileSync(path.join(root,'games/kingdom-siege.js'),'utf8');
    let pending=[0], feedback, saved=0, attempts=0, destination;
    const component = require('vm').runInNewContext(source+'\ncreateKingdomSiegeComponent({})', {
        KingdomWorld, KingdomView, CaptureControls:class {}, Vue:{extend:options=>options},
        getDataList:()=>[[{text:'Who'},{text:'מי'}]], render:field=>field.text,
        getLocalStorage:()=>pending, setLocalStorage:(key,value)=>{ pending=value; },
        updateWeightForKey:()=>attempts++, setTimeout:fn=>{feedback=fn;}, clearTimeout
    });
    const world=KingdomWorld.create('solo','easy');
    const game={
        ...component.methods, mode:'play', currentAppId:'test', score:0, _world:world,
        currentApp:{questionIndex:0,resultIndex:1}, focus(){}, refreshHud(){}, say(){}, tr:he=>he,
        saveScore(){ saved++; }, $router:{push:route=>{destination=route;}},
        reloadProgress(){ if (!this.feedback) return true; this.deferLearningExit('/world'); return false; },
        ask(){ this.mode='quiz'; this.quiz={questionIndex:0,options:['מי'],result:'מי'}; }
    };
    game.presentNewItems();
    assert.strictEqual(game.mode,'lesson');
    assert.strictEqual(game.lesson[0].result,'מי');
    pending.push(1);
    game.nextLesson();
    assert.deepStrictEqual(pending,[1]);
    game.answer(0);
    game.answer(0);
    feedback();
    assert.strictEqual(game.mode,'play');
    assert.strictEqual(game._world,world);
    assert.strictEqual(world.renown,1);
    assert.strictEqual(attempts,1);
    assert.strictEqual(saved,1);
    assert.strictEqual(destination,undefined);
    game.exit();
    assert.strictEqual(destination,'/world');
}
console.log('kingdom siege tests passed');
