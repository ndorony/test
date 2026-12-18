'use strict';
// Capture Point input: key mapping, pointer lock, touch gestures, shelter fire
// lock, scoreboard, intro skip, quiz digits, recoil per kit and listener
// teardown. No browser: window/document are fakes that track every listener.
const assert = require('node:assert/strict');
const {test} = require('node:test');
const {CaptureControls} = require('../games/capture-point/controls');

class Events {
    constructor() { this.listeners = new Map(); }
    addEventListener(name, fn) {
        if (!this.listeners.has(name)) this.listeners.set(name, new Set());
        this.listeners.get(name).add(fn);
    }
    removeEventListener(name, fn) {
        const set = this.listeners.get(name);
        assert(set && set.has(fn), 'removing a listener that was registered: '+name);
        set.delete(fn);
        if (!set.size) this.listeners.delete(name);
    }
    get size() { let n = 0; for (const set of this.listeners.values()) n += set.size; return n; }
    emit(name, data = {}) {
        const e = {defaultPrevented:false, target:{tagName:'CANVAS'}, ...data};
        e.preventDefault = () => { e.defaultPrevented = true; };
        for (const fn of this.listeners.get(name) || []) fn(e);
        return e;
    }
}

function setup(mode = 'play') {
    global.window = new Events();
    global.document = new Events();
    document.hidden = false;
    document.pointerLockElement = null;
    document.exitPointerLock = () => { document.pointerLockElement = null; };
    const canvas = {clientWidth:900, clientHeight:600, getBoundingClientRect:() => ({left:0, top:0, width:900, height:600})};
    canvas.requestPointerLock = () => { document.pointerLockElement = canvas; };
    const calls = [];
    const vm = {mode, $refs:{scene:canvas}, nearby:'', board:false, inShelter:false, feedback:'', finger:false,
        quiz:{options:['a', 'b', 'c']},
        ask:k => calls.push(['ask', k]), ping:() => calls.push(['ping']), pulse:() => calls.push(['pulse']),
        answer:i => calls.push(['answer', i]), pause:() => calls.push(['pause']), resume:() => calls.push(['resume']),
        skipIntro:() => calls.push(['skipIntro'])};
    // Equipment keys belong to another suite; record them separately so this
    // suite tolerates them without depending on their exact bindings.
    const gear = [];
    for (const name of ['throwStart', 'throwRelease', 'deployGear', 'swapTo', 'cycleWeapon', 'openArmory', 'claim'])
        vm[name] = (...a) => gear.push([name, ...a]);
    const ctl = new CaptureControls(vm);
    const key = (code, extra) => window.emit('keydown', {code, ...extra});
    const up = code => window.emit('keyup', {code});
    const read = (dt = 1/60) => ctl.input(dt);
    return {vm, ctl, canvas, calls, gear, key, up, read};
}
const pad = {style:{setProperty() {}, removeProperty() {}}, getBoundingClientRect:() => ({left:0, top:0, width:100, height:100})};
const pointer = (pointerId, x, y, pointerType = 'touch', el = pad) =>
    ({pointerId, clientX:x, clientY:y, currentTarget:el, target:el, button:0, pointerType, preventDefault() {}});

test('listeners are registered once and all removed on dispose (twice is safe)', () => {
    const {ctl} = setup();
    assert(window.size > 5 && document.size > 2);
    ctl.dispose();
    ctl.dispose();
    assert.equal(window.size+document.size, 0);
    // A disposed controller ignores input.
    assert.equal(ctl.playing, false);
});

