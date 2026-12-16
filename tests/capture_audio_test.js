'use strict';
// Capture Point combat audio against a fake AudioContext: the mix graph ends in a
// limiter, every cue plays, the voice pool stays bounded, priority cues reclaim
// voices, ducking / travel delay / low-health heartbeat / reduced intensity are
// scheduled, and nothing leaks after the sounds end or after dispose().
const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

// ---------- a small fake of the WebAudio graph ----------
function fakeAudio() {
    const live = new Set();          // nodes with at least one outgoing connection
    const sources = new Set();       // started, not yet ended
    let created = 0;
    class Param {
        constructor(v) { this.value = v; this.events = []; }
        setValueAtTime(v, t) { this.events.push(['set', v, t]); this.value = v; return this; }
        linearRampToValueAtTime(v, t) { this.events.push(['lin', v, t]); return this; }
        exponentialRampToValueAtTime(v, t) {
            if (!(v > 0)) throw new RangeError('exponential ramp to '+v);
            this.events.push(['exp', v, t]); return this;
        }
        setTargetAtTime(v, t, c) { this.events.push(['target', v, t, c]); return this; }
        cancelScheduledValues(t) { this.events.push(['cancel', t]); return this; }
    }
    class Node {
        constructor(ctx, kind) { this.context = ctx; this.kind = kind; this.outs = new Set(); created++; }
        connect(target) {
            if (!target) throw new TypeError('connect to nothing');
            this.outs.add(target); live.add(this); return target;
        }
        disconnect() { this.outs.clear(); live.delete(this); }
    }
    class Source extends Node {
        start(t = 0) { this.startAt = t; sources.add(this); }
        stop(t = this.context.currentTime) { this.stopAt = t; }
    }
    class Ctx {
        constructor() {
            this.currentTime = 0; this.sampleRate = 48000; this.state = 'running';
            this.destination = new Node(this, 'destination');
            Ctx.last = this;
        }
        resume() { this.state = 'running'; return Promise.resolve(); }
        close() { this.state = 'closed'; return Promise.resolve(); }
        createGain() { const n = new Node(this, 'gain'); n.gain = new Param(1); return n; }
        createBiquadFilter() { const n = new Node(this, 'filter'); n.frequency = new Param(350); n.Q = new Param(1); n.type = 'lowpass'; return n; }
        createDynamicsCompressor() {
            const n = new Node(this, 'compressor');
            for (const k of ['threshold', 'knee', 'ratio', 'attack', 'release']) n[k] = new Param(0);
            return n;
        }
        createDelay() { const n = new Node(this, 'delay'); n.delayTime = new Param(0); return n; }
        createStereoPanner() { const n = new Node(this, 'panner'); n.pan = new Param(0); return n; }
        createConvolver() { return new Node(this, 'convolver'); }
        createAnalyser() {
            const n = new Node(this, 'analyser'); n.fftSize = 2048;
            n.getFloatTimeDomainData = a => a.fill(.25);
            return n;
        }
        createBuffer(ch, length) { const data = Array.from({length:ch}, () => new Float32Array(length)); return {getChannelData:i => data[i]}; }
        createBufferSource() { const n = new Source(this, 'noise'); n.playbackRate = new Param(1); return n; }
        createOscillator() { const n = new Source(this, 'osc'); n.frequency = new Param(440); n.type = 'sine'; return n; }
        // Move the clock and end every source whose stop time has passed.
        advance(dt) {
            this.currentTime += dt;
            for (const s of [...sources]) if (s.stopAt !== undefined && s.stopAt <= this.currentTime) {
                sources.delete(s);
                if (s.onended) s.onended();
            }
        }
    }
    return {Ctx, live, sources, count:() => created};
}

function load() {
    const fake = fakeAudio();
    const timers = new Set();
    const context = {window:{AudioContext:fake.Ctx}, Math, Number, Object, Array, Set, Map, Float32Array, console,
        setTimeout:(fn, ms) => { const id = {fn, ms}; timers.add(id); return id; }, clearTimeout:id => timers.delete(id)};
    vm.createContext(context);
    const code = fs.readFileSync(path.join(__dirname, '../games/capture-point/audio.js'), 'utf8');
    const CaptureAudio = vm.runInContext(code+'\nCaptureAudio;', context);
    const audio = new CaptureAudio();
    audio.volume = 1;
    audio.unlock();
    return {CaptureAudio, audio, ctx:fake.Ctx.last, fake, timers};
}
const settle = (ctx, s = 8) => { for (let i = 0; i < s*10; i++) ctx.advance(.1); };

