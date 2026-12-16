// Procedural field audio for Harbor Lab 7. Everything is synthesized with
// WebAudio: filtered noise bursts, pitched oscillators and short envelopes. No
// samples, no voices, no network, no sound before a user gesture. The only timer
// is the facility-ambience scheduler, owned here and cleared whenever the bed
// stops or the audio is disposed.
// Graph: every sound -> bus -> muffle (low-pass: stun, low health) -> duck (lowered
// under announcements and blasts) -> compressor -> limiter (hard knee just under
// full scale) -> trim -> master volume -> output, with an analyser tap for peak
// checks. Heavy cues (gunfire, blasts) enter through a "heavy" gain that the
// reduced-intensity option lowers; announcer, stings and the heartbeat enter
// through a voice bus straight into the compressor, so they stay clear and never
// get muffled or ducked. The voice cap is a pool: priority cues reclaim the
// oldest voices instead of being dropped. Positional cues pass through a short per-cue chain (distance gain,
// distance low-pass, stereo pan, optional send into a shared "air" echo) that is
// released when the cue's last source ends. Inside a shelter a send from the bus
// feeds a short concrete-room convolver; inside halls a lighter, longer hall
// convolver. Ear ringing bypasses the muffle so it stays audible over it.
const OPEN=20000;
class CaptureAudio {
    constructor() {
        this._volume=.5;
        this._gentle=false;
        this.voices=new Set();
        this.spots=new Set();
        this.last={};
    }
    get volume() { return this._volume; }
    set volume(v) {
        this._volume=Number.isFinite(v)?Math.max(0,Math.min(1,v)):0;
        if (this.master) this.master.gain.setTargetAtTime(this._volume,this.context.currentTime,.02);
    }
    // Reduced intensity: softer gunfire, blasts and heartbeat; no ear ringing.
    get gentle() { return this._gentle; }
    set gentle(v) {
        this._gentle=!!v;
        if (this.heavy) this.heavy.gain.setTargetAtTime(this._gentle?.55:1,this.context.currentTime,.05);
    }
    // Clamp a possibly missing or invalid number.
    lim(v,lo=0,hi=1,d=lo) {
        v=Number(v);
        return Number.isFinite(v)?Math.max(lo,Math.min(hi,v)):d;
    }
    unlock() {
        const Audio=window.AudioContext || window.webkitAudioContext;
        if (!Audio || this.dead) return;
        try {
            if (!this.context) {
                const ctx=this.context=new Audio();
                // A gentle bus compressor keeps stacked shots punchy without clipping.
                this.comp=ctx.createDynamicsCompressor();
                this.comp.threshold.value=-16;
                this.comp.ratio.value=5;
                this.comp.attack.value=.002;
                this.comp.release.value=.16;
                // Master limiter: fast and hard just under full scale, then a 1 dB trim,
                // so the loudest stack of cues stays below 0 dBFS at full volume.
                const lim=this.limiter=ctx.createDynamicsCompressor();
                lim.threshold.value=-3;
                lim.knee.value=0;
                lim.ratio.value=20;
                lim.attack.value=.0008;
                lim.release.value=.09;
                this.trim=ctx.createGain();
                this.trim.gain.value=.89;
                this.master=ctx.createGain();
                this.master.gain.value=this._volume;
                this.bus=ctx.createGain();
                this.muffle=ctx.createBiquadFilter();
                this.muffle.type='lowpass';
                this.muffle.frequency.value=OPEN;
                this.muffle.Q.value=.5;
                this.duckGain=ctx.createGain();
                this.heavy=ctx.createGain();
                this.heavy.gain.value=this._gentle?.55:1;
                this.heavy.connect(this.bus);
                this.voiceBus=ctx.createGain();
                this.voiceBus.connect(this.comp);
                this.bus.connect(this.muffle).connect(this.duckGain).connect(this.comp);
                this.comp.connect(lim).connect(this.trim).connect(this.master).connect(ctx.destination);
                this.meter=ctx.createAnalyser();
                this.meter.fftSize=2048;
                this.master.connect(this.meter);
                // Shared distance "air": a dull slap-back with a little feedback.
                // Far cues send into it; it outlives them so echoes are never cut.
                const air=this.air=ctx.createGain(), echo=ctx.createDelay(1), dull=ctx.createBiquadFilter();
                const feedback=ctx.createGain(), wet=ctx.createGain();
                echo.delayTime.value=.11;
                dull.type='lowpass';
                dull.frequency.value=1700;
                feedback.gain.value=.28;
                wet.gain.value=.6;
                air.connect(echo).connect(dull).connect(wet).connect(this.muffle);
                dull.connect(feedback).connect(echo);
                this.airNodes=[echo,dull,feedback,wet];
                const length=Math.floor(ctx.sampleRate*1.2);
                this.noise=ctx.createBuffer(1,length,ctx.sampleRate);
                const data=this.noise.getChannelData(0);
                let seed=91;
                for (let i=0;i<length;i++) {
                    seed=(seed*16807)%2147483647;
                    data[i]=seed/1073741823.5-1;
                }
            }
            if (this.context.state==='suspended') this.context.resume().catch(()=>{});
            this.loadSamples();
        } catch (_) { /* Visual cues are always present. */ }
    }
    // Recorded cues (CC0, see ASSET_LICENSES.md). Loaded once per context; until a
    // buffer is decoded, or if loading fails, its cue falls back to synthesis.
    loadSamples() {
        const ctx=this.context, get=typeof window!=='undefined' && window.fetch;
        if (this.samples || !ctx || !get || !ctx.decodeAudioData) return;
        this.samples={};
        for (const [key,url] of Object.entries(CaptureAudio.SAMPLES)) {
            get.call(window,url).then(r=>r.ok?r.arrayBuffer():Promise.reject(r.status))
                .then(data=>new Promise((ok,fail)=>{ const p=ctx.decodeAudioData(data,ok,fail); if (p && p.then) p.then(ok,fail); }))
                .then(buffer=>{ if (!this.dead && this.context===ctx) this.samples[key]=buffer; })
                .catch(()=>{ /* synthesized fallback stays */ });
        }
    }
    // Play a decoded sample on the current bus; rate shifts timing (and pitch) slightly.
    sample(key,t,{rate=1,gain=1}={}) {
        const buffer=this.samples && this.samples[key];
        if (!buffer || this.voices.size>=CaptureAudio.VOICES) return false;
        const src=this.context.createBufferSource(), g=this.context.createGain();
        src.buffer=buffer;
        src.playbackRate.value=rate;
        g.gain.value=gain;
        src.connect(g).connect(this.bus);
        this.track(src,[g],null);
        src.start(t);
        return true;
    }
    // One owned source. Every node it creates is released when it ends, and the
    // positional chain it feeds is released with the last source using it.
    track(source,nodes,spot) {
        this.voices.add(source);
        if (spot) spot.refs++;
        source.onended=()=>{
            source.onended=null;
            this.voices.delete(source);
            source.disconnect();
            for (const n of nodes) n.disconnect();
            if (spot && --spot.refs<=0) this.release(spot);
        };
    }
    // Shared positional helper. pan -1..1, gain 0..1 (distance attenuation),
    // far 0..1 (dulls the top end and sends a little into the air echo).
    place({pan=0,gain=1,far=0}={},out=this.bus) {
        const ctx=this.context, g=this.lim(gain,0,1,1), f=this.lim(far,0,1,0), p=this.lim(pan,-1,1,0);
        const input=ctx.createGain(), lp=ctx.createBiquadFilter(), nodes=[input,lp];
        input.gain.value=g*(1-.3*f);
        lp.type='lowpass';
        lp.frequency.value=17000*Math.pow(1700/17000,f);
        lp.Q.value=.6;
        input.connect(lp);
        let tail=lp;
        if (p && ctx.createStereoPanner) {
            const panner=ctx.createStereoPanner();
            panner.pan.value=p;
            lp.connect(panner);
            tail=panner;
            nodes.push(panner);
        }
        tail.connect(out);
        if (f>.02 && this.air) {
            const send=ctx.createGain();
            send.gain.value=.45*f;
            lp.connect(send).connect(this.air);
            nodes.push(send);
        }
        const spot={input,nodes,refs:0};
        this.spots.add(spot);
        if (this._fresh) this._fresh.push(spot);
        return spot;
    }
    release(spot) {
        if (!this.spots.delete(spot)) return;
        for (const n of spot.nodes) n.disconnect();
    }
    // Run a cue; positional chains it created but never fed (voice cap) are freed at once.
    withSpots(fn) {
        const prev=this._fresh, fresh=this._fresh=[];
        try { fn(); } finally {
            this._fresh=prev;
            for (const s of fresh) if (!s.refs) this.release(s);
        }
    }
    envelope(gain,t,peak,attack,decay,hold=0) {
        const top=Math.max(.0002,peak);
        gain.gain.setValueAtTime(.0001,t);
        gain.gain.exponentialRampToValueAtTime(top,t+attack);
        if (hold>0) gain.gain.setValueAtTime(top,t+attack+hold);
        gain.gain.exponentialRampToValueAtTime(.0001,t+attack+hold+decay);
    }
    // Filtered noise burst: the body of shots, impacts, clicks, splashes and squelch.
    burst(t,{type='bandpass',hz=1200,q=1,sweep=0,peak=.5,attack=.002,decay=.12,rate=1,pan=0,s=null,out=this.bus}) {
        const ctx=this.context;
        if (this.voices.size>=CaptureAudio.VOICES) return;
        const src=ctx.createBufferSource(), filter=ctx.createBiquadFilter(), gain=ctx.createGain();
        src.buffer=this.noise;
        src.loop=true; // long swells outlast the noise buffer
        src.playbackRate.value=rate;
        filter.type=type;
        filter.frequency.setValueAtTime(Math.max(10,hz),t);
        if (sweep) filter.frequency.exponentialRampToValueAtTime(Math.max(10,sweep),t+attack+decay);
        filter.Q.value=q;
        this.envelope(gain,t,peak,attack,decay);
        let tail=gain;
        const nodes=[filter,gain];
        if (pan && ctx.createStereoPanner) {
            const p=ctx.createStereoPanner();
            p.pan.value=Math.max(-1,Math.min(1,pan));
            gain.connect(p);
            tail=p;
            nodes.push(p);
        }
        src.connect(filter).connect(gain);
        tail.connect(s?s.input:out);
        this.track(src,nodes,s);
        src.start(t,Math.random()*.3);
        src.stop(t+attack+decay+.05);
    }
    // Pitched body: thumps, servo whirs, zaps, chimes and terminal beeps.
    // path: [[seconds, hz], ...] exponential glide points; otherwise hz -> to.
    // hold keeps the peak before the decay; lp or bp (with q) filter the tone.
    tone(t,{wave='sine',hz=80,to=0,path=null,peak=.5,attack=.003,hold=0,decay=.15,lp=0,bp=0,q=1,pan=0,s=null,out=this.bus}) {
        const ctx=this.context;
        if (this.voices.size>=CaptureAudio.VOICES) return;
        const osc=ctx.createOscillator(), gain=ctx.createGain(), end=t+attack+hold+decay;
        osc.type=wave;
        osc.frequency.setValueAtTime(Math.max(1,hz),t);
        if (path) for (const [at,f] of path) osc.frequency.exponentialRampToValueAtTime(Math.max(1,f),t+at);
        else if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(1,to),end);
        this.envelope(gain,t,peak,attack,decay,hold);
        const nodes=[gain];
        if (lp || bp) {
            const filter=ctx.createBiquadFilter();
            filter.type=bp?'bandpass':'lowpass';
            filter.frequency.value=bp || lp;
            if (bp) filter.Q.value=q;
            osc.connect(filter).connect(gain);
            nodes.push(filter);
        } else osc.connect(gain);
        let tail=gain;
        if (pan && !s && ctx.createStereoPanner) {
            const p=ctx.createStereoPanner();
            p.pan.value=Math.max(-1,Math.min(1,pan));
            gain.connect(p);
            tail=p;
            nodes.push(p);
        }
        tail.connect(s?s.input:out);
        this.track(osc,nodes,s);
        osc.start(t);
        osc.stop(end+.05);
    }
    // A run of notes: list of [hz, delay]; o is shared tone options.
    notes(t,list,o) {
        for (const [hz,d] of list) this.tone(t+d,Object.assign({},o,{hz}));
    }
    // Radio squelch: band-limited hiss with a short key-up chirp.
    squelch(t,end=false) {
        this.burst(t,{hz:1900,q:2.4,peak:.16,attack:.004,decay:.09,rate:1.4});
        this.tone(t+.01,{wave:'square',hz:end?1180:1560,peak:.04,decay:.05,lp:2600});
    }
    play(type,opts) {
        const ctx=this.context;
        if (!ctx || this.dead || !this._volume || ctx.state!=='running') return;
        const sound=CaptureAudio.sounds[type];
        if (!sound) return;
        opts=opts && typeof opts==='object'?opts:{};
        // Inaudibly far positional cues and low-priority ticks under heavy load are skipped.
        if (opts.gain!=null && this.lim(opts.gain,0,1,1)<.01) return;
        if (CaptureAudio.LOW[type] && this.voices.size>=CaptureAudio.VOICES-10) return;
        const t=ctx.currentTime, gap=CaptureAudio.GAPS[type] || .09;
        // Distinct sources (an id, or a different direction) are limited separately.
        let key=type;
        if (opts.id!=null) key+='#'+opts.id;
        else if (CaptureAudio.SPATIAL[type] && opts.pan!=null) key+='@'+Math.round(this.lim(opts.pan,-1,1,0)*2);
        if (type==='announce') key+=':'+opts.kind;
        if (t-this.last[key]<gap) return;
        this.last[key]=t;
        // Sound travels: a far shot or blast is heard a moment after it happens.
        const at=CaptureAudio.TRAVEL[type] && opts.d>4?t+Math.min(.3,opts.d/343):t;
        if (CaptureAudio.PRIORITY[type]) this.steal(CaptureAudio.PRIORITY[type]);
        const route=CaptureAudio.VOICE[type]?this.voiceBus:CaptureAudio.HEAVY[type]?this.heavy:null, bus=this.bus;
        if (route) this.bus=route;
        try { this.withSpots(()=>sound.call(this,at,opts)); } finally { this.bus=bus; }
        const duck=CaptureAudio.DUCK[type];
        if (duck) this.duck(duck[0],duck[1]);
    }
    // Voice pool: make room for a priority cue by ending the oldest voices
    // (mostly fading tails). Their chains are released at once.
    steal(room) {
        let need=this.voices.size-(CaptureAudio.VOICES-room);
        for (const v of [...this.voices]) {
            if (need--<=0) break;
            try { v.stop(); } catch (_) { /* already stopped */ }
            if (v.onended) v.onended();
        }
    }
    // Lower the field under an announcement or a blast, then bring it back.
    duck(depth=.6,hold=.4) {
        const ctx=this.context, g=this.duckGain && this.duckGain.gain;
        if (!g || this.dead) return;
        const t=ctx.currentTime;
        if (t<(this.duckUntil||0) && depth>=(this.duckDepth||1)) return;
        this.duckUntil=t+hold;
        this.duckDepth=depth;
        g.cancelScheduledValues(t);
        g.setValueAtTime(Math.max(.05,g.value),t);
        g.setTargetAtTime(depth,t,.03);
        g.setTargetAtTime(1,t+hold,.22);
    }
    // Low health, called every frame: below LOW_HP the field dulls a little and a
    // heartbeat (voice bus, never muffled) quickens as health falls.
    vitals({hp=100,on=true}={}) {
        const ctx=this.context;
        if (!ctx || this.dead || ctx.state!=='running' || !this.muffle) return;
        const t=ctx.currentTime, h=this.lim(hp,0,100,100), low=!!on && h>0 && h<CaptureAudio.LOW_HP;
        const k=low?1-h/CaptureAudio.LOW_HP:0;
        const hz=low?5200-3400*k:OPEN;
        if (t>=(this.stunUntil||0) && Math.abs(hz-(this.hpHz||OPEN))>120) {
            this.hpHz=hz;
            this.muffle.frequency.cancelScheduledValues(t);
            this.muffle.frequency.setTargetAtTime(hz,t,low?.25:.4);
        }
        if (!low || !this._volume) { this.nextBeat=0; return; }
        if (t<(this.nextBeat||0)) return;
        this.nextBeat=t+.95-.4*k;
        const g=this._gentle?.5:1;
        this.tone(t+.02,{hz:58,to:38,peak:(.16+.14*k)*g,attack:.008,decay:.12,lp:140,out:this.voiceBus});
        this.tone(t+.17,{hz:52,to:34,peak:(.1+.1*k)*g,attack:.008,decay:.14,lp:120,out:this.voiceBus});
    }
    // Peak of the output over the analyser window, 0..1+ (1 = 0 dBFS). For QA and tests.
    peak() {
        if (!this.meter) return 0;
        const data=this._meterData || (this._meterData=new Float32Array(this.meter.fftSize));
        this.meter.getFloatTimeDomainData(data);
        let m=0;
        for (let i=0;i<data.length;i++) { const a=Math.abs(data[i]); if (a>m) m=a; }
        return m;
    }
    // Facility bed: wind, sea surf breathing in slow irregular swells, a faint
    // facility hum and, indoors, a ventilation rumble. Sparse randomized events
    // (gulls, a buoy bell or foghorn, distant robot servos and far energy zaps
    // when the match is busy) come from one owned scheduler. Call every frame with
    // the wanted state; it only acts on changes. intensity 0..1 (match activity),
    // duck while reading, indoor ducks wind and sea, sea 0..1 is shore proximity.
    ambience({on=false,intensity=0,duck=false,indoor=false,sea=.3}={}) {
        const ctx=this.context;
        const live=on && ctx && !this.dead && this._volume>0 && ctx.state==='running';
        this.mood={intensity:this.lim(intensity,0,1,0),duck:!!duck,indoor:!!indoor,sea:this.lim(sea,0,1,.3)};
        if (!live) {
            if (this.bed) this.stopAmbience();
            return;
        }
        if (!this.bed) this.buildBed();
        const m=this.mood;
        this.level('bed',this.bed.gain,(.55+.3*m.intensity)*(m.duck?.4:1),.6);
        this.level('outdoor',this.outdoor.gain,m.indoor?.12:1,.5);
        this.level('vent',this.vent.gain,m.indoor?1:0,.5);
        this.level('sea',this.seaGain.gain,.03+.11*m.sea,1.2);
    }
    level(key,param,v,lag) {
        const levels=this.levels || (this.levels={});
        if (levels[key]!==undefined && Math.abs(v-levels[key])<=.005) return;
        levels[key]=v;
        param.setTargetAtTime(v,this.context.currentTime,lag);
    }
    buildBed() {
        const ctx=this.context, t=ctx.currentTime, sources=[], nodes=[];
        const gain=v=>{ const g=ctx.createGain(); g.gain.value=v; nodes.push(g); return g; };
        const filter=(type,hz,q)=>{
            const f=ctx.createBiquadFilter();
            f.type=type;
            f.frequency.value=hz;
            if (q) f.Q.value=q;
            nodes.push(f);
            return f;
        };
        const noise=rate=>{
            const n=ctx.createBufferSource();
            n.buffer=this.noise;
            n.loop=true;
            n.playbackRate.value=rate;
            sources.push(n);
            return n;
        };
        const osc=(type,hz)=>{ const o=ctx.createOscillator(); o.type=type; o.frequency.value=hz; sources.push(o); return o; };
        const bed=this.bed=ctx.createGain();
        bed.gain.setValueAtTime(.0001,t);
        bed.connect(this.bus);
        const outdoor=this.outdoor=gain(1);
        outdoor.connect(bed);
        // Wind: looping noise through a low band; the scheduler varies the gusts.
        const air=noise(.35);
        const gust=this.gust=gain(.08);
        air.connect(filter('lowpass',420)).connect(gust).connect(outdoor);
        // Ventilation: the same noise far lower, plus a soft fan fundamental. Indoors only.
        const vent=this.vent=gain(0);
        vent.connect(bed);
        air.connect(filter('lowpass',230,.8)).connect(gain(.11)).connect(vent);
        osc('sine',47).connect(gain(.016)).connect(vent);
        // Sea surf: low wash plus a foam band, swelling with two slow, unrelated LFOs.
        const surf=noise(.5), swell=gain(.55), sea=this.seaGain=gain(.06);
        surf.connect(filter('lowpass',520,.4)).connect(swell);
        surf.connect(filter('bandpass',1500,.6)).connect(gain(.14)).connect(swell);
        swell.connect(sea).connect(outdoor);
        osc('sine',.064+Math.random()*.014).connect(gain(.3)).connect(swell.gain);
        osc('sine',.105+Math.random()*.02).connect(gain(.2)).connect(swell.gain);
        // Facility hum: a soft transformer tone and a barely-there electrical buzz.
        const hum=gain(1);
        hum.connect(bed);
        osc('triangle',58).connect(filter('lowpass',240)).connect(gain(.012)).connect(hum);
        osc('sawtooth',116).connect(filter('bandpass',1400,6)).connect(gain(.0022)).connect(hum);
        for (const s of sources) s.start(t);
        this.bedSources=sources;
        this.bedNodes=nodes;
        this.scheduleAmbience();
    }
    scheduleAmbience() {
        clearTimeout(this.ambTimer);
        const k=this.mood?this.mood.intensity:0;
        this.ambTimer=setTimeout(()=>{
            this.ambTimer=0;
            if (this.dead || !this.bed || !this.context || this.context.state!=='running') return;
            this.withSpots(()=>this.distant(this.context.currentTime+.05,this.mood.intensity));
            this.scheduleAmbience();
        },(1400+Math.random()*4200)/(1+k*1.6));
    }
    // One sparse background event, chosen at random. Quiet, far and panned wide.
    distant(t,k) {
        const pan=Math.random()*1.6-.8, roll=Math.random(), inside=this.mood && this.mood.indoor;
        if (this.voices.size>=CaptureAudio.VOICES-12) return;
        this.gust.gain.setTargetAtTime(.05+Math.random()*.07,t,1.5);
        // Probabilities per tick; ticks come faster when busy, so calm events are scaled down.
        const gull=.14/(1+.9*k), coast=gull+.05/(1+k), servo=coast+.1+.3*k, zap=servo+(k>.35?.32*k:0);
        if (roll<gull) {
            if (inside) this.drip(t,pan); else this.gull(t,pan);
        } else if (roll<coast) {
            if (Math.random()<.6) this.buoy(t,pan); else this.foghorn(t,pan);
        } else if (roll<servo) this.servo(t,pan,k);
        else if (roll<zap) this.zaps(t,pan,k);
    }
    // A seagull: two to four nasal "kee-ow" calls gliding up then down.
    gull(t,pan) {
        const s=this.place({pan,gain:.9,far:.55+Math.random()*.35},this.outdoor);
        const n=2+Math.floor(Math.random()*3), base=1050+Math.random()*250;
        let at=t;
        for (let i=0;i<n;i++) {
            const f=base*(1-.04*i), len=.22+Math.random()*.1;
            this.tone(at,{wave:'sawtooth',hz:f,path:[[.05,f*1.6],[len,f*1.05]],peak:.011,attack:.03,hold:.04,decay:len-.03,bp:2100,q:1.6,s});
            at+=len+.08+Math.random()*.12;
        }
    }
    // A buoy bell rocking twice: soft inharmonic partials with a long ring.
    buoy(t,pan) {
        const s=this.place({pan,gain:.8,far:.8},this.outdoor), f=410+Math.random()*60, gap=1.1+Math.random()*.6;
        [[0,1],[gap,.7]].forEach(([d,k])=>{
            this.tone(t+d,{hz:f,peak:.016*k,attack:.004,decay:2.2,s});
            this.tone(t+d,{hz:f*2.41,peak:.006*k,attack:.003,decay:1.2,s});
            this.tone(t+d,{hz:f*3.93,peak:.003*k,attack:.002,decay:.5,s});
        });
    }
    // A far foghorn: two low reeds, slow to swell, very quiet.
    foghorn(t,pan) {
        const s=this.place({pan,gain:.9,far:.9},this.outdoor);
        this.tone(t,{wave:'sawtooth',hz:92,to:88,peak:.022,attack:.35,hold:1.3,decay:.9,lp:380,s});
        this.tone(t,{wave:'sawtooth',hz:138,to:131,peak:.012,attack:.4,hold:1.2,decay:.8,lp:420,s});
    }
    // Indoors: a water drip somewhere in the hall.
    drip(t,pan) {
        const s=this.place({pan,gain:.8,far:.4},this.bed), f=1300+Math.random()*500;
        this.tone(t,{hz:f,to:f*1.7,peak:.012,attack:.002,decay:.05,s});
    }
    // A distant training robot moving: servo whine and a soft clank.
    servo(t,pan,k) {
        const s=this.place({pan,gain:.7+.3*k,far:.75},this.bed), f=220+Math.random()*120;
        this.tone(t,{wave:'sawtooth',hz:f,path:[[.18,f*1.7],[.45,f*1.2]],peak:.012,attack:.05,hold:.15,decay:.25,lp:900,s});
        this.burst(t+.47,{hz:1800,q:4,peak:.018,attack:.002,decay:.04,s});
    }
    // Far energy-blaster exchange: a few faint falling zaps.
    zaps(t,pan,k) {
        const s=this.place({pan,gain:.5+.4*k,far:.92},this.bed), n=2+Math.floor(Math.random()*3);
        let at=t;
        for (let i=0;i<n;i++) {
            const f=1300+Math.random()*500;
            this.tone(at,{hz:f,to:f*.25,peak:.025,attack:.002,decay:.09,s});
            this.burst(at,{hz:2400,q:1.5,sweep:800,peak:.012,attack:.002,decay:.05,s});
            at+=.12+Math.random()*.18;
        }
    }
    // Concrete-room character while sheltered. Built on first entry, then only
    // the send level changes. Called every frame; acts on changes.
    room(on) {
        const ctx=this.context;
        on=!!on && !!ctx && !this.dead;
        if (on===!!this.inside || !ctx || this.dead) return;
        this.inside=on;
        if (on && !this.verb) {
            const rate=ctx.sampleRate, length=Math.floor(rate*.75);
            const impulse=ctx.createBuffer(2,length,rate);
            for (let ch=0;ch<2;ch++) {
                const data=impulse.getChannelData(ch);
                let seed=17+ch*31;
                for (let i=0;i<length;i++) {
                    seed=(seed*16807)%2147483647;
                    const t=i/rate;
                    // Dense hard-wall decay plus two early slaps off the close walls.
                    const slap=(Math.abs(t-.011-ch*.004)<.0015 || Math.abs(t-.027+ch*.003)<.0015)?.7:0;
                    data[i]=((seed/1073741823.5-1)*Math.exp(-t*8.5)+slap)*.6;
                }
            }
            const send=ctx.createGain(), conv=ctx.createConvolver(), tone=ctx.createBiquadFilter();
            send.gain.value=0;
            conv.buffer=impulse;
            tone.type='lowpass';
            tone.frequency.value=3600;
            this.bus.connect(send);
            send.connect(conv).connect(tone).connect(this.comp);
            this.verb={send,nodes:[conv,tone]};
        }
        if (this.verb) this.verb.send.gain.setTargetAtTime(on?.5:0,ctx.currentTime,.12);
    }
    // Warehouse/lab hall character: a lighter send into a larger, smoother space
    // than room(). Built on first entry, then only the send level changes.
    indoor(on) {
        const ctx=this.context;
        on=!!on && !!ctx && !this.dead;
        if (on===!!this.inHall || !ctx || this.dead) return;
        this.inHall=on;
        if (on && !this.hall) {
            const rate=ctx.sampleRate, length=Math.floor(rate*1.9);
            const impulse=ctx.createBuffer(2,length,rate);
            const early=[.019,.034,.052,.071];
            for (let ch=0;ch<2;ch++) {
                const data=impulse.getChannelData(ch);
                let seed=53+ch*29;
                for (let i=0;i<length;i++) {
                    seed=(seed*16807)%2147483647;
                    const t=i/rate;
                    let ref=0;
                    for (let e=0;e<early.length;e++) if (Math.abs(t-early[e]-(ch?.003*(e+1):0))<.001) ref=.45/(e+1);
                    // Soft onset, long smooth tail: a big room, not a cave.
                    data[i]=((seed/1073741823.5-1)*Math.min(1,t/.025)*Math.exp(-t*3.1)+ref)*.35;
                }
            }
            const send=ctx.createGain(), conv=ctx.createConvolver(), low=ctx.createBiquadFilter(), high=ctx.createBiquadFilter();
            send.gain.value=0;
            conv.buffer=impulse;
            low.type='highpass';
            low.frequency.value=220;
            high.type='lowpass';
            high.frequency.value=5200;
            this.bus.connect(send);
            send.connect(conv).connect(low).connect(high).connect(this.comp);
            this.hall={send,nodes:[conv,low,high]};
        }
        if (this.hall) this.hall.send.gain.setTargetAtTime(on?.32:0,ctx.currentTime,.25);
    }
    // Close blast or heavy hit: muffle everything briefly and ring the ears.
    // level 0..1 sets depth and length (about 1.5 to 2.5 s). Never stacks.
    stun(level=1) {
        const ctx=this.context;
        if (!ctx || this.dead || ctx.state!=='running' || !this.muffle) return;
        const t=ctx.currentTime, k=Math.max(0,Math.min(1,level)), length=1.5+k;
        if (t<(this.stunUntil||0)-.6) return;
        this.stunUntil=t+length;
        this.hpHz=OPEN;   // the low-health dulling is set again once the stun has passed
        const f=this.muffle.frequency;
        f.cancelScheduledValues(t);
        f.setValueAtTime(Math.max(40,f.value),t);
        f.exponentialRampToValueAtTime(900-500*k,t+.04);
        f.setValueAtTime(900-500*k,t+length*.3);
        f.exponentialRampToValueAtTime(OPEN,t+length);
        if (!this._volume || this._gentle) return;
        // Ring: two close sines beating softly, capped well below the mix.
        const peak=Math.min(.03,.018+.012*k);
        this.tone(t+.02,{hz:3650,peak,attack:.06,decay:length,out:this.comp});
        this.tone(t+.02,{hz:3712,peak:peak*.6,attack:.1,decay:length*.85,out:this.comp});
    }
    stopAmbience() {
        clearTimeout(this.ambTimer);
        this.ambTimer=0;
        if (this.bedSources) for (const s of this.bedSources) {
            try { s.stop(); } catch (_) { /* already stopped */ }
            s.disconnect();
        }
        if (this.bedNodes) for (const n of this.bedNodes) n.disconnect();
        if (this.bed) this.bed.disconnect();
        this.bed=this.outdoor=this.vent=this.seaGain=this.gust=this.bedSources=this.bedNodes=this.levels=null;
    }
    dispose() {
        this.stopAmbience();
        this.dead=true;
        for (const v of [...this.voices]) {
            try { v.stop(); } catch (_) { /* already stopped */ }
            if (v.onended) v.onended();
            else v.disconnect();
        }
        this.voices.clear();
        for (const s of [...this.spots]) this.release(s);
        for (const r of [this.verb,this.hall]) if (r) {
            r.send.disconnect();
            for (const n of r.nodes) n.disconnect();
        }
        if (this.airNodes) for (const n of this.airNodes) n.disconnect();
        for (const n of [this.air,this.bus,this.muffle,this.duckGain,this.heavy,this.voiceBus,this.comp,this.limiter,this.trim,
            this.master,this.meter]) if (n) n.disconnect();
        if (this.context) this.context.close().catch(()=>{});
        this.context=this.master=this.bus=this.muffle=this.comp=this.noise=this.verb=this.hall=this.air=this.airNodes=this.samples=null;
        this.duckGain=this.heavy=this.voiceBus=this.limiter=this.trim=this.meter=null;
    }
}
CaptureAudio.VOICES=40;
// Recorded cues, by sound key.
CaptureAudio.SAMPLES={reload:'assets/capture-point/audio/rifle-reload.wav'};
CaptureAudio.LOW_HP=35;
// Cues heard later with distance (speed of sound; needs opts.d in metres).
CaptureAudio.TRAVEL={ally:1,bot:1,blast:1,holoFlash:1,impact:1,botDown:1,bounce:1,rocket:1};
// Cues routed through the heavy gain (lowered by the reduced-intensity option).
CaptureAudio.HEAVY={shoot:1,ally:1,bot:1,blast:1,holoFlash:1,kill:1,hurt:1,storm:1,rocket:1,botDown:1,impact:1};
// Announcer, stings and confirmations: voice bus, clear of muffle and ducking.
CaptureAudio.VOICE={announce:1,captured:1,lost:1,contested:1,streak:1,medal:1,win:1,alarm:1,hpMove:1,bank:1,wave:1,
    join:1,ping:1,core:1,marker:1,headshot:1,correct:1,wrong:1,count:1,go:1};