test('WASD and arrows move and turn; Shift sprints; nothing moves outside play', () => {
    const {vm, ctl, key, up, read} = setup('entry');
    key('KeyW');
    assert.equal(read().forward, 0, 'not while in the menu');
    vm.mode = 'play';
    key('KeyW'); key('KeyD'); key('ShiftLeft'); key('ArrowUp'); key('ArrowRight');
    const c = read();
    assert(c.forward === 1 && c.right === 1 && c.sprint);
    assert(c.yaw > 0 && c.pitch > 0, 'arrows turn the view');
    up('KeyW'); up('KeyD'); up('ShiftLeft');
    const d = read();
    assert(d.forward === 0 && d.right === 0 && !d.sprint);
    key('KeyS'); key('KeyA');
    assert.deepEqual([read().forward, read().right], [-1, -1]);
    window.emit('blur');
    assert.equal(read().forward, 0, 'blur releases held keys');
    ctl.dispose();
});

test('J held fires; R reloads once; Z toggles sights; F pulse; a ping key; E asks only when study is nearby', () => {
    const {vm, ctl, calls, key, up, read} = setup();
    key('KeyJ');
    assert.equal(read().fire, true);
    for (let i = 0; i < 10; i++) assert.equal(read(.05).fire, true, 'held');
    up('KeyJ');
    read(.1);
    assert.equal(read().fire, false, 'released');
    key('KeyR');
    assert.equal(ctl.takeReload(), true);
    assert.equal(ctl.takeReload(), false);
    key('KeyZ'); assert.equal(ctl.ads, true);
    key('KeyZ'); assert.equal(ctl.ads, false);
    key('KeyF');
    // Ping moved from G to B when G became the grenade; accept either binding.
    key('KeyG'); key('KeyB');
    assert.equal(calls.filter(c => c[0] === 'ping').length, 1, 'exactly one ping key');
    calls.splice(calls.findIndex(c => c[0] === 'ping'), 1);
    key('KeyE');
    vm.nearby = 'study';
    key('KeyE');
    key('KeyE', {repeat:true});
    key('KeyE', {target:{tagName:'INPUT'}});
    key('KeyE', {ctrlKey:true});
    assert.deepEqual(calls, [['pulse'], ['ask', 'study']]);
    ctl.dispose();
});

test('Q and X no longer ask for rewards; C (and Ctrl) toggle crouch', () => {
    const {vm, ctl, calls, key, up, read} = setup();
    vm.nearby = 'study';
    for (const code of ['KeyQ', 'KeyX', 'KeyT', 'KeyG', 'KeyB']) { key(code); up(code); }
    assert.deepEqual(calls.filter(c => c[0] === 'ask'), [], 'no reward keys');
    key('KeyC');
    assert.equal(ctl.crouch, true);
    assert.equal(read().crouch, true);
    key('KeyC');
    assert.equal(ctl.crouch, false);
    assert.equal(calls.filter(c => c[0] === 'ask').length, 0, 'C is crouch, not a reward');
    key('ControlLeft', {ctrlKey:true});
    assert.equal(ctl.crouch, true);
    key('ControlLeft', {ctrlKey:true, repeat:true});
    assert.equal(ctl.crouch, true, 'a held Ctrl does not flicker');
    key('ControlRight', {ctrlKey:true});
    assert.equal(ctl.crouch, false);
    // Shift (sprint) stands a crouched player up.
    key('KeyC');
    key('ShiftLeft');
    assert.equal(ctl.crouch, false);
    ctl.dispose();
});

test('Space and V jump (standing up first); Space skips the intro instead', () => {
    const {vm, ctl, calls, key, read} = setup();
    key('KeyC');
    key('Space');
    const c = read(.05);
    assert.equal(c.jump, true);
    assert.equal(c.crouch, false, 'jumping stands up');
    read(.2);
    assert.equal(read().jump, false, 'one jump per press');
    key('KeyV');
    assert.equal(read().jump, true);
    // Space on a focused HUD button presses the button.
    read(.3);
    key('Space', {target:{tagName:'BUTTON'}});
    assert.equal(read().jump, false);
    vm.mode = 'intro';
    const e = key('Space');
    assert(e.defaultPrevented);
    assert.deepEqual(calls, [['skipIntro']]);
    key('Enter');
    assert.equal(calls.length, 2);
    key('Space', {repeat:true});
    assert.equal(calls.length, 2);
    ctl.dispose();
});

