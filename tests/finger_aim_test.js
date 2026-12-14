'use strict';
const assert = require('node:assert/strict');
const {fingertip, gesture, gunAngles} = require('../games/finger-aim');
const mask = new Uint8Array(128*96);
const bg = new Uint8ClampedArray(mask.length*4);

function hand(x,y,width=5) {
    const frame = bg.slice();
    for (let j=y;j<96;j++) {
        const span = j-y < 17 ? width : 24;
        const offset = (128*j+x-(span>>1))*4;
        frame.fill(180,offset,offset+span*4);
    }
    return fingertip(frame,bg,mask);
}

assert.equal(fingertip(bg,bg,mask),null);
assert.equal(hand(64,38,20),null);
const middle = hand(64,38);
assert.deepEqual(middle,{x:.5,y:.5});
assert.ok(hand(32,25).x < middle.x && hand(92,40).x > middle.x);

const move = gesture();
const flick = hand(64,26);
for (let t=0;t<=200;t+=40) assert.ok(!move(middle,t).shot);
assert.deepEqual(move(flick,240),{...middle,shot:true});
for (let t=280;t<600;t+=40) move(middle,t);
assert.ok(!move(flick,600).shot);
assert.equal(move(null,640),null);
assert.ok(!move(flick,900).shot);
for (let t=940;t<1200;t+=40) move(middle,t);
assert.ok(!move(hand(96,20),1220).shot);
for (let t=1260;t<1640;t+=40) move(middle,t);
assert.ok(move(flick,1640).shot);
console.log('Finger silhouette, direction, held aim, flick, cooldown, loss, diagonal and rearm passed');

// Mirrored profiles with an extended thumb and one or two fingers.
for (const dir of [-1, 1]) for (const two of [false,true]) {
    const frame=bg.slice(), debug={};
    function box(x,y,w,h) {
        for (let row=y;row<y+h;row++) {
            const offset=(row*128+(dir===1?x:128-x-w))*4;
            frame.fill(190,offset,offset+w*4);
        }
    }
    box(42,35,25,28);
    box(53,20,6,22);
    box(63,38,28,5);
    if (two) box(63,45,28,5);
    const point=fingertip(frame,bg,mask,debug);
    assert.equal(debug.pose,dir===1?'right':'left');
    assert.equal(debug.separated,two);
    assert.ok(debug.thumb.y<debug.tip.y);
    assert.equal(Math.sign(point.x-.5),dir);
}
console.log('One and two fingers with raised thumb in both directions passed');

// The view-model gun turns toward the reticle from its hip position.
const hip={x:.2,y:-.2,z:-.6};
assert.deepEqual(gunAngles(null,60,4/3,hip),{yaw:0,pitch:0});
const centre=gunAngles({x:.5,y:.5},60,4/3,{x:0,y:0,z:0});
assert.ok(Math.abs(centre.yaw)<1e-9 && Math.abs(centre.pitch)<1e-9);
const right=gunAngles({x:.9,y:.5},60,4/3,hip), left=gunAngles({x:.1,y:.5},60,4/3,hip);
assert.ok(right.yaw<0 && left.yaw>0 && left.yaw>-right.yaw);
assert.ok(gunAngles({x:.5,y:.1},60,4/3,hip).pitch>gunAngles({x:.5,y:.9},60,4/3,hip).pitch);
console.log('Gun follows the reticle passed');