// Priority cues and how many voices they may reclaim from the pool.
CaptureAudio.PRIORITY={announce:6,captured:6,lost:6,kill:4,marker:2,headshot:3,hurt:3,blast:6,hpMove:6,wave:6,bank:4,shoot:3};
// Field ducking: [level, hold seconds].
CaptureAudio.DUCK={announce:[.55,.7],captured:[.6,.6],lost:[.6,.6],hpMove:[.55,.8],wave:[.5,.9],bank:[.7,.4],blast:[.75,.25],win:[.5,1.4]};
// Minimum seconds between two plays of one cue (per source key); default .09.
CaptureAudio.GAPS={shoot:.05,marker:.04,headshot:.04,ally:.06,impact:.06,step:.2,whiz:.07,
    bot:.05,botStep:.12,botHit:.04,botCharge:.1,botAlert:.15,botDown:.08,
    capturing:.12,score:.03,ui:.04,uiHover:.04,medal:.15,studyStreak:.1,announce:.3,
    captured:.3,lost:.3,contested:.3,streak:.3,respawn:.3,regen:.4};
// Positional cues: rate limits are kept per rough direction (or per opts.id).
CaptureAudio.SPATIAL={ally:1,bot:1,botCharge:1,botAlert:1,botStep:1,botDown:1,botHit:1};
// Dropped first when many voices are already sounding.
CaptureAudio.LOW={botStep:1,step:1,uiHover:1,score:1,capturing:1};
// Robot footfalls per chassis: servo [hz,to,peak,decay], thud [hz,to,peak,decay], clank [hz,q,peak].
CaptureAudio.STEPS={
    striker:{servo:[190,270,.018,.06],thud:[110,48,.12,.07],clank:[2800,6,.04]},
    spark:{servo:[340,500,.012,.04],thud:[170,80,.06,.04],clank:[4200,7,.025]},
    sentinel:{servo:[95,140,.028,.12],thud:[70,32,.24,.13],clank:[1500,5,.06]},
    longshot:{servo:[230,330,.015,.06],thud:[120,55,.1,.06],clank:[3300,6,.035]}
};
CaptureAudio.sounds={
    // Player weapon report. kit 0: balanced assault rifle (hard transient,
    // cracking body, chest punch, bolt and slap-back). kit 1: light compact
    // carbine, short and bright so ~11 rounds/s never tires the ear. kit 2:
    // precision marksman rifle, a deep crack with a long rolling echo.
    shoot(t,{kit=0}) {
        const v=.92+Math.random()*.16, side=Math.random()<.5?-1:1, k=Math.round(this.lim(kit,0,2,0));
        if (k===1) {
            this.burst(t,{type:'highpass',hz:4200,peak:.42,attack:.0005,decay:.014,rate:1.8*v});
            this.burst(t,{hz:2300*v,q:.7,sweep:650,peak:.62,attack:.0006,decay:.05,rate:1.2*v});
            this.tone(t,{hz:230*v,to:70,peak:.55,attack:.001,decay:.045});
            this.burst(t+.003,{type:'lowpass',hz:900,sweep:180,peak:.2,attack:.002,decay:.07,rate:.9});
            this.burst(t+.05,{type:'lowpass',hz:1600,sweep:380,peak:.05,attack:.004,decay:.12,rate:.7,pan:.4*side});
            return;
        }
        if (k===2) {
            this.burst(t,{type:'highpass',hz:2600,peak:.7,attack:.0005,decay:.03,rate:1.4*v});
            this.burst(t,{hz:1050*v,q:.55,sweep:200,peak:1,attack:.0008,decay:.13,rate:.85*v});
            this.tone(t,{hz:118*v,to:32,peak:1,attack:.001,decay:.17});
            this.tone(t,{wave:'triangle',hz:58,to:27,peak:.45,attack:.002,decay:.3,lp:180});
            this.burst(t+.004,{type:'lowpass',hz:420,sweep:70,peak:.5,attack:.004,decay:.34,rate:.7});
            this.burst(t+.045,{hz:3600,q:6,peak:.07,attack:.001,decay:.03});
            this.burst(t+.11,{type:'lowpass',hz:950,sweep:180,peak:.2,attack:.008,decay:.75,rate:.5,pan:.55*side});
            this.burst(t+.3,{type:'lowpass',hz:650,sweep:130,peak:.1,attack:.015,decay:.95,rate:.42,pan:-.6*side});
            this.burst(t+.58,{type:'lowpass',hz:460,sweep:110,peak:.045,attack:.02,decay:1,rate:.38,pan:.3*side});
            return;
        }
        this.burst(t,{type:'highpass',hz:3200,peak:.6,attack:.0005,decay:.02,rate:1.6*v});
        this.burst(t,{hz:1500*v,q:.6,sweep:320,peak:.9,attack:.0008,decay:.085,rate:v});
        this.tone(t,{wave:'sine',hz:160*v,to:44,peak:.95,attack:.001,decay:.085});
        this.tone(t,{wave:'triangle',hz:72,to:36,peak:.35,attack:.002,decay:.16,lp:220});
        this.burst(t+.004,{type:'lowpass',hz:520,sweep:90,peak:.42,attack:.003,decay:.2,rate:.8});
        this.burst(t+.038,{hz:4200,q:7,peak:.09,attack:.001,decay:.022});
        this.burst(t+.085,{type:'lowpass',hz:1100,sweep:220,peak:.14,attack:.006,decay:.42,rate:.55,pan:.5*side});
        this.burst(t+.2,{type:'lowpass',hz:700,sweep:160,peak:.06,attack:.01,decay:.5,rate:.45,pan:-.6*side});
    },
    // A teammate's shot, further away and duller, flavoured by their kit.
    // Without opts.far, distance dulling is derived from gain as before.
    ally(t,o) {
        const g=this.lim(o.gain,.05,1,1), k=Math.round(this.lim(o.kit,0,2,0));
        const s=this.place({pan:o.pan,gain:g,far:o.far!=null?o.far:(1-g)*.6});
        if (k===1) {
            this.burst(t,{type:'lowpass',hz:1900,sweep:400,peak:.16,attack:.002,decay:.08,s});
            this.burst(t,{type:'highpass',hz:3000,peak:.05,attack:.001,decay:.02,s});
            this.tone(t,{hz:130,to:60,peak:.12,decay:.05,s});
        } else if (k===2) {
            this.burst(t,{type:'lowpass',hz:1100,sweep:180,peak:.24,attack:.002,decay:.2,s});
            this.burst(t,{type:'highpass',hz:2000,peak:.06,attack:.001,decay:.035,s});
            this.tone(t,{hz:70,to:32,peak:.22,decay:.16,s});
            this.burst(t+.12,{type:'lowpass',hz:700,sweep:150,peak:.06,attack:.01,decay:.5,rate:.5,s});
        } else {
            this.burst(t,{type:'lowpass',hz:1500,sweep:260,peak:.2,attack:.002,decay:.14,s});
            this.burst(t,{type:'highpass',hz:2200,peak:.06,attack:.001,decay:.03,s});
            this.tone(t,{hz:90,to:45,peak:.16,decay:.1,s});
        }
    },
    // Robot energy-blaster bolt. chassis: striker (zap with body), spark (light
    // chirp-zap), sentinel (heavy low pulse), longshot (0.17 s charge whine, then
    // a sharp discharge). team blue is a touch brighter and cleaner, red grittier.
    bot(t,o) {
        const s=this.place(o), red=o.team!=='blue', p=red?.95:1.06, f=red?.85:1.2;
        switch (o.chassis) {
        case 'spark':
            this.tone(t,{wave:'triangle',hz:2500*p,to:850*p,peak:.07,attack:.001,decay:.06,s});
            this.tone(t,{hz:3300*p,to:1700*p,peak:.03,attack:.001,decay:.035,s});
            this.burst(t,{type:'highpass',hz:4200,peak:.03,attack:.001,decay:.015,s});
            if (red) this.burst(t,{hz:1800,q:4,peak:.025,attack:.001,decay:.03,s});
            break;
        case 'sentinel':
            this.tone(t,{hz:210*p,to:52,peak:.24,attack:.003,decay:.22,s});
            this.tone(t,{wave:'sawtooth',hz:170*p,to:65,peak:.06,attack:.003,decay:.2,lp:650*f,s});
            this.tone(t,{wave:'triangle',hz:440*p,to:110,peak:.04,attack:.002,decay:.12,lp:1600*f,s});
            this.burst(t,{type:'lowpass',hz:650,sweep:120,peak:.12,attack:.004,decay:.24,rate:.7,s});
            if (red) this.burst(t,{hz:900,q:2,peak:.04,attack:.003,decay:.1,rate:.6,s});
            break;
        case 'longshot': {
            const d=.17;
            this.tone(t,{wave:'triangle',hz:450*p,path:[[d,1900*p]],peak:.025,attack:d-.02,decay:.02,lp:3600*f,s});
            this.tone(t+d,{wave:'square',hz:3000*p,to:380*p,peak:.06,attack:.001,decay:.11,lp:4200*f,s});
            this.burst(t+d,{type:'highpass',hz:3200,peak:.09,attack:.0008,decay:.025,s});
            this.tone(t+d,{hz:170,to:58,peak:.13,attack:.002,decay:.12,s});
            this.burst(t+d,{hz:1600,q:.8,sweep:400,peak:.05,attack:.002,decay:.09,s});
            if (red) this.tone(t+d,{wave:'sawtooth',hz:1500*p,to:190,peak:.02,attack:.002,decay:.1,lp:1500,s});
            break;
        }
        default: // striker
            this.tone(t,{wave:'square',hz:1350*p,to:240*p,peak:.07,attack:.002,decay:.12,lp:2800*f,s});
            this.tone(t,{hz:820*p,to:170*p,peak:.1,attack:.002,decay:.1,s});
            this.burst(t,{hz:2600*p,q:1.2,sweep:700,peak:.06,attack:.001,decay:.05,s});
            this.tone(t,{hz:140,to:55,peak:.14,attack:.002,decay:.08,s});
            if (red) this.tone(t,{wave:'sawtooth',hz:675*p,to:120,peak:.025,attack:.002,decay:.1,lp:1400,s});
            else this.tone(t,{hz:2700,to:1500,peak:.015,attack:.001,decay:.04,s});
        }
    },
    // Fairness telegraph: a ~0.35 s rising whine before a robot opens fire.
    botCharge(t,o) {
        const s=this.place(o);
        this.tone(t,{wave:'triangle',hz:360,path:[[.33,1500]],peak:.035,attack:.3,decay:.06,lp:3200,s});
        this.tone(t,{hz:720,path:[[.33,3000]],peak:.01,attack:.3,decay:.05,s});
        this.burst(t,{hz:700,sweep:2800,q:1.5,peak:.02,attack:.3,decay:.05,rate:.8,s});
    },
    // "Spotted you": a two-note electronic chirp, one per chassis.
    botAlert(t,o) {
        const s=this.place(o);
        switch (o.chassis) {
        case 'spark':
            this.notes(t,[[1568,0],[2093,.06]],{wave:'triangle',peak:.045,attack:.002,decay:.04,s});
            break;
        case 'sentinel':
            this.notes(t,[[392,0],[294,.12]],{wave:'square',peak:.05,attack:.004,decay:.09,lp:1100,s});
            break;
        case 'longshot':
            this.tone(t,{hz:1047,peak:.04,attack:.003,decay:.06,s});
            this.tone(t+.1,{hz:1047,to:1568,peak:.04,attack:.003,decay:.1,s});
            break;
        default:
            this.notes(t,[[880,0],[1320,.09]],{wave:'square',peak:.04,attack:.003,decay:.06,lp:2600,s});
        }
        this.burst(t,{hz:2400,q:3,peak:.02,attack:.002,decay:.02,s});
    },
    // Robot footfall: servo whirr, then a metallic foot thud and clank.
    botStep(t,o) {
        const s=this.place(o);
        const kinds=CaptureAudio.STEPS, cfg=Object.prototype.hasOwnProperty.call(kinds,o.chassis)?kinds[o.chassis]:kinds.striker;
        const [sh,st,sp,sd]=cfg.servo, [th,tt,tp,td]=cfg.thud, [ch,cq,cp]=cfg.clank, d=sd*.5;
        this.tone(t,{wave:'sawtooth',hz:sh,to:st,peak:sp,attack:.01,decay:sd,lp:900,s});
        this.tone(t+d,{hz:th,to:tt,peak:tp,attack:.003,decay:td,s});
        this.burst(t+d,{hz:ch*(.95+Math.random()*.1),q:cq,peak:cp,attack:.001,decay:.03,s});
        this.tone(t+d,{wave:'triangle',hz:ch*.22,peak:.012,attack:.002,decay:.05,s});
        if (o.chassis==='sentinel') this.burst(t+d,{type:'lowpass',hz:300,peak:.08,attack:.003,decay:.1,rate:.6,s});
    },
    // Robot shutdown: a power-down whine, soft digital shimmer and crackle as the
    // hologram dissolves, then a gentle settle thud. Never violent.
    botDown(t,o) {
        const s=this.place(o), p={sentinel:.6,spark:1.4}[o.chassis] || 1, len=p>1?.5:.7;
        this.tone(t,{wave:'sawtooth',hz:900*p,to:80*p,peak:.04,attack:.01,decay:len,lp:1800,s});
        this.tone(t,{hz:620*p,to:55*p,peak:.035,attack:.01,decay:len*.9,s});
        for (let i=0;i<4;i++) {
            this.tone(t+.06+i*.07+Math.random()*.03,{hz:2000+Math.random()*2600,peak:.012,attack:.002,decay:.08,s});
        }
        for (let i=0;i<2;i++) this.burst(t+.1+Math.random()*.35,{type:'highpass',hz:3500,peak:.03,attack:.001,decay:.012,s});
        this.burst(t,{hz:5000,q:2,sweep:2500,peak:.025,attack:.05,decay:.45,s});
        const at=t+len*.65;
        this.tone(at,{hz:90*Math.min(1,p),to:38,peak:p<1?.24:.16,attack:.004,decay:.18,s});
        this.burst(at,{type:'lowpass',hz:420,sweep:120,peak:.07,attack:.004,decay:.2,rate:.6,s});
    },
    // Our round striking a robot: a bright metallic ping.
    botHit(t,o) {
        const s=this.place(o), v=.95+Math.random()*.1;
        this.burst(t,{hz:3800*v,q:8,peak:.08,attack:.001,decay:.03,s});
        this.tone(t,{wave:'triangle',hz:1900*v,to:1750*v,peak:.05,attack:.001,decay:.12,s});
        this.tone(t,{hz:2900*v,peak:.03,attack:.001,decay:.08,s});
    },
    // Rounds striking something near you, by surface: a machine or steel rings,
    // concrete cracks and sheds grit, wood thocks, earth thuds, water plips.
    // Positional when pan/gain are given.
    impact(t,o={}) {
        const s=o.pan!=null?this.place(o):null, r=Math.random();
        switch (o.surface) {
        case 'concrete': case 'gravel':
            this.burst(t,{type:'highpass',hz:2400,peak:.16,attack:.0006,decay:.02,s});
            this.burst(t,{hz:1300+r*500,q:1.2,sweep:500,peak:.14,attack:.001,decay:.06,rate:.8,s});
            for (let i=0;i<3;i++) this.burst(t+.03+Math.random()*.09,{hz:3000+Math.random()*2500,q:4,peak:.025,attack:.001,decay:.012,s});
            break;
        case 'wood':
            this.tone(t,{wave:'triangle',hz:340+r*60,to:210,peak:.12,attack:.001,decay:.06,lp:1800,s});
            this.burst(t,{hz:900,q:2,peak:.1,attack:.001,decay:.05,rate:.7,s});
            break;
        case 'grass': case 'dirt':
            this.tone(t,{hz:110,to:55,peak:.1,attack:.002,decay:.06,lp:300,s});
            this.burst(t+.004,{hz:1700,q:.6,sweep:600,peak:.08,attack:.006,decay:.12,rate:.6,s});
            break;
        case 'water':
            this.tone(t,{hz:900+r*300,to:2200,peak:.06,attack:.002,decay:.05,s});
            this.burst(t,{hz:1600,sweep:4200,q:1,peak:.07,attack:.006,decay:.14,rate:.8,s});
            break;
        default: // metal and machines
            this.burst(t,{hz:3400,q:6,peak:.18,decay:.05,s});
            this.tone(t,{wave:'triangle',hz:620+r*80,to:380,peak:.07,decay:.08,s});
            this.tone(t+.002,{hz:2350+r*300,peak:.02,attack:.001,decay:.18,s});
        }
    },
    // Hit confirmation tick, kept short and bright.
    marker(t) {
        this.tone(t,{wave:'square',hz:2100,peak:.07,attack:.001,decay:.03,lp:5200});
        this.burst(t,{hz:5200,q:5,peak:.12,attack:.001,decay:.025});
    },
    // Headshot confirmation: the marker tick plus a ringing bell "ding".
    headshot(t) {
        this.tone(t,{wave:'square',hz:2400,peak:.055,attack:.001,decay:.03,lp:5600});
        this.burst(t,{hz:5600,q:5,peak:.1,attack:.001,decay:.025});
        this.tone(t+.03,{hz:3136,peak:.05,attack:.002,decay:.16});
        this.tone(t+.03,{hz:4699,peak:.014,attack:.002,decay:.09});
        this.tone(t+.03,{wave:'triangle',hz:1568,peak:.03,attack:.002,decay:.12});
    },
    // Neutralised: confirmation double-tick and a mechanical collapse.
    kill(t) {
        this.tone(t,{wave:'square',hz:1700,peak:.08,decay:.035,lp:5000});
        this.tone(t+.06,{wave:'square',hz:2300,peak:.08,decay:.05,lp:5000});
        this.burst(t+.02,{type:'lowpass',hz:900,sweep:120,peak:.36,attack:.004,decay:.38,rate:.7});
        this.tone(t+.02,{hz:70,to:34,peak:.5,decay:.3});
    },
    // A machine breaking apart further away.
    break(t) {
        this.burst(t,{type:'lowpass',hz:700,sweep:110,peak:.2,attack:.006,decay:.34,rate:.7});
        this.tone(t,{hz:60,to:32,peak:.22,decay:.25});
    },
    // Damage: a heavy body thud and muffled rumble.
    hurt(t) {
        this.tone(t,{hz:95,to:38,peak:.85,attack:.002,decay:.22});
        this.burst(t,{type:'lowpass',hz:420,sweep:90,peak:.42,attack:.003,decay:.28});
    },
    // Reload foley timed to the viewmodel (dur = the kit's reload seconds): release
    // click and magazine out as the hand reaches the well (.2), pouch rustle at the
    // belt (.48), magazine seated and slapped (.76), then the charging handle.
    // The recorded assault-rifle reload (1.5 s) is used when loaded, sped up or
    // slowed (within +-20%) toward the kit's reload time.
    reload(t,{dur=1.5,kit=0}={}) {
        if (this.sample('reload',t,{rate:this.lim(1.5/this.lim(dur,.4,4,1.5),.85,1.2,1),gain:.9})) return;
        const d=this.lim(dur,.4,4,1.5), k=Math.round(this.lim(kit,0,2,0)), light=k===1?.8:1;
        this.burst(t+.14*d,{hz:3600,q:7,peak:.09*light,attack:.001,decay:.025});
        this.burst(t+.2*d,{hz:2600,q:4,peak:.16*light,decay:.04});
        this.tone(t+.2*d+.02,{wave:'triangle',hz:k===2?360:420,peak:.06,decay:.05});
        this.burst(t+.46*d,{hz:900,q:.7,sweep:500,peak:.06,attack:.02,decay:.12,rate:.6});
        this.burst(t+.74*d,{hz:1800,q:5,peak:.2*light,decay:.05});
        this.tone(t+.74*d+.01,{wave:'triangle',hz:300,peak:.08,decay:.06});
        this.burst(t+.78*d,{type:'lowpass',hz:700,peak:.12,attack:.002,decay:.05,rate:.7});
        CaptureAudio.sounds.cock.call(this,t+.8*d);
    },
    // Charging handle: pulled back, then slammed home on a fresh round.
    cock(t) {
        this.burst(t,{hz:1300,q:4,peak:.2,attack:.003,decay:.06,rate:.9});
        this.tone(t,{wave:'triangle',hz:260,to:200,peak:.07,decay:.07});
        this.burst(t+.05,{hz:2400,q:2,sweep:1200,peak:.1,attack:.01,decay:.06});
        this.burst(t+.16,{hz:3400,q:3,peak:.34,attack:.0008,decay:.035});
        this.burst(t+.16,{type:'highpass',hz:5000,peak:.16,attack:.0005,decay:.015});
        this.tone(t+.16,{wave:'triangle',hz:190,to:120,peak:.16,decay:.08});
    },
    // Footstep by surface, heavier when sprinting, lighter when crouched. Indoors a
    // tight early reflection follows off the near wall.
    step(t,{run=false,side=1,soft=false,surface='concrete',indoor=false}) {
        const k=(run?1.35:1)*(soft?.55:1), sd=side<0?-1:1, r=Math.random();
        switch (surface) {
        case 'metal':
            this.tone(t,{hz:120,to:60,peak:.08*k,attack:.003,decay:.05,lp:300});
            this.burst(t+.004,{hz:2300+r*500,q:7,peak:.05*k,attack:.002,decay:.05,pan:.12*sd});
            this.tone(t+.004,{wave:'triangle',hz:470+r*60,to:455+r*60,peak:.022*k,attack:.002,decay:.12,lp:2200});
            this.tone(t+.004,{hz:1240+r*150,peak:.01*k,attack:.002,decay:.08});
            if (run) this.burst(t+.03,{hz:3900,q:8,peak:.02,attack:.002,decay:.03,pan:-.2*sd});
            break;
        case 'wood':
            this.tone(t,{hz:190,to:115,peak:.1*k,attack:.003,decay:.07,lp:700});
            this.burst(t+.004,{hz:850+r*200,q:3,peak:.05*k,attack:.002,decay:.045,rate:.7,pan:.12*sd});
            if (r<.15) this.tone(t+.02,{wave:'sawtooth',hz:240,to:290,peak:.006,attack:.03,decay:.14,lp:900});
            if (run) this.burst(t+.03,{hz:2400,q:2,peak:.02,attack:.002,decay:.03,pan:-.2*sd});
            break;
        case 'grass':
            this.tone(t,{hz:72,to:40,peak:.06*k,attack:.004,decay:.06,lp:180});
            this.burst(t,{hz:3200,q:.6,peak:.03*k,attack:.015,decay:.09,rate:.9,pan:.15*sd});
            this.burst(t+.01,{hz:1700,q:.5,peak:.025*k,attack:.01,decay:.07,rate:.6});
            if (run) this.burst(t+.02,{type:'highpass',hz:4500,peak:.012,attack:.02,decay:.08,pan:-.2*sd});
            break;
        case 'gravel':
            this.tone(t,{hz:85,to:44,peak:.09*k,attack:.004,decay:.055,lp:200});
            this.burst(t+.004,{hz:1100,q:1,peak:.04*k,attack:.003,decay:.07,rate:.6});
            for (let i=0;i<(run?5:4);i++) {
                this.burst(t+.004+Math.random()*.06,{hz:2400+Math.random()*2200,q:3,peak:.03*k,attack:.001,
                    decay:.012+Math.random()*.01,pan:(Math.random()-.5)*.4});
            }
            break;
        case 'water':
            this.tone(t,{hz:80,to:45,peak:.06*k,attack:.004,decay:.05,lp:180});
            this.burst(t,{hz:1200,sweep:3600,q:1,peak:.06*k,attack:.012,decay:.12,rate:.8,pan:.12*sd});
            this.burst(t+.01,{type:'highpass',hz:3500,peak:.022*k,attack:.01,decay:.15});
            this.tone(t+.07,{hz:1100+r*300,to:1900+r*400,peak:.014*k,attack:.002,decay:.035});
            this.tone(t+.11+r*.03,{hz:1400,to:2300,peak:.01*k,attack:.002,decay:.03});
            break;
        default: // concrete
            this.tone(t,{hz:88,to:46,peak:.11*k,attack:.004,decay:.06,lp:200});
            this.burst(t+.008,{hz:1500+r*700,q:1.1,peak:.055*k,attack:.004,decay:.07,rate:.6+Math.random()*.2,pan:.12*sd});
            if (run) this.burst(t+.03,{hz:3600,q:6,peak:.025,attack:.002,decay:.03,pan:-.2*sd});
        }
        if (indoor) {
            this.tone(t+.017,{hz:88,to:50,peak:.035*k,attack:.003,decay:.04,lp:200});
            this.burst(t+.017,{type:'lowpass',hz:1400,peak:.03*k,attack:.002,decay:.05,rate:.7,pan:-.25*sd});
        }
    },
    // A hostile bolt passing close: a fizzing, falling whoosh and a sharp snap,
    // panned to the side it went past. near 0..1 grows as it passes closer.
    whiz(t,{pan=0,near=1}) {
        const g=Math.max(.2,Math.min(1,near));
        this.burst(t,{type:'bandpass',hz:5200,q:2.5,sweep:1300,peak:.26*g,attack:.025,decay:.17,rate:1.3,pan});
        this.burst(t+.018,{type:'highpass',hz:3000,peak:.14*g,attack:.0008,decay:.025,pan});
        this.burst(t+.01,{hz:900,q:1.2,sweep:420,peak:.07*g,attack:.03,decay:.16,rate:.7,pan:pan*.6});
    },
    // Long breath let out after holding it on the sights.
    exhale(t) {
        this.burst(t,{hz:850,q:.7,sweep:420,peak:.13,attack:.14,decay:.62,rate:.55});
        this.burst(t+.05,{type:'highpass',hz:2600,peak:.035,attack:.12,decay:.45,rate:.8});
    },
    // Sliding on grit: a broad scrape that thins out, with a knee-down thump.
    slide(t) {
        this.tone(t,{hz:90,to:48,peak:.18,attack:.004,decay:.12,lp:220});
        this.burst(t,{hz:1300,q:.6,sweep:520,peak:.26,attack:.03,decay:.55,rate:.7});
        this.burst(t+.04,{hz:3800,q:2,peak:.06,attack:.02,decay:.42,rate:.9});
    },
    // Kit rustle on take-off and a heavier boot landing.
    jump(t) {
        this.burst(t,{hz:1700,q:.8,sweep:900,peak:.07,attack:.02,decay:.1,rate:.8});
    },
    land(t) {
        this.tone(t,{hz:80,to:40,peak:.22,attack:.003,decay:.1,lp:200});
        this.burst(t+.006,{hz:1400,q:1,peak:.09,attack:.003,decay:.09,rate:.6});
    },
    // Deploy countdown. The first call opens a rising swell under the beats.
    count(t,{n=3}) {
        if (n>=3) {
            this.burst(t,{hz:220,q:1.4,sweep:2600,peak:.16,attack:2.9,decay:.12,rate:.7});
            this.tone(t,{wave:'sawtooth',hz:55,to:110,peak:.06,attack:2.9,decay:.1,lp:600});
        }
        const hz={3:392,2:466,1:587}[n] || 392;
        this.tone(t,{hz:62,to:40,peak:.5,attack:.003,decay:.28});
        this.burst(t,{type:'lowpass',hz:300,peak:.18,attack:.004,decay:.22});
        this.tone(t,{wave:'square',hz,peak:.06,attack:.002,decay:.18,lp:2200});
        this.tone(t+.25,{hz:58,to:42,peak:.22,attack:.003,decay:.18});
    },
    // GO: the swell breaks into a heavy hit and a round is chambered.
    go(t) {
        this.tone(t,{hz:70,to:28,peak:.9,attack:.002,decay:.7});
        this.burst(t,{type:'lowpass',hz:900,sweep:80,peak:.5,attack:.003,decay:.8,rate:.6});
        this.burst(t,{hz:2400,q:.8,sweep:500,peak:.28,attack:.001,decay:.25});
        this.tone(t,{wave:'sawtooth',hz:110,peak:.06,attack:.01,decay:.6,lp:900});
        CaptureAudio.sounds.cock.call(this,t+.3);
    },
    // A single round pressed into the magazine.
    load(t) {
        this.burst(t,{hz:3600,q:5,peak:.2,attack:.001,decay:.03});
        this.tone(t+.01,{wave:'triangle',hz:900,to:700,peak:.06,decay:.05});
        this.burst(t+.05,{hz:2200,q:4,peak:.12,attack:.001,decay:.03});
    },
    lockMag(t) {
        CaptureAudio.sounds.load.call(this,t);
        this.burst(t+.29,{hz:1350,q:2,peak:.45,attack:.002,decay:.1});
        this.tone(t+.29,{wave:'triangle',hz:245,to:86,peak:.27,decay:.16});
        this.burst(t+.38,{hz:4250,q:4,peak:.35,attack:.001,decay:.06});
        this.tone(t+.38,{hz:1720,to:1640,peak:.055,decay:.23});
    },
    // Empty chamber.
    dry(t) {
        this.burst(t,{hz:3000,q:6,peak:.14,decay:.03});
    },
    // EMP device: charge whine, crack and low sweep.
    pulse(t) {
        this.tone(t,{wave:'sawtooth',hz:240,to:1400,peak:.05,attack:.02,decay:.25,lp:3000});
        this.burst(t+.24,{hz:2600,q:.7,sweep:300,peak:.5,attack:.002,decay:.5});
        this.tone(t+.24,{hz:110,to:30,peak:.7,decay:.6});
    },
    // Objective secured: low brass-like stinger.
    capture(t) {
        [[110,0],[164.8,.0],[220,.18],[277.2,.18],[329.6,.36]].forEach(([hz,d])=>{
            this.tone(t+d,{wave:'sawtooth',hz,peak:.08,attack:.03,decay:.7,lp:1100});
        });
        this.tone(t,{hz:55,to:40,peak:.5,attack:.01,decay:.9});
        this.burst(t,{type:'lowpass',hz:300,peak:.2,attack:.01,decay:.5});
    },
    // Mission complete: longer stinger.
    win(t) {
        [[110,0],[146.8,.0],[164.8,.25],[220,.25],[246.9,.5],[329.6,.5],[440,.85]].forEach(([hz,d])=>{
            this.tone(t+d,{wave:'sawtooth',hz,peak:.07,attack:.04,decay:1.1,lp:1400});
        });
        this.tone(t,{hz:55,to:41,peak:.6,attack:.02,decay:1.4});
    },
    // Boss phase or new wave: a low two-tone klaxon.
    alarm(t) {
        for (let i=0;i<2;i++) {
            this.tone(t+i*.28,{wave:'square',hz:330,to:220,peak:.05,attack:.01,decay:.22,lp:900});
        }
    },
    // Terminal answer accepted / rejected. Neutral, never harsh.
    correct(t) {
        this.tone(t,{wave:'square',hz:880,peak:.05,decay:.06,lp:3000});
        this.tone(t+.08,{wave:'square',hz:1320,peak:.05,decay:.12,lp:3000});
        this.burst(t+.08,{hz:2400,q:3,peak:.06,decay:.08});
    },
    wrong(t) {
        this.tone(t,{wave:'square',hz:240,peak:.05,decay:.12,lp:900});
        this.tone(t+.14,{wave:'square',hz:200,peak:.05,decay:.16,lp:900});
    },
    // Consecutive correct answers: a chime climbing a major pentatonic with the
    // streak (capped so it never gets piercing); every fifth adds a full chord.
    studyStreak(t,{n=2}) {
        n=Math.max(2,Math.round(this.lim(n,0,999,2)));
        const idx=Math.min(n-2,10), steps=[0,2,4,7,9], semis=12*Math.floor(idx/5)+steps[idx%5];
        const f=523.25*Math.pow(2,semis/12), bright=Math.min(1,(n-2)/10);
        this.tone(t,{hz:f,peak:.045,attack:.003,decay:.28});
        this.tone(t,{wave:'triangle',hz:f*2,peak:.008+.012*bright,attack:.002,decay:.16});
        this.tone(t+.06,{hz:f*1.5,peak:.03,attack:.003,decay:.25});
        if (n%5===0) {
            [1,1.25,1.5,2].forEach((r,i)=>this.tone(t+.1+i*.06,{wave:'triangle',hz:f*r,peak:.03,attack:.004,decay:.45,lp:5000}));
            this.burst(t+.1,{type:'highpass',hz:6500,peak:.018,attack:.03,decay:.35});
        }
    },
    // Capture in progress (call ~3-4 times a second): a subtle tick rising with progress.
    capturing(t,{progress=0,team='blue'}) {
        const p=this.lim(progress,0,1,0), hz=520*Math.pow(2,p*1.25);
        if (team==='blue') {
            this.tone(t,{wave:'triangle',hz,peak:.03,attack:.002,decay:.045});
            this.tone(t,{hz:hz*2,peak:.01,attack:.002,decay:.03});
        } else this.tone(t,{wave:'square',hz:hz*.75,peak:.025,attack:.002,decay:.05,lp:1400});
        this.burst(t,{hz:3000+2000*p,q:4,peak:.015,attack:.001,decay:.01});
    },
    // Our team took a station: a bright, triumphant short stinger.
    captured(t) {
        this.notes(t,[[523.25,0],[659.25,.07],[784,.14],[1046.5,.21]],{wave:'triangle',peak:.05,attack:.003,decay:.35});
        this.notes(t+.21,[[523.25,0],[659.25,0],[784,0]],{wave:'sawtooth',peak:.025,attack:.02,hold:.1,decay:.6,lp:2000});
        this.tone(t,{hz:131,peak:.2,attack:.005,decay:.5});
        this.burst(t+.21,{type:'highpass',hz:6000,peak:.02,attack:.05,decay:.4});
    },
    // The rivals took one of ours: a low, calm warning stinger.
    lost(t) {
        this.notes(t,[[220,0],[185,.18]],{wave:'sawtooth',peak:.06,attack:.01,decay:.35,lp:800});
        this.tone(t,{hz:110,to:82,peak:.2,attack:.01,decay:.5});
    },
    // A station is contested: a short double warning pulse.
    contested(t) {
        for (const d of [0,.16]) {
            this.tone(t+d,{wave:'square',hz:440,peak:.045,attack:.003,decay:.08,lp:1400});
            this.tone(t+d,{hz:660,peak:.015,attack:.003,decay:.07});
        }
    },
    // Match announcements: start, lead, behind, final, victory, defeat.
    announce(t,{kind='start'}) {
        const brass={wave:'sawtooth',peak:.04,attack:.015,decay:.22,lp:2200};
        switch (kind) {
        case 'lead':
            this.notes(t,[[659.25,0],[784,.08]],{wave:'triangle',peak:.045,attack:.003,decay:.18});
            this.tone(t+.16,{wave:'triangle',hz:1046.5,peak:.05,attack:.003,decay:.4});
            this.notes(t,[[659.25,0],[784,.08],[1046.5,.16]],{wave:'square',peak:.015,attack:.003,decay:.15,lp:3000});
            break;
        case 'behind':
            this.notes(t,[[330,0],[349.2,.13],[330,.26]],{wave:'sawtooth',peak:.04,attack:.01,decay:.12,lp:1100});
            this.tone(t+.4,{wave:'sawtooth',hz:277.2,peak:.04,attack:.01,decay:.45,lp:1100});
            this.tone(t+.4,{hz:138.6,peak:.08,attack:.01,decay:.5});
            break;
        case 'final':
            [880,932,988].forEach((f,i)=>{
                const at=t+i*.16;
                this.tone(at,{wave:'square',hz:f,peak:.035,attack:.003,decay:.09,lp:2200});
                this.tone(at,{hz:f/2,peak:.03,attack:.003,decay:.1});
                this.tone(at,{hz:90,to:50,peak:.14,attack:.003,decay:.08});
            });
            break;
        case 'victory': {
            const prog=[[[261.6,329.6,392],0,.3],[[349.2,440,523.3],.32,.3],[[392,493.9,587.3],.64,.3],[[523.3,659.3,784,1046.5],.96,1.4]];
            prog.forEach(([chord,d,len])=>this.notes(t+d,chord.map(f=>[f,0]),
                {wave:'sawtooth',peak:.022,attack:.025,hold:len*.4,decay:len,lp:1700}));
            [[784,0],[880,.32],[987.8,.64],[1046.5,.96]].forEach(([f,d],i)=>{
                this.tone(t+d,{wave:'triangle',hz:f,peak:.04,attack:.01,hold:i===3?.3:.05,decay:i===3?1.2:.25});
            });
            [[130.8,0],[174.6,.32],[196,.64],[130.8,.96]].forEach(([f,d],i)=>{
                this.tone(t+d,{hz:f,peak:.12,attack:.01,decay:i===3?1.4:.3});
            });
            this.burst(t+.96,{type:'highpass',hz:6500,peak:.02,attack:.05,decay:.9});
            this.notes(t+1.15,[[2093,0],[2637,.06],[3136,.12]],{peak:.02,attack:.002,decay:.4});
            break;
        }
        case 'defeat': // a warm plagal "good effort" cadence, never sad
            this.notes(t,[[349.2,0],[440,0],[523.3,0]],{wave:'triangle',peak:.03,attack:.06,hold:.1,decay:.5,lp:1500});
            this.notes(t+.55,[[261.6,0],[329.6,0],[392,0],[523.3,0]],{wave:'triangle',peak:.03,attack:.06,hold:.2,decay:1.2,lp:1500});
            this.tone(t,{hz:174.6,peak:.08,attack:.03,decay:.55});
            this.tone(t+.55,{hz:130.8,peak:.08,attack:.03,decay:1.3});
            this.tone(t+1,{hz:784,peak:.025,attack:.004,decay:.8});
            break;
        default: // start
            this.notes(t,[[392,0],[523.25,.1],[659.25,.2],[784,.3]],brass);
            this.notes(t+.42,[[523.25,0],[659.25,0],[784,0],[1046.5,0]],{wave:'sawtooth',peak:.03,attack:.02,hold:.2,decay:.6,lp:2600});
            this.tone(t,{hz:95,to:45,peak:.3,attack:.002,decay:.14});
            this.tone(t+.42,{hz:95,to:45,peak:.3,attack:.002,decay:.14});
            this.burst(t+.42,{hz:1800,q:.8,peak:.1,attack:.002,decay:.1});
            this.burst(t+.42,{type:'highpass',hz:6000,peak:.015,attack:.02,decay:.5});
        }
    },
    // Medal: a sparkly three-note chime.
    medal(t) {
        [1568,2093,2637].forEach((f,i)=>{
            this.tone(t+i*.055,{hz:f,peak:.035,attack:.002,decay:.32});
            this.tone(t+i*.055,{hz:f*2.76,peak:.006,attack:.002,decay:.12});
        });
        this.burst(t+.05,{type:'highpass',hz:7000,peak:.014,attack:.04,decay:.3});
    },
    // Tiny XP tick.
    score(t) {
        this.tone(t,{wave:'triangle',hz:1760,peak:.022,attack:.002,decay:.025});
        this.tone(t,{hz:2637,peak:.008,attack:.002,decay:.02});
    },
    // Streak reward ready: a rising charging chord resolving on a bell.
    streak(t) {
        [[261.6,523.3],[329.6,659.3],[392,784]].forEach(([a,b])=>{
            this.tone(t,{wave:'sawtooth',hz:a,to:b,peak:.022,attack:.34,decay:.12,lp:2000});
        });
        this.burst(t,{hz:600,sweep:3000,q:1.4,peak:.03,attack:.34,decay:.08,rate:.8});
        this.tone(t+.36,{hz:1046.5,peak:.045,attack:.003,decay:.45});
        this.tone(t+.36,{hz:1568,peak:.02,attack:.003,decay:.35});
    },
    // Teleport in: a rising whoosh with an ascending shimmer.
    respawn(t) {
        this.burst(t,{hz:280,sweep:4200,q:1.2,peak:.1,attack:.22,decay:.28,rate:.9});
        this.tone(t,{hz:90,to:180,peak:.06,attack:.2,decay:.25});
        [1318.5,1760,2217.5,2637].forEach((f,i)=>this.tone(t+.16+i*.05,{hz:f,peak:.016,attack:.002,decay:.18}));
        this.burst(t+.2,{type:'highpass',hz:6000,peak:.014,attack:.04,decay:.3});
    },
    // Armor recharging: a subtle rising hum.
    regen(t) {
        this.tone(t,{wave:'triangle',hz:220,to:440,peak:.022,attack:.45,decay:.15,lp:1200});
        this.tone(t,{hz:440,to:880,peak:.01,attack:.45,decay:.12});
    },
    // Soft UI click and an even softer hover tick.
    ui(t) {
        this.burst(t,{hz:2400,q:3,peak:.045,attack:.001,decay:.015});
        this.tone(t,{wave:'triangle',hz:1100,peak:.018,attack:.001,decay:.02});
    },
    uiHover(t) {
        this.tone(t,{wave:'triangle',hz:1800,peak:.01,attack:.001,decay:.012});
    },
    // Team calls arrive as radio traffic.
    radio(t) {
        this.squelch(t);
        this.squelch(t+.55,true);
    },
    supply(t) {
        this.squelch(t);
        this.burst(t+.15,{type:'lowpass',hz:500,peak:.3,attack:.02,decay:.4});
        this.tone(t+.15,{hz:80,to:40,peak:.4,decay:.3});
    },
    pickup(t) {
        this.burst(t,{hz:2200,q:4,peak:.16,decay:.04});
        this.burst(t+.07,{hz:1500,q:4,peak:.16,decay:.05});
    },
    upgrade(t) {
        this.burst(t,{hz:2800,q:3,peak:.15,decay:.04});
        this.tone(t+.05,{wave:'triangle',hz:520,peak:.07,decay:.08});
        this.burst(t+.12,{hz:1200,q:3,peak:.18,decay:.08});
    },
    ping(t) { this.squelch(t); this.tone(t+.05,{wave:'sine',hz:1250,peak:.06,decay:.12}); }
};
// Requests that share a radio cue.
CaptureAudio.sounds.shield=CaptureAudio.sounds.charge=CaptureAudio.sounds.shortcut=
    CaptureAudio.sounds.help=CaptureAudio.sounds.boss=CaptureAudio.sounds.radio;
