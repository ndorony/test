'use strict';
const assert = require('node:assert/strict');
const {classify,motion} = require('../games/hand-landmarks');

function profile(two=false, open=false, down=false) {
    const coords=[[70,80],[68,69],[65,59],[64,49],[63,down?64:38]];
    for (let i=0;i<4;i++) {
        const y=50+i*7;
        const extended=i===0 || (i===1 && two) || open;
        coords.push([54,y],[44,y],extended?[34,y]:[43,y+5],extended?[25,y]:[53,y+4]);
    }
    return {landmarks:[coords.map(([x,y])=>({x:x/128,y:y/96,z:0}))]};
}

for (const two of [false,true]) {
    const d={};
    const aim=classify(profile(two),4/3,d);
    assert.equal(d.pose,two?'two':'one');
    assert.ok(aim.x>.8 && aim.y>.5);
    assert.equal(d.landmarks.length,21);
}
assert.equal(classify(profile(true,true),4/3,{}),null);
assert.equal(classify(profile(true,false,true),4/3,{}),null);
assert.equal(classify({landmarks:[]},4/3,{}),null);
// Switching the middle finger must not move a stationary pointer.
assert.deepEqual(classify(profile(true),4/3,{}),classify(profile(),4/3,{}));

// Elevation comes from world landmarks when present, else from the screen.
const level={}, upright={};
classify(profile(),4/3,level);
assert.ok(Math.abs(level.pitch)<10);
const world=profile().landmarks[0].map(p=>({...p}));
world[8]={...world[5],y:world[5].y-.08};
classify({...profile(),worldLandmarks:[world]},4/3,upright);
assert.ok(upright.pitch>85);

const aim={x:.5,y:.5}, up={x:.52,y:.2};
const seen=pitch=>({landmarks:[{}],pitch});
function settle(track=motion(), from=0) {
    for (let t=from;t<=from+200;t+=50) assert.ok(!track(aim,t,seen(8)).shot);
    return track;
}
// The aim follows a level finger and moves with it.
const follow=settle();
let p=follow({x:.7,y:.5},250,seen(8));
for (let t=300;t<=500;t+=50) p=follow({x:.7,y:.5},t,seen(8));
assert.ok(p.x>.69);
// The flick fires once at the aim held before the rise.
const flick=settle();
assert.ok(!flick({x:.5,y:.4},250,seen(30)).shot);
assert.deepEqual(flick(up,300,seen(62)),{...aim,shot:true});
// The reticle stays put while the finger is raised, with no second shot.
for (let t=350;t<=700;t+=50) assert.deepEqual(flick(up,t,seen(70)),aim);
// A one-sample dip is a tracking glitch and does not re-arm.
flick(aim,750,seen(5));
assert.ok(!flick(up,800,seen(65)).shot);
// Back to level for a moment re-arms.
settle(flick,850);
assert.ok(flick(up,1100,seen(66)).shot);
// A slow raise is not a shot.
const slow=settle();
for (let t=250,a=8;t<=1250;t+=50,a+=3) assert.ok(!slow(up,t,seen(a)).shot);
// A flick can end in a pose that fails the hand checks.
const rejected=settle();
assert.ok(rejected(null,250,seen(64)).shot);
// Loss disarms; a flick right after reacquisition is ignored.
const lost=settle();
assert.deepEqual(lost(null,250,{}),aim);
assert.equal(lost(null,400,{}),null);
lost(aim,450,seen(8));
assert.ok(!lost(up,500,seen(64)).shot);
assert.doesNotThrow(()=>motion()(aim,0,null));

console.log('21-point profile, mirror, rejection, elevation flick, hold, re-arm and loss passed');
