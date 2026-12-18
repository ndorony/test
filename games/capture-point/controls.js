// Input only. The simulation owns movement, collision, cooldowns and rewards.
(function (root) {
    'use strict';
    const clamp = (v, limit = 1) => Math.max(-limit, Math.min(limit, v));
    const held = new Set(['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight',
        'ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyJ']);
    const tau = 2*Math.PI;
    // Fixed horizontal walk of a held trigger (in units of .006 rad). The climb
    // is always upward. The pattern restarts once the trigger rests for .35 s.
    const pattern = [0,.35,-.3,.55,-.2,.6,.15,-.5,.4,-.65,.1,.5,-.35,.6,-.25];
    const AIM_DELAY = .22, TAP_RADIUS = 10;
    const RESET = .35, BREATH = 3, RECOVER = 1.2;

    class CaptureControls {
        constructor(vm) {
            this.vm = vm;
            this.canvas = vm.$refs.scene;
            this.yaw = this.pitch = 0;
            this.sway = {x:0, y:0};
            this.clock = 0;
            this.keys = new Set();
            this.pointers = new Map();
            this.unbind = [];
            this.reset();
            const listen = (target, name, fn, opts) => {
                target.addEventListener(name, fn, opts);
                this.unbind.push(() => target.removeEventListener(name, fn, opts));
            };
            listen(window, 'keydown', e => this.key(e));
            listen(window, 'keyup', e => {
                this.keys.delete(e.code);
                if (e.code === 'Tab' && vm.mode === 'play') vm.board = false;
                // Releasing a held throwable key throws it along the previewed arc.
                if (e.code === 'KeyG') vm.throwRelease('grenade');
                else if (e.code === 'KeyT') vm.throwRelease('flash');
            });
            // The wheel cycles between the class rifle and an earned special weapon.
            listen(window, 'wheel', e => {
                if (!this.playing || !(this.locked || e.target === this.canvas) || Math.abs(e.deltaY) < 4) return;
                const now = performance.now();
                if (now-(this.wheelAt || 0) < 260) return;
                this.wheelAt = now;
                vm.cycleWeapon();
            }, {passive:true});
            listen(window, 'resize', () => { if (vm.touch) this.reset(); });
            listen(document, 'fullscreenchange', () => {
                if (this.screenRoot && document.fullscreenElement !== this.screenRoot) this.leaveScreen();
            });
            listen(window, 'blur', () => this.reset());
            listen(document, 'visibilitychange', () => { if (document.hidden) this.reset(); });
            listen(window, 'pointermove', e => {
                // A mouse resting over the scene steers like the arrow keys:
                // the further from the centre, the faster the view turns.
                if (e.pointerType === 'mouse') {
                    this.hover = e.target === this.canvas ? {x:e.clientX, y:e.clientY} : null;
                }
                this.move(e);
            });
            listen(document, 'mouseleave', () => { this.hover = null; });
            // Aim down sights while the secondary mouse button is held.
            listen(window, 'mousedown', e => {
                if (!this.playing || (!this.locked && e.target !== this.canvas)) return;
                if (e.button === 2) this.ads = true;
                // Mouse buttons share a pointer. Pressing left while right is
                // held sends mousedown without a second pointerdown.
                if (e.button === 0 && (e.buttons & 2) && !this.vm.inShelter) {
                    this.mouseTrigger=true;
                    this.tap=.08;
                }
            });
            listen(window, 'mouseup', e => {
                if (e.button === 2) this.ads=false;
                if (e.button === 0) {
                    this.mouseTrigger=false;
                    for (const [id,p] of this.pointers) {
                        if (!p.touch && p.kind==='look') this.release(id,true);
                    }
                }
            });
            listen(window, 'pointerup', e => this.release(e.pointerId, true));
            for (const name of ['pointercancel','lostpointercapture']) {
                listen(window, name, e => this.release(e.pointerId, false));
            }
            listen(document, 'mousemove', e => {
                if (this.playing && this.locked) this.turn(e.movementX, e.movementY, .0026);
            });
            listen(document, 'pointerlockchange', () => {
                // Esc frees a captured mouse before the page sees the key: pause then.
                if (!this.locked && this.wantLock && this.playing) { this.wantLock = false; vm.pause(); return; }
                if (!this.locked) this.wantLock = false;
                else if (!this.wantLock || !this.playing) document.exitPointerLock();
            });
        }

        // Called synchronously from Start. CSS still fills the viewport on
        // browsers that reject fullscreen or don't support orientation locking.
        async enterScreen() {
            if (!this.vm.touch || this.dead || this.screenRoot) return;
            const el = this.canvas.parentElement;
            if (!el || !el.requestFullscreen || document.fullscreenElement) return;
            this.screenRoot = el;
            try {
                await el.requestFullscreen();
                if (document.fullscreenElement !== el) return;
                if (this.screenRoot !== el || this.dead) {
                    await document.exitFullscreen();
                    return;
                }
                await window.screen.orientation?.lock?.('landscape');
            } catch (_) {
                if (document.fullscreenElement !== el) this.screenRoot = null;
            }
        }
        leaveScreen() {
            const el = this.screenRoot;
            if (!el) return;
            this.screenRoot = null;
            try { window.screen.orientation?.unlock?.(); } catch (_) {}
            if (document.fullscreenElement === el) document.exitFullscreen().catch(() => {});
        }

        get playing() { return !this.dead && this.vm.mode === 'play' && !document.hidden; }
        get locked() { return document.pointerLockElement === this.canvas; }

        key(e) {
            // Ctrl toggles crouch, so the modifier never has to be held with W.
            if ((e.code === 'ControlLeft' || e.code === 'ControlRight') && !e.defaultPrevented) {
                if (e.repeat || e.altKey || e.metaKey || e.isComposing || e.target.isContentEditable ||
                    /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || !this.playing) return;
                e.preventDefault();
                this.toggleCrouch();
                return;
            }
            if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.isComposing ||
                e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
            const vm = this.vm, code = e.code;
            if (code === 'Escape' && !e.repeat) {
                if (this.locked) return;
                if (this.playing) vm.pause();
                else if (vm.mode === 'pause' || vm.mode === 'armory' || (vm.mode === 'quiz' && (!vm.feedback || vm.chargeMoment))) vm.resume();
                return;
            }
            if (vm.mode === 'quiz' && !vm.feedback && !e.repeat && /^(Digit|Numpad)[1-4]$/.test(code)) {
                const index = Number(code.slice(-1)) - 1;
                if (index < vm.quiz.options.length) vm.answer(index);
                return;
            }
            // Space skips the flyover.
            if (vm.mode === 'intro' && (code === 'Space' || code === 'Enter') && !e.repeat) {
                e.preventDefault();
                vm.skipIntro();
                return;
            }
            if (!this.playing) return;
            // Hold Tab for the scoreboard.
            if (code === 'Tab') {
                e.preventDefault();
                vm.board = true;
                return;
            }
            if (code === 'Enter' && e.target.classList?.contains('cp-fire')) {
                e.preventDefault();
                if (!e.repeat) this.tap = .08;
                return;
            }
            if (held.has(code)) {
                e.preventDefault();
                if (!e.repeat) {
                    this.keys.add(code);
                    if (code === 'KeyJ') this.tap = .08;
                    // Sprinting stands a crouched player up. In the sights Shift holds breath.
                    if (/^Shift/.test(code) && this.crouch && !this.ads) this.crouch = false;
                }
                return;
            }
            // Space on a focused HUD button presses the button, not the jump.
            if (code === 'Space' && /^(BUTTON|A|SUMMARY)$/.test(e.target.tagName)) return;
            if (code === 'Space') e.preventDefault();
            if (e.repeat) return;
            if (code === 'KeyR') this.reload = true;
            else if (code === 'KeyE' && vm.nearby) vm.ask(vm.nearby);
            else if (code === 'KeyZ') this.toggleAds();
            else if (code === 'Space' || code === 'KeyV') this.jump();
            else if (code === 'KeyC') this.toggleCrouch();
            else if (code === 'KeyF') vm.pulse();
            // Equipment: hold G (grenade, cooks while held) or T (EMP flash), X deploys,
            // 1 / 2 pick a weapon, Q toggles. Answer keys 1-4 only act inside the terminal.
            else if (code === 'KeyG') vm.throwStart('grenade');
            else if (code === 'KeyT') vm.throwStart('flash');
            else if (code === 'KeyX') vm.deployGear();
            else if (code === 'Digit1' || code === 'Numpad1') vm.swapTo(0);
            else if (code === 'Digit2' || code === 'Numpad2') vm.swapTo(1);
            else if (code === 'KeyQ') vm.cycleWeapon();
            else if (code === 'KeyB') vm.ping();
            else if (code === 'KeyL') {
                if (this.locked) document.exitPointerLock();
                else this.lock();
            }
        }

        // L locks the pointer for raw mouse-look; Esc (handled by the browser) frees it.
        lock() {
            if (this.locked || this.vm.finger || !this.playing || !this.canvas.requestPointerLock) return;
            this.wantLock = true;
            try {
                const request = this.canvas.requestPointerLock();
                // A denied lock leaves drag aiming available. A late grant
                // must not trap the pointer after navigation or a quiz.
                if (request && request.then) request.then(() => {
                    if ((!this.wantLock || !this.playing) && this.locked) document.exitPointerLock();
                }, () => { this.wantLock = false; this.lockFailed = true; });
            } catch (_) { this.wantLock = false; this.lockFailed = true; }
        }

        stickDown(e) { this.down(e,'stick'); }
        // A throwable button: press to raise (and cook), release to throw; a
        // cancelled pointer drops the throw without using the item.
        nadeDown(e, nade) {
            if (!this.playing || e.button !== 0 || this.pointers.has(e.pointerId)) return;
            e.preventDefault();
            this.vm.touch = this.vm.touch || e.pointerType !== 'mouse';
            const el = e.currentTarget;
            this.pointers.set(e.pointerId, {kind:'nade', nade, el, touch:true, blocked:true, x:e.clientX, y:e.clientY, drag:0});
            if (el.setPointerCapture) { try { el.setPointerCapture(e.pointerId); } catch (_) { /* window handles release */ } }
            this.vm.throwStart(nade);
        }
        fireDown(e) { this.down(e,'fire'); }
        lookDown(e) { this.down(e,'look'); }
        down(e, kind) {
            if (!this.playing || e.button !== 0 || this.pointers.has(e.pointerId)) return;
            for (const p of this.pointers.values()) if (p.kind === kind) return;
            e.preventDefault();
            const touch = e.pointerType !== 'mouse';
            if (touch) this.vm.touch = true;
            // Pointer lock releases pointer capture. Keep the trigger on the window
            // from the first press so acquiring lock cannot interrupt a held draw.
            if (kind === 'look' && !touch && !this.locked && !this.lockFailed && !this.vm.finger) this.lock();
            const el = e.currentTarget;
            const p = {kind, el, touch, blocked:!!this.vm.inShelter, x:e.clientX, y:e.clientY, drag:0};
            if (kind === 'look') {
                p.originX=p.x; p.originY=p.y;
                p.elapsed=0; p.aiming=false;
            }
            this.pointers.set(e.pointerId, p);
            if (!this.locked && (touch || !this.wantLock) && el.setPointerCapture) {
                try { el.setPointerCapture(e.pointerId); } catch (_) { /* window handles release */ }
            }
            if (kind === 'fire' && touch) {
                p.radius = Math.max(1, el.getBoundingClientRect().width * .27);
                p.dx = p.dy = 0;
            }
            if (kind === 'stick') {
                p.rect = el.getBoundingClientRect();
                this.move(e);
            } else if (kind !== 'breath' && !p.blocked && (kind === 'fire' || !touch)) this.tap = .08;
        }

        move(e) {
            const p = this.pointers.get(e.pointerId);
            if (!p || !this.playing) return;
            if (p.kind === 'stick') {
                const {left,top,width,height} = p.rect;
                const x = e.clientX-left-width/2, y = e.clientY-top-height/2;
                const radius = Math.max(1, Math.min(width,height)*.32);
                const scale = Math.max(radius, Math.hypot(x,y));
                this.right = x/scale;
                this.forward = -y/scale;
                p.el.style.setProperty('--cp-stick-x', this.right*radius+'px');
                p.el.style.setProperty('--cp-stick-y', -this.forward*radius+'px');
            } else if (p.kind === 'fire' && p.touch) {
                // Relative to first contact, so a slightly off-centre tap stays on target.
                const x = e.clientX-p.x, y = e.clientY-p.y;
                const scale = Math.max(p.radius, Math.hypot(x,y));
                p.dx = x/scale;
                p.dy = y/scale;
                p.el.style.setProperty('--cp-stick-x', p.dx*p.radius+'px');
                p.el.style.setProperty('--cp-stick-y', p.dy*p.radius+'px');
            } else if (p.kind === 'look' && !this.locked) {
                const dx = e.clientX-p.x, dy = e.clientY-p.y;
                p.x = e.clientX;
                p.y = e.clientY;
                // Small finger jitter should not turn a hold into a swipe.
                p.drag = Math.max(p.drag,Math.hypot(e.clientX-p.originX,e.clientY-p.originY));
                this.turn(dx,dy,p.touch ? 2.6/Math.max(320,this.canvas.clientHeight) : .004);
            }
        }

        turn(dx,dy,scale) {
            if (this.ads || this.vm.ads) scale *= .4;
            this.yaw = (this.yaw + dx*scale) % (2*Math.PI);
            this.pitch = clamp(this.pitch - dy*scale, 1);
        }

        release(id, ended) {
            const p = this.pointers.get(id);
            if (!p) return;
            this.pointers.delete(id);
            if (p.kind === 'nade') this.vm.throwRelease(p.nade, !ended);
            else if (p.kind === 'stick' || (p.kind === 'fire' && p.touch)) {
                if (p.kind === 'stick') this.right = this.forward = 0;
                p.el.style.removeProperty('--cp-stick-x');
                p.el.style.removeProperty('--cp-stick-y');
            } else if (ended && !p.blocked && !this.vm.inShelter && p.kind === 'look' && p.touch && (p.aiming || p.drag < TAP_RADIUS) && this.playing) {
                this.tap = .08;
            }
            if (p.el.hasPointerCapture && p.el.hasPointerCapture(id)) p.el.releasePointerCapture(id);
        }

        fingerShot(point) {
            if (!this.playing || this.vm.inShelter || !this.vm.finger || !point ||
                !Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
            const aspect = this.canvas.clientWidth/Math.max(1,this.canvas.clientHeight);
            // Match the responsive perspective camera, independently of render resolution.
            const fov = root.CaptureRenderer && root.CaptureRenderer.fov ? root.CaptureRenderer.fov(aspect)
                : Math.max(60,Math.min(96,78/Math.sqrt(Math.max(.45,aspect))));
            const tan = Math.tan(fov*Math.PI/360);
            const x = clamp(2*point.x-1)*tan*aspect, y = clamp(1-2*point.y)*tan;
            const z = Math.cos(this.pitch)-y*Math.sin(this.pitch);
            this.aim = {
                aimYaw: this.yaw+Math.atan2(x,z),
                aimPitch: Math.atan2(Math.sin(this.pitch)+y*Math.cos(this.pitch), Math.hypot(x,z))
            };
            this.tap = .08;
        }

        input(dt) {
            const c = {type:'input', yaw:this.yaw, pitch:this.pitch, forward:0, right:0, fire:false, sprint:false,
                crouch:false, jump:false};
            if (!this.playing) return c;
            const k = this.keys;
            this.clock += dt;
            this.turn(k.has('ArrowRight')-k.has('ArrowLeft'), k.has('ArrowDown')-k.has('ArrowUp'), dt*1.65);
            const steer = this.steer();
            if (steer) this.turn(steer.x, steer.y, dt*1.65);
            const shift = k.has('ShiftLeft') || k.has('ShiftRight');
            let lungs = false;
            for (const p of this.pointers.values()) {
                // Only a stationary start engages sights. After that the same
                // finger may steer while a separate pointer keeps walking.
                if (p.kind === 'look' && p.touch && !p.blocked && !this.vm.inShelter) {
                    p.elapsed+=dt;
                    if (p.elapsed>=AIM_DELAY && p.drag<TAP_RADIUS) p.aiming=true;
                    if (p.aiming) c.aimHeld=true;
                }
                if (p.kind === 'breath') lungs = true;
                if (p.kind !== 'fire' || !p.touch) continue;
                const distance = Math.hypot(p.dx,p.dy);
                if (distance > .14) {
                    const speed = ((distance-.14)/.86)**2;
                    this.turn(p.dx, p.dy*.72, 2.8*dt*speed/distance);
                }
            }
            // The previous frame's effective sights (no sights while reloading or sprinting).
            const aiming = !!this.vm.ads;
            this.breathe(dt, aiming && (shift || lungs));
            this.steady(dt, aiming);
            const view = this.view;
            c.yaw = view.yaw;
            c.pitch = view.pitch;
            c.forward = clamp(this.forward + k.has('KeyW') - k.has('KeyS'));
            c.right = clamp(this.right + k.has('KeyD') - k.has('KeyA'));
            c.crouch = !!this.crouch;
            c.jump = this.jumpT > 0;
            this.jumpT = Math.max(0, (this.jumpT || 0)-dt);
            c.fire = this.mouseTrigger || this.tap > 0 || k.has('KeyJ');
            for (const p of this.pointers.values()) {
                if (!p.blocked && (p.kind === 'fire' || (p.kind === 'look' && !p.touch))) c.fire = true;
            }
            // Do not carry a held trigger or queued gesture through the doorway.
            if (this.vm.inShelter) {
                this.keys.delete('KeyJ');
                this.mouseTrigger=false;
                this.tap=0;
                this.aim=null;
                for (const p of this.pointers.values()) p.blocked=true;
                c.fire=false;
            }
            // Shooting replaces sprint with a walk. Preserve both movement axes.
            c.sprint = !c.fire && !c.aimHeld && !this.ads && (shift || Math.hypot(this.forward,this.right) > .92);
            if (this.aim) Object.assign(c, this.aim);
            this.tap = Math.max(0, this.tap-dt);
            if (!this.tap) this.aim = null;
            // A rested trigger lets the recoil pattern start over.
            if (c.fire) this.idle = 0;
            else if ((this.idle = (this.idle || 0)+dt) >= RESET) this.burst = 0;
            return c;
        }

        // Aim actually sent to the simulation: the look direction plus sight sway.
        get view() {
            return {yaw:(this.yaw+this.sway.x) % tau, pitch:clamp(this.pitch+this.sway.y, 1)};
        }

        // Hold breath: up to BREATH seconds of steady sights, then a forced
        // RECOVER with heavier sway. Releasing early refills the lungs.
        breathe(dt, want) {
            if (this.breathLock > 0) {
                this.breathLock = Math.max(0, this.breathLock-dt);
                want = false;
            }
            if (want && this.breath > 0) {
                this.breath = Math.max(0, this.breath-dt/BREATH);
                this.holdT += dt;
                this.holding = this.breath > 0;
                if (!this.holding) {
                    this.breathLock = RECOVER;
                    this.exhale = true;
                    this.holdT = 0;
                }
                return;
            }
            if (this.holding && this.holdT > .3) this.exhale = true;
            this.holding = false;
            this.holdT = 0;
            if (!this.breathLock) this.breath = Math.min(1, this.breath+dt/2.4);
        }

        // A slow figure-eight while zoomed. It moves the real aim, not just the view.
        steady(dt, aiming) {
            const want = aiming ? (this.holding ? .12 : this.breathLock ? 1.7 : 1) : 0;
            this.swayK += (want-this.swayK)*Math.min(1, dt*6);
            if (!want && this.swayK < 1e-3) this.swayK = 0;
            const a = this.swayK*(this.vm._motion && this.vm._motion.matches ? .6 : 1);
            this.sway.x = a ? .011*a*Math.sin(this.clock*.95) : 0;
            this.sway.y = a ? .007*a*Math.sin(this.clock*1.9) : 0;
        }

        // One accepted shot: climb and walk the aim by the fixed pattern.
        kick(opts) {
            const r = CaptureControls.recoil(++this.burst, opts);
            this.yaw = (this.yaw+r.yaw) % tau;
            this.pitch = clamp(this.pitch+r.pitch, 1);
            this.idle = 0;
            return r;
        }

        toggleCrouch() { if (this.playing) this.crouch = !this.crouch; }
        // Jumping from a crouch stands up first, as the simulation will not jump low.
        jump() {
            if (!this.playing) return;
            this.crouch = false;
            this.jumpT = .15;
        }
        breathDown(e) { this.down(e,'breath'); }
        takeExhale() {
            const due = this.exhale;
            this.exhale = false;
            return due;
        }

        // Cursor offset from the scene centre -> arrow-key-like turn rates (-1..1).
        steer() {
            const h = this.hover;
            if (!h || this.locked || !this.lockFailed || this.vm.finger) return null;
            for (const p of this.pointers.values()) if (p.kind === 'look') return null;
            const r = this.canvas.getBoundingClientRect();
            if (!r.width || !r.height) return null;
            const axis = (v, dead) => {
                const a = Math.abs(clamp(v));
                return a <= dead ? 0 : Math.sign(v)*Math.pow((a-dead)/(1-dead), 1.6);
            };
            const x = axis((h.x-r.left-r.width/2)/(r.width/2), .22);
            const y = axis((h.y-r.top-r.height/2)/(r.height/2), .35)*.7;
            return x || y ? {x, y} : null;
        }

        // Capture Point only. Give a tap enough time for the rifle to seat in
        // the sights without extending the trigger or changing manual aim.
        rifleSights(input, dt, ready) {
            if (!ready) this.sightHold=0;
            else if (input.fire) this.sightHold=.28;
            else this.sightHold=Math.max(0,this.sightHold-dt);
            input.ads=ready && (this.ads || !!input.aimHeld || this.sightHold>0);
            if (input.ads) input.sprint=false;
            return input.ads;
        }

        // Touch sights toggle. Mouse sights follow the held button.
        toggleAds() { if (this.playing) this.ads = !this.ads; }
        takeReload() {
            const wanted = this.reload && this.playing;
            this.reload = false;
            return wanted;
        }

        reset() {
            this.wantLock = false;
            this.mouseTrigger = this.ads = this.reload = false;
            this.sightHold = 0;
            if (this.locked) document.exitPointerLock();
            for (const id of this.pointers.keys()) this.release(id, false);
            this.keys.clear();
            this.tap = this.right = this.forward = 0;
            this.aim = this.hover = null;
            this.crouch = this.holding = this.exhale = false;
            this.burst = this.idle = this.jumpT = this.breathLock = this.holdT = this.swayK = 0;
            this.breath = 1;
            this.sway.x = this.sway.y = 0;
        }

        dispose() {
            this.dead = true;
            this.leaveScreen();
            this.reset();
            for (const remove of this.unbind.splice(0)) remove();
        }
    }
    // Deterministic per-shot recoil for the nth round of a burst (1-based).
    // Sights halve it, a crouch steadies it, reduced motion softens it.
    // The marksman rifle kicks hard once; the carbine is light and fast.
    const kitKick = [{pitch:1, yaw:1}, {pitch:.72, yaw:1.15}, {pitch:2.6, yaw:.4}, {pitch:.55, yaw:1.5}, {pitch:5, yaw:.2}];
    CaptureControls.recoil = (n, {ads=false, crouch=false, reduced=false, kit=0} = {}) => {
        const k = (ads ? .5 : 1)*(crouch ? .8 : 1)*(reduced ? .75 : 1), w = kitKick[kit] || kitKick[0];
        n = Math.max(1, Math.floor(n) || 1);
        return {pitch:(n === 1 ? .01 : .014)*k*w.pitch, yaw:pattern[(n-1) % pattern.length]*.006*k*w.yaw};
    };
    root.CaptureControls = CaptureControls;
})(typeof window === 'undefined' ? module.exports : window);