// Earned equipment. All procedural: holographic and mechanical, nothing gory.
Object.assign(CaptureAudio.sounds,{
    // Grenade armed in the hand: a pin-like click and a rising charge hum.
    pin(t) {
        this.burst(t,{hz:4200,q:8,peak:.12,attack:.001,decay:.025});
        this.tone(t+.04,{wave:'triangle',hz:420,to:900,peak:.035,attack:.02,decay:.25});
    },
    flashArm(t) {
        this.tone(t,{wave:'sine',hz:1800,to:2600,peak:.03,attack:.01,decay:.12});
        this.burst(t,{hz:5200,q:6,peak:.06,attack:.001,decay:.02});
    },
    // A throw: a soft cloth swish; positional when someone else throws.
    toss(t,o) {
        const s=o.pan!=null?this.place(o):null, robot=o.kind==='robot';
        this.burst(t,{type:'bandpass',hz:robot?700:1100,q:.8,sweep:robot?400:700,peak:robot?.18:.22,attack:.02,decay:.16,rate:.7,s});
        if (robot) this.tone(t,{wave:'square',hz:520,to:380,peak:.05,decay:.18,lp:1600,s});
    },
    // A device hitting the ground: a dull metallic tok.
    bounce(t,o) {
        const s=this.place(o), red=o.team==='red';
        this.tone(t,{wave:'triangle',hz:red?640:820,to:red?380:520,peak:.12,attack:.001,decay:.06,s});
        this.burst(t,{hz:2600,q:3,peak:.08,attack:.001,decay:.03,s});
    },
    // Holographic shock blast: a hard crack, sub thump, glassy shimmer and a long roll.
    blast(t,o) {
        const s=this.place(o), robot=o.kind==='robot', rocket=o.kind==='rocket';
        this.burst(t,{type:'highpass',hz:1800,peak:.7,attack:.001,decay:.06,rate:.9,s});
        this.burst(t,{type:'lowpass',hz:900,sweep:120,peak:1,attack:.002,decay:rocket?.7:.5,rate:.6,s});
        this.tone(t,{hz:robot?70:62,to:26,peak:1,attack:.003,decay:rocket?.8:.6,s});
        if (!robot) this.tone(t+.02,{wave:'sawtooth',hz:1600,to:300,peak:.06,attack:.004,decay:.35,lp:4200,s});
        else this.tone(t+.02,{wave:'square',hz:300,to:110,peak:.06,attack:.004,decay:.3,lp:1200,s});
        this.burst(t+.18,{type:'lowpass',hz:420,sweep:90,peak:.25,attack:.02,decay:1.1,rate:.4,s});
        // Sub-bass push felt more than heard, then debris pattering down around it.
        this.tone(t+.005,{hz:44,to:24,peak:rocket?.6:.5,attack:.01,decay:rocket?1.2:.95,lp:90,s});
        if (this.voices.size<CaptureAudio.VOICES-8) for (let i=0;i<5;i++) {
            this.burst(t+.25+Math.random()*.75,{hz:1800+Math.random()*3000,q:3,peak:.03+Math.random()*.03,attack:.001,
                decay:.015+Math.random()*.03,rate:.8,s});
        }
    },
    // EMP flash: a bright electric snap and a falling whine.
    holoFlash(t,o) {
        const s=this.place(o);
        this.burst(t,{type:'highpass',hz:3200,peak:.55,attack:.001,decay:.12,s});
        this.tone(t,{wave:'sawtooth',hz:3400,to:500,peak:.07,attack:.002,decay:.45,lp:6000,s});
        this.tone(t+.01,{hz:180,to:60,peak:.4,attack:.003,decay:.25,s});
    },
    // An equipment charge completes: a rising arpeggio into a bright chord.
    charged(t,{n=1}) {
        const base=392*Math.pow(2,(Math.min(3,Math.max(1,n))-1)*2/12);
        this.notes(t,[[base,0],[base*1.25,.07],[base*1.5,.14],[base*2,.21]],{wave:'triangle',peak:.06,attack:.003,decay:.3});
        this.notes(t+.28,[[base*2,0],[base*2.5,0],[base*3,0]],{wave:'sawtooth',peak:.025,attack:.03,hold:.12,decay:.7,lp:3600});
        this.tone(t+.28,{hz:base/2,peak:.18,attack:.01,decay:.6});
        this.burst(t+.28,{type:'highpass',hz:7000,peak:.03,attack:.06,decay:.6});
    },
    // The run toward a charge was broken: a soft falling blip (never harsh).
    unstreak(t) {
        this.tone(t,{wave:'triangle',hz:520,to:340,peak:.035,attack:.005,decay:.18});
    },
    // Claimed at the armory: a rack, a latch and a ready chirp.
    claim(t,{kind=''}) {
        this.burst(t,{hz:1800,q:2,sweep:600,peak:.2,attack:.002,decay:.07});
        this.burst(t+.08,{hz:3000,q:5,peak:.16,attack:.001,decay:.04});
        this.tone(t+.14,{wave:'triangle',hz:kind==='storm'||kind==='launcher'?330:660,peak:.06,decay:.12});
        this.tone(t+.22,{wave:'triangle',hz:kind==='storm'||kind==='launcher'?495:990,peak:.06,decay:.2});
    },
    deploy(t,{kind=''}) {
        this.burst(t,{type:'lowpass',hz:700,peak:.3,attack:.004,decay:.12});
        this.tone(t+.05,{wave:'sawtooth',hz:180,to:kind==='drone'?900:520,peak:.04,attack:.02,decay:.35,lp:2400});
        if (kind==='shield') this.tone(t+.1,{wave:'sine',hz:880,to:1320,peak:.04,attack:.05,decay:.5});
    },
    gadgetDown(t,o) {
        const s=this.place(o);
        this.tone(t,{wave:'sawtooth',hz:700,to:120,peak:.06,attack:.005,decay:.4,lp:2000,s});
        this.burst(t,{hz:2400,q:1,peak:.2,attack:.002,decay:.15,s});
    },
    // A bolt stopped by the light shield: a glassy zap.
    block(t,o) {
        const s=this.place(o);
        this.tone(t,{wave:'sine',hz:1500+Math.random()*400,to:900,peak:.06,attack:.002,decay:.12,s});
        this.burst(t,{hz:4200,q:4,peak:.08,attack:.001,decay:.04,s});
    },
    swap(t) {
        this.burst(t,{hz:1400,q:2,peak:.12,attack:.002,decay:.05});
        this.burst(t+.12,{hz:2600,q:4,peak:.12,attack:.001,decay:.04});
    },
    // Storm rotary: a fast buzzing crack; robot-fight original, not a real gun recording.
    storm(t) {
        const v=.95+Math.random()*.1;
        this.burst(t,{type:'highpass',hz:2600,peak:.35,attack:.0005,decay:.018,rate:1.5*v});
        this.burst(t,{hz:900*v,q:.8,sweep:240,peak:.55,attack:.0008,decay:.05,rate:v});
        this.tone(t,{hz:120*v,to:50,peak:.5,attack:.001,decay:.05});
    },
    // Rail launch: a charging zip, a heavy thump and an echoing tail; positional for others.
    rocket(t,o) {
        const s=o && o.pan!=null?this.place(o):null;
        this.tone(t,{wave:'sawtooth',hz:300,to:2200,peak:.05,attack:.005,decay:.12,lp:5000,s});
        this.burst(t+.02,{type:'lowpass',hz:700,sweep:100,peak:.9,attack:.002,decay:.4,rate:.7,s});
        this.tone(t+.02,{hz:80,to:30,peak:.8,attack:.002,decay:.4,s});
        this.burst(t+.15,{type:'lowpass',hz:900,sweep:200,peak:.2,attack:.01,decay:.9,rate:.5,s});
    },
    // Allied sentry: short, light, rhythmic ticks.
    sentry(t,o) {
        const s=this.place(o);
        this.burst(t,{hz:2200,q:1.2,sweep:500,peak:.28,attack:.0008,decay:.035,s});
        this.tone(t,{hz:180,to:80,peak:.2,attack:.001,decay:.035,s});
    },
    // ----- team and match types -----
    // A teammate joins: a soft two-note radio chime.
    join(t) {
        this.squelch(t);
        this.notes(t+.05,[[784,0],[1047,.09]],{wave:'triangle',peak:.05,attack:.004,decay:.16});
    },
    // The hardpoint moves: a rising alert sweep and a firm low chord.
    hpMove(t) {
        this.tone(t,{wave:'sawtooth',hz:330,to:990,peak:.05,attack:.02,decay:.35,lp:2400});
        this.notes(t+.3,[[220,0],[330,0],[440,0]],{wave:'triangle',peak:.07,attack:.01,hold:.2,decay:.5});
        this.tone(t+.3,{hz:55,to:50,peak:.25,attack:.01,decay:.5,lp:160});
    },
    // A data core picked up: a crystalline blip, higher with more cores carried.
    core(t,o={}) {
        const s=o.pan!=null?this.place(o):null, n=Math.round(this.lim(o.n,1,10,1)), f=880*Math.pow(2,Math.min(9,n-1)/12);
        this.tone(t,{hz:f,to:f*1.5,peak:.07,attack:.003,decay:.12,s});
        this.tone(t+.06,{hz:f*2,peak:.03,attack:.003,decay:.18,s});
    },
    // Cores banked: a cash-register-like rising run, one note per core (max 6) and a low "lock".
    bank(t,{n=1}={}) {
        const c=Math.round(this.lim(n,1,10,1)), run=[523,659,784,988,1175,1319].slice(0,Math.min(6,c));
        run.forEach((f,i)=>this.tone(t+i*.06,{wave:'triangle',hz:f,peak:.07,attack:.003,decay:.14}));
        this.tone(t+run.length*.06,{hz:110,to:82,peak:.3,attack:.004,decay:.2,lp:300});
        this.burst(t+run.length*.06,{hz:2600,q:3,peak:.08,attack:.001,decay:.04});
    },
    // A defense wave begins: a two-tone siren swell over a drum hit.
    wave(t) {
        this.tone(t,{wave:'sawtooth',hz:440,path:[[.35,660],[.7,440],[1.05,660]],peak:.045,attack:.05,hold:.8,decay:.4,lp:1800});
        this.tone(t,{hz:62,to:36,peak:.4,attack:.003,decay:.4});
        this.burst(t,{type:'lowpass',hz:600,sweep:120,peak:.25,attack:.003,decay:.3,rate:.7});
    },
    // A rival winding up a throw at you: two quick rising warning beeps from its direction.
    windup(t,o) {
        const s=this.place({...o,gain:Math.max(.5,this.lim(o.gain,0,1,1))});
        this.tone(t,{wave:'square',hz:880,peak:.06,attack:.002,decay:.07,lp:2600,s});
        this.tone(t+.12,{wave:'square',hz:1175,peak:.07,attack:.002,decay:.09,lp:2600,s});
    }
});
Object.assign(CaptureAudio.GAPS,{join:.5,hpMove:1,core:.08,bank:.4,wave:1,storm:.05,sentry:.1,bounce:.05,block:.1,blast:.05,toss:.1,windup:.4,charged:.3,claim:.2,swap:.1,pin:.2});
Object.assign(CaptureAudio.SPATIAL,{bounce:1,blast:1,holoFlash:1,sentry:1,block:1,gadgetDown:1});