test('mix graph: compressor -> limiter (hard knee below full scale) -> trim -> master -> output', () => {
    const {audio, ctx} = load();
    assert(audio.comp.outs.has(audio.limiter), 'compressor feeds the limiter');
    assert(audio.limiter.outs.has(audio.trim) && audio.trim.outs.has(audio.master), 'limiter -> trim -> master');
    assert(audio.master.outs.has(ctx.destination) && audio.master.outs.has(audio.meter), 'master -> output and analyser');
    assert(audio.limiter.threshold.value <= -1 && audio.limiter.ratio.value >= 12 && audio.limiter.knee.value === 0);
    assert(audio.limiter.attack.value <= .002);
    assert(audio.trim.gain.value < 1, 'headroom trim');
    assert(audio.muffle.outs.has(audio.duckGain) && audio.duckGain.outs.has(audio.comp), 'muffle -> duck -> compressor');
    assert(audio.voiceBus.outs.has(audio.comp) && !audio.voiceBus.outs.has(audio.muffle), 'voices skip the muffle and the duck');
    assert(audio.heavy.outs.has(audio.bus));
    audio.volume = 3;
    assert.equal(audio.volume, 1, 'volume never boosts past unity');
    assert.equal(typeof audio.peak(), 'number');
});

test('every cue plays with typical options without throwing; all voices and chains are released afterwards', () => {
    const {CaptureAudio, audio, ctx, fake} = load();
    const baseline = fake.live.size;
    const o = {pan:.3, gain:.6, far:.4, d:20, kit:1, chassis:'sentinel', team:'red', kind:'robot', n:3, surface:'gravel', run:true,
        side:-1, near:.7, dur:1.1, id:'r1'};
    for (const name of Object.keys(CaptureAudio.sounds)) {
        ctx.advance(1.2);
        assert.doesNotThrow(() => audio.play(name, {...o}), name);
        assert(audio.voices.size <= CaptureAudio.VOICES, name+' within the voice pool');
    }
    for (const kind of ['start', 'lead', 'behind', 'final', 'victory', 'defeat']) { ctx.advance(1); audio.play('announce', {kind}); }
    for (const surface of ['metal', 'concrete', 'wood', 'grass', 'gravel', 'water', undefined]) {
        ctx.advance(.2);
        audio.play('impact', {pan:0, gain:.8, surface});
        audio.play('step', {surface});
    }
    settle(ctx, 12);
    assert.equal(audio.voices.size, 0, 'every source ended');
    assert.equal(audio.spots.size, 0, 'every positional chain released');
    assert.equal(fake.live.size, baseline, 'no connected nodes left behind');
});

test('voice pool: a burst of 300 cues never exceeds the cap; priority cues reclaim the oldest voices', () => {
    const {CaptureAudio, audio, ctx} = load();
    for (let i = 0; i < 300; i++) {
        ctx.advance(.06);
        audio.play(i % 3 ? 'shoot' : 'bot', {kit:i % 3, pan:(i % 5)/5-.4, gain:.8, chassis:'striker', id:'b'+i});
        audio.play('step', {surface:'gravel', run:true});
        assert(audio.voices.size <= CaptureAudio.VOICES, 'cap at '+i);
    }
    // Saturate with quiet ticks, then an announcement still sounds.
    while (audio.voices.size < CaptureAudio.VOICES) audio.tone(ctx.currentTime, {hz:100, peak:.01, decay:2});
    const before = new Set(audio.voices);
    audio.play('announce', {kind:'lead'});
    const fresh = [...audio.voices].filter(v => !before.has(v));
    assert(fresh.length > 0, 'the announcement got voices');
    assert(audio.voices.size <= CaptureAudio.VOICES);
    settle(ctx, 6);
    assert.equal(audio.voices.size, 0);
});