test('Tab holds the scoreboard only while playing', () => {
    const {vm, ctl, key, up} = setup();
    const e = key('Tab');
    assert(e.defaultPrevented);
    assert.equal(vm.board, true);
    up('Tab');
    assert.equal(vm.board, false);
    vm.mode = 'quiz';
    key('Tab');
    assert.equal(vm.board, false, 'Tab moves focus in the quiz');
    ctl.dispose();
});

test('Esc pauses while playing and resumes from pause or an unanswered quiz', () => {
    const {vm, ctl, calls, key} = setup();
    key('Escape');
    vm.mode = 'pause';
    key('Escape');
    vm.mode = 'quiz';
    key('Escape');
    vm.feedback = 'correct';
    key('Escape');
    assert.deepEqual(calls, [['pause'], ['resume'], ['resume']]);
    ctl.dispose();
});

test('quiz digits 1-4 answer the shown options once, never during feedback', () => {
    const {vm, ctl, calls, key} = setup('quiz');
    key('Digit2');
    key('Numpad1');
    key('Digit4');             // only three options
    key('Digit3', {repeat:true});
    vm.feedback = 'wrong';
    key('Digit1');
    assert.deepEqual(calls, [['answer', 1], ['answer', 0]]);
    // Digits never answer in the field (they may switch weapons there).
    vm.mode = 'play'; vm.feedback = '';
    key('Digit1');
    assert.equal(calls.filter(c => c[0] === 'answer').length, 2);
    ctl.dispose();
});

test('the first click locks and fires; locked clicks fire; Esc unlock pauses', () => {
    const {vm, ctl, canvas, calls, read} = setup();
    ctl.lookDown(pointer(1, 450, 300, 'mouse', canvas));
    assert.equal(ctl.locked, true, 'pointer locked');
    assert.equal(read().fire, true, 'locking does not consume the shot');
    window.emit('pointerup', pointer(1,450,300,'mouse',canvas));
    document.emit('pointerlockchange');
    document.emit('mousemove', {movementX:40, movementY:-30});
    const c = read();
    assert(c.yaw > 0 && c.pitch > 0, 'raw mouse look while locked');
    ctl.lookDown(pointer(2, 450, 300, 'mouse', canvas));
    assert.equal(read().fire, true, 'a locked click fires');
    window.emit('pointerup', pointer(2, 450, 300, 'mouse', canvas));
    read(.1);
    assert.equal(read().fire, false);
    // The browser frees the pointer on Esc before the page sees the key: pause.
    document.pointerLockElement = null;
    document.emit('pointerlockchange');
    assert.deepEqual(calls, [['pause']]);
    // Right button holds the sights.
    window.emit('mousedown', {button:2, target:canvas});
    assert.equal(ctl.ads, true);
    window.emit('mouseup', {button:2});
    assert.equal(ctl.ads, false);
    vm.mode = 'quiz';
    ctl.lookDown(pointer(3, 450, 300, 'mouse', canvas));
    assert.equal(ctl.locked, false, 'no lock outside play');
    ctl.dispose();
});

test('touch stick moves, swipe turns, fire button fires; releases stop', () => {
    const {vm, ctl, read} = setup();
    ctl.stickDown(pointer(1, 50, 0));
    ctl.lookDown(pointer(2, 30, 30));
    ctl.fireDown(pointer(3, 10, 10));
    const before = read();
    window.emit('pointermove', pointer(2, 80, 90));
    const after = read();
    assert(vm.touch && after.fire && after.forward === 1 && !after.sprint && after.yaw > before.yaw);
    window.emit('pointercancel', pointer(1, 50, 0));
    window.emit('lostpointercapture', pointer(3, 10, 10));
    window.emit('pointerup', pointer(2, 80, 90));
    read(.1);
    const c = read();
    assert(!c.fire && !c.forward);
    // A short tap on the view fires once.
    ctl.lookDown(pointer(4, 20, 20));
    window.emit('pointerup', pointer(4, 20, 20));
    assert.equal(read().fire, true);
    ctl.dispose();
});

