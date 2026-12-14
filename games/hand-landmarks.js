// Loaded with the static game scripts. Download the pinned vision runtime and
// model only when the player has selected camera input and granted access.
(function (global) {
    'use strict';
    const runtime = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
    const model = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
    const clamp = v => Math.max(0, Math.min(1, v));
    const distance = (p,q) => Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z);

    async function create(signal) {
        const {FilesetResolver, HandLandmarker} = await import(runtime + '/vision_bundle.mjs');
        if (signal.aborted) return null;
        const files = await FilesetResolver.forVisionTasks(runtime + '/wasm');
        const response = await fetch(model,{signal,credentials:'omit'});
        if (!response.ok) throw new Error('Hand model HTTP ' + response.status);
        const modelAssetBuffer = new Uint8Array(await response.arrayBuffer());
        if (signal.aborted) return null;
        const detector = await HandLandmarker.createFromOptions(files, {
            baseOptions:{modelAssetBuffer, delegate:'CPU'}, runningMode:'VIDEO', numHands:1,
            minHandDetectionConfidence:.55, minHandPresenceConfidence:.5, minTrackingConfidence:.5
        });
        if (signal.aborted) { detector.close(); return null; }
        return detector;
    }

    // World-space chain straightness stays meaningful when fingers point
    // toward the camera. Screen-space coordinates are used only for aiming.
    function classify(result, aspect, debug) {
        debug.detector = 'MediaPipe';
        const normalized = result.landmarks[0];
        if (!normalized || normalized.length !== 21) { debug.reason='missing'; return null; }
        const p = result.worldLandmarks?.[0] || normalized.map(({x,y,z})=>({x,y:y/aspect,z}));
        const screen = debug.landmarks = normalized.map(({x,y,z})=>({x:(1-x)*128,y:y*96,z}));
        const palm = distance(p[5],p[17]);
        if (palm < .001) { debug.reason='missing'; return null; }
        const straight = debug.straight = [1,5,9,13,17].map(i=>{
            const arc = distance(p[i],p[i+1])+distance(p[i+1],p[i+2])+distance(p[i+2],p[i+3]);
            return distance(p[i],p[i+3])/Math.max(.0001,arc);
        });
        return interpret(screen, straight, aspect, debug, result.worldLandmarks?.[0] && elevation(p[5],p[8]));
    }

    // Degrees above the horizontal, in either the metric world frame or the
    // screen frame (both have y down). Aiming holds the index near level;
    // the recoil flick tips it toward vertical.
    function elevation(base, tip, zScale=1) {
        return Math.atan2(base.y-tip.y, Math.hypot(tip.x-base.x,(tip.z-base.z)*zScale))*180/Math.PI;
    }

    // Use the same measurements for live tracking and Studio log replay.
    function interpret(screen, straight, aspect, debug, pitch) {
        const [thumb,index,middle,ring,little] = straight;
        const span = (i,j) => Math.hypot(screen[i].x-screen[j].x,
            (screen[i].y-screen[j].y)*4/(3*aspect), (screen[i].z-screen[j].z)*128);
        // Measured before pose checks: the end of a flick may not pass them.
        debug.pitch = pitch ?? elevation({...screen[5],y:screen[5].y*4/(3*aspect)},
            {...screen[8],y:screen[8].y*4/(3*aspect)}, 128);
        const reachRatio = i => span(0,i)/Math.max(1,span(0,i-2));
        const forward = screen[5].z-screen[8].z;
        // End-on fingers can look bent, while a curled pinky can look
        // straight. Check whether the tip actually extends beyond the PIP.
        const raised = thumb>.72 && screen[4].y<screen[2].y;
        if (raised) debug.thumb=screen[4];
        if (index<.88 && !(forward>.025 && reachRatio(8)>1.08)) debug.reason='index';
        else if (!raised) debug.reason='thumb';
        else if ((ring>.86 && reachRatio(16)>1.08) || (little>.86 && reachRatio(20)>1.08)) {
            // With overlapping fingers the model often extends all four.
            // Only tolerate this ambiguity for a compact, foreshortened hand.
            if (forward<.035 || span(8,12)>.85*span(5,17) || screen[4].y>=screen[5].y) debug.reason='curl';
        }
        if (debug.reason) return null;
        const two = debug.separated = middle>.88 && reachRatio(12)>1.06;
        // Keep a single aim axis when the middle finger comes in and out of view.
        const tip = debug.tip = screen[8], base = debug.base = screen[5];
        debug.pose = two?'two':'one';
        debug.lift = (base.y-tip.y)/Math.max(8,span(0,5)*aspect*.75);
        // Mirror exactly once. Limit the extrapolation so a nearly end-on
        // finger can still aim without magnifying tiny angle changes.
        const reach = Math.min(.45, 9/Math.max(1,Math.hypot(tip.x-base.x,tip.y-base.y)));
        return {x:clamp((tip.x+(tip.x-base.x)*reach-20)/88),y:(tip.y+(tip.y-base.y)*reach-14)/56};
    }

    // A shot is the recoil flick: the index tips from near level to near
    // vertical within a third of a second. Compare the current elevation
    // with the lowest one in that window and fire at the aim held there.
    // Aiming resumes, and the trigger re-arms, only back in the level pose.
    const LEVEL = 30, RAISED = 42, RISE = 28, WINDOW = 330, LOST = 150, SETTLE = 100;
    function motion() {
        let aim=null, last=-Infinity, armed=false, levelSince=null, until=0, history=[];
        return (point, now, d) => {
            d = d || {};
            const pitch = d.pitch;
            if (!d.landmarks && !point || pitch == null && !point) {
                if (now-last > LOST) { aim=null; armed=false; levelSince=null; history=[]; }
                return aim && {x:aim.x,y:clamp(aim.y)};
            }
            if (now-last > LOST) { aim=null; armed=false; levelSince=null; history=[]; }
            last = now;
            history = history.filter(h => now-h.t <= WINDOW);
            const low = history.reduce((m,h) => h.aim && (!m || h.pitch < m.pitch) ? h : m, null);
            const rise = d.rise = low && pitch != null ? pitch-low.pitch : 0;
            d.cooldown = Math.max(0, Math.round(until-now));
            if (armed && now >= until && pitch >= RAISED && rise >= RISE) {
                armed = false;
                until = now+400;
                aim = low.aim;
                history = [];
                d.armed = false;
                return {x:aim.x,y:clamp(aim.y),shot:true};
            }
            // Follow the finger only while it is level and not starting a flick.
            const level = pitch == null || pitch < RAISED;
            if (point && (!aim || level && rise < 12)) {
                if (!aim) aim = point;
                // Fast moves follow closely; small tremor is smoothed out.
                const k = Math.min(.85, .35+Math.hypot(point.x-aim.x,point.y-aim.y)*6);
                aim = {x:aim.x+(point.x-aim.x)*k, y:aim.y+(point.y-aim.y)*k};
            }
            // A brief dip between raised samples is usually a tracking glitch.
            if (point && pitch != null && pitch < LEVEL) {
                levelSince ??= now;
                if (now-levelSince >= SETTLE) armed = true;
            } else levelSince = null;
            if (pitch != null) history.push({t:now, pitch, aim:point && level ? aim : null});
            d.armed = armed;
            return aim && {x:aim.x,y:clamp(aim.y)};
        };
    }

    const api = {create,classify,interpret,motion,elevation};
    if (typeof module !== 'undefined') module.exports=api;
    else global.HandLandmarks=api;
})(typeof window==='undefined'?globalThis:window);
