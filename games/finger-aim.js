// Stationary front camera, side-on hand or raised index finger. Work on a small mirrored
// difference mask so neither a skin colour model nor a network request is needed.
(function () {
    const W = 128, H = 96;
    const clamp = n => Math.min(1, Math.max(0, n));

    // Trace a side-on hand from either edge of the silhouette. A narrow
    // shaft can contain two adjacent runs. Require a widening palm and a
    // raised thumb behind it, so a horizontal sleeve alone cannot take aim.
    function sidePose(mask) {
        let best = null;
        const at = (x,y) => x >= 0 && x < W && y >= 0 && y < H && mask[y*W+x];
        for (const dir of [1,-1]) {
            for (let x=2; x<W-2; x++) for (let y=3; y<H-2; y++) {
                if (!at(x,y) || at(x,y-1) || at(x+dir,y) || !at(x-dir,y)) continue;
                let cy=y, tipY=y, thickness=0, split=0;
                for (let d=0; d<55; d++) {
                    const u=x-dir*d;
                    if (!at(u,cy)) {
                        if (at(u,cy-1)) cy--;
                        else if (at(u,cy+1)) cy++;
                        else break;
                    }
                    let top=cy, bottom=cy;
                    while (at(u,top-1)) top--;
                    while (at(u,bottom+1)) bottom++;
                    // A gap between the index and middle fingers can persist
                    // for several columns. Keep the midpoint on the upper run.
                    const upperEnd=bottom;
                    for (let gap=2; gap<=4; gap++) {
                        if (at(u,bottom+gap) && at(u,bottom+gap+1)) {
                            bottom+=gap;
                            while (at(u,bottom+1)) bottom++;
                            split++;
                            break;
                        }
                    }
                    const span=bottom-top+1;
                    if (d>=8 && span>=Math.max(10,thickness/d*1.55)) {
                        if (thickness/d < 2 || Math.abs(cy-tipY)>d || bottom<cy+4) break;
                        let thumb=null, palm=0;
                        for (let k=0; k<Math.min(32,d+10); k++) {
                            const px=u-dir*k;
                            if (!at(px,cy)) continue;
                            if (at(px,cy+5)) palm++;
                            let ty=cy;
                            while (at(px,ty-1)) ty--;
                            if (cy-ty>=Math.max(7,thickness/d) && (!thumb || ty<thumb.y)
                                && (at(px-1,ty+2) || at(px+1,ty+2))) thumb={x:px,y:ty};
                        }
                        if (thumb && palm>=4 && (!best || d>best.length)) {
                            best={pose:dir===1?'right':'left', tip:{x,y:tipY}, base:{x:u,y:cy},
                                thumb, length:d, separated:split>=4, width:thickness/d};
                        }
                        break;
                    }
                    if (span>16 || (span<2 && d>1)) break;
                    cy=(top+upperEnd)>>1;
                    if (d===1) tipY=cy;
                    thickness+=span;
                }
            }
        }
        return best;
    }

    function fingertip(frame, background, mask, debug) {
        for (let i = 0; i < mask.length; i++) {
            const j = i * 4;
            mask[i] = Math.abs(frame[j] - background[j]) +
                Math.abs(frame[j+1] - background[j+1]) +
                Math.abs(frame[j+2] - background[j+2]) > 105;
        }
        const side = sidePose(mask);
        if (side) {
            if (debug) Object.assign(debug, side);
            const dx = side.tip.x-side.base.x, dy = side.tip.y-side.base.y;
            const reach = Math.min(.55, 10 / side.length);
            return {x:clamp((side.tip.x+dx*reach-22)/84), y:(side.tip.y+dy*reach-14)/48};
        }
        // Follow narrow runs down from an exposed tip to a wider palm.
        // Reject broad moving objects and isolated specks.
        let best = null, longest = 0;
        for (let y = 1; y < H - 12; y++) {
            for (let x = 1; x < W - 1; x++) {
                const i = y * W + x;
                if (!mask[i] || mask[i-W] || !mask[i+W]) continue;
                let cx = x, tip, width = 0;
                for (let d = 0; d < 40 && y+d < H; d++) {
                    const row = (y+d)*W;
                    if (!mask[row+cx]) break;
                    let l = cx, r = cx;
                    while (l && mask[row+l-1]) l--;
                    while (r < W-1 && mask[row+r+1]) r++;
                    const span = r-l+1;
                    if (d >= 7 && span >= Math.max(8, width/d*1.65)) {
                        if (d > longest && width/d >= 2 && Math.abs(cx-tip) < d) {
                            longest = d;
                            if (debug) Object.assign(debug, {pose:'upright', tip:{x:tip,y}, base:{x:cx,y:y+d},
                                length:d, width:width/d});
                            // Project a little beyond the fingertip along its axis.
                            best = {x: clamp((tip + (tip-cx)*0.6 - 22)/84), y: (y-14)/48};
                        }
                        break;
                    }
                    if (span > 13 || span < 2 && d > 1) break;
                    cx = (l+r) >> 1;
                    if (d === 1) tip = cx;
                    width += span;
                }
            }
        }
        return best;
    }

    // Hold the visible aim during the upward impulse. Require a stable
    // reacquisition before another shot, including after tracking loss.
    function gesture() {
        let aim, since, last, cooldown = 0;
        return (point, now, debug) => {
            if (!point || now-last > 150) aim = null;
            last = now;
            if (!point) return null;
            if (!aim) { aim = point; since = now; }
            const dx = point.x-aim.x, dy = point.y-aim.y;
            if (debug) Object.assign(debug, {dx,dy,held:Math.round(now-since),cooldown:Math.max(0,Math.round(cooldown-now))});
            if (now >= cooldown && now-since >= 140 && dy < -0.13 && Math.abs(dx) < 0.09) {
                const shot = {x:aim.x, y:clamp(aim.y)};
                aim = null;
                cooldown = now+550;
                return {...shot, shot: true};
            }
            if (Math.abs(dx) > .055 || Math.abs(dy) > .065) since = now;
            aim = {x: aim.x+dx*.65, y: aim.y+dy*.65};
            return {x:aim.x, y:clamp(aim.y)};
        };
    }

    // Turn a view-model gun at `pos` (camera space, barrel along -z) toward
    // the reticle at screen fraction `aim`, `depth` metres ahead.
    function gunAngles(aim, fov, aspect, pos, depth = 12) {
        if (!aim) return {yaw:0, pitch:0};
        const t = Math.tan(fov*Math.PI/360)*depth;
        const dx = (2*aim.x-1)*t*aspect-pos.x, dy = (1-2*aim.y)*t-pos.y, dz = -depth-pos.z;
        return {yaw:Math.atan2(-dx,-dz), pitch:Math.atan2(dy,Math.hypot(dx,dz))};
    }

    if (typeof module !== 'undefined') { module.exports = {fingertip, gesture, gunAngles}; return; }
    window.fingerGunAngles = gunAngles;
    Vue.component('finger-aim', {
        props: ['enabled','studioOnly'],
        data: () => ({error: '', engine:'loading', ready: false, studio: false, tracking: false, found: false}),
        template: `<div class="finger-layer" dir="rtl">
            <div v-show="!tracking && !studio" class="finger-setup" :class="{'finger-loading': loading}" role="dialog" aria-modal="true"
                 :aria-label="loading ? 'טעינת זיהוי יד' : 'כיול מצלמה'" tabindex="-1"
                 ref="setup" @keydown.stop @keydown.esc.prevent="close" @keydown.tab="cycleFocus">
                <template v-if="loading">
                    <p role="status"><i class="finger-spinner" aria-hidden="true"></i>טוען זיהוי יד…</p>
                    <button type="button" @click="close">ביטול</button>
                </template>
                <template v-else>
                <p role="status">{{ error || (engine==='loading' ? 'טוען MediaPipe. נדרש אינטרנט להורדה הראשונה. תמונות המצלמה נשארות במכשיר.' :
                    engine==='model' ? 'MediaPipe פעיל · מעקב אחרי 21 נקודות ביד. אין צורך בכיול רקע.' :
                    'מעקב צללית פעיל ללא מודל. הציבו את המכשיר מול רקע אחיד והוציאו את היד מהתמונה לפני הכיול.') }}</p>
                <button v-if="ready && engine==='loading'" type="button" @click="fallback">המשך ללא מודל</button>
                </template>
                <video ref="video" v-show="ready && !loading" muted playsinline></video>
                <template v-if="!loading">
                <p v-if="ready && engine!=='loading'">הציגו את היד, עם אגודל מורם ואצבע אחת או שתיים קדימה. עצרו לרגע והקפיצו למעלה.</p>
                <button v-if="ready && !studioOnly && engine!=='loading'" type="button" @click="calibrate(false)">{{ engine==='model' ? 'התחלת משחק' : 'כיול והתחלה' }}</button>
                <button v-if="studioOnly && ready && engine!=='loading'" type="button" @click="calibrate(true)">{{ engine==='model' ? 'סטודיו מעקב' : 'כיול וסטודיו מעקב' }}</button>
                <button type="button" @click="close">חזרה לשליטה רגילה</button>
                </template>
            </div>
            <finger-studio :engine="engine" v-if="studio" ref="studio" @finished="finishStudio" @reset="reset" @close="close"></finger-studio>
            <div v-if="tracking" class="finger-tools">
                <button type="button" @click="close">שליטה רגילה</button>
                <button type="button" @click="reset">{{ engine==='model' ? (found ? 'MediaPipe' : 'הציגו יד') : (found ? 'כיול' : 'הרימו אצבע · כיול מחדש') }}</button>
            </div>
            <i ref="dot" v-show="tracking && found && enabled" class="finger-dot"></i>
        </div>`,
        computed: {
            // In a game the model starts tracking by itself; until then only
            // a loading card shows. Studio and the silhouette fallback keep setup.
            loading() { return !this.studioOnly && !this.error && this.engine === 'loading'; }
        },
        mounted() {
            document.addEventListener('visibilitychange', this.visibility);
            window.addEventListener('pagehide', this.close);
            window.addEventListener('orientationchange', this.rotate);
            this.$refs.setup.focus();
            this.open();
        },
        beforeDestroy() {
            document.removeEventListener('visibilitychange', this.visibility);
            window.removeEventListener('pagehide', this.close);
            window.removeEventListener('orientationchange', this.rotate);
            this.stop();
        },
        methods: {
            cycleFocus(e) {
                const buttons = this.$refs.setup.querySelectorAll('button');
                const first = buttons[0], last = buttons[buttons.length-1];
                if (e.target === this.$refs.setup || e.target === (e.shiftKey ? first : last)) {
                    e.preventDefault();
                    (e.shiftKey ? last : first).focus();
                }
            },
            visibility() {
                if (!document.hidden) return;
                if (this.studio && this.$refs.studio.phase === 'run') this.$refs.studio.finish();
                else if (!this._finished) this.close();
            },
            finishStudio() {
                this._finished = true;
                this.stop(true);
            },
            close() { this.stop(); this.$emit('close'); },
            releaseModel() {
                clearTimeout(this._modelTimer);
                if (this._load) this._load.abort();
                this._load = null;
                const detector = this._detector;
                this._detector = null;
                if (detector) detector.close();
            },
            fallback() {
                this.releaseModel();
                this.engine = 'silhouette';
            },
            async loadModel() {
                const load = this._load = new AbortController();
                this._modelTimer = setTimeout(this.fallback, 25000);
                try {
                    const model = await HandLandmarks.create(load.signal);
                    if (load.signal.aborted) {
                        if (model) model.close();
                        return;
                    }
                    clearTimeout(this._modelTimer);
                    this._detector = model;
                    this.engine = 'model';
                    if (!this.studioOnly) this.calibrate(false);
                } catch (err) {
                    if (!load.signal.aborted) {
                        console.warn('Hand Landmarker unavailable', err);
                        this.fallback();
                    }
                }
            },
            stop(keepReport = false) {
                this.releaseModel();
                this._closed = true;
                cancelAnimationFrame(this._frame);
                if (this._stream) {
                    this._stream.getTracks().forEach(t => t.onended = null);
                    crystalArenaStopStream(this._stream);
                    this._stream = null;
                }
                if (this.$refs.video) this.$refs.video.srcObject = null;
                if (this._modelCanvas) this._modelCanvas.width = this._modelCanvas.height = 0;
                this._modelCanvas = null;
                if (this.found) this.$emit('aim', null);
                this.studio = keepReport;
                this.ready = this.tracking = false;
            },
            fail(e) {
                if (this._closed) return;
                this.stop();
                this.error = crystalArenaCameraErrorNotice(e);
            },
            async open() {
                this.engine = 'loading';
                this.error = crystalArenaCameraBlocker();
                if (this.error) return;
                try {
                    const stream = await navigator.mediaDevices.getUserMedia({
                        video: {facingMode: 'user', width: {ideal: 480}, frameRate: {ideal: 30}}, audio: false
                    });
                    if (this._closed) return crystalArenaStopStream(stream);
                    this._stream = stream;
                    stream.getVideoTracks()[0].onended = () => this.fail({});
                    const v = this.$refs.video;
                    v.srcObject = stream;
                    await v.play();
                    if (this._closed) return;
                    const c = document.createElement('canvas');
                    c.width = W; c.height = H;
                    this._ctx = c.getContext('2d', {willReadFrequently: true});
                    this._ctx.setTransform(-1,0,0,1,W,0);
                    this._mask = new Uint8Array(W*H);
                    this.ready = true;
                    this.loadModel();
                } catch (e) { this.fail(e); }
            },
            // Chrome may scale a camera track (640x480 delivered as 480x360).
            // MediaPipe then reads the video element in source pixels but
            // normalizes by the scaled size, which pushes every landmark
            // toward the lower right. A canvas copy has exactly one size.
            modelFrame(video) {
                const c = this._modelCanvas || (this._modelCanvas = document.createElement('canvas'));
                if (c.width !== video.videoWidth || c.height !== video.videoHeight) {
                    c.width = video.videoWidth;
                    c.height = video.videoHeight;
                }
                c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
                return c;
            },
            pixels() {
                this._ctx.drawImage(this.$refs.video,0,0,W,H);
                return this._ctx.getImageData(0,0,W,H).data;
            },
            rotate() {
                if (this._finished) return;
                if (this.studio && this.$refs.studio.phase === 'run') this.$refs.studio.finish();
                else this.reset();
            },
            reset() {
                if (this._finished) {
                    this._finished = this._closed = false;
                    this.open();
                }
                if (this._closed) return;
                cancelAnimationFrame(this._frame);
                if (this.found) this.$emit('aim', null);
                this.studio = this.tracking = this.found = false;
                if (this._detector && !this.studioOnly) return this.calibrate(false);
                this.$nextTick(() => { if (!this._closed) this.$refs.setup.focus(); });
            },
            calibrate(studio) {
                if (this.tracking || !this.ready) return;
                if (this.engine === 'loading') return;
                try { if (!this._detector) this._background = this.pixels(); }
                catch (e) { this.fail(e); return; }
                this._pose = null;
                this._move = this._detector ? HandLandmarks.motion() : gesture();
                this.studio = studio;
                this.tracking = !studio;
                if (!studio) this.$emit('calibrated');
                this._frame = requestAnimationFrame(this.tick);
            },
            tick(now) {
                if (!this.tracking && !this.studio) return;
                this._frame = requestAnimationFrame(this.tick);
                if (now-this._last < (this._detector ? 45 : 32)) return;
                this._last = now;
                try {
                    const debug = {};
                    const video = this.$refs.video;
                    let point = null;
                    if ((this.studio || this.enabled) && video.readyState >= 2) {
                        if (this._detector) {
                            if (this._videoTime === video.currentTime) return;
                            this._videoTime = video.currentTime;
                            const frame = this.modelFrame(video);
                            const result = this._detector.detectForVideo(frame, now);
                            point = HandLandmarks.classify(result, frame.width/frame.height, debug);
                        } else {
                            point = fingertip(this.pixels(), this._background, this._mask, debug);
                        }
                    }
                    // Switching from the horizontal fingertips to an upright
                    // thumb must not count as an upward impulse.
                    if (!this._detector && this._pose !== debug.pose) this._move(null, now);
                    this._pose = debug.pose;
                    const aim = this._move(point, now, debug);
                    if (this.studio) {
                        this.$refs.studio.sample(now, this.$refs.video, this._mask, debug, point, aim);
                        return;
                    }
                    if (this.found !== !!aim || aim) this.$emit('aim', aim);
                    this.found = !!aim;
                    if (!aim) return;
                    const dot = this.$refs.dot;
                    dot.style.left = aim.x*100+'%';
                    dot.style.top = aim.y*100+'%';
                    if (aim.shot) this.$emit('shot', aim);
                } catch (e) {
                    if (!this._detector) return this.fail(e);
                    console.warn('Hand tracking interrupted',e);
                    this.fallback();
                    this.reset();
                }
            }
        }
    });
})();
