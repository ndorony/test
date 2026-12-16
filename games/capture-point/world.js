/* Harbor Lab 7 scenery: procedural textures, merged static architecture,
 * landmarks, terrain, sea, sky and set dressing, built once from CaptureMap.
 * Presentation only. Everything here is owned and disposed by dispose(). */
(function (root) {
    'use strict';
    const pi = Math.PI, tau = 2*pi;

    function build(T, map, quality, reduced) {
        const low = quality === 'low', high = quality === 'high';
        const owned = new Set();
        const own = x => { owned.add(x); return x; };
        const group = new T.Group();
        let seed = 4242;
        const rand = () => (seed = seed*16807 % 2147483647)/2147483647;
        const R = (a, b) => a+(b-a)*rand();

        // ---------------- procedural textures ----------------
        const S = low ? 256 : 512;
        function canvas(size = S) {
            const c = document.createElement('canvas');
            c.width = c.height = size;
            return [c, c.getContext('2d')];
        }
        function texture(c, repeat) {
            const t = own(new T.CanvasTexture(c));
            t.wrapS = t.wrapT = T.RepeatWrapping;
            t.encoding = T.sRGBEncoding;
            t.anisotropy = high ? 8 : low ? 1 : 4;
            if (repeat) t.repeat.set(repeat, repeat);
            return t;
        }
        function grain(ctx, size, amount, alpha) {
            const img = ctx.getImageData(0, 0, size, size), d = img.data;
            for (let i = 0; i < d.length; i += 4) {
                const n = (rand()-.5)*amount;
                d[i] += n; d[i+1] += n; d[i+2] += n;
                if (alpha) d[i+3] = 255;
            }
            ctx.putImageData(img, 0, 0);
        }
        function blotches(ctx, size, n, colors, rmin, rmax) {
            for (let i = 0; i < n; i++) {
                const x = rand()*size, y = rand()*size, r = R(rmin, rmax);
                const g = ctx.createRadialGradient(x, y, 0, x, y, r);
                const c = colors[Math.floor(rand()*colors.length)];
                g.addColorStop(0, c);
                g.addColorStop(1, 'rgba(0,0,0,0)');
                ctx.fillStyle = g;
                // Draw wrapped copies so the texture tiles seamlessly.
                for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
                    ctx.save(); ctx.translate(ox, oy); ctx.fillRect(x-r, y-r, 2*r, 2*r); ctx.restore();
                }
            }
        }
        function cracks(ctx, size, n, color, width) {
            ctx.strokeStyle = color;
            ctx.lineWidth = width;
            for (let i = 0; i < n; i++) {
                let x = rand()*size, y = rand()*size, a = rand()*tau;
                ctx.beginPath();
                ctx.moveTo(x, y);
                for (let k = 0; k < 9; k++) {
                    a += R(-.7, .7);
                    x += Math.cos(a)*R(6, 18)*size/512; y += Math.sin(a)*R(6, 18)*size/512;
                    ctx.lineTo(x, y);
                }
                ctx.stroke();
            }
        }
        function streaks(ctx, size, n, color) {
            for (let i = 0; i < n; i++) {
                const x = rand()*size, w = R(2, 10)*size/512, h = R(.2, .7)*size;
                const g = ctx.createLinearGradient(0, 0, 0, h);
                g.addColorStop(0, color);
                g.addColorStop(1, 'rgba(0,0,0,0)');
                ctx.fillStyle = g;
                ctx.fillRect(x, 0, w, h);
            }
        }
        const tex = {};
        {
            // Weathered cast concrete with form seams and rain streaks.
            const [c, x] = canvas();
            x.fillStyle = '#a7a59d'; x.fillRect(0, 0, S, S);
            blotches(x, S, 40, ['rgba(80,78,70,.18)', 'rgba(200,198,190,.2)', 'rgba(110,100,80,.14)'], S*.05, S*.25);
            streaks(x, S, 26, 'rgba(60,58,52,.16)');
            x.strokeStyle = 'rgba(60,58,52,.35)'; x.lineWidth = 2;
            for (let k = 0; k <= 2; k++) { x.beginPath(); x.moveTo(0, k*S/2); x.lineTo(S, k*S/2); x.stroke(); }
            x.beginPath(); x.moveTo(S/2, 0); x.lineTo(S/2, S); x.stroke();
            for (const [px, py] of [[S*.12, S*.25], [S*.37, S*.25], [S*.62, S*.25], [S*.87, S*.25], [S*.12, S*.75], [S*.37, S*.75], [S*.62, S*.75], [S*.87, S*.75]]) {
                x.fillStyle = 'rgba(50,48,44,.45)'; x.beginPath(); x.arc(px, py, S*.008, 0, tau); x.fill();
            }
            cracks(x, S, 6, 'rgba(40,38,34,.5)', 1.2);
            grain(x, S, 26);
            tex.concrete = texture(c);
        }
        {
            // Corrugated sheet metal: ribs, grime and rust runs.
            const [c, x] = canvas();
            x.fillStyle = '#b9bcbd'; x.fillRect(0, 0, S, S);
            const rib = S/16;
            for (let i = 0; i < 16; i++) {
                const g = x.createLinearGradient(i*rib, 0, (i+1)*rib, 0);
                g.addColorStop(0, 'rgba(255,255,255,.22)'); g.addColorStop(.45, 'rgba(0,0,0,.05)');
                g.addColorStop(.55, 'rgba(0,0,0,.28)'); g.addColorStop(1, 'rgba(255,255,255,.12)');
                x.fillStyle = g; x.fillRect(i*rib, 0, rib, S);
            }
            streaks(x, S, 18, 'rgba(120,64,30,.28)');
            blotches(x, S, 18, ['rgba(70,60,50,.2)', 'rgba(140,80,40,.18)'], S*.04, S*.16);
            grain(x, S, 18);
            tex.tin = texture(c);
        }
        {
            // Sun-bleached planks.
            const [c, x] = canvas();
            const plank = S/8;
            for (let i = 0; i < 8; i++) {
                const v = R(-14, 14);
                x.fillStyle = `rgb(${138+v},${108+v},${76+v})`;
                x.fillRect(0, i*plank, S, plank);
                x.strokeStyle = 'rgba(60,40,25,.25)'; x.lineWidth = 1;
                for (let k = 0; k < 7; k++) {
                    const y = i*plank+R(3, plank-3);
                    x.beginPath(); x.moveTo(0, y);
                    for (let px = 0; px <= S; px += S/8) x.lineTo(px, y+R(-1.5, 1.5));
                    x.stroke();
                }
                x.fillStyle = 'rgba(30,20,12,.7)'; x.fillRect(0, i*plank, S, 2);
                const cut = R(.2, .8)*S;
                x.fillRect(cut, i*plank, 2, plank);
                x.fillStyle = 'rgba(40,40,40,.8)';
                for (const nx of [cut-8, cut+8]) { x.fillRect(nx, i*plank+plank*.3, 3, 3); x.fillRect(nx, i*plank+plank*.7, 3, 3); }
            }
            blotches(x, S, 12, ['rgba(200,190,170,.15)', 'rgba(40,30,20,.15)'], S*.05, S*.2);
            grain(x, S, 16);
            tex.wood = texture(c);
        }
        {
            const [c, x] = canvas();
            x.fillStyle = '#3b3d3f'; x.fillRect(0, 0, S, S);
            grain(x, S, 34);
            blotches(x, S, 20, ['rgba(20,20,22,.3)', 'rgba(90,90,90,.14)'], S*.05, S*.2);
            cracks(x, S, 8, 'rgba(15,15,15,.6)', 1.4);
            x.fillStyle = 'rgba(30,30,30,.35)'; x.fillRect(S*.6, S*.1, S*.25, S*.18);
            tex.asphalt = texture(c);
        }
        {
            // Square paving slabs for the plaza and yards.
            const [c, x] = canvas();
            const n = 4, t = S/n;
            for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
                const v = R(-12, 12);
                x.fillStyle = `rgb(${160+v},${156+v},${146+v})`;
                x.fillRect(i*t, j*t, t, t);
            }
            x.strokeStyle = 'rgba(70,66,60,.75)'; x.lineWidth = 3;
            for (let i = 0; i <= n; i++) {
                x.beginPath(); x.moveTo(i*t, 0); x.lineTo(i*t, S); x.stroke();
                x.beginPath(); x.moveTo(0, i*t); x.lineTo(S, i*t); x.stroke();
            }
            blotches(x, S, 16, ['rgba(80,76,70,.18)', 'rgba(120,130,90,.14)'], S*.05, S*.2);
            cracks(x, S, 4, 'rgba(40,38,34,.5)', 1);
            grain(x, S, 20);
            tex.plaza = texture(c);
        }
        {
            // Coastal grass: tufted greens with dry patches.
            const [c, x] = canvas();
            x.fillStyle = '#5d7140'; x.fillRect(0, 0, S, S);
            blotches(x, S, 50, ['rgba(130,140,70,.28)', 'rgba(40,62,30,.3)', 'rgba(150,130,80,.22)'], S*.04, S*.2);
            for (let i = 0; i < S*6; i++) {
                const px = rand()*S, py = rand()*S, l = R(3, 9)*S/512;
                x.strokeStyle = rand() < .5 ? 'rgba(120,150,70,.5)' : 'rgba(40,60,28,.5)';
                x.lineWidth = 1;
                x.beginPath(); x.moveTo(px, py); x.lineTo(px+R(-2, 2), py-l); x.stroke();
            }
            grain(x, S, 12);
            tex.grass = texture(c);
        }
        {
            const [c, x] = canvas();
            x.fillStyle = '#8d877b'; x.fillRect(0, 0, S, S);
            for (let i = 0; i < S*S/40; i++) {
                const v = R(60, 190);
                x.fillStyle = `rgba(${v},${v*.96},${v*.88},.8)`;
                const r = R(.6, 2.2)*S/512;
                x.fillRect(rand()*S, rand()*S, r, r);
            }
            blotches(x, S, 16, ['rgba(60,56,50,.2)', 'rgba(150,140,120,.15)'], S*.05, S*.2);
            tex.gravel = texture(c);
        }
        {
            const [c, x] = canvas();
            x.fillStyle = '#5a4a40'; x.fillRect(0, 0, S, S);
            const bh = S/16, bw = S/8;
            for (let r = 0; r < 16; r++) for (let k = -1; k < 9; k++) {
                const v = R(-18, 18), off = r%2 ? bw/2 : 0;
                x.fillStyle = `rgb(${128+v},${70+v*.7},${54+v*.6})`;
                x.fillRect(k*bw+off+1.5, r*bh+1.5, bw-3, bh-3);
            }
            blotches(x, S, 14, ['rgba(40,30,25,.22)', 'rgba(200,190,170,.12)'], S*.05, S*.2);
            streaks(x, S, 10, 'rgba(30,28,25,.2)');
            grain(x, S, 16);
            tex.brick = texture(c);
        }
        {
            // Facade panels for the lab, data centre and rival hangar.
            const [c, x] = canvas();
            x.fillStyle = '#c9cbc8'; x.fillRect(0, 0, S, S);
            x.strokeStyle = 'rgba(70,74,78,.55)'; x.lineWidth = 2.5;
            for (let i = 0; i <= 2; i++) { x.beginPath(); x.moveTo(i*S/2, 0); x.lineTo(i*S/2, S); x.stroke(); }
            for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(0, i*S/4); x.lineTo(S, i*S/4); x.stroke(); }
            x.fillStyle = 'rgba(60,60,60,.5)';
            for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) for (const [a, b] of [[8, 8], [S/2-8, 8], [8, S/4-8], [S/2-8, S/4-8]])
                x.fillRect(i*S/2+a-1.5, j*S/4+b-1.5, 3, 3);
            streaks(x, S, 16, 'rgba(70,66,60,.16)');
            blotches(x, S, 14, ['rgba(90,90,80,.14)'], S*.05, S*.2);
            grain(x, S, 12);
            tex.panel = texture(c);
        }
        {
            const [c, x] = canvas(low ? 128 : 256);
            const s = c.width;
            x.fillStyle = '#4a4d4f'; x.fillRect(0, 0, s, s);
            for (let i = 0; i < s*s/12; i++) {
                const v = R(40, 110);
                x.fillStyle = `rgb(${v},${v},${v})`;
                x.fillRect(rand()*s, rand()*s, 1.5, 1.5);
            }
            tex.roof = texture(c);
        }
        {
            const [c, x] = canvas(low ? 128 : 256);
            const s = c.width;
            x.fillStyle = '#2e3236'; x.fillRect(0, 0, s, s);
            x.fillStyle = '#5b6167';
            const cell = s/16;
            for (let i = 0; i < 16; i++) { x.fillRect(i*cell, 0, cell*.25, s); x.fillRect(0, i*cell, s, cell*.25); }
            grain(x, s, 14);
            tex.grate = texture(c);
        }
        {
            const [c, x] = canvas(128);
            x.fillStyle = '#1c1c1c'; x.fillRect(0, 0, 128, 128);
            x.fillStyle = '#e2b43a';
            for (let i = -4; i < 8; i++) { x.beginPath(); x.moveTo(i*32, 0); x.lineTo(i*32+16, 0); x.lineTo(i*32+16+128, 128); x.lineTo(i*32+128, 128); x.fill(); }
            grain(x, 128, 20);
            tex.hazard = texture(c);
        }
        {
            const [c, x] = canvas(256);
            x.fillStyle = '#7a7e7f'; x.fillRect(0, 0, 256, 256);
            blotches(x, 256, 20, ['rgba(40,44,46,.25)', 'rgba(150,150,150,.2)'], 12, 50);
            grain(x, 256, 28);
            tex.rock = texture(c);
        }

        // ---------------- materials ----------------
        // Dithering hides banding in the soft fog and light gradients.
        const std = (o) => own(new T.MeshStandardMaterial(Object.assign({vertexColors:true, dithering:true}, o)));
        // Large-scale tone variation from world-space noise (two octaves, metres
        // apart) breaks the visible repeat of tiled ground textures: a standard
        // environment-art trick, cheap enough for every quality level.
        const macroNoise = `float cpH(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
            float cpN(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
                return mix(mix(cpH(i),cpH(i+vec2(1,0)),f.x),mix(cpH(i+vec2(0,1)),cpH(i+vec2(1,1)),f.x),f.y); }`;
        function macro(mat, amount) {
            const k = amount.toFixed(3);
            mat.onBeforeCompile = sh => {
                sh.vertexShader = 'varying vec2 vMacroW;\n'+sh.vertexShader.replace('#include <project_vertex>',
                    '#include <project_vertex>\n    vMacroW = (modelMatrix*vec4(transformed,1.)).xz;');
                sh.fragmentShader = 'varying vec2 vMacroW;\n'+macroNoise+'\n'+sh.fragmentShader.replace('#include <map_fragment>',
                    `#include <map_fragment>
                    float cpM = cpN(vMacroW*.055)*.6+cpN(vMacroW*.21+7.3)*.4;
                    diffuseColor.rgb *= 1.+${k}*(cpM-.5)*2.;`);
            };
            mat.customProgramCacheKey = () => 'cpMacro'+k;
        }
        const bump = t => high ? {bumpMap:t, bumpScale:.025} : {};
        const mats = {
            concrete:std({map:tex.concrete, roughness:.92, metalness:0, ...bump(tex.concrete)}),
            bunker:std({map:tex.concrete, roughness:.95, metalness:0}),
            panel:std({map:tex.panel, roughness:.75, metalness:.05}),
            tin:std({map:tex.tin, roughness:.6, metalness:.3, ...bump(tex.tin)}),
            wood:std({map:tex.wood, roughness:.85, metalness:0, ...bump(tex.wood)}),
            brick:std({map:tex.brick, roughness:.9, metalness:0, ...bump(tex.brick)}),
            roof:std({map:tex.roof, roughness:.95, metalness:0}),
            asphalt:std({map:tex.asphalt, roughness:.9, metalness:0}),
            plaza:std({map:tex.plaza, roughness:.85, metalness:0}),
            grass:std({map:tex.grass, roughness:1, metalness:0}),
            gravel:std({map:tex.gravel, roughness:1, metalness:0}),
            grate:std({map:tex.grate, roughness:.55, metalness:.45}),
            hazard:std({map:tex.hazard, roughness:.7, metalness:.1}),
            rock:std({map:tex.rock, roughness:.95, metalness:0, flatShading:true}),
            steel:std({roughness:.5, metalness:.45}),
            paint:std({roughness:.6, metalness:.15}),
            rubber:std({roughness:.9, metalness:0}),
            glass:own(new T.MeshStandardMaterial({color:0x2b3e4a, roughness:.12, metalness:.6, transparent:true, opacity:.55})),
            foliage:std({roughness:.95, metalness:0, flatShading:true}),
            glow:own(new T.MeshBasicMaterial({vertexColors:true, toneMapped:false})),
            decal:own(new T.MeshBasicMaterial({color:0x000000, transparent:true, opacity:.28, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2}))
        };
        mats.concrete.name = 'concrete';
        for (const [name, amount] of [['grass', .16], ['asphalt', .12], ['plaza', .1], ['concrete', .08], ['gravel', .14]]) macro(mats[name], amount);
        const tileOf = {concrete:3, bunker:3, panel:4, tin:3, wood:2.4, brick:3, roof:4, asphalt:6, plaza:6, grass:6, gravel:5,
            grate:1.5, hazard:1, rock:4, steel:1, paint:1, rubber:1, foliage:1, glow:1};

        // ---------------- merged batches ----------------
        const batches = {};
        function batch(name) {
            return batches[name] || (batches[name] = {pos:[], nor:[], uv:[], col:[], idx:[]});
        }
        const tint = new T.Color(), v3 = new T.Vector3(), n3 = new T.Vector3(), m4 = new T.Matrix4(), nm = new T.Matrix3();
        // Ambient occlusion baked into vertex colours: darker where things meet the ground.
        const ao = y => y < .02 ? .58 : y < 1.4 ? .58+.42*Math.min(1, y/1.4) : 1;
        // Axis-aligned box with world-scale texture coordinates on every face.
        function box(mat, x0, y0, z0, x1, y1, z1, color = 0xffffff, o = {}) {
            const b = batch(mat), k = 1/(o.tile || tileOf[mat] || 3);
            const c = tint.set(color).convertSRGBToLinear();
            const faces = [
                [[1,0,0], [[x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1]], p => [-p[2], p[1]]],
                [[-1,0,0], [[x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0]], p => [p[2], p[1]]],
                [[0,1,0], [[x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0]], p => [p[0], -p[2]]],
                [[0,-1,0], [[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1]], p => [p[0], p[2]]],
                [[0,0,1], [[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]], p => [p[0], p[1]]],
                [[0,0,-1], [[x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0]], p => [-p[0], p[1]]]
            ];
            faces.forEach(([n, quad, uv], f) => {
                if (o.skip && o.skip.includes(f)) return;
                if (f === 3 && y0 <= .01) return; // never seen
                const start = b.pos.length/3;
                for (const p of quad) {
                    b.pos.push(p[0], p[1], p[2]);
                    b.nor.push(n[0], n[1], n[2]);
                    const u = uv(p);
                    b.uv.push(u[0]*k, u[1]*k);
                    const shade = (o.ao === false ? 1 : ao(p[1]))*(f === 2 ? 1.04 : 1);
                    b.col.push(c.r*shade, c.g*shade, c.b*shade);
                }
                b.idx.push(start, start+1, start+2, start, start+2, start+3);
            });
        }
        const cube = (mat, cx, y0, cz, w, h, d, color, o) => box(mat, cx-w/2, y0, cz-d/2, cx+w/2, y0+h, cz+d/2, color, o);
        // Any geometry, transformed and merged; UVs scaled to world size.
        function geo(mat, g, matrix, color = 0xffffff, o = {}) {
            const b = batch(mat), P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
            const start = b.pos.length/3, c = tint.set(color).convertSRGBToLinear();
            nm.getNormalMatrix(matrix);
            for (let i = 0; i < P.count; i++) {
                v3.fromBufferAttribute(P, i).applyMatrix4(matrix);
                b.pos.push(v3.x, v3.y, v3.z);
                n3.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
                b.nor.push(n3.x, n3.y, n3.z);
                if (U) b.uv.push(U.getX(i)*(o.u || 1), U.getY(i)*(o.v || 1)); else b.uv.push(0, 0);
                const shade = o.ao === false ? 1 : ao(v3.y);
                b.col.push(c.r*shade, c.g*shade, c.b*shade);
            }
            if (g.index) for (let i = 0; i < g.index.count; i++) b.idx.push(start+g.index.getX(i));
            else for (let i = 0; i < P.count; i++) b.idx.push(start+i);
        }
        const unit = {
            cyl:own(new T.CylinderGeometry(1, 1, 1, low ? 8 : 16, 1)),
            cyl6:own(new T.CylinderGeometry(1, 1, 1, 6, 1)),
            cone:own(new T.ConeGeometry(1, 1, low ? 6 : 10, 1)),
            sphere:own(new T.SphereGeometry(1, low ? 8 : 12, low ? 6 : 8)),
            ico:own(new T.IcosahedronGeometry(1, 0)),
            ico1:own(new T.IcosahedronGeometry(1, 1)),
            torus:own(new T.TorusGeometry(1, .08, 6, low ? 12 : 24)),
            box:own(new T.BoxGeometry(1, 1, 1))
        };
        const q = new T.Quaternion(), e = new T.Euler(), sv = new T.Vector3(), pv = new T.Vector3();
        function at(x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
            e.set(rx, ry, rz);
            q.setFromEuler(e);
            return m4.compose(pv.set(x, y, z), q, sv.set(sx, sy, sz));
        }
        // A beam between two points (bracing, railings, cables).
        const up = new T.Vector3(0, 1, 0), dir = new T.Vector3();
        function beam(mat, a, b, r, color, shape = unit.cyl6) {
            dir.set(b[0]-a[0], b[1]-a[1], b[2]-a[2]);
            const len = dir.length();
            q.setFromUnitVectors(up, dir.normalize());
            m4.compose(pv.set((a[0]+b[0])/2, (a[1]+b[1])/2, (a[2]+b[2])/2), q, sv.set(r, len, r));
            geo(mat, shape, m4, color, {ao:false});
        }

        // ---------------- terrain, sea and boundaries ----------------
        const village = map.id === 'village', light = CaptureScenery.light[map.id];
        const B = map.bounds, harbor = map.id === 'harbor', snow = map.id === 'arctic';
        if (village || snow) {
            const [c,ctx] = canvas();
            if (village) {
                // Staggered limestone courses. Mortar and a bevel remain visible on low.
                ctx.fillStyle='#766a59'; ctx.fillRect(0,0,S,S);
                const h=S/10;
                for(let j=0;j<10;j++) for(let i=-1;i<5;i++) {
                    const x=(i+(j%2)*.5)*h*2, y=j*h;
                    ctx.fillStyle='hsl(36,26%,'+Math.floor(R(68,89))+'%)';
                    ctx.fillRect(x+1,y+1,h*2-2,h-2);
                    ctx.fillStyle='rgba(255,250,220,.6)';ctx.fillRect(x+2,y+1,h*2-4,2);
                    ctx.fillStyle='rgba(82,48,34,.24)';ctx.fillRect(x+2,y+h-4,h*2-4,3);
                }
                grain(ctx,S,29);
                const stone=texture(c);
                mats.masonry=std({map:stone,roughness:.95,...bump(stone)});
                tileOf.masonry=3.5;
            } else {
                ctx.fillStyle='#d7ebff';ctx.fillRect(0,0,S,S);
                blotches(ctx,S,48,['rgba(85,139,193,.19)','rgba(255,255,255,.5)'],S*.03,S*.18);
                grain(ctx,S,18);
                mats.snow=std({map:texture(c),roughness:.9});
                macro(mats.snow, .07);
            }
        }
        {
            // One wide ground sheet. Outside the playable area it rises into hills
            // (south), cliffs (east, north) and drops into the sea (west).
            const seg = low ? 70 : 140, size = 260;
            const g = new T.PlaneGeometry(size, size, seg, seg);
            g.rotateX(-pi/2);
            g.translate(70, 0, -25);
            const P = g.attributes.position, colors = [];
            for (let i = 0; i < P.count; i++) {
                const x = P.getX(i), z = P.getZ(i);
                let h = 0;
                const out = Math.max(0, B.x0-1-x, x-B.x1-1, z-B.z1-1, B.z0-1-z);
                if (x < B.x0-.8 && !snow && !village && map.id !== 'rail') h = -6;
                else if (out > 0) h = Math.min(24, out*.55+Math.pow(out, 1.25)*.12)*(1+.35*Math.sin(x*.21)*Math.cos(z*.17));
                if (!harbor && out>0 && h>0) {
                    h *= (village || snow ? .57 : .22) * (.8+.2*Math.cos(z*.15));
                }
                P.setY(i, h);
                const v = .86+.14*Math.sin(x*.37+z*.11)*Math.cos(z*.29-x*.07);
                colors.push(v*(h > 3 ? .9 : 1), v, v*(h > 3 ? .85 : 1));
            }
            g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
            g.computeVertexNormals();
            const k = 1/tileOf.grass, U = g.attributes.uv;
            for (let i = 0; i < U.count; i++) U.setXY(i, P.getX(i)*k, -P.getZ(i)*k);
            const ground = new T.Mesh(own(g), snow ? mats.snow : mats.grass);
            ground.receiveShadow = true;
            group.add(ground);
        }
        // Paved regions laid over the grass, with kerbs.
        const groundMat = {asphalt:'asphalt', plaza:'plaza', concrete:'concrete', wood:'wood', gravel:'gravel'};
        const placed = [];
        for (const g of map.grounds) {
            // Later (lower priority) regions only fill what earlier ones did not cover.
            const pieces = [[g.x0, g.x1, g.z0, g.z1]];
            for (const p of placed) {
                for (let i = pieces.length-1; i >= 0; i--) {
                    const [a0, a1, b0, b1] = pieces[i];
                    if (a1 <= p.x0 || a0 >= p.x1 || b1 <= p.z0 || b0 >= p.z1) continue;
                    pieces.splice(i, 1);
                    if (a0 < p.x0) pieces.push([a0, p.x0, b0, b1]);
                    if (a1 > p.x1) pieces.push([p.x1, a1, b0, b1]);
                    const lx = Math.max(a0, p.x0), hx = Math.min(a1, p.x1);
                    if (b0 < p.z0) pieces.push([lx, hx, b0, p.z0]);
                    if (b1 > p.z1) pieces.push([lx, hx, p.z1, b1]);
                }
            }
            for (const [a0, a1, b0, b1] of pieces) {
                const y = g.mat === 'wood' ? .12 : .02;
                box(groundMat[g.mat], a0, y-.06, b0, a1, y, b1, g.mat === 'wood' ? 0xd8cdb8 : 0xffffff, {ao:false, skip:[3]});
                if (g.mat === 'asphalt') {
                    // Lane markings.
                    for (let z = b0+1; z < b1-1; z += 4) cube('paint', (a0+a1)/2, y+.002, z+1, .14, .004, 2, 0xe8d9a8, {ao:false});
                    cube('paint', a0+.35, y+.002, (b0+b1)/2, .1, .004, b1-b0-.4, 0xdedbd0, {ao:false});
                    cube('paint', a1-.35, y+.002, (b0+b1)/2, .1, .004, b1-b0-.4, 0xdedbd0, {ao:false});
                }
            }
            placed.push(g);
        }
        // Concrete kerbs along the main road.
        if (harbor) for (const side of [-1, 1]) for (let z = -71; z < 24; z += 6) {
            if (z > -33 && z < -12) continue;
            cube('concrete', side*4.65, 0, z+3, .3, .14, 5.9, 0xd0cdc4);
        }
        // Painted station circles.
        map.zones.forEach(zone => {
            const ring = own(new T.RingGeometry(zone.r-.35, zone.r-.15, low ? 32 : 64));
            ring.rotateX(-pi/2);
            geo('paint', ring, at(zone.x, zone.y+.035, zone.z, 1, 1, 1), 0xe9e4d6, {ao:false});
            const inner = own(new T.RingGeometry(1.1, 1.25, 32));
            inner.rotateX(-pi/2);
            geo('paint', inner, at(zone.x, zone.y+.035, zone.z, 1, 1, 1), 0xe9e4d6, {ao:false});
        });
        // The sea wall: a rough concrete lip with a rail, dropping to the water.
        if (harbor || map.id === 'port') {
            const spans = harbor ? [[B.z0-2,B.z1+2]] : [[B.z0-2,-36],[-10,B.z1+2]];
            for (const [start,end] of spans) {
                box('concrete', B.x0-1.2, -6, start, B.x0-.15, .35, end, 0xb8b4aa);
                for (let z=start; z<=end; z+=2.5) cube('steel', B.x0-.5, .35, z, .09, 1.05, .09, 0x6c7378, {ao:false});
                for (const y of [.85,1.32]) box('steel', B.x0-.55, y, start, B.x0-.45, y+.08, end, 0x6c7378, {ao:false});
            }
        }
        // Cliffs: piled rock along the east and north edges, irregular and tall.
        function rock(x, y, z, s, color = 0x8a8c86) {
            geo('rock', unit.ico, at(x, y, z, s*R(.8, 1.3), s*R(.6, 1.1), s*R(.8, 1.3), R(0, pi), R(0, tau), R(0, pi)), color, {u:2, v:2});
        }
        if (!snow) for (let z = B.z0-2; z < B.z1+4; z += low ? 6 : 4) for (let k = 0; k < (low ? 2 : 3); k++)
            rock(B.x1+3+k*4+R(-1, 1), k*4+R(0, 3), z+R(-1.5, 1.5), R(2.5, 4.5));
        if (!snow) for (let x = B.x0+2; x < B.x1+6; x += low ? 6 : 4) for (let k = 0; k < (low ? 2 : 3); k++)
            rock(x+R(-1.5, 1.5), k*4+R(0, 3), B.z0-3-k*4+R(-1, 1), R(2.5, 4.5), 0x7f827c);
        // Boulders along the hills behind the bunker.
        for (let x = B.x0+4; x < B.x1; x += low ? 9 : 5.5) rock(x+R(-2, 2), R(.3, 1.2), B.z1+2.5+R(0, 3), R(1, 2.2), 0x8d8a80);
        // Map rocks from the collision layout.
        for (const b of map.blocks) if (b.kind === 'rock') {
            for (let k = 0; k < 4; k++) rock(b.x+R(-b.w/3, b.w/3), R(.4, b.h*.6), b.z+R(-b.d/3, b.d/3), Math.min(b.w, b.d)*R(.35, .5));
        }

        // ---------------- architecture from the collision map ----------------
        const dock = harbor && !low && root.CaptureModels && root.CaptureModels.dockModel;
        const gantry = dock && dock('crane', -27, 13.6, -10.5, -pi/2);
        const containerColors = [0xa5452f, 0x2f6c74, 0xc38a2c, 0x34507a];
        const wallColor = {concrete:0xe6e2d8, panel:0xf0f0ec, tin:0xb7c1c3, brick:0xffffff, wood:0xffffff, bunker:0x9aa08e};
        for (const b of map.blocks) {
            const x0 = b.x-b.w/2, x1 = b.x+b.w/2, z0 = b.z-b.d/2, z1 = b.z+b.d/2;
            switch (b.kind) {
            case 'wall': {
                const mat = village && b.mat === 'concrete' ? 'masonry' : snow && b.mat === 'wood' ? 'panel' : b.mat;
                box(mat, x0, b.y0, z0, x1, b.h, z1, wallColor[b.mat] || 0xffffff);
                if (b.part !== 'wall') {
                    // Frame the opening: steel jambs and a sill or head trim.
                    const along = b.w > b.d;
                    const trim = 0x3d4246;
                    if (along) for (const ex of [x0, x1]) cube('steel', ex, 0, b.z, .12, b.part === 'sill' ? b.h : b.y0, b.d+.08, trim, {ao:false});
                    else for (const ez of [z0, z1]) cube('steel', b.x, 0, ez, b.w+.08, b.part === 'sill' ? b.h : b.y0, .12, trim, {ao:false});
                    if (b.part === 'sill') cube('steel', b.x, b.h, b.z, along ? b.w : b.w+.1, .06, along ? b.d+.1 : b.d, trim, {ao:false});
                    else cube('steel', b.x, b.y0-.08, b.z, along ? b.w : b.w+.1, .08, along ? b.d+.1 : b.d, trim, {ao:false});
                } else if (b.h > 2.5 && b.mat !== 'wood') {
                    // A base plinth and a cap so walls read as built, not boxes.
                    const g = .03;
                    box('concrete', x0-g, 0, z0-g, x1+g, .35, z1+g, 0x8d8b84, {ao:false});
                    if (b.mat !== 'tin') box('steel', x0-g, b.h-.12, z0-g, x1+g, b.h, z1+g, 0x50565b, {ao:false});
                }
                break;
            }
            case 'roof': {
                const mat = b.mat === 'tin' ? 'tin' : b.mat === 'bunker' ? 'bunker' : 'roof';
                box(mat, x0-.15, b.y0, z0-.15, x1+.15, b.h, z1+.15, b.mat === 'tin' ? 0x8e989c : 0xffffff, {ao:false});
                box('steel', x0-.2, b.h-.05, z0-.2, x1+.2, b.h+.04, z1+.2, 0x4a5055, {ao:false, skip:[2]});
                break;
            }
            case 'parapet': box('concrete', x0, b.y0, z0, x1, b.h, z1, 0xd6d2c8, {ao:false}); break;
            case 'bunker': {
                box('bunker', x0, 0, z0, x1, b.h, z1, 0x9aa08e);
                break;
            }
            case 'container': {
                const levels = b.stack || 1, lh = b.h/levels;
                for (let l = 0; l < levels; l++) {
                    if (dock) {
                        const cargo = dock('container', b.x, l*lh, b.z, b.w>b.d ? pi/2 : 0,
                            Math.min(b.w,b.d),lh,Math.max(b.w,b.d),containerColors[(b.tint+l*2)%4],own);
                        if (cargo) { group.add(cargo); continue; }
                    }
                    const c = containerColors[(b.tint+l*2) % 4];
                    box('tin', x0, l*lh, z0, x1, (l+1)*lh-.02, z1, c, {tile:1.2});
                    // Corner castings and door bars on the short end.
                    for (const cx of [x0+.12, x1-.12]) for (const cz of [z0+.12, z1-.12])
                        cube('steel', cx, l*lh, cz, .26, lh, .26, 0x3b3f42, {ao:false});
                    const long = b.w > b.d, endA = long ? x0 : z0;
                    for (let k = 0; k < 4; k++) {
                        const o = (k-1.5)*(long ? b.d : b.w)/4.4;
                        if (long) cube('steel', endA-.02, l*lh+.2, b.z+o, .05, lh-.4, .05, 0x2c2f31, {ao:false});
                        else cube('steel', b.x+o, l*lh+.2, endA-.02, .05, lh-.4, .05, 0x2c2f31, {ao:false});
                    }
                }
                break;
            }
            case 'crate': {
                box('wood', x0+.04, 0, z0+.04, x1-.04, b.h-.04, z1-.04, 0xe2d2b4);
                for (const [cx, cz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) cube('wood', cx+(cx === x0 ? .06 : -.06), 0, cz+(cz === z0 ? .06 : -.06), .12, b.h, .12, 0xb59a74, {ao:false});
                box('wood', x0, b.h-.08, z0, x1, b.h, z1, 0xb59a74, {ao:false});
                box('wood', x0, 0, z0, x1, .1, z1, 0x8e7656, {ao:false});
                break;
            }
            case 'barrier': {
                // Jersey barrier profile.
                const long = b.w > b.d, len = long ? b.w : b.d, sh = new T.Shape();
                sh.moveTo(-.35, 0); sh.lineTo(.35, 0); sh.lineTo(.22, .25); sh.lineTo(.12, b.h); sh.lineTo(-.12, b.h); sh.lineTo(-.22, .25); sh.closePath();
                const g = own(new T.ExtrudeGeometry(sh, {depth:len, bevelEnabled:false}));
                g.translate(0, 0, -len/2);
                geo('concrete', g, at(b.x, 0, b.z, 1, 1, 1, 0, long ? pi/2 : 0, 0), 0xe0dcd2, {u:.5, v:.5});
                if (long) cube('hazard', b.x, b.h*.55, b.z, len*.98, .16, .3, 0xffffff, {ao:false, tile:.8});
                else cube('hazard', b.x, b.h*.55, b.z, .3, .16, len*.98, 0xffffff, {ao:false, tile:.8});
                break;
            }
            case 'vehicle': {
                // A parked car model (models.js) once loaded, in a muted paint.
                const cars = root.CaptureModels && root.CaptureModels.ready() ? root.CaptureModels : null;
                if (cars) {
                    const t = b.tint || 0, name = ['sedan', 'pickup', 'van', 'suv', 'hatchback'][t % 5];
                    const paint = [0x7b2d26, 0xc9c6bd, 0x3d5468, 0x5a5f52, 0x8a7a55][t % 5];
                    const detailed = dock && dock(name,b.x,b.y0 || 0,b.z,
                        (b.d>=b.w ? 0 : pi/2)+(t%2 ? pi : 0), Math.min(b.w,b.d),b.h+.16,Math.max(b.w,b.d),paint,own);
                    const car = detailed || cars.make(name, {x:b.x, y:b.y0 || 0, z:b.z, w:Math.min(b.w, b.d), d:Math.max(b.w, b.d), h:b.h+.2,
                        ry:(b.d >= b.w ? 0 : pi/2) + (t % 2 ? pi : 0), paint, shadows:!low, own});
                    if (car) {
                        group.add(car);
                        // Contact shadow, where no shadow map draws one.
                        if (detailed) {
                            const [c,ctx] = canvas(128);
                            const shade = ctx.createRadialGradient(64,64,22,64,64,64);
                            shade.addColorStop(0,'rgba(0,0,0,.85)');
                            shade.addColorStop(1,'rgba(0,0,0,0)');
                            ctx.fillStyle=shade;
                            ctx.fillRect(0,0,128,128);
                            const shadow = new T.Mesh(own(new T.PlaneGeometry(b.w*1.3,b.d*1.28)),
                                own(new T.MeshBasicMaterial({map:texture(c),transparent:true,depthWrite:false})));
                            shadow.rotation.x=-pi/2;
                            shadow.position.set(b.x,.045,b.z);
                            group.add(shadow);
                        }
                        if (low) box('decal', x0-.15, .02, z0-.15, x1+.15, .03, z1+.15, 0xffffff, {ao:false});
                        break;
                    }
                }
                // Utility cart: chassis, cab, flatbed and wheels.
                const long = b.d > b.w, colors = [0xd7c74a, 0xe6e6e2, 0x3f6f9d, 0xc0563a], col = colors[b.tint || 0];
                const L = long ? b.d : b.w, Wd = long ? b.w : b.d;
                const local = (lx, ly, lz, sx, sy, sz, mat, color) => {
                    const rx = long ? lx : lz, rz = long ? lz : lx;
                    cube(mat, b.x+rx, ly, b.z+rz, long ? sx : sz, sy, long ? sz : sx, color, {ao:false});
                };
                local(0, .45, 0, Wd-.1, .3, L-.1, 'paint', 0x2a2d30);
                local(0, .75, -L*.28, Wd-.05, .95, L*.4, 'paint', col);
                local(0, 1.25, -L*.3, Wd-.2, .4, L*.3, 'glass', 0xffffff);
                local(0, .75, L*.2, Wd-.05, .3, L*.55, 'paint', col);
                for (const side of [-1, 1]) local(side*(Wd/2-.02), .9, L*.2, .06, .35, L*.55, 'paint', col);
                for (const along of [-L*.33, L*.33]) for (const side of [-1, 1]) {
                    const wx = long ? side*(Wd/2-.05) : along, wz = long ? along : side*(Wd/2-.05);
                    geo('rubber', unit.cyl, at(b.x+wx, .38, b.z+wz, .38, .26, .38, long ? 0 : pi/2, 0, long ? pi/2 : 0), 0x1c1d1e, {ao:false});
                }
                break;
            }
            case 'train': {
                const long = b.w > b.d, col = [0x7a3d2c, 0x3e5a6b][b.tint || 0];
                box('tin', x0+.05, b.y0+.9, z0+.05, x1-.05, b.h, z1-.05, col, {tile:1.4});
                box('steel', x0, b.y0+.55, z0, x1, b.y0+.9, z1, 0x2b2e30, {ao:false});
                box('tin', x0-.05, b.h, z0-.05, x1+.05, b.h+.12, z1+.05, 0x5c5f60, {ao:false});
                const L = long ? b.w : b.d;
                for (const o of [-L*.32, L*.32]) for (const side of [-1, 1]) {
                    const wx = long ? b.x+o : b.x+side*(b.w/2-.25), wz = long ? b.z+side*(b.d/2-.25) : b.z+o;
                    geo('steel', unit.cyl, at(wx, b.y0+.45, wz, .42, .2, .42, long ? pi/2 : 0, 0, long ? 0 : pi/2), 0x222426, {ao:false});
                }
                // Rails underneath.
                for (const side of [-.7, .7]) {
                    if (long) cube('steel', b.x, b.y0+.02, b.z+side, b.w+6, .1, .1, 0x5a5048, {ao:false});
                    else cube('steel', b.x+side, b.y0+.02, b.z, .1, .1, b.d+6, 0x5a5048, {ao:false});
                }
                break;
            }
            case 'tank': {
                const r = b.w/2;
                geo('panel', unit.cyl, at(b.x, b.h/2, b.z, r, b.h, r), 0xdfe2df, {u:4, v:2});
                geo('panel', unit.sphere, at(b.x, b.h, b.z, r, r*.35, r), 0xd5d8d5, {u:2, v:1});
                for (const y of [1.2, b.h*.5, b.h-.8]) geo('steel', unit.cyl, at(b.x, y, b.z, r+.05, .25, r+.05), 0x5c6266, {ao:false});
                geo('hazard', unit.cyl, at(b.x, .3, b.z, r+.06, .6, r+.06), 0xffffff, {u:6, v:.5, ao:false});
                // Ladder up the side facing the yard.
                for (const o of [-.25, .25]) cube('steel', b.x-r-.12, 0, b.z+o, .06, b.h, .06, 0x4a5055, {ao:false});
                for (let y = .4; y < b.h; y += .4) cube('steel', b.x-r-.12, y, b.z, .05, .04, .5, 0x4a5055, {ao:false});
                break;
            }
            case 'planter': {
                box('concrete', x0, 0, z0, x1, b.h, z1, 0xc9c4b8);
                box('gravel', x0+.1, b.h-.08, z0+.1, x1-.1, b.h-.02, z1-.1, 0x6a5a48, {ao:false});
                const n = Math.max(2, Math.round(Math.max(b.w, b.d)/.8));
                for (let k = 0; k < n; k++) {
                    const t = (k+.5)/n;
                    const px = b.w > b.d ? x0+t*b.w : b.x, pz = b.w > b.d ? b.z : z0+t*b.d;
                    geo('foliage', unit.ico1, at(px+R(-.1, .1), b.h+.3, pz+R(-.1, .1), R(.35, .5), R(.4, .6), R(.35, .5), 0, R(0, tau), 0), rand() < .5 ? 0x4f7a3a : 0x5f8a42, {ao:false});
                }
                break;
            }
            case 'bench': {
                box('steel', x0, .85, z0, x1, .95, z1, 0xd8dcdc, {ao:false});
                box('steel', x0+.05, 0, z0+.05, x1-.05, .85, z1-.05, 0x7b858a);
                for (let k = 0; k < 3; k++) {
                    const px = b.w > b.d ? x0+(k+.5)*b.w/3 : b.x, pz = b.w > b.d ? b.z : z0+(k+.5)*b.d/3;
                    cube('paint', px, .95, pz, .3, .22, .25, [0x3c4a56, 0xd8d0c0, 0x5d8a8a][k], {ao:false});
                    cube('glow', px, 1.12, pz+.13, .12, .05, .01, [0x6fe4ff, 0x9dff9d, 0xffc86a][k], {ao:false});
                }
                break;
            }
            case 'shelf': {
                for (const ez of [z0+.05, b.z, z1-.05]) for (const ex of [x0+.05, x1-.05]) cube('steel', ex, 0, ez, .08, b.h, .08, 0x2f5f9a, {ao:false});
                for (const y of [.15, 1.2, 2.25]) {
                    box('steel', x0, y, z0, x1, y+.06, z1, 0xd8781e, {ao:false});
                    for (let k = 0; k < 4; k++) {
                        const bz = z0+.4+k*(b.d-.8)/3.4, h = R(.45, .8);
                        box('wood', x0+.08, y+.06, bz, x1-.08, y+.06+h, bz+R(.8, 1.3), rand() < .5 ? 0xd2b48c : 0xb9a37f, {ao:false, tile:1});
                    }
                }
                break;
            }
            case 'rack': {
                box('steel', x0, 0, z0, x1, b.h, z1, 0x24282c);
                for (let k = 0; k < 16; k++) {
                    const side = k%2 ? x0-.01 : x1+.01, pz = z0+.3+(k >> 1)*(b.d-.6)/8, y = .5+((k*7)%5)*.3;
                    cube('glow', side, y, pz, .02, .04, .04, [0x5cff8a, 0x6fd6ff, 0xffb45c][k%3], {ao:false});
                }
                break;
            }
            case 'machine': {
                geo('steel', unit.cyl, at(b.x, b.h/2, b.z, .9, b.w-.3, .9, 0, 0, pi/2), 0x6d7b5e, {u:2});
                box('steel', x0, 0, z0, x1, .4, z1, 0x3e4245);
                for (const s of [-1, 1]) beam('steel', [b.x+s*.6, 1.5, b.z], [b.x+s*.6, 4.4, b.z-1], .12, 0x8a8f92);
                break;
            }
            case 'catwalk': {
                box('grate', x0, b.y0, z0, x1, b.h, z1, 0xffffff, {ao:false});
                for (let z = z0+.6; z < z1; z += 3) for (const xx of [x0+.15, x1-.15]) cube('steel', xx, 0, z, .14, b.y0, .14, 0x3d4246, {ao:false});
                break;
            }
            case 'rail': {
                box('steel', x0, b.h-.06, z0, x1, b.h, z1, 0xd8a640, {ao:false});
                box('steel', x0, (b.y0+b.h)/2, z0, x1, (b.y0+b.h)/2+.05, z1, 0xd8a640, {ao:false});
                for (let z = z0; z <= z1; z += 1.4) cube('steel', b.x, b.y0, z, .06, b.h-b.y0, .06, 0xd8a640, {ao:false});
                break;
            }
            case 'tunnel': box('concrete', x0, 0, z0, x1, b.h, z1, 0xbab6ac); break;
            case 'crane': box('paint', x0, 0, z0, x1, b.h, z1, gantry ? 0x617d89 : 0xe0a72e); break;
            case 'tower': break; // the lattice tower is built below
            case 'forcefield': break; // animated, see the renderer
            case 'slab':
                box(village ? 'masonry' : b.mat, x0, b.y0, z0, x1, b.h, z1, b.color);
                if (village) box('masonry',x0-.05,b.h-.16,z0-.05,x1+.05,b.h+.015,z1+.05,0xfff1ce);
                break;
            case 'beacon': {
                geo('steel', unit.cyl6, at(b.x, b.y0+.45, b.z, .5, .9, .5), 0x3a4046);
                geo('steel', unit.cyl6, at(b.x, b.y0+1.02, b.z, .42, .24, .42), 0x22262a, {ao:false});
                break;
            }
            default: break;
            }
        }
        // Floors inside every building (concrete, or planks in wooden huts).
        for (const b of map.buildings) box(b.mat === 'wood' ? 'wood' : 'concrete', b.x0+.2, .005, b.z0+.2, b.x1-.2, .03, b.z1-.2,
            b.mat === 'wood' ? 0xcfc3ad : 0xb9b6ae, {ao:false, skip:[3]});
        box('concrete', map.bunker.x-map.bunker.width/2+.35, .005, map.bunker.z-map.bunker.depth/2+.35,
            map.bunker.x+map.bunker.width/2-.35, .03, map.bunker.z+map.bunker.depth/2-.35, 0x9a9890, {ao:false, skip:[3]});
        if (harbor) box('concrete', 20.4, .005, -4, 23.6, .03, 14, 0xb0ada5, {ao:false, skip:[3]});
        // Bunker interior: painted dado, team stripe, lockers, bench, ceiling lights,
        // ammunition cans and a doorway hazard strip. Nothing here is collidable;
        // every piece hugs a wall clear of the walkable floor.
        {
            const B = map.bunker, wx0 = B.x-3.15, wx1 = B.x+3.15, wz0 = B.z-2.15, wz1 = B.z+2.15;
            box('paint', wx0, .03, wz0, wx0+.02, 1.05, wz1, 0x3b4a40, {ao:false});
            box('paint', wx0, .03, wz0, wx1-.4, 1.05, wz0+.02, 0x3b4a40, {ao:false});
            box('paint', wx0, .03, wz1-.02, wx1-.4, 1.05, wz1, 0x3b4a40, {ao:false});
            box('glow', wx0, 1.05, wz0, wx0+.025, 1.11, wz1, 0x2f8fd0, {ao:false});
            box('glow', wx0, 1.05, wz0, wx1-.4, 1.11, wz0+.025, 0x2f8fd0, {ao:false});
            box('glow', wx0, 1.05, wz1-.025, wx1-.4, 1.11, wz1, 0x2f8fd0, {ao:false});
            // Ceiling: two light strips in housings.
            for (const z of [B.z-1, B.z+1]) {
                box('steel', wx0+.6, 2.5, z-.12, wx1-.9, 2.6, z+.12, 0x3a3f44, {ao:false});
                box('glow', wx0+.7, 2.48, z-.07, wx1-1, 2.5, z+.07, 0xfff1d6, {ao:false});
            }
            // Lockers along the north wall.
            for (let k = 0; k < 4; k++) {
                const x0 = wx0+1.05+k*.58;
                box('steel', x0, .03, wz1-.42, x0+.55, 1.95, wz1-.02, 0x4f5f56);
                box('steel', x0+.03, 1.6, wz1-.43, x0+.52, 1.64, wz1-.42, 0x222629, {ao:false});
                box('steel', x0+.43, .95, wz1-.45, x0+.46, 1.15, wz1-.42, 0xb9bec2, {ao:false});
            }
            // Bench in front of the lockers.
            box('wood', wx0+1.05, .42, wz1-.95, wx0+3.35, .48, wz1-.6, 0xc9a77a);
            for (const x of [wx0+1.2, wx0+3.15]) box('steel', x-.04, .03, wz1-.9, x+.04, .42, wz1-.65, 0x2d3236, {ao:false});
            // Ammunition cans stacked beside the supply crate.
            for (let k = 0; k < 5; k++) {
                const x = wx0+2.5+(k%3)*.34, y = k < 3 ? .03 : .3, z = wz0+.35+(k > 2 ? .03 : 0);
                box('paint', x, y, z-.12, x+.3, y+.26, z+.12, 0x55613c);
                box('steel', x+.08, y+.26, z-.02, x+.22, y+.29, z+.02, 0x2a2d30, {ao:false});
            }
            // Doorway hazard strip and a lit threshold sign.
            box('hazard', wx1-.15, .035, B.z-1.4, wx1+.5, .045, B.z+1.4, 0xffffff, {ao:false});
            box('glow', wx1-.05, 2.3, B.z-.8, wx1, 2.42, B.z+.8, 0x7fdcae, {ao:false});
        }
        // Stairs over every ramp: treads, stringers and a handrail.
        for (const r of map.ramps) {
            const along = r.axis, len = along === 'x' ? r.x1-r.x0 : r.z1-r.z0, wide = along === 'x' ? r.z1-r.z0 : r.x1-r.x0;
            if (r.mat === 'snow') {
                const ridge = new T.Shape();
                ridge.moveTo(0,0); ridge.lineTo(len,0);
                ridge.lineTo(len,r.h1); ridge.lineTo(0,r.h0); ridge.closePath();
                geo('paint', own(new T.ExtrudeGeometry(ridge, {depth:wide,bevelEnabled:false})),
                    at(r.x0,0,r.z0,1,1,1), 0xc0dcee, {ao:false});
                continue;
            }
            const top = Math.abs(r.h0-r.h1), steps = Math.max(3, Math.round(top/.2)), mat = village ? 'masonry' : r.mat === 'grate' ? 'grate' : 'steel';
            const tread = village ? 0xffe5b1 : harbor ? 0x8f979c : 0x8398a2;
            const thickness = harbor ? .08 : top/steps+.045;
            for (let i = 0; i < steps; i++) {
                const k0 = i/steps, k1 = (i+1)/steps;
                const h = r.h0+(r.h1-r.h0)*((r.h1 > r.h0 ? k1 : k0));
                if (!harbor && !village) {
                    const edge = len*(r.h1>r.h0 ? k0 : k1);
                    const color = i%5===0 ? 0xffc148 : 0x43515b;
                    if (along==='x') cube('paint',r.x0+edge,h-.055,r.z0+wide/2,.085,.065,wide,color,{ao:false});
                    else cube('paint',r.x0+wide/2,h-.055,r.z0+edge,wide,.065,.085,color,{ao:false});
                }
                if (along === 'x') {
                    const a = r.x0+len*k0, c = r.x0+len*k1;
                    box(mat, a, Math.max(0, h-thickness), r.z0, c, h, r.z1, tread, {ao:false, tile:village ? 3.5 : 1});
                } else {
                    const a = r.z0+len*k0, c = r.z0+len*k1;
                    box(mat, r.x0, Math.max(0, h-thickness), a, r.x1, h, c, tread, {ao:false, tile:village ? 3.5 : 1});
                }
            }
            // Solid concrete under-wedge so the stair reads as built.
            const sh = new T.Shape();
            sh.moveTo(0, 0); sh.lineTo(len, 0);
            if (r.h1 > .1) sh.lineTo(len, r.h1-.1);
            if (r.h0 > .1) sh.lineTo(0, r.h0-.1);
            sh.closePath();
            const wedge = own(new T.ExtrudeGeometry(sh, {depth:wide, bevelEnabled:false}));
            if (along === 'x') geo(village ? 'masonry' : 'concrete', wedge, at(r.x0, 0, r.z0, 1, 1, 1), 0xb8b4aa, {u:.33, v:.33});
            else geo(village ? 'masonry' : 'concrete', wedge, at(r.x1, 0, r.z0, 1, 1, 1, 0, -pi/2, 0), 0xb8b4aa, {u:.33, v:.33});
            if (village) continue;
            // Handrail on the open side.
            const railA = along === 'x' ? [r.x0, r.h0+1, r.z0+.08] : [r.x1-.08, r.h0+1, r.z0];
            const railB = along === 'x' ? [r.x1, r.h1+1, r.z0+.08] : [r.x1-.08, r.h1+1, r.z1];
            beam('steel', railA, railB, .04, 0xd8a640);
            for (let k = 0; k <= 4; k++) {
                const t = k/4, x = railA[0]+(railB[0]-railA[0])*t, z = railA[2]+(railB[2]-railA[2])*t, y = r.h0+(r.h1-r.h0)*t;
                cube('steel', x, y, z, .05, 1, .05, 0xd8a640, {ao:false});
            }
        }

        // ---------------- landmarks ----------------
        // Comms tower: a tapering lattice mast with platforms, dishes and a beacon.
        const tower = {x:8.5, z:-22.5, h:30};
        if (harbor) {
            {
                const legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]], base = 2, topW = .55;
                const P = (k, y) => { const w = base+(topW-base)*y/tower.h; return [tower.x+legs[k][0]*w, y, tower.z+legs[k][1]*w]; };
                for (let k = 0; k < 4; k++) beam('steel', P(k, 0), P(k, tower.h), .16, 0xb8bcbf);
                const levels = low ? 6 : 10;
                for (let i = 0; i < levels; i++) {
                    const y0 = i*tower.h/levels, y1 = (i+1)*tower.h/levels;
                    for (let k = 0; k < 4; k++) {
                        const n = (k+1)%4;
                        beam('steel', P(k, y0), P(n, y1), .05, i%2 ? 0xc84a32 : 0xe8e6e0);
                        beam('steel', P(n, y0), P(k, y1), .05, i%2 ? 0xc84a32 : 0xe8e6e0);
                        beam('steel', P(k, y1), P(n, y1), .06, 0xb8bcbf);
                    }
                }
                for (const y of [11, 21]) {
                    const w = base+(topW-base)*y/tower.h+.6;
                    box('grate', tower.x-w, y, tower.z-w, tower.x+w, y+.12, tower.z+w, 0xffffff, {ao:false});
                }
                // Dish antennas on the upper platform.
                for (const [ry, dy] of [[.6, 21.8], [2.6, 21.4], [4.4, 11.8]]) {
                    const dish = own(new T.SphereGeometry(1.3, 16, 8, 0, tau, 0, .9));
                    geo('panel', dish, at(tower.x+Math.sin(ry)*1.6, dy+.8, tower.z-Math.cos(ry)*1.6, 1, .5, 1, -pi/2+.2, ry, 0), 0xf2f2ef, {ao:false});
                }
                beam('steel', [tower.x, tower.h, tower.z], [tower.x, tower.h+5, tower.z], .07, 0xdedede);
                // Equipment cabinet at the foot.
                cube('panel', tower.x, 0, tower.z+1, 1.4, 1.5, .7, 0xe6e6e0);
            }
            // Gantry crane over the quay: yellow legs, a top girder and a boom to the sea.
            if (gantry) {
                group.add(gantry);
                for (const x of [-31,-23]) {
                    cube('steel',x,13.4,-10.5,1.3,.65,6.5,0x414e52);
                    for (const z of [-8,-13]) {
                        cube('hazard',x,0,z,1,1.1,1,0xffffff,{tile:.8});
                        for (const y of [1.1,4,8,12]) cube('steel',x,y,z,1.02,.11,1.02,0x374754);
                        beam('paint',[x,9,z],[x,13.6,-10.5],.18,0x58717c);
                    }
                }
                for (const z of [-8,-13]) cube('steel',-27,13.5,z,8,.56,.75,0x546670);
            } else {
                const y = 14;
                box('paint', -31.5, y-.9, -13.5, -22.5, y, -12.5, 0xe0a72e);
                box('paint', -31.5, y-.9, -8.5, -22.5, y, -7.5, 0xe0a72e);
                for (const x of [-31, -23]) beam('paint', [x, 2, -8], [x, 9, -13], .12, 0xe0a72e);
                box('paint', -40, y, -11.2, -21, y+1, -9.8, 0xd99a22);
                box('paint', -27, y+1, -11, -24.6, y+3, -10, 0x3c4a54);
                box('glass', -26.95, y+1.6, -11.05, -24.65, y+2.6, -9.95, 0xffffff, {ao:false});
                beam('steel', [-37, y, -10.5], [-37, 6.5, -10.5], .03, 0x222222);
                cube('paint', -37, 5.7, -10.5, .9, .8, .6, 0x2b2e30, {ao:false});
                for (const x of [-31, -23]) for (const z of [-8, -13]) cube('hazard', x, 0, z, 1.05, 1.2, 1.05, 0xffffff, {ao:false, tile:.8});
            }
            // Lighthouse on an island to the north-west: the far landmark.
            {
                const lx = -78, lz = -60;
                for (let k = 0; k < 6; k++) rock(lx+R(-6, 6), R(-3, 1), lz+R(-6, 6), R(4, 7), 0x6f726c);
                geo('panel', unit.cyl, at(lx, 8, lz, 1.6, 14, 1.6), 0xf2efe8);
                for (const y of [4, 10]) geo('paint', unit.cyl, at(lx, y, lz, 1.65, 2, 1.65), 0xc24a36, {ao:false});
                geo('steel', unit.cyl, at(lx, 15.5, lz, 1.3, 1.5, 1.3), 0x2c3034, {ao:false});
                geo('glow', unit.cyl, at(lx, 15.5, lz, 1.0, 1.2, 1.0), 0xfff0b8, {ao:false});
                geo('paint', unit.cone, at(lx, 16.8, lz, 1.5, 1.4, 1.5), 0xc24a36, {ao:false});
            }
        }
        // Distant islands on the horizon.
        for (let k = 0; k < (low ? 4 : 8); k++) {
            const a = pi*.62+k*pi*.75/(low ? 4 : 8), r = R(140, 190);
            for (let j = 0; j < 4; j++) rock(Math.cos(a)*r-40+R(-10, 10), R(-4, 2), Math.sin(a)*r-20+R(-10, 10), R(8, 16), 0x5e6a66);
        }
        // Rival hangar details: big door frame and amber stripes.
        cube('hazard', -4.3, 0, -72, .4, 5.2, .6, 0xffffff, {ao:false, tile:.6});
        cube('hazard', 4.3, 0, -72, .4, 5.2, .6, 0xffffff, {ao:false, tile:.6});
        box('paint', -12, 6.2, -72.05, 12, 7, -71.9, 0xd9702a, {ao:false});
        // Blue bunker: sandbags on the front, a camo net and door chevrons.
        for (const side of [-1, 1]) for (let k = 0; k < 3; k++) {
            const w = 1.5-k*.28, bx = side*(2.35+.04*(k%2)), by = .2+k*.3;
            geo('wood', unit.sphere, at(bx, by, 26.9, w/2, .17, .32), 0xb8a77f, {ao:false});
        }
        for (let k = -3; k <= 3; k++) beam('foliage', [k*1.3, 2.95, 27], [k*1.3+R(-.2, .2), 2.9, 33], .25, 0x56603f, unit.cyl6);
        // Signs over the buildings.
        const signs = [];
        function sign(text, x, y, z, ry, w, h, bg = '#1f2a33', fg = '#f2efe6') {
            signs.push({text, x, y, z, ry, w, h, bg, fg});
        }
        if (harbor) {
            if (gantry) {
                for (const b of map.blocks.filter(o => o.kind === 'container')) {
                    const long = b.w > b.d;
                    const serial = 'HLU  '+Math.floor(100000+Math.abs(b.x*151+b.z*301));
                    for (const side of [-1,1]) {
                        sign(serial, b.x+(long ? 1.95 : side*(b.w/2+.014)), 2.18,
                            b.z+(long ? side*(b.d/2+.014) : 1.95),
                            long ? (side>0 ? 0 : pi) : side*pi/2,1.46,.28,'#263237','#faf4e1');
                    }
                }
            }
            if (!low) {
                for (const x of [-15.72,-5.28]) {
                    beam('steel',[x,.1,1.24],[x,4.15,1.24],.076,0x54616a);
                    for (const y of [.3,1.7,3.4]) cube('steel',x,y,1.23,.2,.06,.2,0x282e31);
                }
                for (const x of [-14,-7.5]) {
                    cube('concrete',x,.94,1.21,2.06,.09,.38,0x87857c);
                    cube('steel',x,2.57,1.24,2.16,.09,.47,0x323f47);
                    for (let i=0;i<5;i++) cube('steel',x,2.67+i*.09,1.21,1.68,.042,.14,0x556068);
                }
                cube('steel',-11,2.62,1.4,3.33,.12,.9,0x37444a);
                cube('glow',-11,2.59,1.62,2.26,.04,.08,0xffe1af);
                for (const x of [-12.45,-9.55]) cube('hazard',x,.05,1.19,.15,2.56,.12,0xffffff,{tile:.7});
                sign('07',-6,3.45,1.24,0,.82,.7,'#b56b21');
                sign('ACCESS',-9.15,1.66,1.24,0,.59,.21);
            }
            sign('HARBOR LAB 7', -10.85, 3.34, 1.25, 0, 4.16, .8);
            sign('DATA CENTER', 10, 3.3, -32.75, 0, 4.2, .7);
            sign('WAREHOUSE 3', 26, 5.6, -3.75, 0, 5, .9, '#c7782a', '#1a1a1a');
            sign('GENERATOR HALL', -25, 3.6, -41.75, 0, 5, .7, '#3d2a24');
            sign('WORKSHOP', -3.75, 2.95, -46.5, pi/2, 3.4, .6);
            sign('SERVICE TUNNEL', 22, 3.18, 14.05, 0, 3.6, .55, '#e2b43a', '#1a1a1a');
            sign('IRON UNIT · MAINTENANCE', 0, 6.6, -71.85, 0, 10, 1.1, '#2a2a2c', '#ff9a4a');
            sign('A', -30.75, 2.7, 2, pi/2, .8, .8, '#e9e4d6', '#1f2a33');
            sign('B', -7.75, 2.7, -22, pi/2, .8, .8, '#e9e4d6', '#1f2a33');
            sign('C', 28.25, 2.7, -37.5, -pi/2, .8, .8, '#e9e4d6', '#1f2a33');
            sign('RESTRICTED · TRAINING ZONE', -2, 1.8, 39.5, pi, 5, .5, '#e2b43a', '#1a1a1a');
        }
        sign('SHELTER · NO FIRE', map.bunker.x+3.12, 2.05, map.bunker.z, -pi/2, 1.7, .28, '#163024', '#7fdcae');
        if (!harbor) {
            sign(map.spec.en.toUpperCase(), 0, 1.8, 39.5, pi, 6, .7);
            for (const {id, hut} of map.zones) {
                const east = hut.openings[0].side === 'e';
                sign(id, east ? hut.x1+.06 : hut.x0-.06, 2.8, (hut.z0+hut.z1)/2,
                    east ? pi/2 : -pi/2, .7, .7);
            }
        }
        if (map.id === 'port') {
            for (const z of [-42,14]) {
                cube('paint',-22,13,z,24,1.1,1.6,0xf9b431);
                for (const x of [-33,-11]) beam('steel',[-23,18,z],[x,14,z],.1,0x344759);
                cube('paint',-23,14,z,1,4,1,0xe69f3a);
                cube('panel',-20,10,z,3,3,2,0xf6e6b1);
            }
            for (const x of [-26,-14]) {
                cube('paint',x,1.5,-23,.1,.4,26,0xe64a2f);
                for (let z=-34; z<=-12; z+=2)
                    geo('steel',unit.torus,at(x,2.35,z,.3,.3,.3,0,pi/2,0),0x111925);
            }
            sign('PIER 04',-8,4.5,11.1,0,6,1);
            sign('CONTROL',9,5,-44.9,0,7,1);
        } else if (map.id === 'rail') {
            sign('TICKETS',-12,3.5,11.1,0,7,1);
            sign('ENGINE SHED',12,5,-44.4,0,8,1);
            for (const side of [-1,1]) {
                sign('UNDERPASS',side*12.04,2.6,-23,side*pi/2,3,.3);
                for (let z=-45;z<-2;z+=1.1)
                    cube('wood',side*18,.025,z,2.4,.065,.22,0x695746);
                for (const x of [-8,8]) cube('paint',x,2.81,-23,.2,.025,21,0xffc347);
                for (let x=-10;x<=10;x+=4) cube('glow',x,2.38,-23+side*2,1,.05,.22,0xffe9b5);
            }
        } else if (map.id === 'village') {
            cube('paint',0,.04,-6,36,.02,4,0x278e91);
            for (let i=0;i<(low?40:105);i++) {
                const x=R(-18,18), z=-6+R(-1.9,1.9);
                cube('paint',x,.066,z,R(.08,.94),.009,R(.03,.13),i%3 ? 0x7bc9b5 : 0x338191);
            }
            for (let x=-17;x<=17;x+=2) {
                cube('paint',x,.065,-6+Math.sin(x),1,.01,.09,0xaadfe0);
                for (const z of [-8,-4]) rock(x,0,z,.3);
            }
            for (const x of [-10,10]) {
                geo('brick',unit.cone,at(x,13,-52,4,4,4,0,pi/4,0),0xb05332);
                for (const offset of [-1,0,1]) cube('wood',x+offset,8,-48.97,.45,1.7,.1,0x432e22);
            }
            for (const b of map.buildings.filter(b => b.name.startsWith('house'))) {
                for (const dx of [1,6]) cube('wood',b.x0+dx,1,b.z1+.05,1,1.5,.15,0x407379);
                cube('brick',b.x0+1,3.75,b.z0+2,.8,1.4,.8,0xaf6846);
            }
        } else if (snow) {
            geo('panel',unit.ico1,at(0,10,-30,4,4,4),0xf6fbff);
            cube('paint',0,6,-30,4,.65,4,0xea562e);
            for (const x of [-17,-13]) cube('paint',x,.045,3,1,.01,7,0xffad29);
            cube('paint',-15,.045,3,4,.01,1,0xffad29);
            for (const x of [10,22]) cube('paint',x,3.8,-56,4.1,.3,4.1,0xd84c2f);
            for (const z of [-5,-43]) sign('POLAR LAB',z===-5?23:-23,3.2,z+6.1,0,5,.7);
        }
        if (!harbor) CaptureScenery.dress({T,map,group,low,own,geo,at,unit,cube,beam,sign,R});
        for (const s of signs) {
            const [c, x] = canvas(256);
            c.height = Math.max(32, Math.round(256*s.h/s.w));
            const ctx = c.getContext('2d');
            ctx.fillStyle = s.bg; ctx.fillRect(0, 0, c.width, c.height);
            ctx.fillStyle = s.fg;
            ctx.font = `800 ${Math.round(c.height*.62)}px "Segoe UI",Arial,sans-serif`;
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(s.text, c.width/2, c.height*.54, c.width*.92);
            ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 3; ctx.strokeRect(2, 2, c.width-4, c.height-4);
            void x;
            const t = own(new T.CanvasTexture(c));
            t.encoding = T.sRGBEncoding;
            const mesh = new T.Mesh(own(new T.PlaneGeometry(s.w, s.h)), own(new T.MeshStandardMaterial({map:t, roughness:.6})));
            mesh.position.set(s.x, s.y, s.z);
            mesh.rotation.y = s.ry;
            group.add(mesh);
        }

        // Tactical board on the bunker's back wall: the facility, the stations and the bunker.
        {
            const [c] = canvas(512);
            c.height = 300;
            const x = c.getContext('2d'), Bd = map.bounds;
            const sx = 480/(Bd.x1-Bd.x0), sz = 270/(Bd.z1-Bd.z0), k = Math.min(sx, sz);
            const ox = (512-(Bd.x1-Bd.x0)*k)/2, oz = (300-(Bd.z1-Bd.z0)*k)/2;
            const P = (wx, wz) => [ox+(wx-Bd.x0)*k, oz+(wz-Bd.z0)*k];
            x.fillStyle = '#16211c'; x.fillRect(0, 0, 512, 300);
            x.strokeStyle = 'rgba(160,220,190,.12)'; x.lineWidth = 1;
            for (let g = 0; g < 512; g += 32) { x.beginPath(); x.moveTo(g, 0); x.lineTo(g, 300); x.stroke(); }
            for (let g = 0; g < 300; g += 32) { x.beginPath(); x.moveTo(0, g); x.lineTo(512, g); x.stroke(); }
            x.fillStyle = 'rgba(220,230,220,.18)';
            for (const g of map.grounds) if (g.mat !== 'gravel') { const [a0, b0] = P(g.x0, g.z0), [a1, b1] = P(g.x1, g.z1); x.fillRect(a0, b0, a1-a0, b1-b0); }
            x.fillStyle = 'rgba(230,236,228,.55)';
            for (const bl of map.buildings) { const [a0, b0] = P(bl.x0, bl.z0), [a1, b1] = P(bl.x1, bl.z1); x.fillRect(a0, b0, a1-a0, b1-b0); }
            const cols = ['#3fb6ff', '#e8e4d6', '#ff8a2c'];
            map.zones.forEach((z, i) => {
                const [a, b] = P(z.x, z.z);
                x.strokeStyle = cols[i]; x.lineWidth = 3;
                x.beginPath(); x.arc(a, b, z.r*k+4, 0, Math.PI*2); x.stroke();
                x.fillStyle = cols[i]; x.font = '900 22px "Segoe UI",Arial,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
                x.fillText(z.id, a, b);
            });
            const [ba, bb] = P(map.bunker.x, map.bunker.z);
            x.fillStyle = '#7fdcae'; x.fillRect(ba-8, bb-6, 16, 12);
            x.strokeStyle = '#ff8a2c'; x.lineWidth = 2; x.setLineDash([6, 5]);
            x.beginPath(); x.moveTo(ba, bb-8); x.lineTo(...P(0, -22)); x.stroke();
            x.setLineDash([]);
            x.fillStyle = '#d8e8dc'; x.font = '700 14px Consolas,monospace'; x.textAlign = 'left';
            x.fillText(map.spec.en.toUpperCase()+' · DOMINATION', 10, 16);
            x.strokeStyle = '#5c6b60'; x.lineWidth = 6; x.strokeRect(3, 3, 506, 294);
            const t = own(new T.CanvasTexture(c));
            t.encoding = T.sRGBEncoding;
            const board = new T.Mesh(own(new T.PlaneGeometry(2.3, 1.35)), own(new T.MeshStandardMaterial({map:t, roughness:.7})));
            board.position.set(map.bunker.x-3.12, 1.72, map.bunker.z+.25);
            board.rotation.y = pi/2;
            group.add(board);
        }

        // ---------------- set dressing ----------------
        // Clear of the collision map and of walkways; nothing here blocks movement.
        const free = (x, z, r = .6) => !map.solid(x, z, r, 0, null) && map.floor(x, z, 0) < .1;
        function barrel(x, z, color) {
            geo('paint', unit.cyl, at(x, .45, z, .3, .9, .3), color);
            for (const y of [.25, .65]) geo('steel', unit.cyl, at(x, y, z, .31, .04, .31), 0x333333, {ao:false});
        }
        function lamp(x, z, ry) {
            geo('steel', unit.cyl6, at(x, 2.6, z, .07, 5.2, .07), 0x50565b);
            const hx = x+Math.sin(ry)*.8, hz = z-Math.cos(ry)*.8;
            beam('steel', [x, 5.1, z], [hx, 5.2, hz], .05, 0x50565b);
            cube('steel', hx, 5.05, hz, .5, .18, .25, 0x2f3438, {ao:false});
            cube('glow', hx, 5.0, hz, .4, .03, .18, 0xfff1d0, {ao:false});
        }
        const lampSpots = [];
        if (harbor) {
            for (let z = 20; z > -66; z -= 13) for (const side of [-1, 1]) {
                const x = side*5.3;
                if (free(x, z, .3)) { lamp(x, z, side > 0 ? -pi/2 : pi/2); lampSpots.push([x, z]); }
            }
            for (let i = 0; i < (low ? 30 : 70); i++) {
                const x = R(B.x0+2, B.x1-2), z = R(B.z0+2, B.z1-2);
                if (!free(x, z, 1.2) || Math.abs(x) < 5) continue;
                // Only low clutter: nothing here is solid, so nothing may look like cover.
                const kind = rand();
                if (kind < .45) box('wood', x-.6, 0, z-.5, x+.6, .14, z+.5, 0xa08660, {ao:false});
                else if (kind < .75) { geo('paint', unit.cone, at(x, .3, z, .16, .6, .16), 0xff7a2a, {ao:false}); cube('paint', x, 0, z, .36, .04, .36, 0x222222, {ao:false}); }
                else for (let k = 0; k < 3; k++) cube('concrete', x+R(-.8, .8), 0, z+R(-.8, .8), R(.2, .45), R(.08, .2), R(.2, .45), 0xb8b4aa, {ao:false});
            }
            for (const [x, z, c] of [[-30.6, -44.5, 0x2f5f9a], [-30.7, -45.3, 0xb5482f], [-19.4, -50.6, 0x6d7b5e], [34.6, -9, 0x2f5f9a], [34.7, -9.8, 0x2f5f9a], [-35.4, -19, 0xb5482f], [15.6, -34, 0x6d7b5e]]) barrel(x, z, c);
            // Pipes along the generator hall and the warehouse.
            beam('steel', [-30.3, 3.6, -52], [-30.3, 3.6, -42], .18, 0x8a7f6a);
            beam('steel', [-30.5, 2.8, -52], [-30.5, 2.8, -42], .12, 0x5f7a6a);
            beam('steel', [34.3, 2.2, -24], [34.3, 2.2, -4], .2, 0x7a8288);
            // Pipes linking the reactor tanks to the pump hut.
            beam('steel', [35, 3, -44], [33.6, 3, -38], .22, 0xb8bcbf);
            beam('steel', [38, 6, -47], [38, 6, -51], .25, 0xb8bcbf);
            // A moored boat at the quay and buoys on the water.
            {
                const bx = -48, bz = 2;
                const hull = own(new T.CylinderGeometry(1.4, .9, 7, 12, 1, false, 0, pi));
                geo('paint', hull, at(bx, -.4, bz, 1, 1, 1, pi/2, 0, pi), 0xe4e2dc, {ao:false});
                box('paint', bx-.8, -.2, bz-1.5, bx+.8, 1.2, bz+1, 0x3f6f9d, {ao:false});
                box('glass', bx-.75, .6, bz-1.55, bx+.75, 1.1, bz-1.45, 0xffffff, {ao:false});
            }
        }
        // Grass tufts and shrubs on open ground (instanced, swaying in the renderer).
        const tufts = [];
        if (!low && !snow) {
            const want = high ? 2600 : 1100;
            for (let i = 0, n = 0; i < want*4 && n < want; i++) {
                const x = R(B.x0+1, B.x1-.5), z = R(B.z0+.5, B.z1-.5);
                if (village && Math.abs(z+6)<2.3 && Math.abs(x)<18) continue;
                if (map.surface(x, z, 0) !== 'grass' || !free(x, z, .4) || map.indoor(x, z, 0)) continue;
                tufts.push([x, z, R(.5, 1.2), R(0, tau)]);
                n++;
            }
        }
        // Small coastal pines on the hills, outside the playable area.
        for (let i = 0; i < (low ? 14 : 36); i++) {
            const side = rand();
            let x, z;
            if (side < .5) { x = R(B.x0, B.x1+20); z = B.z1+R(6, 30); }
            else { x = B.x1+R(8, 26); z = R(B.z0, B.z1); }
            const out = Math.max(x-B.x1-1, z-B.z1-1);
            const slope = Math.min(24, out*.55+Math.pow(Math.max(0, out), 1.25)*.12);
            const y = harbor ? slope*.8-.3 : slope*(1+.35*Math.sin(x*.21)*Math.cos(z*.17))*
                (village || snow ? .57 : .22)*(.8+.2*Math.cos(z*.15))-.45;
            const h = R(4, 7);
            geo('wood', unit.cyl6, at(x, y+h*.2, z, .15, h*.4, .15), 0x5a4330);
            for (let k = 0; k < 3; k++) geo('foliage', unit.cone, at(x, y+h*(.35+k*.2), z, h*(.28-k*.06), h*.35, h*(.28-k*.06), 0, R(0, tau), 0), snow ? 0xbad6ef : 0x2f4f33);
        }

        // ---------------- compile batches ----------------
        const meshes = [];
        for (const [name, b] of Object.entries(batches)) {
            if (!b.pos.length) continue;
            const g = own(new T.BufferGeometry());
            g.setAttribute('position', new T.Float32BufferAttribute(b.pos, 3));
            g.setAttribute('normal', new T.Float32BufferAttribute(b.nor, 3));
            g.setAttribute('uv', new T.Float32BufferAttribute(b.uv, 2));
            g.setAttribute('color', new T.Float32BufferAttribute(b.col, 3));
            g.setIndex(b.idx);
            g.computeBoundingSphere();
            const mesh = new T.Mesh(g, mats[name]);
            mesh.castShadow = !low && name !== 'glow' && name !== 'paint' && name !== 'glass';
            mesh.receiveShadow = !low && name !== 'glow';
            mesh.matrixAutoUpdate = false;
            group.add(mesh);
            meshes.push(mesh);
        }
        group.traverse(o => { if (o.isMesh && o.matrixAutoUpdate) o.updateMatrix(); });

        // Grass as one instanced mesh of crossed blades.
        let grass = null;
        if (tufts.length) {
            const [c, x] = canvas(128);
            x.clearRect(0, 0, 128, 128);
            for (let i = 0; i < 26; i++) {
                const bx = R(10, 118), h = R(50, 120), lean = R(-18, 18);
                const g = x.createLinearGradient(0, 128, 0, 128-h);
                g.addColorStop(0, '#3b5228'); g.addColorStop(1, rand() < .3 ? '#b9b77a' : '#8fae5a');
                x.fillStyle = g;
                x.beginPath(); x.moveTo(bx-3, 128); x.quadraticCurveTo(bx+lean*.4, 128-h*.6, bx+lean, 128-h); x.lineTo(bx+3, 128); x.fill();
            }
            const t = own(new T.CanvasTexture(c));
            t.encoding = T.sRGBEncoding;
            const blade = own(new T.PlaneGeometry(1, 1));
            blade.translate(0, .5, 0);
            const cross = own(new T.BufferGeometry());
            {
                const a = blade.clone(), b = blade.clone().rotateY(pi/2);
                const merge = [a, b];
                const pos = [], uv = [], nor = [], idx = [];
                let off = 0;
                for (const g of merge) {
                    pos.push(...g.attributes.position.array); uv.push(...g.attributes.uv.array); nor.push(...g.attributes.normal.array);
                    for (let i = 0; i < g.index.count; i++) idx.push(off+g.index.getX(i));
                    off += g.attributes.position.count;
                    g.dispose();
                }
                cross.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
                cross.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
                cross.setAttribute('normal', new T.Float32BufferAttribute(nor.map((v, i) => i%3 === 1 ? 1 : 0), 3));
                cross.setIndex(idx);
            }
            const mat = own(new T.MeshLambertMaterial({map:t, alphaTest:.45, side:T.DoubleSide, color:0xd8e0c0}));
            const sway = {value:0};
            mat.onBeforeCompile = sh => {
                sh.uniforms.uSway = sway;
                sh.vertexShader = 'uniform float uSway;\n'+sh.vertexShader.replace('#include <begin_vertex>',
                    '#include <begin_vertex>\nvec4 wp = instanceMatrix*vec4(0.,0.,0.,1.);\nfloat k = position.y*position.y;\ntransformed.x += sin(uSway*1.7+wp.x*.35+wp.z*.2)*.12*k;\ntransformed.z += cos(uSway*1.3+wp.z*.3)*.08*k;');
            };
            grass = new T.InstancedMesh(cross, mat, tufts.length);
            const mm = new T.Matrix4();
            tufts.forEach(([x, z, s, ry], i) => {
                mm.compose(pv.set(x, 0, z), q.setFromEuler(e.set(0, ry, 0)), sv.set(s*.9, s*.55, s*.9));
                grass.setMatrixAt(i, mm);
            });
            grass.instanceMatrix.needsUpdate = true;
            grass.userData.sway = sway;
            group.add(grass);
        }

        // ---------------- sea ----------------
        const seaUniforms = {uTime:{value:0}, uSun:{value:new T.Vector3(...(light ? light.dir : [-.5,.45,-.75])).normalize()},
            uFog:{value:new T.Color(0xb9c4c6)}, uFogDensity:{value:.0105}};
        const sea = new T.Mesh(own(new T.PlaneGeometry(900, 900, low ? 1 : 64, low ? 1 : 64)), own(new T.ShaderMaterial({
            uniforms:seaUniforms,
            vertexShader:`uniform float uTime; varying vec3 vW; varying float vH;
                void main(){ vec3 p=position; vec4 w=modelMatrix*vec4(p,1.);
                    float h=sin(w.x*.08+uTime*.9)*.35+sin(w.z*.11+uTime*1.3)*.25+sin((w.x+w.z)*.05+uTime*.6)*.4;
                    w.y+=h; vH=h; vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
            fragmentShader:`uniform float uTime; uniform vec3 uSun; uniform vec3 uFog; uniform float uFogDensity; varying vec3 vW; varying float vH;
                void main(){
                    vec3 n=normalize(vec3(cos(vW.x*.08+uTime*.9)*.03+sin(vW.x*.9+vW.z*.6+uTime*2.)*.04,1.,
                        cos(vW.z*.11+uTime*1.3)*.03+cos(vW.z*.8-vW.x*.5+uTime*1.7)*.04));
                    vec3 v=normalize(cameraPosition-vW);
                    float fres=pow(1.-max(dot(n,v),0.),4.);
                    vec3 deep=vec3(.06,.2,.27), shallow=vec3(.16,.38,.42), sky=mix(vec3(.72,.8,.85),uFog,.55);
                    vec3 col=mix(deep,shallow,clamp(vH*.8+.4,0.,1.));
                    col=mix(col,sky,fres*.75);
                    vec3 r=reflect(-uSun,n);
                    col+=vec3(1.,.86,.62)*pow(max(dot(r,v),0.),180.)*1.6;
                    float d=length(cameraPosition-vW);
                    float f=1.-exp(-pow(uFogDensity*d,2.)*.6);
                    gl_FragColor=vec4(mix(col,uFog,clamp(f,0.,1.)),1.);
                }`
        })));
        sea.rotation.x = -pi/2;
        sea.position.set(-300, -1.6, -20);
        sea.updateMatrix();
        group.add(sea);

        // ---------------- sky ----------------
        const skyUniforms = {uTime:{value:0}, uSun:seaUniforms.uSun, uFog:seaUniforms.uFog};
        const sky = new T.Mesh(own(new T.SphereGeometry(400, 32, 16)), own(new T.ShaderMaterial({
            side:T.BackSide, depthWrite:false, fog:false, uniforms:skyUniforms,
            vertexShader:'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=p.xyww; }',
            fragmentShader:`uniform float uTime; uniform vec3 uSun; uniform vec3 uFog; varying vec3 vD;
                float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
                float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
                    return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
                float fbm(vec2 p){ float v=0., a=.5; for(int i=0;i<5;i++){ v+=a*n(p); p*=2.03; a*=.5; } return v; }
                void main(){
                    vec3 d=normalize(vD);
                    float y=max(d.y,0.);
                    vec3 zen=vec3(.27,.47,.7), hor=vec3(.78,.83,.84), warm=vec3(1.,.84,.62);
                    ${map.id === 'port' ? 'hor=vec3(1.,.55,.28); zen=vec3(.28,.25,.55);' : ''}
                    ${snow ? 'hor=vec3(.34,.43,.68); zen=vec3(.012,.032,.11);' : ''}
                    ${map.id === 'rail' ? 'hor=vec3(.9,.77,.56); zen=vec3(.12,.32,.44);' : ''}
                    vec3 col=mix(hor,zen,pow(y,.55));
                    float s=max(dot(d,uSun),0.);
                    col=mix(col,warm,pow(s,6.)*.45*(1.-y));
                    col+=vec3(1.,.9,.7)*pow(s,900.)*3.+vec3(1.,.85,.6)*pow(s,40.)*.25;
                    vec2 uv=d.xz/(d.y+.12)*1.3+vec2(uTime*.006,uTime*.002);
                    float c=smoothstep(.48,.82,fbm(uv*1.4))*smoothstep(0.,.25,d.y);
                    vec3 cloud=mix(vec3(.93,.92,.9),vec3(1.,.93,.8),pow(s,3.));
                    cloud*=.82+.18*fbm(uv*3.1+1.7);
                    col=mix(col,cloud,c*.85);
                    col=mix(col,hor*.92,1.-smoothstep(-.04,.06,d.y));
                    // Aerial perspective: the low sky fades into the scene's own fog
                    // colour, so fogged hills and buildings meet it without a seam.
                    col=mix(col,uFog,(1.-smoothstep(-.02,.2,d.y))*.8);
                    ${snow ? `float az=atan(d.x,d.z);
                    float ribbon=.29+.12*sin(az*3.)+.04*sin(az*9.);
                    float glow=exp(-abs(y-ribbon)*8.)*(.66+.34*sin(32.*az+4.*sin(y*3.)));
                    col=mix(col,vec3(.06,.94,.76),glow*.65);
                    col+=vec3(.24,.1,.31)*exp(-abs(y-ribbon-.2)*10.);` : ''}
                    col+=(h(gl_FragCoord.xy)-.5)/255.;   // dither: no banding in the gradient
                    gl_FragColor=vec4(col,1.);
                }`
        })));
        sky.frustumCulled = false;
        sky.renderOrder = -10;
        group.add(sky);

        // Seabirds circling far over the water.
        const birds = [];
        if (!reduced) {
            const wing = own(new T.BufferGeometry());
            wing.setAttribute('position', new T.Float32BufferAttribute([-.9,0,0, 0,0,-.2, 0,0,.15, .9,0,0, 0,0,-.2, 0,0,.15], 3));
            wing.computeVertexNormals();
            const bm = own(new T.MeshBasicMaterial({color:0x3a3f44, side:T.DoubleSide}));
            for (let i = 0; i < (low ? 3 : 7); i++) {
                const m = new T.Mesh(wing, bm);
                birds.push({m, r:R(18, 40), a:R(0, tau), y:R(14, 26), cx:R(-75, -50), cz:R(-40, 20), s:R(.15, .3)});
                group.add(m);
            }
        }

        function update(t, camera) {
            seaUniforms.uTime.value = t;
            skyUniforms.uTime.value = t;
            sky.position.copy(camera.position);
            if (grass) grass.userData.sway.value = reduced ? 0 : t;
            for (const b of birds) {
                const a = b.a+t*b.s;
                b.m.position.set(b.cx+Math.cos(a)*b.r, b.y+Math.sin(t*.7+b.r)*1.5, b.cz+Math.sin(a)*b.r);
                b.m.rotation.set(0, -a, Math.sin(t*6+b.r)*.5);
                b.m.scale.set(1, 1+Math.sin(t*8+b.r)*.6, 1);
            }
        }
        function setFog(color, density) {
            seaUniforms.uFog.value.copy(color);
            seaUniforms.uFogDensity.value = density;
        }
        function dispose() {
            for (const x of owned) if (x.dispose) x.dispose();
            owned.clear();
            group.clear();
        }
        return {group, update, dispose, setFog, sun:seaUniforms.uSun.value, tower, lamps:lampSpots, materials:mats};
    }
    root.CaptureWorld = {build};
})(typeof window !== 'undefined' ? window : globalThis);
