/* First-person weapon and gloved hands, drawn in their own scene over the
 * world. Pose layers: idle breathing, walk/run bob, sprint carry, ADS, recoil,
 * reload (magazine swap with the support hand), equip raise, landing dip,
 * slide tilt and the lowered "safe" carry inside shelters. */
(function (root) {
    'use strict';
    const pi = Math.PI, tau = 2*pi, sin = Math.sin, cos = Math.cos;
    const models = {ranger:'assaultRifle', swift:'bullpup', focus:'sniperRifle'};
    const lengths = {assaultRifle:.5, bullpup:.43, sniperRifle:.6};
    const smooth = x => x <= 0 ? 0 : x >= 1 ? 1 : x*x*(3-2*x);
    const lerp = (a, b, k) => a+(b-a)*k;

    function CaptureViewmodel(T, opts) {
        opts = opts || {};
        const low = opts.quality === 'low', reduced = !!opts.reduced;
        const owned = new Set(), own = x => { owned.add(x); return x; };
        const scene = new T.Scene();
        const camera = new T.PerspectiveCamera(52, 1, .01, 10);
        scene.add(new T.HemisphereLight(0xdfe9f2, 0x4a4540, 1.05));
        const key = new T.DirectionalLight(0xfff0dc, 1.5);
        key.position.set(.6, 1.2, .5);
        scene.add(key);
        const rim = new T.DirectionalLight(0x9fc4ff, .55);
        rim.position.set(-.8, .3, -.6);
        scene.add(rim);
        const flashLight = new T.PointLight(0xffc27a, 0, 1.6, 2);
        scene.add(flashLight);

        // Pose hierarchy: rig (body motion) > gun (recoil, reload tilt).
        const rig = new T.Group(), gunPivot = new T.Group(), holster = new T.Group();
        scene.add(rig);
        rig.add(gunPivot);
        gunPivot.add(holster);

        // ---------------- gloved hands ----------------
        const glove = own(new T.MeshStandardMaterial({color:0x2a2e33, roughness:.85, metalness:0}));
        const knuckle = own(new T.MeshStandardMaterial({color:0x3d434a, roughness:.6, metalness:.1}));
        const sleeve = own(new T.MeshStandardMaterial({color:0x34475e, roughness:.92, metalness:0}));
        const cuff = own(new T.MeshStandardMaterial({color:0x1d2329, roughness:.8, metalness:0}));
        const accent = own(new T.MeshStandardMaterial({color:0x46b8ff, emissive:0x1d6fae, emissiveIntensity:.6, roughness:.4}));
        const capsule = own(new T.CylinderGeometry(1, 1, 1, low ? 6 : 10, 1));
        const ball = own(new T.SphereGeometry(1, low ? 8 : 12, low ? 6 : 8));
        const block = own(new T.BoxGeometry(1, 1, 1));
        function part(geo, mat, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
            const m = new T.Mesh(geo, mat);
            m.position.set(x, y, z);
            m.scale.set(sx, sy, sz);
            m.rotation.set(rx, ry, rz);
            return m;
        }
        // A hand: palm, four curled fingers wrapped around a grip, a thumb, a
        // knuckle guard and a forearm sleeve. Local -Z is along the fingers.
        function hand(mirror) {
            const g = new T.Group();
            g.add(part(block, glove, 0, 0, 0, .062, .03, .07));
            g.add(part(block, knuckle, 0, .018, -.012, .056, .01, .038));
            for (let i = 0; i < 4; i++) {
                const x = (-.022+i*.0147)*mirror;
                const f = new T.Group();
                f.position.set(x, -.004, -.036);
                f.add(part(capsule, glove, 0, -.012, -.01, .0072, .03, .0072, -.9, 0, 0));
                f.add(part(capsule, glove, 0, -.036, -.006, .0066, .024, .0066, .5, 0, 0));
                f.add(part(ball, glove, 0, -.012, -.022, .0076, .0076, .0076));
                g.add(f);
            }
            const thumb = new T.Group();
            thumb.position.set(.034*mirror, -.006, -.002);
            thumb.add(part(capsule, glove, 0, 0, -.018, .0085, .034, .0085, -1.25, .35*mirror, 0));
            g.add(thumb);
            g.add(part(capsule, cuff, 0, 0, .05, .036, .04, .03, pi/2, 0, 0));
            g.add(part(capsule, sleeve, 0, -.004, .16, .044, .19, .038, pi/2, 0, 0));
            g.add(part(block, accent, .0*mirror, .036, .12, .02, .006, .07));
            return g;
        }
        const right = hand(1), left = hand(-1);
        holster.add(right, left);

        // A magazine the support hand carries during a reload.
        const loose = new T.Group();
        loose.add(part(block, own(new T.MeshStandardMaterial({color:0x2c3136, roughness:.5, metalness:.35})), 0, -.045, 0, .022, .1, .055));
        loose.add(part(block, own(new T.MeshStandardMaterial({color:0xc9a54a, roughness:.4, metalness:.6})), 0, .008, -.012, .012, .01, .02));
        loose.visible = false;
        holster.add(loose);

        // ---------------- weapons ----------------
        // Procedural stand-in until the model decodes (and when GLTF is missing).
        const fallback = new T.Group();
        {
            const dark = own(new T.MeshStandardMaterial({color:0x2b3035, roughness:.55, metalness:.3}));
            const furniture = own(new T.MeshStandardMaterial({color:0x5a604f, roughness:.8, metalness:0}));
            fallback.add(part(block, dark, 0, 0, 0, .05, .07, .4));
            fallback.add(part(block, furniture, 0, -.02, .22, .045, .09, .16));
            fallback.add(part(block, dark, 0, -.07, .08, .04, .1, .05, .3));
            fallback.add(part(block, dark, 0, -.07, -.06, .03, .11, .05));
            fallback.add(part(capsule, dark, 0, .01, -.28, .012, .2, .012, pi/2));
            fallback.add(part(block, dark, 0, .05, .02, .03, .03, .1));
        }
        let gun = fallback, gunKey = '', ticket = null, dead = false;
        holster.add(fallback);
        const v = new T.Vector3();
        // Sight line in holster space, measured from vertices (Box3 overestimates
        // rotated sub-meshes in converted models).
        function measure(object) {
            object.updateMatrixWorld(true);
            holster.updateMatrixWorld(true);
            const inv = new T.Matrix4().copy(holster.matrixWorld).invert();
            const top = {y:-Infinity, x:0};
            let back = -Infinity, front = Infinity;
            object.traverse(o => {
                const p = o.isMesh && o.geometry && o.geometry.attributes.position;
                if (!p) return;
                for (let i = 0; i < p.count; i++) {
                    v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).applyMatrix4(inv);
                    if (v.y > top.y) { top.y = v.y; top.x = v.x; }
                    if (v.z > back) back = v.z;
                    if (v.z < front) front = v.z;
                }
            });
            return {y:top.y, x:top.x, back, front};
        }
        let sight = {y:.035, x:0, back:.3, front:-.38};
        function decode(data) {
            const bytes = atob(data), out = new Uint8Array(bytes.length);
            for (let i = 0; i < bytes.length; i++) out[i] = bytes.charCodeAt(i);
            return out.buffer;
        }
        function release(model) {
            model.traverse(o => {
                if (o.geometry) o.geometry.dispose();
                for (const m of [].concat(o.material || [])) {
                    for (const k of Object.keys(m)) if (m[k] && m[k].isTexture) m[k].dispose();
                    m.dispose();
                }
            });
        }
        // Normalise a gun-pack model: barrel along -Z, centred, fixed length,
        // and calm the toy-bright paint toward field finishes with a team stripe.
        function mount(model, name) {
            model.updateMatrixWorld(true);
            const box = new T.Box3().setFromObject(model), size = box.getSize(new T.Vector3());
            const length = lengths[name] || .5, scale = length/Math.max(.01, size.x);
            model.scale.setScalar(scale);
            model.position.copy(box.getCenter(new T.Vector3()).multiplyScalar(-scale));
            const turn = new T.Group();
            turn.rotation.y = pi/2;
            turn.add(model);
            model.traverse(o => {
                if (!o.isMesh) return;
                o.frustumCulled = false;
                for (const m of [].concat(o.material || [])) {
                    if (m.color) {
                        const hsl = {};
                        m.color.getHSL(hsl);
                        const bright = hsl.s > .45 && hsl.l > .35;
                        if (bright) m.color.setHSL(.58, .5, .38).convertSRGBToLinear();
                        else m.color.setHSL(hsl.h, hsl.s*.3, Math.max(.27, Math.min(.46, hsl.l*.85+.1))).convertSRGBToLinear();
                    }
                    // No environment map: keep metals low so the rifle never reads as a black cut-out.
                    if ('metalness' in m) m.metalness = Math.min(Math.max(m.metalness, .1), .28);
                    if ('roughness' in m) m.roughness = Math.max(m.roughness, .42);
                    if (!low && m.color) {
                        const finishes = {Main:0x43505a, MainLight:0x68767c, MainDark:0x21292e,
                            EdgeWear:0x818888, Metal:0x39454c, LightMetal:0x778088,
                            DarkMetal:0x252b31, Black:0x15191b, Grey:0x4e585c, Glass:0x166388};
                        if (finishes[m.name]) m.color.setHex(finishes[m.name]).convertSRGBToLinear();
                        m.roughness = m.name === 'EdgeWear' ? .31 : .56;
                        m.metalness = .24;
                    }
                    m.fog = false;
                }
            });
            return turn;
        }
        // ---------------- special weapons (procedural, original designs) ----------------
        const olive = own(new T.MeshStandardMaterial({color:0x4d5540, roughness:.7, metalness:.15}));
        const steel = own(new T.MeshStandardMaterial({color:0x30363c, roughness:.45, metalness:.45}));
        const glowStrip = own(new T.MeshStandardMaterial({color:0x7fe8ff, emissive:0x3fc4ff, emissiveIntensity:1.6, roughness:.3}));
        const specials = {};
        {
            // Storm: a rotary gun with a side drum and six spinning barrels.
            const g = new T.Group(), spinner = new T.Group();
            g.add(part(block, steel, 0, 0, .06, .09, .11, .34));
            g.add(part(block, olive, 0, .075, .02, .03, .04, .2));
            g.add(part(capsule, olive, -.075, -.05, .08, .075, .085, .075, 0, 0, pi/2));
            g.add(part(block, glowStrip, .047, .015, .04, .004, .02, .24));
            g.add(part(block, steel, 0, -.085, .15, .04, .09, .05, .3));
            spinner.position.set(0, 0, -.12);
            for (let i = 0; i < 6; i++) {
                const a = i*pi/3;
                spinner.add(part(capsule, steel, cos(a)*.028, sin(a)*.028, -.18, .011, .38, .011, pi/2));
            }
            spinner.add(part(capsule, olive, 0, 0, -.33, .048, .02, .048, pi/2));
            spinner.add(part(capsule, olive, 0, 0, -.05, .05, .03, .05, pi/2));
            g.add(spinner);
            g.visible = false;
            holster.add(g);
            specials.storm = {group:g, spinner, sight:{y:.095, x:0, back:.16, front:-.5}};
        }
        {
            // Rail launcher: a single-shot tube with charged guide rails.
            const g = new T.Group();
            g.add(part(capsule, olive, 0, 0, -.05, .066, .72, .066, pi/2));
            g.add(part(capsule, steel, 0, 0, -.42, .075, .05, .075, pi/2));
            g.add(part(capsule, steel, 0, 0, .3, .08, .06, .08, pi/2));
            g.add(part(block, glowStrip, .05, .045, -.08, .006, .012, .56));
            g.add(part(block, glowStrip, -.05, .045, -.08, .006, .012, .56));
            g.add(part(block, steel, 0, .085, -.02, .025, .04, .09));
            g.add(part(block, steel, 0, -.1, .1, .04, .1, .05, .25));
            g.add(part(block, steel, 0, -.08, -.14, .035, .07, .04));
            g.visible = false;
            holster.add(g);
            specials.launcher = {group:g, sight:{y:.105, x:0, back:.2, front:-.46}};
        }
        let specKey = '', rifleSight = null;
        function equip(kit) {
            const spec = specials[kit] || null;
            for (const k in specials) specials[k].group.visible = specials[k] === spec;
            if (spec) {
                if (specKey !== kit) { specKey = kit; sight = spec.sight; }
                gun.visible = false;
                return;
            }
            if (specKey) { specKey = ''; if (rifleSight) sight = rifleSight; }
            gun.visible = true;
            equipRifle(kit);
        }
        function equipRifle(kit) {
            const name = models[kit] || models.ranger;
            if (name === gunKey) return;
            gunKey = name;
            const data = root.SHOOTER_MODEL_DATA && root.SHOOTER_MODEL_DATA[name];
            if (!data || !T.GLTFLoader) return;
            const mine = ticket = {};
            try {
                const loader = new T.GLTFLoader();
                const install = g => {
                    if (dead || mine !== ticket) { release(g.scene); return; }
                    const next = mount(g.scene, name);
                    holster.remove(gun);
                    if (gun !== fallback) release(gun);
                    gun = next;
                    holster.add(gun);
                    rifleSight = measure(gun);
                    gun.visible = !specKey;
                    if (!specKey) sight = rifleSight;
                };
                const basic = () => {
                    if (!dead && mine === ticket) loader.parse(decode(data), '', install, () => {});
                };
                if (low || !loader.load) basic();
                else loader.load('assets/capture-point/models/quay/finish-'+name+'.glb', install, undefined, basic);
            } catch (_) { /* the procedural rifle stays */ }
        }

        // Muzzle flash: two crossed additive quads and a star sprite.
        const flashTex = (() => {
            const c = document.createElement('canvas');
            c.width = c.height = 64;
            const x = c.getContext('2d');
            const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
            g.addColorStop(0, 'rgba(255,250,230,1)'); g.addColorStop(.25, 'rgba(255,200,110,.95)');
            g.addColorStop(.6, 'rgba(255,120,40,.35)'); g.addColorStop(1, 'rgba(255,90,20,0)');
            x.fillStyle = g; x.fillRect(0, 0, 64, 64);
            x.globalCompositeOperation = 'lighter';
            x.strokeStyle = 'rgba(255,230,170,.8)'; x.lineWidth = 3;
            for (let i = 0; i < 6; i++) { const a = i*pi/3; x.beginPath(); x.moveTo(32, 32); x.lineTo(32+cos(a)*30, 32+sin(a)*30); x.stroke(); }
            return own(new T.CanvasTexture(c));
        })();
        const flashMat = own(new T.SpriteMaterial({map:flashTex, blending:T.AdditiveBlending, depthWrite:false, transparent:true, fog:false}));
        const flash = new T.Sprite(flashMat);
        flash.visible = false;
        holster.add(flash);
        // Smoke curl after bursts.
        const smokeMat = own(new T.SpriteMaterial({map:flashTex, color:0x9a9a9a, transparent:true, opacity:0, depthWrite:false, fog:false}));
        const smoke = new T.Sprite(smokeMat);
        smoke.visible = false;
        holster.add(smoke);
        // Brass: a small pool of casings ejected to the right.
        const brassMat = own(new T.MeshStandardMaterial({color:0xc8a04a, roughness:.35, metalness:.8}));
        const shells = [];
        for (let i = 0; i < 6; i++) {
            const m = part(capsule, brassMat, 0, 0, 0, .0045, .022, .0045);
            m.visible = false;
            scene.add(m);
            shells.push({m, age:9, vx:0, vy:0, vz:0});
        }
        let nextShell = 0;

        // ---------------- pose state ----------------
        let t = 0, ads = 0, sprint = 0, lowered = 0, equipT = 0, kick = 0, kickYaw = 0, phase = 0, bobAmp = 0;
        let swayX = 0, swayY = 0, land = 0, slide = 0, crouch = 0, lastYaw = null, lastPitch = 0, smokeAge = 9, aspect = 1, inspect = 0;
        let size = 1;
        const muzzle = new T.Vector3();
        // Hands live in the weapon's space so they follow recoil and tilt exactly.
        const grips = {assaultRifle:{grip:[.004, -.078, .085], guard:[-.004, -.05, -.13], mag:[0, -.1, -.005]},
            bullpup:{grip:[.004, -.08, -.03], guard:[-.004, -.05, -.17], mag:[0, -.09, .11]},
            sniperRifle:{grip:[.004, -.075, .1], guard:[-.004, -.05, -.16], mag:[0, -.09, .02]},
            storm:{grip:[.004, -.11, .17], guard:[-.03, .02, -.06], mag:[-.07, -.06, .08]},
            launcher:{grip:[.004, -.125, .1], guard:[-.004, -.1, -.14], mag:[0, -.08, .02]}};
        // A thrown device in the support hand: raised to the face while held, then
        // swung forward and released.
        const nadeMats = {grenade:own(new T.MeshStandardMaterial({color:0x26323a, emissive:0x2fb8ff, emissiveIntensity:1.4, roughness:.4, metalness:.4})),
            flash:own(new T.MeshStandardMaterial({color:0xd8e2e8, emissive:0x8fe8ff, emissiveIntensity:1, roughness:.3}))};
        const held = new T.Mesh(own(new T.IcosahedronGeometry(.032, 1)), nadeMats.grenade);
        held.visible = false;
        holster.add(held);
        const raised = new T.Vector3(-.11, .03, -.12), flung = new T.Vector3(-.03, .12, -.46);
        let holdK = 0, holdKind = '';
        const magAt = new T.Vector3(), guardAt = new T.Vector3(), beltAt = new T.Vector3(), handAt = new T.Vector3();
        // Point each forearm (+Z) at its elbow, out of frame low and to the side.
        const elbowR = new T.Vector3(.2, -.42, .42), elbowL = new T.Vector3(-.16, -.5, .06);
        const upR = new T.Vector3(.3, 1, 0).normalize(), upL = new T.Vector3(-1, .2, 0).normalize();
        const look = new T.Matrix4();
        function aimHand(h, elbow, upv) {
            look.lookAt(elbow, h.position, upv);
            h.quaternion.setFromRotationMatrix(look);
        }
        function poseHands(rel) {
            const g = grips[specKey || gunKey] || grips.assaultRifle;
            right.position.set(g.grip[0]+.028, g.grip[1], g.grip[2]);
            aimHand(right, elbowR, upR);
            guardAt.set(g.guard[0]+.004, g.guard[1]-.03, g.guard[2]);
            magAt.set(g.mag[0]-.03, g.mag[1]-.03, g.mag[2]);
            beltAt.set(-.16, -.36, .12);
            // Reload choreography: reach to the magazine, pull it down out of view,
            // bring a fresh one up, seat it, return to the handguard.
            let carry = false;
            handAt.copy(guardAt);
            // Throw choreography overrides the support hand.
            const th = poseHands.throwT;
            if (holdK > .01 || th < .5) {
                if (th < .5) {
                    const k = th/.5;
                    if (k < .35) handAt.copy(raised).lerp(flung, smooth(k/.35));
                    else handAt.copy(flung).lerp(guardAt, smooth((k-.35)/.65));
                } else handAt.copy(guardAt).lerp(raised, smooth(holdK));
                left.position.copy(handAt);
                aimHand(left, elbowL, upL);
                loose.visible = false;
                held.visible = holdK > .3 || th < .16;
                if (held.visible) {
                    held.material = nadeMats[holdKind] || nadeMats.grenade;
                    held.position.copy(handAt).add(v.set(.005, .035, -.035));
                    held.rotation.y += .05;
                }
                return;
            }
            held.visible = false;
            if (rel > 0) {
                if (rel < .2) handAt.copy(guardAt).lerp(magAt, smooth(rel/.2));
                else if (rel < .48) { handAt.copy(magAt).lerp(beltAt, smooth((rel-.2)/.28)); carry = true; }
                else if (rel < .76) { handAt.copy(beltAt).lerp(magAt, smooth((rel-.48)/.28)); carry = true; }
                else handAt.copy(magAt).lerp(guardAt, smooth((rel-.76)/.24));
            }
            left.position.copy(handAt);
            aimHand(left, elbowL, upL);
            loose.visible = carry;
            if (carry) { loose.position.copy(handAt).add(v.set(.03, .06, 0)); loose.rotation.set(0, 0, 0); }
        }

        // st: {kit, ads, sprint, move, shot, reload (0..1), lowered, land, slide,
        //      crouch, yaw, pitch, aspect, preview, dt, zoomed}
        function update(dt, st) {
            const step = Math.min(.1, Math.max(0, dt));
            t += step;
            equip(st.kit);
            aspect = st.aspect || aspect;
            camera.aspect = aspect;
            camera.updateProjectionMatrix();
            const k = reduced ? 0 : 1, f = n => Math.min(1, step*n);
            ads += ((st.ads && !st.lowered && !st.reload ? 1 : 0)-ads)*f(st.kit === 'focus' ? 10 : 14);
            sprint += ((st.sprint && !st.ads ? 1 : 0)-sprint)*f(9);
            lowered += ((st.lowered ? 1 : 0)-lowered)*f(7);
            slide += ((st.slide ? 1 : 0)-slide)*f(10);
            crouch += ((st.crouch ? 1 : 0)-crouch)*f(10);
            equipT = Math.min(1, equipT+step*2.6);
            if (st.equip) equipT = 0;
            if (st.land) land = Math.min(1, land+st.land);
            land = Math.max(0, land-step*4);
            if (st.preview) inspect += step; else inspect = 0;
            const move = Math.min(1, st.move || 0);
            bobAmp += (move-bobAmp)*f(8);
            phase += step*(st.sprint ? 12.5 : 8.6)*Math.min(1, move+.1);
            if (st.shot) {
                kick = Math.min(1.6, kick+(st.kit === 'focus' ? 1 : st.kit === 'launcher' ? 1.6 : st.kit === 'storm' ? .3 : .55));
                kickYaw = (Math.random()-.5)*.6;
                if (!reduced && st.kit !== 'launcher') {
                    const sh = shells[nextShell++ % shells.length];
                    sh.age = 0; sh.vx = .5+Math.random()*.3; sh.vy = .9+Math.random()*.3; sh.vz = .1;
                    sh.m.position.set(.02, .01, -.15).applyMatrix4(holster.matrixWorld);
                }
                smokeAge = 0;
            }
            kick = Math.max(0, kick-step*(st.kit === 'focus' ? 3.2 : st.kit === 'launcher' ? 2.4 : st.kit === 'storm' ? 14 : 9));
            // Weapon size grows with screen width but stays out of the reticle in portrait.
            const portrait = aspect < 1;
            size = Math.min(1, .45+aspect*.5);
            rig.scale.setScalar(size);

            if (lastYaw === null || st.preview) { lastYaw = st.yaw || 0; lastPitch = st.pitch || 0; }
            let dyaw = (st.yaw || 0)-lastYaw;
            dyaw = Math.atan2(sin(dyaw), cos(dyaw));
            const dpitch = (st.pitch || 0)-lastPitch;
            lastYaw = st.yaw || 0; lastPitch = st.pitch || 0;
            const steady = 1-.85*ads;
            swayX += (Math.max(-.05, Math.min(.05, -dyaw*.6))*k*steady-swayX)*f(9);
            swayY += (Math.max(-.035, Math.min(.035, dpitch*.45))*k*steady-swayY)*f(9);

            const rel = st.reload || 0;
            // Holding a throwable: the rifle drops a touch while the hand comes up.
            if (st.hold) holdKind = st.hold;
            holdK += ((st.hold ? 1 : 0)-holdK)*f(12);
            poseHands.throwT = st.throwT === undefined ? 9 : st.throwT;
            const cookPulse = st.hold === 'grenade' ? .9+1.6*(st.cook || 0)*(.5+.5*sin(t*(8+30*(st.cook || 0)))) : 1;
            nadeMats.grenade.emissiveIntensity = 1.4*cookPulse;
            const sp = specials.storm;
            if (sp.group.visible) sp.spinner.rotation.z += step*(st.spin || 0)*42;
            const half = Math.tan(26*pi/180);
            const hipX = portrait ? Math.min(.09, half*aspect*.5) : Math.min(.13, half*aspect*.32), hipY = portrait ? -.15 : -.125, hipZ = -.4;
            // Sights: the measured sight top sits exactly on the view axis.
            const aimX = -sight.x*size, aimY = -sight.y*size-.001, aimZ = -.075-sight.back*size;
            const a = smooth(ads);
            let px = lerp(hipX, aimX, a), py = lerp(hipY, aimY, a), pz = lerp(hipZ, aimZ, a);
            // At the hip the muzzle points a touch right of centre so the rifle reads long.
            let rx = .02*(1-a), ry = -.07*(1-a), rz = 0;
            const bob = k*bobAmp*(1-.85*a);
            const run = sprint*(1-lowered);
            px += bob*.011*sin(phase*.5)*(1+run*.6)+swayX;
            py += -bob*.009*Math.abs(cos(phase*.5))*(1+run)+swayY+k*(1-a)*.003*sin(t*1.7);
            rx += k*bob*.012*cos(phase)+swayY*1.4;
            rz += k*bob*.02*sin(phase*.5)+swayX*1.8;
            // Sprint carry: rifle across the chest, muzzle low and left.
            px += run*-.04; py += run*-.045; pz += run*.03;
            rx += run*-.28; ry += run*.75; rz += run*.32;
            // Lowered safe carry inside shelters.
            py += lowered*-.11; pz += lowered*.06; rx += lowered*-.55; ry += lowered*.32;
            // Equip raise from below.
            const e = 1-smooth(equipT);
            py += e*-.24; rx += e*-.9;
            // Weapon swap: the outgoing weapon lowers out of frame, the new one rises.
            const sw = smooth(st.swap || 0);
            py += sw*-.3; rx += sw*-1.05; px += sw*.03;
            py += holdK*-.035; rx += holdK*-.12; px += holdK*.02;
            // Landing dip and slide lean.
            py -= k*land*.035; rx -= k*land*.08;
            rz += k*slide*.32; py += slide*-.02;
            py += crouch*-.008;
            // Reload: tilt the gun to show the magazine well.
            const tilt = sin(pi*Math.min(1, rel*1.05));
            rz += tilt*.55; rx += tilt*.18; py += tilt*-.03; px += tilt*-.02;
            // Recoil: kick back and up with a slight random yaw.
            const kk = kick*(st.kit === 'focus' ? 1.3 : st.kit === 'launcher' ? 1.5 : 1)*(1-.55*a);
            if (st.kit === 'storm' && kick > .05 && !reduced) { px += (Math.random()-.5)*.004; py += (Math.random()-.5)*.004; }
            pz += kk*.045; rx += kk*.09; ry += kickYaw*kk*.05; py += kk*.006;
            if (st.preview) {
                // Inspect pose for the loadout screen.
                const turn = reduced ? .9 : .9+.25*sin(inspect*.8);
                // Showcase on the side away from the briefing panel (st.side: 1 right, -1 left).
                px = portrait ? 0 : (st.side || 0)*.15*Math.min(1.8, st.aspect || 1.6); py = portrait ? .07 : -.03; pz = -.5;
                rx = .1; ry = turn; rz = .08;
                rig.scale.setScalar(portrait ? .7 : .8);
            }
            rig.position.set(px, py, pz);
            rig.rotation.set(rx, ry, rz);
            gunPivot.rotation.set(0, 0, 0);
            poseHands(rel);
            right.visible = left.visible = !st.preview;
            // Through a magnified optic the rifle drops out of view.
            rig.visible = !(st.kit === 'focus' && a > .9);

            // Flash, smoke and brass.
            muzzle.set(0, .012, (sight.front || -.38)-.02);
            const lit = !!st.shot && !st.preview;
            flash.visible = lit;
            if (lit) {
                flash.position.copy(muzzle);
                flash.scale.setScalar((st.kit === 'focus' ? .2 : st.kit === 'launcher' ? .34 : .13)+.05*Math.random());
                flashMat.rotation = Math.random()*tau;
            }
            flashLight.intensity = lit ? 3 : Math.max(0, flashLight.intensity-step*60);
            rig.updateMatrixWorld(true);
            if (lit) flashLight.position.copy(muzzle).applyMatrix4(holster.matrixWorld);
            smokeAge += step;
            smoke.visible = !reduced && smokeAge < .6 && !st.preview;
            if (smoke.visible) {
                smoke.position.set(muzzle.x-smokeAge*.05, muzzle.y+smokeAge*.12, muzzle.z+smokeAge*.05);
                smoke.scale.setScalar(.05+smokeAge*.25);
                smokeMat.opacity = .25*(1-smokeAge/.6);
            }
            for (const sh of shells) {
                sh.age += step;
                sh.m.visible = sh.age < .5;
                if (!sh.m.visible) continue;
                sh.vy -= 4.2*step;
                sh.m.position.x += sh.vx*step; sh.m.position.y += sh.vy*step; sh.m.position.z += sh.vz*step;
                sh.m.rotation.x += step*20; sh.m.rotation.z += step*14;
            }
        }
        function render(renderer) {
            renderer.clearDepth();
            renderer.render(scene, camera);
        }
        // Muzzle position on screen (NDC) so world tracers start at the barrel.
        const ndc = new T.Vector3();
        function muzzleNdc() {
            ndc.copy(muzzle).applyMatrix4(holster.matrixWorld).project(camera);
            return ndc;
        }
        function sightScreen() {
            v.set(sight.x, sight.y, sight.front).applyMatrix4(holster.matrixWorld).project(camera);
            return {x:(v.x+1)/2, y:(1-v.y)/2, model:gun === fallback ? 'procedural' : gunKey};
        }
        function dispose() {
            dead = true;
            ticket = null;
            if (gun !== fallback) release(gun);
            for (const x of owned) x.dispose();
            owned.clear();
            scene.clear();
        }
        return {scene, camera, update, render, muzzleNdc, sight:sightScreen, dispose, get ads() { return ads; }};
    }
    root.CaptureViewmodel = CaptureViewmodel;
})(typeof window !== 'undefined' ? window : globalThis);