test('ducking, travel delay and routing', () => {
    const {audio, ctx} = load();
    ctx.advance(1);
    audio.play('announce', {kind:'final'});
    const duck = audio.duckGain.gain.events.filter(e => e[0] === 'target');
    assert(duck.some(e => e[1] <= .6) && duck.some(e => e[1] === 1), 'field lowered, then restored');
    // A far robot shot is heard after the sound has travelled (capped at .3 s).
    ctx.advance(1);
    const now = ctx.currentTime, before = new Set(audio.voices);
    audio.play('bot', {pan:.2, gain:.5, far:.5, d:170, chassis:'spark', team:'red', id:'far'});
    const starts = [...audio.voices].filter(v => !before.has(v)).map(v => v.startAt);
    assert(starts.length && Math.min(...starts) >= now+.29, 'delayed by distance');
    // Close cues are not delayed.
    ctx.advance(1);
    const near = ctx.currentTime, b2 = new Set(audio.voices);
    audio.play('bot', {pan:0, gain:1, far:0, d:2, chassis:'spark', team:'red', id:'near'});
    assert(Math.min(...[...audio.voices].filter(v => !b2.has(v)).map(v => v.startAt)) < near+.01);
    // Gunfire enters through the heavy gain, announcements through the voice bus.
    const routed = [];
    const orig = audio.tone.bind(audio);
    audio.tone = (t, o) => { routed.push(o.out || audio.bus); return orig(t, o); };
    ctx.advance(1); audio.play('shoot', {kit:0});
    assert(routed.every(r => r === audio.heavy), 'shots -> heavy');
    routed.length = 0;
    ctx.advance(1); audio.play('bank', {n:3});
    assert(routed.length && routed.every(r => r === audio.voiceBus), 'stings -> voice bus');
    assert.equal(audio.bus.kind, 'gain', 'the bus is restored after routing');
    assert(!audio.bus.outs.has(audio.comp) && audio.bus.outs.has(audio.muffle));
});

test('low health: heartbeat on the voice bus and a dulled field; healthy is quiet', () => {
    const {audio, ctx} = load();
    ctx.advance(1);
    audio.vitals({hp:100, on:true});
    assert.equal(audio.voices.size, 0, 'no heartbeat when healthy');
    const tones = [];
    const orig = audio.tone.bind(audio);
    audio.tone = (t, o) => { tones.push(o); return orig(t, o); };
    audio.vitals({hp:12, on:true});
    assert(tones.length === 2 && tones.every(o => o.out === audio.voiceBus), 'lub-dub');
    const hz = audio.muffle.frequency.events.filter(e => e[0] === 'target').pop();
    assert(hz && hz[1] < 4000, 'field dulled');
    audio.vitals({hp:12, on:true});
    assert.equal(tones.length, 2, 'one beat per interval');
    ctx.advance(.8);
    audio.vitals({hp:12, on:true});
    assert.equal(tones.length, 4, 'next beat after the interval');
    audio.vitals({hp:90, on:true});
    assert(audio.muffle.frequency.events.filter(e => e[0] === 'target').pop()[1] >= 19000, 'opens again');
    // While shut down there is no heartbeat.
    ctx.advance(2); tones.length = 0;
    audio.vitals({hp:0, on:false});
    assert.equal(tones.length, 0);
});

test('reduced intensity lowers heavy cues and drops the ear ringing; mute plays nothing', () => {
    const {audio, ctx} = load();
    audio.gentle = true;
    const last = audio.heavy.gain.events.pop();
    assert.equal(last[1], .55);
    ctx.advance(1);
    audio.stun(1);
    assert.equal(audio.voices.size, 0, 'no ringing tones');
    audio.gentle = false;
    ctx.advance(4);
    audio.stun(1);
    assert(audio.voices.size >= 2, 'ringing when not reduced');
    settle(ctx, 5);
    audio.volume = 0;
    ctx.advance(1);
    audio.play('shoot', {kit:0});
    audio.play('announce', {kind:'final'});
    assert.equal(audio.voices.size, 0, 'muted');
});

test('reload foley follows the kit reload time', () => {
    const {audio, ctx} = load();
    for (const [kit, dur] of [[1, 1.1], [2, 1.9]]) {
        ctx.advance(2);
        const now = ctx.currentTime, before = new Set(audio.voices);
        audio.play('reload', {dur, kit});
        const starts = [...audio.voices].filter(v => !before.has(v)).map(v => v.startAt-now);
        assert(Math.max(...starts) <= dur, 'ends within the reload');
        assert(Math.max(...starts) >= dur*.85, 'the bolt closes near the end');
        assert(starts.some(s => Math.abs(s-.74*dur) < .02), 'magazine seated with the animation');
    }
});

test('dispose stops every voice, timer and node; later calls are inert', () => {
    const {audio, ctx, fake, timers} = load();
    audio.ambience({on:true, intensity:.5});
    for (let i = 0; i < 20; i++) { ctx.advance(.1); audio.play('shoot', {kit:i % 3}); audio.play('blast', {pan:0, gain:.9, d:10}); }
    audio.room(true); audio.indoor(true);
    assert(timers.size > 0, 'ambience scheduler running');
    audio.dispose();
    assert.equal(timers.size, 0, 'scheduler cleared');
    assert.equal(audio.voices.size, 0);
    assert.equal(audio.spots.size, 0);
    assert.equal(fake.live.size, 0, 'every node disconnected');
    assert.equal(ctx.state, 'closed');
    assert.doesNotThrow(() => { audio.play('shoot'); audio.vitals({hp:5}); audio.stun(1); audio.duck(); });
});