test('right mouse sights and left trigger release independently while walking', () => {
    const {ctl,canvas,key,read}=setup();
    key('KeyW'); key('ShiftLeft');
    window.emit('mousedown',{button:2,buttons:2,target:canvas});
    const aim=read();
    assert(ctl.rifleSights(aim,.1,true) && !aim.fire && !aim.sprint && aim.forward===1);
    window.emit('mousedown',{button:0,buttons:3,target:canvas});
    assert(read(.1).fire && read().fire);
    window.emit('mouseup',{button:0,buttons:2});
    assert(!read().fire && ctl.ads);
    window.emit('mouseup',{button:2,buttons:0});
    assert(!ctl.ads && read().sprint);
    ctl.dispose();
});

test('hold the view while walking, steer in sights and release without stopping the stick', () => {
    const {ctl, read} = setup();
    ctl.stickDown(pointer(1,50,0));
    assert(read().sprint);
    ctl.lookDown(pointer(2,240,120));
    for(let i=0;i<4;i++) {
        const input=read(.1);
        assert.equal(ctl.rifleSights(input,.1,true),i>=2);
        assert.equal(input.forward,1);
        assert.equal(input.fire,false);
        if(i>=2) assert.equal(input.sprint,false);
    }
    window.emit('pointermove',pointer(2,270,120));
    const aimed=read();
    assert(aimed.yaw>0 && aimed.aimHeld && !aimed.fire);
    window.emit('pointerup',pointer(2,270,120));
    const release=read(.1);
    assert(release.fire && release.forward===1 && !release.aimHeld);
    assert(!read().fire);
    ctl.dispose();
});

test('swiping, cancelling aim or entering shelter never queues a touch shot', () => {
    const {ctl,vm,read}=setup();
    ctl.lookDown(pointer(1,80,80));
    window.emit('pointermove',pointer(1,120,80));
    assert(!read(.4).aimHeld);
    window.emit('pointerup',pointer(1,120,80));
    assert(!read().fire);
    ctl.lookDown(pointer(2,80,80));
    assert(read(.4).aimHeld);
    window.emit('pointercancel',pointer(2,80,80));
    assert(!read().fire);
    ctl.lookDown(pointer(3,80,80));
    assert(read(.4).aimHeld);
    vm.inShelter=true;
    assert(!read().aimHeld);
    vm.inShelter=false;
    window.emit('pointerup',pointer(3,80,80));
    assert(!read().fire);
    ctl.dispose();
});

test('aim while walking, then restore sprint without firing extra shots', () => {
    const {ctl, key, up, read} = setup();
    key('KeyW'); key('KeyD'); key('ShiftLeft'); key('KeyJ');
    function frame(){
        const input=read(.1);
        ctl.rifleSights(input,.1,true);
        assert.equal(input.forward,1);
        assert.equal(input.right,1);
        return [input.fire,input.ads,input.sprint];
    }
    assert.deepEqual(frame(),[true,true,false]);
    up('KeyJ');
    assert.deepEqual(frame(),[false,true,false]);
    frame();
    assert.deepEqual(frame(),[false,false,true]);
    ctl.toggleAds();
    assert.deepEqual(frame(),[false,true,false]);
    ctl.reset();
    assert.equal(ctl.rifleSights(read(),.01,true),false);
    ctl.dispose();
});

test('no fire from a shelter: held keys, pointers and taps are dropped at the doorway', () => {
    const {vm, ctl, canvas, key, read} = setup();
    vm.inShelter = true;
    key('KeyJ');
    ctl.fireDown(pointer(5, 10, 10));
    canvas.requestPointerLock();
    ctl.lookDown(pointer(6, 20, 20, 'mouse', canvas));
    for (let i = 0; i < 5; i++) assert.equal(read(.02).fire, false);
    vm.inShelter = false;
    assert.equal(read().fire, false, 'a press made in cover does not fire on exit');
    ctl.reset();
    key('KeyJ');
    assert.equal(read().fire, true, 'a fresh press outside fires');
    // Hand aim is blocked in a shelter too.
    vm.finger = true;
    vm.inShelter = true;
    ctl.fingerShot({x:.5, y:.5});
    assert.equal(ctl.aim, null);
    ctl.dispose();
});

