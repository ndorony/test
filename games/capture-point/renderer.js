/* Capture Point renderer: Harbor Lab 7 in Three.js r128. Presentation only:
 * it reads sampled simulation snapshots and never changes game state.
 * Owns: the WebGL renderer, the static world (world.js), robots (robots.js),
 * the first-person viewmodel (viewmodel.js), objectives, projectiles and a
 * pooled particle system. Everything is released by dispose(). */
(function (root) {
    'use strict';
    const pi = Math.PI, tau = 2*pi, sin = Math.sin, cos = Math.cos;
    const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
    // Vertical field of view that stays comfortable from portrait phones to ultrawide.
    const fov = aspect => clamp(78/Math.sqrt(Math.max(.45, aspect)), 60, 96);
    const teamColor = {blue:0x3fb6ff, red:0xff8a2c, '':0xe8e4d6};
    // Colours authored as sRGB hex are converted once to the linear working
    // space (output is sRGB-encoded). Shader materials are left alone.
    const done = new WeakSet();
    const toLinear = c => c <= .04045 ? c/12.92 : Math.pow((c+.055)/1.055, 2.4);
    function linearize(object) {
        object.traverse(o => {
            if (!o.isMesh && !o.isSprite) return;
            for (const m of [].concat(o.material || [])) {
                if (done.has(m) || m.isShaderMaterial) continue;
                done.add(m);
                if (m.color) m.color.convertSRGBToLinear();
                if (m.emissive) m.emissive.convertSRGBToLinear();
            }
            const c = o.geometry && o.geometry.attributes && o.geometry.attributes.color;
            if (c && !done.has(c)) {
                done.add(c);
                for (let i = 0; i < c.array.length; i++) c.array[i] = toLinear(c.array[i]);
                c.needsUpdate = true;
            }
        });
    }

    function CaptureRenderer(canvas, quality, reduced, palette, sim = root.CaptureSim) {
        const T = root.THREE, map = sim.map;
        const low = quality === 'low', high = quality === 'high';
        const opts = {alpha:false, antialias:!low, powerPreference:low ? 'low-power' : 'high-performance'};
        const gl = T && (canvas.getContext('webgl2', opts) || canvas.getContext('webgl', opts));
        if (!gl || !map || !root.CaptureWorld) return new FlatView(canvas, reduced, sim);
        const engine = new T.WebGLRenderer(Object.assign({canvas, context:gl}, opts));
        engine.autoClear = false;
        engine.outputEncoding = T.sRGBEncoding;
        engine.toneMapping = T.ACESFilmicToneMapping;
        // Exposure and fill are set per district (CaptureScenery.light): a strong
        // sun against a weaker, tinted sky fill keeps shadows readable and stops
        // pale ground and white walls from washing out under ACES.
        const light = CaptureScenery.light[map.id];
        const baseExposure = light && light.exposure || 1.02;
        engine.toneMappingExposure = baseExposure;
        engine.shadowMap.enabled = !low;
        engine.shadowMap.type = high ? T.PCFSoftShadowMap : T.PCFShadowMap;
        engine.shadowMap.autoUpdate = false;
        const owned = new Set(), own = x => { owned.add(x); return x; };

        const scene = new T.Scene();
        const fogColor = new T.Color(light ? light.fog : 0xbfc9cb);
        scene.fog = new T.FogExp2(fogColor, low ? .0135 : .0098);
        const camera = new T.PerspectiveCamera(70, 1, .05, 520);
        scene.add(camera);

        const world = root.CaptureWorld.build(T, map, quality, reduced);
        world.setFog(fogColor, scene.fog.density);
        scene.add(world.group);

        // Static reflection probe for PBR surfaces. Reuse the same filtered sky
        // for all dock props, without touching the cached template materials.
        const dockProps = world.group.children.filter(o => o.userData.quay);
        if (dockProps.length && T.PMREMGenerator) {
            const sky = document.createElement('canvas');
            sky.width = 512; sky.height = 256;
            const ctx = sky.getContext('2d'), ramp = ctx.createLinearGradient(0,0,0,256);
            for (const [h,c] of [[0,'#639aca'],[.38,'#b4cee6'],[.49,'#ffe9cf'],
                [.51,'#887f77'],[.7,'#5f6062'],[1,'#474948']]) ramp.addColorStop(h,c);
            ctx.fillStyle = ramp;
            ctx.fillRect(0,0,512,256);
            for (let i=0;i<32;i++) {
                const h = 4+13*(1+Math.sin(i*4.7));
                ctx.fillStyle = i%3 ? '#424751' : '#707889';
                ctx.fillRect(i*16,137-h,14,h);
            }
            const src = new T.CanvasTexture(sky);
            src.encoding = T.sRGBEncoding;
            const generator = new T.PMREMGenerator(engine);
            const env = own(generator.fromEquirectangular(src));
            generator.dispose();
            src.dispose();
            const variants = new Map();
            for (const prop of dockProps) prop.traverse(o => {
                if (!o.isMesh || !o.material.isMeshStandardMaterial) return;
                const base = o.material;
                if (!variants.has(base)) {
                    const mat = own(base.clone());
                    mat.envMap = env.texture;
                    mat.envMapIntensity = mat.transparent ? 1.65 : .72;
                    // Preserve the atlas wear and fittings while varying painted panels.
                    if (mat.userData.cargoTint) {
                        const tint = new T.Color(mat.userData.cargoTint).convertSRGBToLinear();
                        mat.onBeforeCompile = shader => {
                            shader.uniforms.cargoTint = {value:tint};
                            shader.vertexShader = 'varying vec3 boxPoint;\n'+shader.vertexShader.replace(
                                '#include <begin_vertex>', '#include <begin_vertex>\nboxPoint = position;');
                            shader.fragmentShader = 'uniform vec3 cargoTint; varying vec3 boxPoint;\n'+shader.fragmentShader.replace(
                                '#include <map_fragment>', `#include <map_fragment>
                                vec3 albedo = diffuseColor.rgb;
                                float paint = smoothstep(.005,.04,albedo.r-albedo.g);
                                float panel = step(1.12,abs(boxPoint.x)) * step(abs(boxPoint.z),2.89)
                                    * step(.14,boxPoint.y) * step(boxPoint.y,2.48);
                                float weather = .75+.12*sin(boxPoint.z*18.)+.15*sin(boxPoint.z*43.);
                                vec3 enamel = cargoTint*clamp(albedo.r*6.,.32,1.6);
                                diffuseColor.rgb = mix(mix(albedo*1.4,enamel,paint),
                                    cargoTint*(weather+.65*albedo.r),panel);`);
                        };
                        mat.customProgramCacheKey = () => 'harborCargo';
                    }
                    if (mat.transparent) mat.depthWrite = false;
                    variants.set(base,mat);
                }
                o.material = variants.get(base);
            });
        }

        // ---------------- light ----------------
        const hemi = new T.HemisphereLight(light ? light.sky : 0xd4e4f2, light ? light.earth : 0x6a604e, light ? light.hemi || 1.12 : .78);
        scene.add(hemi);
        const sun = new T.DirectionalLight(light ? light.sun : 0xfff0d6, light ? light.power : 2.35);
        const sunDir = world.sun.clone().normalize();
        sun.castShadow = !low;
        if (!low) {
            const s = high ? 2048 : 1024, ext = high ? 44 : 34;
            sun.shadow.mapSize.set(s, s);
            Object.assign(sun.shadow.camera, {left:-ext, right:ext, top:ext, bottom:-ext, near:1, far:220});
            sun.shadow.camera.updateProjectionMatrix();
            sun.shadow.bias = -.0004;
            sun.shadow.normalBias = .04;
        }
        scene.add(sun, sun.target);
        // Warm practical light in the bunker, team-coloured lights in the huts.
        const bunkerLight = new T.PointLight(0xffcf96, 1.5, 9, 1.6);
        bunkerLight.position.set(map.bunker.x-1.2, 2.25, map.bunker.z);
        scene.add(bunkerLight);
        const hutLights = map.zones.map(z => {
            const l = new T.PointLight(0xffffff, .9, 7.5, 1.6);
            l.position.set(z.spawn.x, 2.55, z.spawn.z);
            scene.add(l);
            return l;
        });

        // ---------------- shelters: supply crates and study terminals ----------------
        // Inside every shelter: a supply crate (the source of every round) and a
        // terminal whose screen shows the shelter's state.
        const props = new T.Group();
        scene.add(props);
        const crateMat = own(new T.MeshStandardMaterial({color:0x56603f, roughness:.75, metalness:.1}));
        const trimMat = own(new T.MeshStandardMaterial({color:0x2b2f33, roughness:.5, metalness:.5}));
        const brassMat = own(new T.MeshStandardMaterial({color:0xd2a948, roughness:.3, metalness:.85}));
        const unit = own(new T.BoxGeometry(1, 1, 1)), round = own(new T.CylinderGeometry(1, 1, 1, 8));
        const screenGeo = own(new T.PlaneGeometry(.54, .34));
        const screens = [];
        function shelterKit(x, z, ry, key) {
            const g = new T.Group();
            g.position.set(x, 0, z);
            g.rotation.y = ry;
            const box = (mat, px, py, pz, sx, sy, sz) => {
                const m = new T.Mesh(unit, mat);
                m.position.set(px, py, pz); m.scale.set(sx, sy, sz);
                m.castShadow = !low; m.receiveShadow = !low;
                g.add(m);
                return m;
            };
            box(crateMat, 0, .28, 0, 1.1, .56, .62);
            box(trimMat, 0, .58, 0, 1.14, .05, .66);
            box(trimMat, -.5, .28, 0, .06, .58, .66);
            box(trimMat, .5, .28, 0, .06, .58, .66);
            // Open lid and rows of rounds.
            const lid = box(crateMat, 0, .86, -.34, 1.1, .5, .04);
            lid.rotation.x = -.35;
            for (let i = 0; i < 9; i++) {
                const m = new T.Mesh(round, brassMat);
                m.position.set(-.4+i*.1, .66, .05); m.scale.set(.018, .12, .018);
                g.add(m);
            }
            // Terminal on a stand.
            box(trimMat, .95, .47, -.16, .08, .94, .08);
            box(trimMat, .95, 1.12, -.12, .62, .42, .06).rotation.x = -.2;
            const c = document.createElement('canvas');
            c.width = 256; c.height = 160;
            const tex = own(new T.CanvasTexture(c));
            tex.encoding = T.sRGBEncoding;
            const scr = new T.Mesh(screenGeo, own(new T.MeshBasicMaterial({map:tex, toneMapped:false})));
            scr.position.set(.95, 1.125, -.085);
            scr.rotation.x = -.2;
            g.add(scr);
            screens.push({c, tex, key, state:null});
            props.add(g);
        }
        shelterKit(map.bunker.x-2.3, map.bunker.z-1.55, 0, 'bunker');
        map.zones.forEach((z, i) => {
            const s = z.shelter;
            // Against the wall opposite the door.
            const door = (z.hut && z.hut.openings[0]) || {side:'e'};
            // Face into the room, toward the door (local +z is the open side and the screen).
            const far = {e:[s.x0+.9, (s.z0+s.z1)/2, pi/2], w:[s.x1-.9, (s.z0+s.z1)/2, -pi/2],
                n:[(s.x0+s.x1)/2, s.z1-.9, pi], s:[(s.x0+s.x1)/2, s.z0+.9, 0]}[door.side];
            shelterKit(far[0], far[1], far[2], i);
        });
        linearize(props);
        function drawScreen(sc, state) {
            if (sc.state === state) return;
            sc.state = state;
            const x = sc.c.getContext('2d');
            const col = state === 'blue' ? '#3fb6ff' : state === 'red' ? '#ff8a2c' : '#9aa3a8';
            x.fillStyle = '#0b1218'; x.fillRect(0, 0, 256, 160);
            x.strokeStyle = col; x.lineWidth = 5; x.strokeRect(5, 5, 246, 150);
            x.fillStyle = col; x.strokeStyle = col;
            x.textAlign = 'center'; x.textBaseline = 'middle';
            if (state === 'blue') {
                x.lineWidth = 4; x.strokeRect(98, 22, 60, 60);
                x.font = '900 44px "Segoe UI",Arial,sans-serif';
                x.fillText('E', 128, 54);
                x.font = '800 24px "Segoe UI",Arial,sans-serif';
                x.fillText('STUDY = AMMO', 128, 108);
                x.font = '600 16px "Segoe UI",Arial,sans-serif';
                x.fillText('Answer to earn rounds', 128, 136);
            } else {
                x.font = '900 52px "Segoe UI",Arial,sans-serif';
                x.fillText(state === 'red' ? '✕' : '—', 128, 60);
                x.font = '800 24px "Segoe UI",Arial,sans-serif';
                x.fillText(state === 'red' ? 'LOCKED' : 'NEUTRAL', 128, 118);
            }
            sc.tex.needsUpdate = true;
        }

        // ---------------- objectives ----------------
        const ringShader = {
            vertexShader:'varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
            fragmentShader:`uniform float uProg; uniform vec3 uCol; uniform vec3 uOwn; uniform float uTime; uniform float uR;
                varying vec2 vP;
                void main(){
                    float a=atan(vP.x,vP.y)/6.2831853+.5;
                    float r=length(vP)/uR;
                    float band=smoothstep(.86,.9,r)*(1.-smoothstep(.98,1.,r));
                    float fill=step(a,uProg);
                    vec3 c=mix(uOwn,uCol,fill);
                    float dash=step(.5,fract(a*48.-uTime*.3));
                    float inner=(1.-smoothstep(.0,.86,r))*.10*(.6+.4*sin(uTime*2.+r*12.));
                    float alpha=band*(fill>.5?.95:.45+.3*dash)+inner;
                    gl_FragColor=vec4(c*1.5,alpha);
                }`
        };
        const beamShader = {
            vertexShader:'varying float vY; varying vec3 vN; varying vec3 vV; void main(){ vY=uv.y; vec4 w=modelMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }',
            fragmentShader:`uniform vec3 uCol; uniform float uTime; uniform float uPulse; uniform float uNear; varying float vY; varying vec3 vN; varying vec3 vV;
                void main(){
                    float edge=pow(1.-abs(dot(vN,vV)),1.5);
                    float scan=.65+.35*sin(vY*40.-uTime*3.);
                    float a=(1.-vY)*(1.-vY)*(.25+.75*edge)*scan*(.45+.55*uPulse);
                    gl_FragColor=vec4(uCol*1.8,a*.75*uNear);
                }`
        };
        const letterTex = {};
        function letter(id, team) {
            const k = id+team;
            if (letterTex[k]) return letterTex[k];
            const c = document.createElement('canvas');
            c.width = c.height = 128;
            const x = c.getContext('2d');
            const col = '#'+new T.Color(teamColor[team]).getHexString();
            x.translate(64, 64);
            x.beginPath();
            for (let i = 0; i < 6; i++) { const a = i*pi/3+pi/6; x.lineTo(cos(a)*56, sin(a)*56); }
            x.closePath();
            x.fillStyle = 'rgba(10,16,22,.72)'; x.fill();
            x.lineWidth = 7; x.strokeStyle = col; x.stroke();
            x.fillStyle = col;
            x.font = '900 70px "Segoe UI",Arial,sans-serif';
            x.textAlign = 'center'; x.textBaseline = 'middle';
            x.fillText(id, 0, 5);
            const t = own(new T.CanvasTexture(c));
            t.encoding = T.sRGBEncoding;
            return (letterTex[k] = t);
        }
        const zoneFx = map.zones.map(z => {
            const g = new T.Group();
            g.position.set(z.x, z.y, z.z);
            const ringU = {uProg:{value:0}, uCol:{value:new T.Color()}, uOwn:{value:new T.Color()}, uTime:{value:0}, uR:{value:z.r}};
            const ring = new T.Mesh(own(new T.CircleGeometry(z.r, 72)), own(new T.ShaderMaterial(Object.assign({
                uniforms:ringU, transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-4}, ringShader))));
            ring.rotation.x = -pi/2;
            ring.position.y = .06;
            ring.renderOrder = 2;
            g.add(ring);
            const beamU = {uCol:{value:new T.Color()}, uTime:{value:0}, uPulse:{value:0}, uNear:{value:1}};
            const beam = new T.Mesh(own(new T.CylinderGeometry(.55, .55, 16, 20, 1, true)), own(new T.ShaderMaterial(Object.assign({
                uniforms:beamU, transparent:true, depthWrite:false, blending:T.AdditiveBlending, side:T.DoubleSide}, beamShader))));
            beam.position.y = 9.2;
            g.add(beam);
            const tag = new T.Sprite(own(new T.SpriteMaterial({map:letter(z.id, ''), depthWrite:false, transparent:true, fog:false})));
            tag.position.y = 4.1;
            tag.scale.setScalar(1.5);
            g.add(tag);
            scene.add(g);
            return {g, ring, ringU, beam, beamU, tag, owner:null, pulse:0};
        });
        // The rival bay door: a translucent amber energy field.
        const field = (() => {
            const b = map.blocks.find(x => x.kind === 'forcefield');
            const u = {uTime:{value:0}};
            const m = new T.Mesh(own(new T.PlaneGeometry(b.w, b.h, 1, 1)), own(new T.ShaderMaterial({uniforms:u, transparent:true,
                depthWrite:false, blending:T.AdditiveBlending, side:T.DoubleSide,
                vertexShader:'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
                fragmentShader:`uniform float uTime; varying vec2 vU;
                    void main(){
                        float hex=abs(sin(vU.x*60.+sin(vU.y*30.)*.5))*abs(sin(vU.y*34.));
                        float scan=smoothstep(.0,.04,abs(fract(vU.y-uTime*.25)-.5)-.44);
                        float edge=smoothstep(.0,.08,min(min(vU.x,1.-vU.x),min(vU.y,1.-vU.y)));
                        float a=.05+.16*step(.95,hex)+.4*(1.-edge)+.12*(1.-scan);
                        gl_FragColor=vec4(vec3(1.,.45,.12),a*.55);
                    }`})));
            m.position.set(b.x, b.h/2, b.z);
            scene.add(m);
            return u;
        })();

        // ---------------- robots ----------------
        const kit = root.CaptureRobots ? root.CaptureRobots.build(T, {quality}) : null;
        const units = new Map();
        const rstate = {speed:0, moveAngle:0, pitch:0, alert:0, fire:0, hurt:0, crouch:0, airborne:0, stun:0, down:false, downT:0, spawnT:99, time:0};
        function unitFor(id, chassis, team) {
            let u = units.get(id);
            const key = chassis+team;
            if (u && u.key !== key) { u.r.dispose(); units.delete(id); u = null; }
            if (!u) {
                if (!kit) return null;
                const r = kit.make(chassis, team);
                linearize(r.root);
                if (low) r.root.traverse(o => { if (o.isMesh) o.castShadow = false; });
                scene.add(r.root);
                u = {r, key, x:null, z:0, vx:0, vz:0, fire:0, hurt:0, fired:-9, seen:0, lod:units.size};
                units.set(id, u);
            }
            return u;
        }
        let frameNo = 0, t = 0;
        function drive(u, b, step, eye) {
            const r = u.r;
            if (u.x === null) { u.x = b.x; u.z = b.z; }
            const jump = Math.hypot(b.x-u.x, b.z-u.z) > 3;
            const ivx = (b.x-u.x)/Math.max(step, 1e-3), ivz = (b.z-u.z)/Math.max(step, 1e-3);
            u.vx = jump ? 0 : u.vx+(ivx-u.vx)*Math.min(1, step*10);
            u.vz = jump ? 0 : u.vz+(ivz-u.vz)*Math.min(1, step*10);
            u.x = b.x; u.z = b.z;
            u.seen = frameNo;
            const d = Math.hypot(b.x-eye.x, b.z-eye.z);
            r.root.visible = d < (low ? 90 : 150) && d > .6;
            if (b.fired !== undefined && b.fired !== u.fired) { if (u.fired !== -9 || b.fired > 0) u.fire = 1; u.fired = b.fired; }
            u.fire = Math.max(0, u.fire-step*7);
            u.hurt = Math.max(0, u.hurt-step*4);
            if (!r.root.visible) return;
            r.root.position.set(b.x, b.y || 0, b.z);
            r.root.rotation.y = -b.yaw;
            const speed = Math.hypot(u.vx, u.vz);
            rstate.speed = speed < .15 ? 0 : speed;
            rstate.moveAngle = Math.atan2(u.vx, -u.vz)-b.yaw;
            rstate.pitch = b.pitch || 0;
            rstate.alert = clamp(b.alert === undefined ? 1 : b.alert, 0, 1);
            rstate.fire = u.fire;
            rstate.hurt = u.hurt;
            rstate.crouch = b.crouch ? 1 : 0;
            rstate.airborne = (b.y || 0)-map.floor(b.x, b.z, (b.y || 0)+.1) > .2 ? 1 : 0;
            rstate.stun = clamp(b.stun || 0, 0, 1);
            rstate.down = !!b.down;
            rstate.downT = b.downT || 0;
            rstate.spawnT = b.spawnT === undefined ? 99 : b.spawnT;
            rstate.time = t;
            // Far robots animate at half rate.
            if (d > 45 && (frameNo+u.lod) % 2) return;
            r.update(d > 45 ? step*2 : step, rstate);
        }

        // ---------------- viewmodel ----------------
        const vm = root.CaptureViewmodel ? root.CaptureViewmodel(T, {quality, reduced}) : null;
        if (vm) linearize(vm.scene);

        // ---------------- particles ----------------
        // Two pooled point systems: additive sparks/motes and alpha-blended dust.
        function points(max, additive) {
            const g = own(new T.BufferGeometry());
            const pos = new Float32Array(max*3), col = new Float32Array(max*3), size = new Float32Array(max), alpha = new Float32Array(max);
            g.setAttribute('position', new T.BufferAttribute(pos, 3).setUsage(T.DynamicDrawUsage));
            g.setAttribute('color', new T.BufferAttribute(col, 3).setUsage(T.DynamicDrawUsage));
            g.setAttribute('size', new T.BufferAttribute(size, 1).setUsage(T.DynamicDrawUsage));
            g.setAttribute('alpha', new T.BufferAttribute(alpha, 1).setUsage(T.DynamicDrawUsage));
            const mat = own(new T.ShaderMaterial({
                uniforms:{uScale:{value:400}},
                transparent:true, depthWrite:false, blending:additive ? T.AdditiveBlending : T.NormalBlending,
                vertexShader:`attribute float size; attribute float alpha; attribute vec3 color; uniform float uScale;
                    varying vec3 vC; varying float vA;
                    void main(){ vC=color; vA=alpha; vec4 mv=modelViewMatrix*vec4(position,1.);
                        gl_PointSize=size*uScale/max(.1,-mv.z); gl_Position=projectionMatrix*mv; }`,
                fragmentShader:`varying vec3 vC; varying float vA;
                    void main(){ vec2 d=gl_PointCoord-.5; float r=dot(d,d)*4.; if(r>1.) discard;
                        float a=vA*(1.-r)*(1.-r); gl_FragColor=vec4(vC${additive ? '*2.' : ''},a); }`
            }));
            const obj = new T.Points(g, mat);
            obj.frustumCulled = false;
            obj.renderOrder = 5;
            scene.add(obj);
            const v = new Float32Array(max*3), life = new Float32Array(max), span = new Float32Array(max),
                grav = new Float32Array(max), drag = new Float32Array(max), s0 = new Float32Array(max), grow = new Float32Array(max);
            let next = 0, live = 0;
            return {mat, emit(x, y, z, vx, vy, vz, r, gC, b, sz, sp, gv, dr, gr) {
                const i = next; next = (next+1) % max;
                pos[i*3] = x; pos[i*3+1] = y; pos[i*3+2] = z;
                v[i*3] = vx; v[i*3+1] = vy; v[i*3+2] = vz;
                col[i*3] = r; col[i*3+1] = gC; col[i*3+2] = b;
                s0[i] = sz; size[i] = sz; life[i] = sp; span[i] = sp; grav[i] = gv; drag[i] = dr; grow[i] = gr || 0; alpha[i] = 1;
                live = max;
            }, update(dt) {
                if (!live) return;
                let any = 0;
                for (let i = 0; i < max; i++) {
                    if (life[i] <= 0) { if (alpha[i]) { alpha[i] = 0; size[i] = 0; } continue; }
                    any++;
                    life[i] -= dt;
                    const k = Math.max(0, life[i]/span[i]);
                    const f = Math.max(0, 1-drag[i]*dt);
                    v[i*3] *= f; v[i*3+1] = v[i*3+1]*f-grav[i]*dt; v[i*3+2] *= f;
                    pos[i*3] += v[i*3]*dt; pos[i*3+1] += v[i*3+1]*dt; pos[i*3+2] += v[i*3+2]*dt;
                    if (pos[i*3+1] < 0 && grav[i] > 0) { pos[i*3+1] = 0; v[i*3+1] *= -.35; v[i*3] *= .6; v[i*3+2] *= .6; }
                    alpha[i] = additive ? k : k*(.55+.45*(1-k))*.6;
                    size[i] = s0[i]*(1+grow[i]*(1-k));
                }
                if (!any) live = 0;
                g.attributes.position.needsUpdate = true; g.attributes.size.needsUpdate = true;
                g.attributes.alpha.needsUpdate = true; g.attributes.color.needsUpdate = true;
            }};
        }
        const sparks = points(low ? 240 : high ? 900 : 520, true);
        const dust = points(low ? 120 : high ? 420 : 260, false);
        const rnd = () => Math.random()-.5;
        const tmpC = new T.Color();
        function burst(x, y, z, n, color, speed, sz, span, grav, up = 0) {
            if (reduced) n = Math.ceil(n/3);
            tmpC.set(color);
            for (let i = 0; i < n; i++)
                sparks.emit(x, y, z, rnd()*speed, rnd()*speed+up, rnd()*speed, tmpC.r, tmpC.g, tmpC.b, sz*(.6+Math.random()*.8), span*(.6+Math.random()*.6), grav, 2.5);
        }
        function puff(x, y, z, n, color, spread, sz, span, rise = .4) {
            if (reduced) n = Math.ceil(n/2);
            tmpC.set(color);
            for (let i = 0; i < n; i++)
                dust.emit(x+rnd()*spread, y+rnd()*spread*.4, z+rnd()*spread, rnd()*.8, rise+Math.random()*.4, rnd()*.8,
                    tmpC.r, tmpC.g, tmpC.b, sz*(.7+Math.random()*.6), span*(.7+Math.random()*.6), 0, 1.6, 1.6);
        }
        // Shockwave rings (captures, eliminations, EMP).
        const ringGeo = own(new T.RingGeometry(.86, 1, 48));
        const ringPool = [];
        for (let i = 0; i < 8; i++) {
            const m = new T.Mesh(ringGeo, own(new T.MeshBasicMaterial({color:0xffffff, transparent:true,
                blending:T.AdditiveBlending, depthWrite:false, side:T.DoubleSide, fog:false})));
            m.rotation.x = -pi/2;
            m.visible = false;
            scene.add(m);
            ringPool.push({m, age:9, span:1, r:1});
        }
        let nextRing = 0;
        function ring(x, y, z, r, color, span) {
            const it = ringPool[nextRing++ % ringPool.length];
            it.age = 0; it.span = span; it.r = r;
            it.m.position.set(x, y, z);
            it.m.material.color.set(color);
            it.m.visible = true;
        }
        // EMP dome.
        const dome = new T.Mesh(own(new T.SphereGeometry(1, 24, 12)), own(new T.MeshBasicMaterial({color:0x7fe8ff, transparent:true,
            opacity:0, blending:T.AdditiveBlending, depthWrite:false, side:T.DoubleSide, fog:false, wireframe:true})));
        dome.visible = false;
        scene.add(dome);
        let domeAge = 9;

        // ---------------- projectiles ----------------
        const glowTex = (() => {
            const c = document.createElement('canvas');
            c.width = c.height = 64;
            const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
            g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.3, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
            x.fillStyle = g; x.fillRect(0, 0, 64, 64);
            return own(new T.CanvasTexture(c));
        })();
        const glowMat = {red:own(new T.SpriteMaterial({map:glowTex, color:0xff7a22, blending:T.AdditiveBlending, depthWrite:false, transparent:true})),
            blue:own(new T.SpriteMaterial({map:glowTex, color:0x3fc4ff, blending:T.AdditiveBlending, depthWrite:false, transparent:true}))};
        const va = new T.Vector3(), zAxis = new T.Vector3(0, 0, 1);
        // Surface feedback only. The simulation still owns all shot trajectories.
        const scarTexture = (() => {
            const c = document.createElement('canvas');
            c.width = c.height = 64;
            const ctx = c.getContext('2d');
            ctx.translate(32,32);
            const shade = ctx.createRadialGradient(0,0,0,0,0,30);
            shade.addColorStop(0,'#100f0e');
            shade.addColorStop(.33,'#272320');
            shade.addColorStop(.44,'rgba(196,183,161,.92)');
            shade.addColorStop(.61,'rgba(62,54,46,.52)');
            shade.addColorStop(1,'rgba(42,37,31,0)');
            ctx.fillStyle = shade;
            ctx.beginPath();
            for (let i=0;i<37;i++) {
                const a = i*tau/37, r = 24+6*sin(i*17.4);
                ctx.lineTo(r*cos(a),r*sin(a));
            }
            ctx.closePath();
            ctx.fill();
            return own(new T.CanvasTexture(c));
        })();
        const scarPlane = own(new T.PlaneGeometry(1,1));
        const marks = Array.from({length:low ? 12 : 36}, () => {
            const m = new T.Mesh(scarPlane, own(new T.MeshBasicMaterial({
                map:scarTexture, transparent:true, depthWrite:false, polygonOffset:true,
                polygonOffsetFactor:-2, polygonOffsetUnits:-2
            })));
            m.visible = false;
            scene.add(m);
            return m;
        });
        let nextMark = 0;
        function markImpact(e) {
            va.set(e.nx || 0,e.ny || 0,e.nz || 0);
            if (!va.lengthSq()) return;
            const m = marks[nextMark++ % marks.length];
            m.position.set(e.x,e.y,e.z).addScaledVector(va,.009);
            m.quaternion.setFromUnitVectors(zAxis,va);
            m.rotateZ(e.seq*2.4);
            m.scale.setScalar(.14+.012*(e.seq%4));
            m.userData.life = 7;
            m.material.opacity = 1;
            m.visible = true;
        }

        // ---------------- equipment: projectiles, blasts, gadgets, throw preview ----------------
        // Everything is pooled or shared; nothing is allocated per frame.
        const G = sim && sim.gear;
        const nadeGeo = {grenade:own(new T.IcosahedronGeometry(.11, 1)), flash:own(new T.CylinderGeometry(.075, .075, .17, 6)),
            rocket:own(new T.CylinderGeometry(.075, .05, .6, 8).rotateX(pi/2)), robot:own(new T.OctahedronGeometry(.14, 0))};
        const nadeMat = {grenade:own(new T.MeshStandardMaterial({color:0x26323a, emissive:0x2fb8ff, emissiveIntensity:1.6, roughness:.4, metalness:.4})),
            flash:own(new T.MeshStandardMaterial({color:0xd8e2e8, emissive:0x8fe8ff, emissiveIntensity:1.2, roughness:.3, metalness:.2})),
            rocket:own(new T.MeshBasicMaterial({color:0xc8f6ff, toneMapped:false})),
            robot:own(new T.MeshStandardMaterial({color:0x3a2a22, emissive:0xff6a1a, emissiveIntensity:2, roughness:.5, metalness:.3}))};
        const warnGeo = own(new T.RingGeometry(.9, 1, 48)).rotateX(-pi/2);
        const nadePool = [];
        for (let i = 0; i < 16; i++) {
            const m = new T.Mesh(nadeGeo.grenade, nadeMat.grenade), glow = new T.Sprite(glowMat.blue);
            glow.scale.setScalar(.55);
            m.add(glow);
            m.visible = false;
            scene.add(m);
            // Ground warning ring for rival devices: the blast radius, blinking faster as the fuse runs.
            const warn = new T.Mesh(warnGeo, own(new T.MeshBasicMaterial({color:0xff7a22, transparent:true, opacity:.7,
                blending:T.AdditiveBlending, depthWrite:false, side:T.DoubleSide, fog:false, toneMapped:false})));
            warn.visible = false;
            warn.renderOrder = 3;
            scene.add(warn);
            nadePool.push({m, glow, warn, kind:''});
        }
        // Blast shells: a holographic lattice sphere and a bright core.
        const latticeGeo = own(new T.IcosahedronGeometry(1, 2)), coreGeo = own(new T.SphereGeometry(1, 16, 10));
        const blasts = [];
        for (let i = 0; i < 4; i++) {
            const lattice = new T.Mesh(latticeGeo, own(new T.MeshBasicMaterial({color:0x7fe8ff, wireframe:true, transparent:true, opacity:0,
                blending:T.AdditiveBlending, depthWrite:false, fog:false, toneMapped:false})));
            const core = new T.Mesh(coreGeo, own(new T.MeshBasicMaterial({color:0xffffff, transparent:true, opacity:0,
                blending:T.AdditiveBlending, depthWrite:false, fog:false, toneMapped:false})));
            lattice.visible = core.visible = false;
            scene.add(lattice, core);
            blasts.push({lattice, core, age:9, span:.6, r:6});
        }
        let nextBlast = 0;
        const blastLight = new T.PointLight(0x9fe8ff, 0, 22, 2);
        scene.add(blastLight);
        function blast(x, y, z, r, color, span) {
            const b = blasts[nextBlast++ % blasts.length];
            b.age = 0; b.span = span; b.r = r;
            b.lattice.position.set(x, y, z); b.core.position.set(x, y, z);
            b.lattice.material.color.setHex(color); b.core.material.color.setHex(color);
            b.lattice.visible = b.core.visible = true;
            blastLight.position.set(x, y+.6, z);
            blastLight.color.setHex(color);
            blastLight.intensity = reduced ? 2 : 5;
        }
        // Throw preview: dotted arc from the hand and a ring where it settles.
        const ARC = 90, arcPts = new Float32Array(ARC*3), arcDots = new Float32Array(ARC*3/2|0);
        const arcGeo = own(new T.BufferGeometry());
        arcGeo.setAttribute('position', new T.BufferAttribute(arcDots, 3).setUsage(T.DynamicDrawUsage));
        const arc = new T.Points(arcGeo, own(new T.PointsMaterial({map:glowTex, color:0x9fecff, size:.26, sizeAttenuation:true,
            transparent:true, opacity:.95, depthWrite:false, blending:T.AdditiveBlending, fog:false, toneMapped:false})));
        arc.frustumCulled = false;
        arc.visible = false;
        arc.renderOrder = 6;
        scene.add(arc);
        const landing = new T.Mesh(warnGeo, own(new T.MeshBasicMaterial({color:0x7fe8ff, transparent:true, opacity:.6,
            blending:T.AdditiveBlending, depthWrite:false, side:T.DoubleSide, fog:false, toneMapped:false})));
        landing.visible = false;
        scene.add(landing);
        const launchAt = {x:0, y:0, z:0, vx:0, vy:0, vz:0};
        // Rival wind-up: a glowing charge in the robot's hand before every throw.
        const windups = [];
        for (let i = 0; i < 6; i++) {
            const g = new T.Sprite(glowMat.red);
            g.scale.setScalar(.9);
            g.visible = false;
            scene.add(g);
            windups.push(g);
        }
        // Deployables. Shared parts; one group per live gadget, removed when it goes.
        const holoShader = {
            vertexShader:'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
            fragmentShader:`uniform float uTime; uniform float uHp; varying vec2 vU;
                void main(){
                    vec2 g=vec2(vU.x*18.,vU.y*12.);
                    float hex=step(.86,max(abs(fract(g.x+.5*floor(g.y))-.5),abs(fract(g.y)-.5))*2.);
                    float edge=1.-smoothstep(.0,.06,min(min(vU.x,1.-vU.x),min(vU.y,1.-vU.y)));
                    float scan=smoothstep(.0,.03,abs(fract(vU.y*2.-uTime*.6)-.5)-.47);
                    float a=(.1+.35*hex+.6*edge+.25*(1.-scan))*(.35+.65*uHp);
                    gl_FragColor=vec4(vec3(.45,.9,1.)*1.6,a*.7);
                }`
        };
        const gmat = {
            frame:own(new T.MeshStandardMaterial({color:0x39424a, roughness:.5, metalness:.5})),
            shell:own(new T.MeshStandardMaterial({color:0x7d8a96, emissive:0x0b3442, emissiveIntensity:.7, roughness:.4, metalness:.45})),
            eye:own(new T.MeshBasicMaterial({color:0x7fe8ff, toneMapped:false})),
            cone:own(new T.MeshBasicMaterial({color:0x7fe8ff, transparent:true, opacity:.12, blending:T.AdditiveBlending,
                depthWrite:false, side:T.DoubleSide, fog:false, toneMapped:false}))
        };
        const gparts = {box:unit, rod:own(new T.CylinderGeometry(.03, .03, 1, 6)), barrel:own(new T.CylinderGeometry(.04, .04, .5, 8).rotateX(pi/2)),
            body:own(new T.SphereGeometry(.28, 14, 8)), rotor:own(new T.CylinderGeometry(.16, .16, .015, 14)),
            cone:own(new T.ConeGeometry(2.4, 3.2, 20, 1, true).translate(0, -1.6, 0)), panel:own(new T.PlaneGeometry(1, 1))};
        const gviews = new Map();
        function gpart(group, geo, mat, x, y, z, sx, sy, sz) {
            const m = new T.Mesh(geo, mat);
            m.position.set(x, y, z); m.scale.set(sx, sy, sz);
            m.castShadow = !low;
            group.add(m);
            return m;
        }
        function gadgetView(g) {
            let v = gviews.get(g.id);
            if (v) return v;
            const root3 = new T.Group();
            v = {root:root3, kind:g.kind, seen:0, fired:-9, flash:0};
            if (g.kind === 'shield') {
                const u = {uTime:{value:0}, uHp:{value:1}};
                const S = G.gadgets.shield;
                const wall = new T.Mesh(gparts.panel, new T.ShaderMaterial(Object.assign({uniforms:u, transparent:true, depthWrite:false,
                    blending:T.AdditiveBlending, side:T.DoubleSide}, holoShader)));
                wall.scale.set(S.w, S.h, 1);
                wall.position.y = S.h/2;
                root3.add(wall);
                gpart(root3, gparts.box, gmat.frame, 0, .06, 0, S.w, .12, .18);
                v.u = u; v.wall = wall; v.grow = 0;
            } else if (g.kind === 'sentry') {
                for (let i = 0; i < 3; i++) {
                    const leg = gpart(root3, gparts.rod, gmat.frame, Math.sin(i*2.1)*.22, .32, Math.cos(i*2.1)*.22, 1, .7, 1);
                    leg.rotation.set(Math.cos(i*2.1)*.45, 0, -Math.sin(i*2.1)*.45);
                }
                const head = new T.Group();
                head.position.y = .9;
                gpart(head, gparts.box, gmat.shell, 0, 0, 0, .38, .28, .46);
                gpart(head, gparts.box, gmat.frame, 0, -.17, .05, .3, .08, .3);
                gpart(head, gparts.barrel, gmat.frame, .08, .02, -.42, 1, 1, 1);
                gpart(head, gparts.barrel, gmat.frame, -.08, .02, -.42, 1, 1, 1);
                gpart(head, gparts.box, gmat.eye, 0, .05, -.235, .22, .06, .02);
                // A glowing spine so the owner reads it as friendly hardware from behind too.
                gpart(head, gparts.box, gmat.eye, 0, .145, .02, .05, .012, .4);
                root3.add(head);
                const mf = new T.Sprite(glowMat.blue);
                mf.position.set(0, .02, -.72);
                mf.scale.setScalar(.5);
                mf.visible = false;
                head.add(mf);
                v.head = head; v.mf = mf;
            } else {
                gpart(root3, gparts.body, gmat.shell, 0, 0, 0, 1, .45, 1);
                gpart(root3, gparts.box, gmat.eye, 0, -.08, -.22, .18, .05, .06);
                v.rotors = [];
                for (let i = 0; i < 4; i++) {
                    const a = i*pi/2+pi/4, x = Math.cos(a)*.42, z = Math.sin(a)*.42;
                    gpart(root3, gparts.rod, gmat.frame, x/2, .02, z/2, 1, .42, 1).rotation.set(0, -a, pi/2);
                    v.rotors.push(gpart(root3, gparts.rotor, gmat.eye, x, .08, z, 1, 1, 1));
                }
                const cone = new T.Mesh(gparts.cone, gmat.cone);
                cone.position.y = -.1;
                root3.add(cone);
                v.cone = cone;
            }
            linearize(root3);
            scene.add(root3);
            gviews.set(g.id, v);
            return v;
        }
        // Per frame: projectiles, rival wind-ups, deployables, blasts and the throw preview.
        let gearFrame = 0;
        // Match-type props: holographic data cores (pooled, cheap additive
        // octahedra) and team ping beacons (thin light columns).
        const dataGeo = own(new T.OctahedronGeometry(.32, 0));
        const dataMat = own(new T.MeshBasicMaterial({color:0x7ff3ff, transparent:true, opacity:.85, blending:T.AdditiveBlending, depthWrite:false}));
        const corePool = [];
        for (let i = 0; i < 24; i++) {
            const m = new T.Mesh(dataGeo, dataMat);
            m.visible = false;
            const glow = new T.Sprite(glowMat.blue);
            glow.scale.setScalar(1.1);
            m.add(glow);
            scene.add(m);
            corePool.push(m);
        }
        const pingGeo = own(new T.CylinderGeometry(.09, .09, 7, 8, 1, true));
        const pingMat = own(new T.MeshBasicMaterial({color:0xffe14a, transparent:true, opacity:.55, blending:T.AdditiveBlending, depthWrite:false}));
        const pingPool = [];
        for (let i = 0; i < 16; i++) {
            const m = new T.Mesh(pingGeo, pingMat);
            m.visible = false;
            const glow = new T.Sprite(glowMat.red);
            glow.position.y = -3.3;
            glow.scale.setScalar(1.3);
            m.add(glow);
            scene.add(m);
            pingPool.push(m);
        }
        function drawModeProps(s) {
            const cores = s && s.cores || [], marks = s && s.marks || [];
            for (let i = 0; i < corePool.length; i++) {
                const c = cores[i], m = corePool[i];
                m.visible = !!c;
                if (!c) continue;
                const bob = reduced ? 0 : .12*sin(t*2.4+c.id);
                m.position.set(c.x, (c.y || 0)+.75+bob, c.z);
                m.rotation.y = reduced ? 0 : t*1.8+c.id;
                m.scale.setScalar(c.n > 1 ? 1.25 : 1);
            }
            for (let i = 0; i < pingPool.length; i++) {
                const k = marks[i], m = pingPool[i];
                m.visible = !!k;
                if (k) m.position.set(k.x, (k.y || 0)+3.5, k.z);
            }
        }
        function drawGear(s, id, step, fx, p) {
            gearFrame++;
            const nades = s && s.nades || [];
            let n = 0;
            for (const g of nades) {
                if (n >= nadePool.length) break;
                const it = nadePool[n++], kind = nadeGeo[g.kind] ? g.kind : 'grenade';
                if (it.kind !== kind) {
                    it.kind = kind;
                    it.m.geometry = nadeGeo[kind];
                    it.m.material = nadeMat[kind];
                    it.glow.material = kind === 'robot' ? glowMat.red : glowMat.blue;
                    it.glow.scale.setScalar(kind === 'rocket' ? 1.4 : kind === 'robot' ? .8 : .55);
                }
                it.m.visible = true;
                it.m.position.set(g.x, g.y, g.z);
                if (kind === 'rocket') {
                    va.set(g.vx, g.vy, g.vz);
                    if (va.lengthSq() > 1e-4) it.m.quaternion.setFromUnitVectors(zAxis, va.normalize());
                    if (!reduced) puff(g.x, g.y, g.z, 1, 0xb8c0c6, .1, .35, .7, .1);
                } else it.m.rotation.set(g.age*7, g.age*5, 0);
                // Every rival device shows its blast radius on the ground, blinking faster near the end.
                const warn = kind === 'robot';
                it.warn.visible = warn;
                if (warn) {
                    const R = G.nades.robot.r, rate = g.fuse < .6 ? 14 : g.fuse < 1.2 ? 8 : 4;
                    it.warn.position.set(g.x, map.floor(g.x, g.z, g.y+.1)+.06, g.z);
                    it.warn.scale.setScalar(R);
                    it.warn.material.opacity = reduced ? .7 : .35+.45*(.5+.5*sin(t*rate*pi));
                }
            }
            for (let i = n; i < nadePool.length; i++) { nadePool[i].m.visible = false; nadePool[i].warn.visible = false; }
            // A rival about to throw: a growing orange charge at its shoulder.
            let w = 0;
            if (s) for (const b of s.bots) {
                if (!b.windup || b.down || w >= windups.length) continue;
                const sp = windups[w++];
                sp.visible = true;
                sp.position.set(b.x+cos(b.yaw)*.45, (b.y || 0)+2, b.z+sin(b.yaw)*.45);
                sp.scale.setScalar(.6+(1-Math.min(1, b.windup/.8))*.9+(reduced ? 0 : .15*sin(t*30)));
            }
            for (let i = w; i < windups.length; i++) windups[i].visible = false;
            // Deployed gadgets.
            if (s && s.gadgets) for (const g of s.gadgets) {
                const v = gadgetView(g);
                v.seen = gearFrame;
                v.root.position.set(g.x, g.y, g.z);
                const hp = clamp(g.hp/(g.maxHp || 1), 0, 1);
                if (v.u) {
                    v.grow = Math.min(1, v.grow+step*(reduced ? 20 : 4));
                    v.root.rotation.y = pi-g.yaw;
                    v.wall.scale.y = G.gadgets.shield.h*v.grow;
                    v.wall.position.y = G.gadgets.shield.h*v.grow/2;
                    v.u.uTime.value = t;
                    v.u.uHp.value = hp*(g.life < 2 ? .5+.5*sin(t*20) : 1);
                } else if (v.head) {
                    v.head.rotation.y = -g.yaw;
                    if (g.shotAt !== undefined && g.shotAt !== v.fired) { v.fired = g.shotAt; v.flash = 1; }
                    v.flash = Math.max(0, v.flash-step*14);
                    v.mf.visible = v.flash > .3;
                } else {
                    v.root.position.y = g.y+(reduced ? 0 : .12*sin(t*2.2));
                    v.root.rotation.y = -g.yaw;
                    for (const r of v.rotors) r.rotation.y += step*40;
                    v.cone.rotation.y += step*1.5;
                    v.cone.material.opacity = .1+.05*sin(t*4);
                }
            }
            for (const [key, v] of gviews) if (v.seen !== gearFrame) dropGadget(key);
            // Blast shells.
            for (const b of blasts) {
                if (!b.core.visible) continue;
                b.age += step;
                const k = b.age/b.span;
                if (k >= 1) { b.core.visible = b.lattice.visible = false; continue; }
                const r = reduced ? b.r*.9 : b.r*(.25+.75*Math.sqrt(k));
                b.lattice.scale.setScalar(r);
                b.lattice.rotation.y += step*1.5;
                b.lattice.material.opacity = (1-k)*.8;
                b.core.scale.setScalar(r*(.55-.35*k));
                b.core.material.opacity = (1-k)*(1-k)*.85;
            }
            blastLight.intensity = Math.max(0, blastLight.intensity-step*12);
            // Throw preview.
            const a = fx.arc;
            arc.visible = landing.visible = !!(a && p && G);
            if (arc.visible) {
                sim.launch(p, a.yaw, a.pitch, a.kind, launchAt);
                const count = sim.trajectory(launchAt, a.fuse || 2, arcPts);
                let d = 0;
                for (let i = 3; i < count && d*3 < arcDots.length; i += 2) {
                    arcDots[d*3] = arcPts[i*3]; arcDots[d*3+1] = arcPts[i*3+1]; arcDots[d*3+2] = arcPts[i*3+2];
                    d++;
                }
                arcGeo.setDrawRange(0, d);
                arcGeo.attributes.position.needsUpdate = true;
                const e = (count-1)*3;
                landing.position.set(arcPts[e], map.floor(arcPts[e], arcPts[e+2], arcPts[e+1]+.1)+.05, arcPts[e+2]);
                landing.scale.setScalar(G.nades[a.kind].r*(a.kind === 'flash' ? .36 : .55));
                arc.material.color.setHex(a.kind === 'flash' ? 0xe8fbff : 0x9fecff);
            }
        }
        function dropGadget(id) {
            const v = gviews.get(id);
            if (!v) return;
            scene.remove(v.root);
            if (v.wall) v.wall.material.dispose();
            gviews.delete(id);
        }

        // ---------------- frame ----------------
        let width = 0, height = 0, lastSeq = 0, eyeY = null, landY = 0, landV = 0, bobPhase = 0, curFov = 70, exposure = baseExposure;
        let lastCx = NaN, lastCz = NaN, shadowTick = 0;
        const eyeAt = {x:0, y:0, z:0};
        function resize() {
            const w = canvas.clientWidth, h = canvas.clientHeight;
            if (!w || !h) return false;
            if (w !== width || h !== height) {
                width = w; height = h;
                const dpr = root.devicePixelRatio || 1;
                const budget = low ? 900000 : high ? 3600000 : 1800000;
                const ratio = Math.min(low ? Math.min(1, dpr)*.8 : high ? Math.min(2, dpr) : Math.min(1.5, dpr), Math.sqrt(budget/(w*h)));
                engine.setPixelRatio(ratio);
                engine.setSize(w, h, false);
                camera.aspect = w/h;
                sparks.mat.uniforms.uScale.value = dust.mat.uniforms.uScale.value = h*ratio*.5;
            }
            return true;
        }
        function handleEvents(s, id) {
            if (s.seq < lastSeq) {
                lastSeq = 0;
                for (const m of marks) m.visible = false;
            }
            for (const e of s.events) {
                if (e.seq <= lastSeq) continue;
                lastSeq = e.seq;
                switch (e.type) {
                case 'impact':
                case 'spark':
                    markImpact(e);
                    if (!reduced) puff(e.x, e.y, e.z, 4, 0xa69d90, .16, .25, .54, .15);
                    break;
                case 'hit': {
                    const u = units.get(e.target);
                    if (u) u.hurt = 1;
                    burst(e.x, e.y, e.z, e.kind === 'head' ? 14 : 8, e.kind === 'head' ? 0xfff2b0 : 0xffc070, 5, .06, .3, 8);
                    break;
                }
                case 'elim':
                    burst(e.x, e.y, e.z, 26, 0x7fe8ff, 3, .09, 1.1, -1.2, 1.4);
                    ring(e.x, .1, e.z, 3.2, 0x7fe8ff, .7);
                    break;
                case 'down': if (e.id !== id) burst(e.x, 1, e.z, 18, 0x7fe8ff, 2.5, .08, 1, -1, 1.2); break;
                case 'capture': {
                    const col = teamColor[e.team] || 0xffffff;
                    const zi = map.zones.findIndex(x => x.id === e.kind);
                    if (zi >= 0) {
                        const z = map.zones[zi];
                        ring(z.x, z.y+.12, z.z, z.r*1.6, col, 1.1);
                        tmpC.set(col);
                        for (let i = 0; i < (reduced ? 8 : 26); i++) {
                            const a = Math.random()*tau, r = z.r*Math.sqrt(Math.random());
                            sparks.emit(z.x+cos(a)*r, z.y+.2, z.z+sin(a)*r, 0, 2+Math.random()*2.5, 0, tmpC.r, tmpC.g, tmpC.b, .12, 1.4, 0, .6);
                        }
                        zoneFx[zi].pulse = 1;
                    }
                    break;
                }
                case 'neutral': { const zf = zoneFx[map.zones.findIndex(x => x.id === e.kind)]; if (zf) zf.pulse = .6; break; }
                case 'pulse': domeAge = 0; dome.position.set(e.x, 1, e.z); ring(e.x, .15, e.z, 20, 0x7fe8ff, .9); break;
                case 'respawn': case 'spawn':
                    if (e.id !== id) {
                        tmpC.set(e.team === 'red' ? 0xff8a2c : 0x5fd0ff);
                        for (let i = 0; i < (reduced ? 4 : 14); i++)
                            sparks.emit(e.x+rnd()*.8, Math.random()*1.8, e.z+rnd()*.8, 0, 1.5, 0, tmpC.r, tmpC.g, tmpC.b, .07, .8, 0, .5);
                    }
                    break;
                case 'land': if (e.id !== id && e.kind) puff(e.x, .1, e.z, 4, 0xa59f92, .5, .5, .8, .2); break;
                case 'slide': puff(e.x, .1, e.z, 5, 0xa59f92, .6, .45, .8, .25); break;
                case 'aim': if (e.kind === 'longshot') burst(e.x, e.y, e.z, 5, 0xffa040, .4, .18, .55, 0); break;
                case 'blast': {
                    const red = e.team === 'red', rocket = e.kind === 'rocket';
                    const col = red ? 0xff8a3c : 0x7fe8ff, R = G ? G.nades[e.kind === 'robot' ? 'robot' : e.kind].r : 6;
                    blast(e.x, e.y+.3, e.z, R*.8, col, rocket ? .7 : .55);
                    ring(e.x, (e.y || 0)+.12, e.z, R*1.1, col, .7);
                    burst(e.x, e.y+.3, e.z, rocket ? 46 : 34, col, 9, .1, .7, 3, 2);
                    burst(e.x, e.y+.3, e.z, 16, 0xffffff, 5, .07, .35, 6, 1);
                    puff(e.x, e.y+.3, e.z, 10, 0x8a8f96, 1.6, 1.1, 1.6, .6);
                    break;
                }
                case 'flash':
                    blast(e.x, e.y+.4, e.z, 3.2, 0xe8fbff, .4);
                    ring(e.x, (e.y || 0)+.12, e.z, G ? G.nades.flash.r : 10, 0xbff3ff, .6);
                    burst(e.x, e.y+.4, e.z, 40, 0xdff8ff, 7, .08, .5, 0, 1.5);
                    break;
                case 'stun': burst(e.x, e.y, e.z, 8, 0x9fecff, 1.5, .06, .6, -1, .8); break;
                case 'bounce': burst(e.x, e.y, e.z, 3, e.team === 'red' ? 0xff8a2c : 0x7fe8ff, 2, .04, .2, 6); break;
                case 'block': burst(e.x, e.y, e.z, 6, 0x9fecff, 3, .07, .3, 2); break;
                case 'deploy': ring(e.x, .1, e.z, 2, 0x7fe8ff, .6); burst(e.x, .4, e.z, 14, 0x7fe8ff, 2.5, .07, .6, -1, 1.2); break;
                case 'gadgetDown': burst(e.x, (e.y || 0)+.8, e.z, 18, 0x7fe8ff, 3, .08, .7, 2, 1); break;
                case 'rocket': puff(e.x, 1.4, e.z, 6, 0x9aa0a6, .4, .6, 1.2, .5); break;
                default: break;
                }
            }
        }

        // fx: {preview, cam:{x,y,z,yaw,pitch,roll,fov}, kit, ads, zoom, sprint, move, shot, reload,
        //      lowered, land, slide, crouch, equip, trauma, kick, hideGun}
        this.render = (s, id, dt, fx) => {
            fx = fx || {};
            if (!resize()) return;
            frameNo++;
            const step = Math.min(.1, Math.max(0, dt || 0));
            t += step;
            const p = s && s.players && s.players[id];

            // ---- camera ----
            if (fx.cam) {
                camera.position.set(fx.cam.x, fx.cam.y, fx.cam.z);
                camera.rotation.set(fx.cam.pitch || 0, -(fx.cam.yaw || 0), fx.cam.roll || 0, 'YXZ');
                curFov = fx.cam.fov || fov(camera.aspect);
                eyeY = null;
            } else if (p) {
                const target = sim ? sim.eye(p) : (p.y || 0)+1.6;
                if (eyeY === null || Math.abs(target-eyeY) > 2.5) eyeY = target;
                eyeY += (target-eyeY)*Math.min(1, step*(target < eyeY ? 16 : 11));
                // Landing spring.
                if (fx.land && !reduced) landV -= Math.min(4, fx.land*4.5);
                landV += (-landY*90-landV*12)*step;
                landY += landV*step;
                const move = Math.min(1, fx.move || 0), k = reduced ? 0 : 1;
                bobPhase += step*(fx.sprint ? 12.5 : 8.6)*move;
                const bob = k*move*(fx.ads ? .25 : 1)*(fx.slide ? 0 : 1);
                const bx = bob*.025*sin(bobPhase*.5), by = bob*(fx.sprint ? .05 : .032)*Math.abs(sin(bobPhase*.5));
                camera.position.set(p.x+cos(p.yaw)*bx, eyeY-by+landY, p.z+sin(p.yaw)*bx);
                const shake = reduced ? 0 : Math.pow(Math.min(1, fx.trauma || 0), 2);
                const roll = k*(fx.slide ? -.06 : 0)+shake*.03*sin(t*41)+k*bob*.006*sin(bobPhase*.5);
                camera.rotation.set(p.pitch+shake*.025*sin(t*53), -p.yaw+shake*.02*sin(t*47), roll, 'YXZ');
                const aim = vm ? vm.ads : fx.ads ? 1 : 0;
                const want = (fov(camera.aspect)+(reduced ? 0 : (fx.sprint ? 7 : 0)+(fx.slide ? 5 : 0)))/(1+((fx.zoom || 1.3)-1)*aim);
                curFov += (want-curFov)*Math.min(1, step*(reduced ? 30 : 10));
            }
            camera.fov = curFov;
            camera.updateProjectionMatrix();
            camera.updateMatrixWorld();
            eyeAt.x = camera.position.x; eyeAt.y = camera.position.y; eyeAt.z = camera.position.z;

            // ---- sun follows the eye, snapped so shadows do not swim ----
            const snap = 2;
            const cx = Math.round(eyeAt.x/snap)*snap, cz = Math.round(eyeAt.z/snap)*snap;
            sun.target.position.set(cx, 0, cz);
            sun.position.set(cx+sunDir.x*90, sunDir.y*90, cz+sunDir.z*90);
            sun.target.updateMatrixWorld();
            if (!low) {
                const moved = cx !== lastCx || cz !== lastCz;
                if (high || moved || ++shadowTick % 2 === 0) engine.shadowMap.needsUpdate = true;
                lastCx = cx; lastCz = cz;
            }
            // Eye adaptation: interiors open up a little.
            const indoor = p && !fx.cam && map.indoor(p.x, p.z, p.y || 0);
            exposure += ((indoor ? baseExposure*1.12 : baseExposure)-exposure)*Math.min(1, step*(reduced ? 20 : 2.5));
            engine.toneMappingExposure = exposure;

            // ---- objectives and shelters ----
            const zs = s && s.zones || [];
            for (let i = 0; i < zoneFx.length; i++) {
                const zf = zoneFx[i], z = zs[i] || {owner:'', progress:0};
                // Hardpoint: only the live station (and the next, once announced) shows.
                const show = !s || s.mode !== 'hardpoint' || s.active === i || (s.next === i && s.warned);
                zf.g.visible = show;
                if (!show) continue;
                const owner = z.owner || '';
                if (zf.owner !== owner) { zf.owner = owner; zf.tag.material.map = letter(map.zones[i].id, owner); zf.tag.material.needsUpdate = true; }
                const prog = clamp(Math.abs(z.progress || 0), 0, 1);
                const capTeam = z.progress > 0 ? 'blue' : z.progress < 0 ? 'red' : owner;
                // Owned and quiet: a full ring in the owner's colour.
                zf.ringU.uProg.value = owner && prog < .01 ? 1 : prog;
                zf.ringU.uCol.value.setHex(teamColor[owner && prog < .01 ? owner : capTeam] || teamColor['']);
                zf.ringU.uOwn.value.setHex(teamColor[owner]);
                zf.ringU.uTime.value = t;
                zf.beamU.uCol.value.setHex(teamColor[owner]);
                zf.beamU.uTime.value = t;
                zf.pulse = Math.max(0, zf.pulse-step*.8);
                zf.beamU.uPulse.value = z.contested ? .6+.4*sin(t*9) : zf.pulse;
                // Fade the column out as the camera walks into it.
                const cd = Math.hypot(camera.position.x-z.x, camera.position.z-z.z);
                zf.beamU.uNear.value = Math.max(0, Math.min(1, (cd-1.2)/6));
                zf.beam.visible = zf.beamU.uNear.value > .01;
                zf.tag.position.y = 4.1+(reduced ? 0 : .12*sin(t*1.6+i));
                hutLights[i].color.setHex(owner === 'blue' ? 0x9fdcff : owner === 'red' ? 0xffb070 : 0xe8e0d0);
                hutLights[i].intensity = owner ? 1 : .5;
                drawScreen(screens[i+1], owner);
            }
            drawScreen(screens[0], 'blue');
            field.uTime.value = t;
            world.update(t, camera);

            // ---- units ----
            if (s) {
                for (const b of s.bots) {
                    const u = unitFor(b.id, b.chassis, b.team);
                    if (u) drive(u, b, step, eyeAt);
                }
                for (const key in s.players) {
                    if (key === id) continue;
                    const o = s.players[key];
                    const u = unitFor('p:'+key, 'striker', o.team || 'blue');
                    if (u) drive(u, {x:o.x, y:o.y, z:o.z, yaw:o.yaw, pitch:o.pitch, crouch:o.crouch, down:o.hp <= 0, downT:1.5,
                        fired:o.shotAt, alert:1}, step, eyeAt);
                }
                for (const [k, u] of units) if (u.seen !== frameNo) { u.r.dispose(); units.delete(k); }
                handleEvents(s, id);
            }

            if (G) drawGear(s, id, step, fx, p);
            drawModeProps(s);
            for (const m of marks) if (m.visible) {
                m.userData.life -= step;
                m.visible = m.userData.life > 0;
                m.material.opacity = clamp(m.userData.life,0,1);
            }

            // ---- effects ----
            sparks.update(step);
            dust.update(step);
            for (const it of ringPool) {
                if (!it.m.visible) continue;
                it.age += step;
                const k = it.age/it.span;
                if (k >= 1) { it.m.visible = false; continue; }
                const r = reduced ? it.r*.8 : it.r*(.2+.8*Math.sqrt(k));
                it.m.scale.set(r, r, r);
                it.m.material.opacity = (1-k)*.9;
            }
            domeAge += step;
            dome.visible = domeAge < .9;
            if (dome.visible) {
                const k = domeAge/.9;
                dome.scale.setScalar(reduced ? 18 : 2+18*Math.sqrt(k));
                dome.material.opacity = (1-k)*.5;
            }

            // ---- draw ----
            engine.clear();
            engine.render(scene, camera);
            if (vm && (p || fx.preview) && (!fx.cam || fx.preview) && !fx.hideGun) {
                vm.update(step, {kit:fx.kit || (p && p.kit) || 'ranger', ads:fx.ads, sprint:fx.sprint, move:fx.move, shot:fx.shot,
                    reload:fx.reload, lowered:fx.lowered, land:fx.land, slide:fx.slide, crouch:fx.crouch, equip:fx.equip,
                    yaw:p ? p.yaw : 0, pitch:p ? p.pitch : 0, aspect:camera.aspect, preview:fx.preview, side:fx.side,
                    swap:fx.swap, spin:fx.spin, hold:fx.hold, cook:fx.cook, throwT:fx.throwT});
                vm.render(engine);
            }
        };

        const probe = new T.Vector3();
        // Screen fraction of a world point for HUD markers; behind when in back of the camera.
        this.project = (x, y, z) => {
            probe.set(x, y, z).project(camera);
            return {x:(probe.x+1)/2, y:(1-probe.y)/2, behind:probe.z > 1};
        };
        this.sight = () => vm ? vm.sight() : {x:.5, y:.5, model:'none'};
        this.stats = () => ({calls:engine.info.render.calls, triangles:engine.info.render.triangles,
            geometries:engine.info.memory.geometries, textures:engine.info.memory.textures, units:units.size,
            pixelRatio:engine.getPixelRatio()});
        this.dispose = () => {
            for (const u of units.values()) u.r.dispose();
            units.clear();
            if (kit) kit.dispose();
            if (vm) vm.dispose();
            world.dispose();
            for (const x of owned) x.dispose();
            owned.clear();
            scene.clear();
            for (const key of [...gviews.keys()]) dropGadget(key);
            engine.dispose();
        };
        void palette;
    }

    // Perspective fallback for browsers where GPU rendering is unavailable:
    // depth-sorted billboards for walls, robots, impacts and stations.
    function FlatView(canvas, reduced, sim) {
        const ctx = canvas.getContext('2d'), map = sim.map;
        let view = null, lastImpact = 0;
        const spots = [];
        this.render = (s, id, dt, fx) => {
            fx = fx || {};
            const p = s && s.players[id];
            if (!ctx) return;
            const w = canvas.clientWidth, h = canvas.clientHeight;
            if (!w || !h) return;
            if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
            const sky = ctx.createLinearGradient(0, 0, 0, h);
            sky.addColorStop(0, '#6f97b6'); sky.addColorStop(.5, '#c9d2d4'); sky.addColorStop(.51, '#6d7a52'); sky.addColorStop(1, '#4a553a');
            ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
            if (!p || !map) return;
            const f = h*.5/Math.tan(fov(w/h)*(fx.ads ? .7 : 1)*pi/360);
            const eye = sim ? sim.eye(p) : 1.6;
            const horizon = h*.5+f*Math.tan(p.pitch);
            view = {p, f, w, h, horizon, eye};
            const items = [];
            const add = (x, y, z, r, color, kind, label) => {
                const dx = x-p.x, dz = z-p.z, d = dx*sin(p.yaw)-dz*cos(p.yaw);
                if (d <= .2 || d > 80) return;
                items.push({sx:w/2+f*(dx*cos(p.yaw)+dz*sin(p.yaw))/d, sy:horizon+f*(eye-y)/d, d, r:r*f/d, color, kind, label});
            };
            for (const b of map.blocks) if (!b.hide && b.kind !== 'roof') {
                const n = Math.max(1, Math.ceil(Math.max(b.w, b.d)/1.5));
                for (let i = 0; i < n; i++) {
                    const u = (i+.5)/n-.5;
                    add(b.x+(b.w > b.d ? u*b.w : 0), (b.y0+b.h)/2, b.z+(b.d >= b.w ? u*b.d : 0), (b.h-b.y0)/2, '#5d6266', 'wall');
                }
            }
            (s.zones || []).forEach(z => add(z.x, z.y+2.5, z.z, 1.2, z.owner === 'blue' ? '#3fb6ff' : z.owner === 'red' ? '#ff8a2c' : '#e8e4d6', 'zone', z.id));
            for (const b of s.bots) if (!b.down) add(b.x, (b.y || 0)+1, b.z, .9, b.team === 'red' ? '#ff8a2c' : '#3fb6ff', 'bot', b.name);
            if (s.seq < lastImpact) { spots.length = 0; lastImpact = 0; }
            for (const e of s.events || []) {
                if (e.seq <= lastImpact) continue;
                lastImpact = e.seq;
                if (e.type === 'impact' || e.type === 'spark') spots.push({x:e.x,y:e.y,z:e.z,life:7});
            }
            for (const spot of spots) spot.life -= dt;
            while (spots.length > 12 || (spots.length && spots[0].life <= 0)) spots.shift();
            for (const spot of spots) add(spot.x, spot.y, spot.z, .045, '#332c24', 'mark');
            items.sort((a, b) => b.d-a.d);
            for (const it of items) {
                ctx.fillStyle = it.color;
                if (it.kind === 'wall') ctx.fillRect(it.sx-it.r*.6, it.sy-it.r, it.r*1.2, it.r*2);
                else {
                    ctx.beginPath(); ctx.arc(it.sx, it.sy, Math.max(2, it.r), 0, tau); ctx.fill();
                    if (it.label) {
                        ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center';
                        ctx.fillText(it.label, it.sx, it.sy-it.r-6);
                    }
                }
            }
            if (fx.preview) return;
            ctx.save();
            ctx.translate(w*.72-(fx.ads ? w*.22 : 0), h+(fx.reload ? h*.06 : 0));
            ctx.rotate(-.35+(fx.ads ? .3 : 0));
            ctx.fillStyle = '#1d2125'; ctx.fillRect(-20, -h*.2, 40, h*.3);
            if (fx.shot && !reduced) { ctx.fillStyle = '#ffd28a'; ctx.beginPath(); ctx.arc(0, -h*.21, 16, 0, tau); ctx.fill(); }
            ctx.restore();
        };
        this.project = (x, y, z) => {
            if (!view) return {x:.5, y:.5, behind:true};
            const {p, f, w, h, horizon, eye} = view;
            const dx = x-p.x, dz = z-p.z, d = dx*sin(p.yaw)-dz*cos(p.yaw);
            const depth = (d < 0 ? -1 : 1)*Math.max(.05, Math.abs(d));
            return {x:(w/2+f*(dx*cos(p.yaw)+dz*sin(p.yaw))/depth)/w, y:(horizon+f*(eye-y)/depth)/h, behind:d <= 0};
        };
        this.sight = () => ({x:.5, y:.5, model:'flat'});
        this.stats = () => ({flat:true});
        this.dispose = () => { view = null; };
    }
    CaptureRenderer.fov = fov;
    root.CaptureRenderer = CaptureRenderer;
})(typeof window !== 'undefined' ? window : globalThis);