test('hidden page and blur reset everything held', () => {
    const {ctl, key, read} = setup();
    key('KeyW'); key('KeyJ'); key('KeyZ'); key('KeyC');
    document.hidden = true;
    document.emit('visibilitychange');
    document.hidden = false;
    const c = read();
    assert(!c.forward && !c.fire && !c.crouch && !ctl.ads);
    ctl.dispose();
});

test('recoil is deterministic per kit: the marksman kicks hardest, the carbine climbs least', () => {
    const R = CaptureControls.recoil;
    const ranger = R(2, {kit:0}), swift = R(2, {kit:1}), focus = R(2, {kit:2});
    assert(focus.pitch > ranger.pitch && ranger.pitch > swift.pitch);
    assert(R(1, {kit:2}).pitch > R(1, {kit:0}).pitch);
    assert.deepEqual(R(7, {kit:1}), R(7, {kit:1}));
    assert(R(1).pitch > 0 && R(9).pitch > 0, 'always climbs');
    for (let n = 1; n < 40; n++) for (let kit = 0; kit < 3; kit++) {
        const base = R(n, {kit});
        assert(Math.abs(R(n, {kit, ads:true}).pitch-base.pitch*.5) < 1e-12, 'sights halve it');
        assert(R(n, {kit, crouch:true}).pitch < base.pitch);
        assert(R(n, {kit, reduced:true}).pitch < base.pitch);
    }
    assert.deepEqual(R(3, {kit:9}), R(3, {kit:0}), 'unknown kit falls back');
    // kick() applies it to the real aim and counts the burst.
    const {ctl} = setup();
    const pitch = ctl.pitch;
    ctl.kick({kit:2});
    assert(ctl.pitch > pitch);
    assert.equal(ctl.burst, 1);
    ctl.dispose();
});

test('dual sticks turn continuously, ignore jitter and release independently', () => {
    const {ctl, read} = setup();
    ctl.stickDown(pointer(1,50,10));
    ctl.fireDown(pointer(2,44,46));
    window.emit('pointermove',pointer(2,46,45));
    assert.equal(read().yaw,0);
    window.emit('pointermove',pointer(2,71,35));
    const a = read(.1), b = read(.1);
    assert(a.fire && b.fire && b.forward === 1 && b.yaw > a.yaw && b.pitch > a.pitch);
    window.emit('pointercancel',pointer(2,71,35));
    const after = read();
    assert.equal(after.fire,false);
    assert.equal(after.forward,1);
    assert.equal(after.yaw,b.yaw);
    window.emit('resize');
    assert.equal(read().forward,0);
    assert.equal(ctl.pointers.size,0);
    ctl.dispose();
});

test('touch fullscreen is optional and only exits the owned game', async () => {
    const {ctl, vm, canvas} = setup();
    vm.touch = true;
    let locks = 0, exits = 0;
    window.screen = {orientation:{lock:async direction => {
        assert.equal(direction,'landscape');
        locks++;
    }}};
    canvas.parentElement = {requestFullscreen:async () => { throw Error('denied'); }};
    await ctl.enterScreen();
    assert.equal(locks,0);
    canvas.parentElement.requestFullscreen = async () => { document.fullscreenElement = canvas.parentElement; };
    document.exitFullscreen = async () => { document.fullscreenElement = null; exits++; };
    await ctl.enterScreen();
    assert.equal(locks,1);
    ctl.leaveScreen();
    assert.equal(exits,1);
    await ctl.enterScreen();
    document.fullscreenElement = {};
    ctl.dispose();
    assert.equal(exits,1);
});
