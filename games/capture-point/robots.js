/* Capture Point - procedural training robots.
 *
 * Build-free browser module (Three.js r128 global). Exposes window.CaptureRobots.
 *
 *   const kit = CaptureRobots.build(THREE, {quality: 'low' | 'standard' | 'high'});
 *   const r = kit.make('striker' | 'spark' | 'sentinel' | 'longshot', 'blue' | 'red');
 *   scene.add(r.root);  r.root.position.copy(groundPoint);  r.root.rotation.y = yaw; // yaw 0 faces -Z
 *   r.update(dt, {speed, moveAngle, pitch, alert, fire, hurt, crouch, airborne, stun,
 *                 down, downT, spawnT, time});
 *   r.muzzle / r.head  -> Object3D markers (world matrices refresh on render / updateMatrixWorld)
 *   r.dispose();  kit.dispose();
 *
 * Shared geometry/materials live in the kit; each robot owns only its Object3D
 * hierarchy plus three materials (armour flash, light intensity, hologram).
 * update() allocates nothing and never rebuilds geometry.
 */
(function (global) {
    'use strict';

    var PI = Math.PI;
    var CHASSIS = ['striker', 'spark', 'sentinel', 'longshot'];
    var SIZE = {
        striker: { height: 1.86, radius: 0.40, headY: 1.65 },
        spark: { height: 1.94, radius: 0.37, headY: 1.64 },
        sentinel: { height: 1.92, radius: 0.48, headY: 1.67 },
        longshot: { height: 1.97, radius: 0.39, headY: 1.70 }
    };

    var PALETTE = {
        blue: {
            plate: 0xe4e9ee, plate2: 0xb2c1d2, accent: 0x2f86e0, suit: 0x394a66,
            frame: 0x2a3240, metal: 0x66707e, dark: 0x161b23, glow: 0x46e8ff, ink: '#2a4a78'
        },
        red: {
            plate: 0x464a52, plate2: 0xb5601f, accent: 0xff9a38, suit: 0x24262b,
            frame: 0x1b1d21, metal: 0x5d6068, dark: 0x111214, glow: 0xff8a2c, ink: '#ff9a38'
        }
    };
    var ARMOR_KEYS = { plate: 1, plate2: 1, accent: 1 };

    /* Skeleton + pose spec. Pelvis origin = hip joint height = thigh + shin + ankle.
       aim/low are weapon origin positions relative to (0, shoulderHeight, 0) in chest space. */
    var SPEC = {
        striker: {
            thigh: 0.44, shin: 0.43, ankle: 0.085, hipW: 0.105, spine: 0.23, H: 0.30, neck: 0.185,
            sw: 0.205, upper: 0.29, fore: 0.28, limb: 1, bw: 1, bd: 1,
            aim: [0.11, -0.12, -0.3], low: [0.05, -0.3, -0.24], lowPitch: -0.6, lowYaw: 0.42, blade: -0.32, ws: 1.35,
            gripR: [0, -0.1, 0.075], gripL: [0, -0.07, -0.16], muzzle: [0, 0.012, -0.45]
        },
        spark: {
            thigh: 0.455, shin: 0.445, ankle: 0.085, hipW: 0.095, spine: 0.21, H: 0.28, neck: 0.18,
            sw: 0.185, upper: 0.28, fore: 0.27, limb: 0.84, bw: 0.86, bd: 0.9,
            aim: [0.1, -0.13, -0.29], low: [0.04, -0.28, -0.22], lowPitch: -0.55, lowYaw: 0.45, blade: -0.34, ws: 1.3,
            gripR: [0, -0.085, 0.06], gripL: [0, -0.06, -0.13], muzzle: [0, 0.0, -0.33]
        },
        sentinel: {
            thigh: 0.44, shin: 0.435, ankle: 0.09, hipW: 0.125, spine: 0.235, H: 0.34, neck: 0.15,
            sw: 0.25, upper: 0.30, fore: 0.29, limb: 1.25, bw: 1.3, bd: 1.15,
            aim: [0.13, -0.2, -0.27], low: [0.09, -0.32, -0.22], lowPitch: -0.38, lowYaw: 0.28, blade: -0.22, ws: 1.15,
            gripR: [0, -0.13, 0.1], gripL: [0, 0.11, -0.2], muzzle: [0, 0.0, -0.66]
        },
        longshot: {
            thigh: 0.47, shin: 0.465, ankle: 0.085, hipW: 0.1, spine: 0.23, H: 0.29, neck: 0.18,
            sw: 0.195, upper: 0.30, fore: 0.285, limb: 0.92, bw: 0.94, bd: 0.92,
            aim: [0.1, -0.1, -0.26], low: [0.06, -0.26, -0.22], lowPitch: -0.42, lowYaw: 0.62, blade: -0.36, ws: 1.12,
            gripR: [0, -0.1, 0.08], gripL: [0, -0.07, -0.2], muzzle: [0, 0.015, -1.02]
        }
    };

    function pauldronR(ch, s) {
        return ch === 'sentinel' ? 0.175 : ch === 'spark' ? 0.105 : ch === 'longshot' ? (s < 0 ? 0.135 : 0.11) : 0.128;
    }
    function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
    function smooth01(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
    function damp(cur, target, rate, dt) { return cur + (target - cur) * (1 - Math.exp(-rate * dt)); }

    /* ------------------------------------------------------------------ */
    /* Geometry library                                                    */
    /* ------------------------------------------------------------------ */
    function GeoLib(THREE, q) {
        var seg = [8, 14, 20][q];
        var made = [];
        function keep(g) { made.push(g); return g; }

        function weld(g) {
            var P = g.attributes.position, src = g.index ? g.index.array : null;
            var count = src ? src.length : P.count, map = {}, pos = [], idx = [];
            for (var k = 0; k < count; k++) {
                var i = src ? src[k] : k, x = P.getX(i), y = P.getY(i), z = P.getZ(i);
                var key = Math.round(x * 1e4) + ',' + Math.round(y * 1e4) + ',' + Math.round(z * 1e4);
                var id = map[key];
                if (id === undefined) { id = pos.length / 3; pos.push(x, y, z); map[key] = id; }
                idx.push(id);
            }
            g.dispose();
            var out = new THREE.BufferGeometry();
            out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
            out.setIndex(idx);
            return out;
        }
        function bend(g, k) {
            if (!k) return g;
            var P = g.attributes.position;
            for (var i = 0; i < P.count; i++) { var x = P.getX(i); P.setZ(i, P.getZ(i) + k * x * x); }
            return g;
        }
        function roundRectShape(w, h, r) {
            var s = new THREE.Shape(), x = -w / 2, y = -h / 2;
            r = Math.min(r, w / 2, h / 2);
            s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
            s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
            s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
            s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
            return s;
        }
        function extrude(shape, depth, bev, bendK) {
            var g = new THREE.ExtrudeGeometry(shape, {
                depth: Math.max(depth, 0.001), bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev * 0.85,
                bevelSegments: q ? 3 : 1, curveSegments: q ? 4 : 2, steps: 1
            });
            g.translate(0, 0, -depth / 2);
            g = weld(g);
            bend(g, bendK);
            g.computeVertexNormals();
            return keep(g);
        }
        return {
            seg: seg,
            all: made,
            /* rounded box w x h x d (outer), edge radius r */
            rbox: function (w, h, d, r) {
                r = Math.min(r, w * 0.45, h * 0.45, d * 0.45);
                var sb = r * 0.85;
                var wi = w - 2 * sb, hi = h - 2 * sb;
                return extrude(roundRectShape(wi, hi, Math.min(wi, hi) * 0.22), d - 2 * r, r, 0);
            },
            /* armour plate from an outline [[x,y],...] (ccw), thickness d, bevel b, wrap k */
            plate: function (pts, d, b, k) {
                var s = new THREE.Shape();
                s.moveTo(pts[0][0], pts[0][1]);
                for (var i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
                s.closePath();
                return extrude(s, d, b, k || 0);
            },
            trap: function (wt, wb, h, d, b, k) {
                return this.plate([[-wb / 2, -h / 2], [wb / 2, -h / 2], [wt / 2, h / 2], [-wt / 2, h / 2]], d, b, k);
            },
            lathe: function (pts, segs) {
                var v = [];
                for (var i = 0; i < pts.length; i++) v.push(new THREE.Vector2(pts[i][0], pts[i][1]));
                return keep(new THREE.LatheGeometry(v, segs || seg));
            },
            /* tapered capsule from y=0 (radius r1) to y=-len (radius r2) */
            taper: function (r1, r2, len) {
                var n = q ? 4 : 2, pts = [], i, a;
                for (i = 0; i <= n; i++) { a = -PI / 2 + (PI / 2) * (i / n); pts.push([r2 * Math.cos(a), -len + r2 * Math.sin(a)]); }
                for (i = 0; i <= n; i++) { a = (PI / 2) * (i / n); pts.push([r1 * Math.cos(a), r1 * Math.sin(a)]); }
                pts[0][0] = 0; pts[pts.length - 1][0] = 0;
                return this.lathe(pts);
            },
            /* closed dome shell (axis +Y), radius R, height h, thickness t */
            dome: function (R, h, t) {
                var n = q ? 7 : 4, pts = [], i, a;
                for (i = 0; i <= n; i++) { a = (PI / 2) * (1 - i / n); pts.push([(R - t) * Math.cos(a), (h - t) * Math.sin(a)]); }
                for (i = 0; i <= n; i++) { a = (PI / 2) * (i / n); pts.push([R * Math.cos(a), h * Math.sin(a)]); }
                pts[0][0] = 0; pts[pts.length - 1][0] = 0;
                return this.lathe(pts);
            },
            sph: function (r) { return keep(new THREE.SphereGeometry(r, seg, Math.max(6, seg >> 1) + 1)); },
            cyl: function (rt, rb, h, segs, open, t0, tl) {
                return keep(new THREE.CylinderGeometry(rt, rb, h, segs || seg, 1, !!open, t0 || 0, tl === undefined ? PI * 2 : tl));
            },
            ring: function (R, tube) { return keep(new THREE.TorusGeometry(R, tube, q ? 6 : 4, seg + 2)); },
            box: function (w, h, d) { return keep(new THREE.BoxGeometry(w, h, d)); },
            dispose: function () { for (var i = 0; i < made.length; i++) made[i].dispose(); made.length = 0; }
        };
    }

    /* ------------------------------------------------------------------ */
    /* Part collector: parts per bone per material, merged at the end      */
    /* ------------------------------------------------------------------ */
    function Collector(THREE, pal, single) {
        this.T = THREE; this.pal = pal; this.single = single; this.bones = {}; this.boneScale = {}; this.decals = [];
        this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler();
        this._p = new THREE.Vector3(); this._s = new THREE.Vector3();
    }
    Collector.prototype.add = function (bone, key, g, p, r, s) {
        var mk = key === 'glow' ? 'G' : (this.single || ARMOR_KEYS[key] ? 'A' : 'F');
        var b = this.bones[bone] || (this.bones[bone] = {});
        var list = b[mk] || (b[mk] = []);
        p = p || [0, 0, 0]; r = r || [0, 0, 0]; s = s || [1, 1, 1];
        var bs = this.boneScale[bone];
        if (bs) { p = [p[0] * bs, p[1] * bs, p[2] * bs]; s = [s[0] * bs, s[1] * bs, s[2] * bs]; }
        this._e.set(r[0], r[1], r[2], r[3] || 'XYZ');
        var m = new this.T.Matrix4().compose(this._p.set(p[0], p[1], p[2]), this._q.setFromEuler(this._e), this._s.set(s[0], s[1], s[2]));
        list.push({ g: g, m: m, c: new this.T.Color(key === 'glow' ? 0xffffff : this.pal[key]) });
    };
    Collector.prototype.build = function () {
        var out = {};
        for (var bone in this.bones) {
            out[bone] = {};
            for (var mk in this.bones[bone]) out[bone][mk] = mergeParts(this.T, this.bones[bone][mk]);
        }
        return out;
    };

    function mergeParts(THREE, parts) {
        var nv = 0, ni = 0, i, j, p;
        for (i = 0; i < parts.length; i++) {
            var g0 = parts[i].g;
            nv += g0.attributes.position.count;
            ni += g0.index ? g0.index.count : g0.attributes.position.count;
        }
        var pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3);
        var idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
        var vo = 0, io = 0, v = new THREE.Vector3(), nm = new THREE.Matrix3();
        for (i = 0; i < parts.length; i++) {
            p = parts[i];
            var g = p.g, P = g.attributes.position, N = g.attributes.normal, n = P.count;
            nm.getNormalMatrix(p.m);
            for (j = 0; j < n; j++) {
                v.fromBufferAttribute(P, j).applyMatrix4(p.m);
                pos[(vo + j) * 3] = v.x; pos[(vo + j) * 3 + 1] = v.y; pos[(vo + j) * 3 + 2] = v.z;
                v.fromBufferAttribute(N, j).applyMatrix3(nm).normalize();
                nor[(vo + j) * 3] = v.x; nor[(vo + j) * 3 + 1] = v.y; nor[(vo + j) * 3 + 2] = v.z;
                col[(vo + j) * 3] = p.c.r; col[(vo + j) * 3 + 1] = p.c.g; col[(vo + j) * 3 + 2] = p.c.b;
            }
            var flip = p.m.determinant() < 0, I = g.index ? g.index.array : null, cnt = I ? I.length : n;
            for (j = 0; j < cnt; j += 3) {
                var a = I ? I[j] : j, b = I ? I[j + 1] : j + 1, c = I ? I[j + 2] : j + 2;
                idx[io++] = vo + a;
                if (flip) { idx[io++] = vo + c; idx[io++] = vo + b; } else { idx[io++] = vo + b; idx[io++] = vo + c; }
            }
            vo += n;
        }
        var out = new THREE.BufferGeometry();
        out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
        out.setAttribute('color', new THREE.BufferAttribute(col, 3));
        out.setIndex(new THREE.BufferAttribute(idx, 1));
        out.computeBoundingSphere();
        return out;
    }

    /* ------------------------------------------------------------------ */
    /* Designs                                                             */
    /* ------------------------------------------------------------------ */
    function design(ch, C, G, sp, q) {
        var hi = q === 2, std = q > 0;
        var A = function (b, k, g, p, r, s) { C.add(b, k, g, p, r, s); };
        var T = sp.thigh, S = sp.shin, H = sp.H, w = sp.limb, bw = sp.bw, bd = sp.bd;
        var i, s;

        /* ---------- legs ---------- */
        for (i = 0; i < 2; i++) {
            s = i ? 1 : -1;
            var th = i ? 'thighR' : 'thighL', sh = i ? 'shinR' : 'shinL', ft = i ? 'footR' : 'footL';
            // thigh
            A(th, 'metal', G.sph(0.064 * w), [0, 0, 0]);
            A(th, 'suit', G.taper(0.07 * w, 0.054 * w, T - 0.035), [0, -0.01, 0]);
            A(th, 'plate', G.lathe([[0, -T * 0.9], [0.05, -T * 0.89], [0.064, -T * 0.84], [0.074, -T * 0.6], [0.083, -T * 0.3], [0.08, -T * 0.16], [0.05, -T * 0.1], [0, -T * 0.09]]), [0, 0, -0.004], [0, 0, 0], [w, 1, w * 0.92]);
            A(th, 'plate2', G.trap(0.11 * w, 0.08 * w, T * 0.5, 0.022, 0.012, 3.2 / w), [0, -T * 0.45, -0.07 * w], [-0.06, 0, 0]);
            A(th, 'accent', G.rbox(0.018, T * 0.46, 0.03, 0.007), [s * 0.079 * w, -T * 0.45, -0.005], [0, 0, s * 0.03]);
            if (std) {
                A(th, 'metal', G.cyl(0.013, 0.013, T * 0.5, 8), [0, -T * 0.58, 0.06 * w]);
                A(th, 'frame', G.cyl(0.024, 0.024, T * 0.26, 8), [0, -T * 0.28, 0.058 * w]);
            }
            if (ch === 'sentinel') A(th, 'plate', G.rbox(0.07, T * 0.42, 0.14 * w, 0.025), [s * 0.1 * w, -T * 0.3, 0], [0, 0, s * 0.12]);
            // shin (origin = knee)
            A(sh, 'metal', G.cyl(0.055 * w, 0.055 * w, 0.125 * w), [0, 0, 0], [0, 0, PI / 2]);
            A(sh, 'suit', G.taper(0.055 * w, 0.045 * w, S - 0.05), [0, -0.015, 0]);
            A(sh, 'plate', G.rbox(0.1 * w, 0.11, 0.06, 0.025), [0, -0.005, -0.062 * w], [0.22, 0, 0]);
            A(sh, 'plate', G.trap(0.125 * w, 0.085 * w, S * 0.66, 0.035 * w, 0.018, 2.6), [0, -S * 0.46, -0.052 * w], [0.04, 0, 0]);
            A(sh, 'plate2', G.rbox(0.1 * w, S * 0.42, 0.085 * w, 0.03), [0, -S * 0.32, 0.03 * w]);
            if (std) A(sh, 'glow', G.rbox(0.018, S * 0.18, 0.012, 0.005), [0, -S * 0.34, -0.088 * w], [0.04, 0, 0]);
            if (ch === 'spark') A(sh, 'accent', G.trap(0.01, 0.06, S * 0.36, 0.012, 0.006), [s * 0.05, -S * 0.3, 0.07], [0.35, s * 0.9, 0]);
            if (std) A(sh, 'metal', G.cyl(0.012, 0.012, S * 0.55, 8), [s * 0.045 * w, -S * 0.62, 0.035]);
            // foot (origin = ankle)
            var fa = sp.ankle;
            A(ft, 'metal', G.sph(0.045 * w), [0, 0, 0]);
            A(ft, 'frame', G.rbox(0.11 * w, 0.035, 0.27 * Math.max(1, w * 0.9), 0.014), [0, -fa + 0.0175, -0.045]);
            A(ft, 'plate', G.rbox(0.1 * w, 0.06, 0.13, 0.024), [0, -fa + 0.055, -0.105], [0.14, 0, 0]);
            A(ft, 'plate2', G.rbox(0.095 * w, 0.065, 0.075, 0.022), [0, -fa + 0.052, 0.055]);
            A(ft, 'accent', G.rbox(0.07 * w, 0.014, 0.04, 0.006), [0, -fa + 0.088, -0.11], [0.14, 0, 0]);
        }

        /* ---------- pelvis / abdomen ---------- */
        A('pelvis', 'suit', G.rbox(0.27 * bw, 0.15, 0.18 * bd, 0.05), [0, 0.035, 0]);
        A('pelvis', 'accent', G.rbox(0.29 * bw, 0.032, 0.195 * bd, 0.012), [0, 0.105, 0]);
        A('pelvis', 'plate', G.trap(0.13 * bw, 0.06, 0.12, 0.03, 0.012, 1.5), [0, 0.01, -0.1 * bd], [0.1, 0, 0]);
        A('pelvis', 'plate2', G.trap(0.2 * bw, 0.14, 0.13, 0.03, 0.012, 1.4), [0, 0.02, 0.1 * bd], [-0.1, PI, 0]);
        for (i = 0; i < 2; i++) {
            s = i ? 1 : -1;
            A('pelvis', 'plate', G.rbox(0.045, 0.16, 0.19 * bd, 0.018), [s * 0.17 * bw, -0.01, 0], [0, 0, s * 0.16]);
            if (std) A('pelvis', 'accent', G.rbox(0.012, 0.08, 0.1 * bd, 0.004), [s * 0.195 * bw, -0.02, 0], [0, 0, s * 0.16]);
        }
        if (ch === 'longshot' && std) {
            A('pelvis', 'plate2', G.trap(0.13, 0.11, 0.3, 0.02, 0.01, 1.2), [-0.06, -0.12, 0.11], [-0.18, PI, 0.06]);
            A('pelvis', 'accent', G.trap(0.1, 0.08, 0.26, 0.02, 0.008, 1.2), [0.07, -0.1, 0.105], [-0.16, PI, -0.05]);
        }
        var ab = sp.spine - 0.07;
        var abProf = [[0, -0.02]];
        var rings = q ? 4 : 2;
        for (i = 0; i <= rings; i++) {
            var y = -0.01 + (ab + 0.03) * i / rings;
            abProf.push([0.105, y - 0.012], [0.118, y], [0.105, y + 0.012]);
        }
        abProf.push([0, ab + 0.05]);
        A('abdomen', 'suit', G.lathe(abProf), [0, 0, 0], [0, 0, 0], [bw * 0.95, 1, bd * 0.78]);
        A('abdomen', 'metal', G.cyl(0.02, 0.02, ab + 0.04, 8), [0, ab / 2, 0.085 * bd]);
        if (std) A('abdomen', 'plate2', G.trap(0.15 * bw, 0.11 * bw, ab * 0.7, 0.025, 0.01, 1.8), [0, ab * 0.45, -0.085 * bd], [0.05, 0, 0]);

        /* ---------- chest ---------- */
        var cw = 1.12 * bw, cd = 0.82 * bd;
        var core = [[0, -0.02], [0.12, -0.012], [0.148, H * 0.3], [0.165, H * 0.62], [0.152, H * 0.88], [0.115, H + 0.025], [0, H + 0.05]];
        A('chest', 'suit', G.lathe(core), [0, 0, 0], [0, 0, 0], [cw, 1, cd]);
        var cz = -0.165 * cd, kb = 3.0 / bw;
        var pec = ch === 'spark'
            ? [[0.008, -0.12], [0.1, -0.05], [0.15, 0.07], [0.13, 0.15], [0.008, 0.16]]
            : [[0.008, -0.11], [0.12, -0.07], [0.19, 0.05], [0.18, 0.135], [0.11, 0.172], [0.008, 0.165]];
        for (i = 0; i < pec.length; i++) pec[i][0] *= bw;
        var pecG = G.plate(pec, 0.04, 0.016, kb);
        for (i = 0; i < 2; i++) {
            s = i ? 1 : -1;
            A('chest', 'plate', pecG, [0, H * 0.55, cz - 0.012], [0.08, 0, 0], [s, 1, 1]);
            var stx = 0.12 * bw;
            A('chest', 'accent', G.rbox(0.07, 0.016, 0.014, 0.006), [s * stx, H * 0.55 + 0.1, cz - 0.05 + kb * stx * stx], [0.08, -s * Math.atan(2 * kb * stx), -s * 0.5]);
            A('chest', 'plate2', G.rbox(0.045, H * 0.55, 0.13 * bd, 0.018), [s * 0.17 * bw, H * 0.4, 0], [0, 0, s * 0.08]);
        }
        // chest light
        if (ch === 'longshot') {
            A('chest', 'metal', G.rbox(0.045, 0.15, 0.03, 0.01), [0, H * 0.5, cz - 0.03], [0.08, 0, 0]);
            A('chest', 'glow', G.rbox(0.022, 0.125, 0.014, 0.005), [0, H * 0.5, cz - 0.046], [0.08, 0, 0]);
        } else {
            A('chest', 'metal', G.cyl(0.044, 0.044, 0.03, 6), [0, H * 0.4, cz - 0.03], [PI / 2 + 0.08, 0, 0]);
            A('chest', 'glow', G.cyl(0.028, 0.028, 0.012, 6), [0, H * 0.4, cz - 0.047], [PI / 2 + 0.08, 0, 0]);
        }
        A('chest', 'plate2', G.trap(0.21 * bw, 0.15 * bw, 0.075, 0.03, 0.012, 1.6), [0, 0.035, cz + 0.035], [0.14, 0, 0]);
        // back plate + collar
        A('chest', 'plate', G.plate([[-0.15 * bw, -0.1], [0.15 * bw, -0.1], [0.16 * bw, 0.08], [0.09 * bw, 0.13], [-0.09 * bw, 0.13], [-0.16 * bw, 0.08]], 0.035, 0.015, 2.4 / bw), [0, H * 0.58, 0.115 * bd], [-0.1, PI, 0]);
        A('chest', 'plate2', G.lathe([[0.13, H - 0.03], [0.128, H + 0.015], [0.1, H + 0.045], [0.065, H + 0.055]]), [0, 0, 0], [0, 0, 0], [bw, 1, 0.88 * bd]);

        if (ch === 'striker') {
            A('chest', 'frame', G.rbox(0.22, 0.22, 0.1, 0.03), [0, H * 0.5, 0.175 * bd]);
            for (i = 0; i < (std ? 3 : 1); i++) A('chest', 'metal', G.rbox(0.12, 0.014, 0.02, 0.005), [-0.035, H * 0.38 + i * 0.045, 0.228 * bd]);
            A('chest', 'glow', G.rbox(0.022, 0.13, 0.012, 0.005), [0.07, H * 0.5, 0.227 * bd]);
        } else if (ch === 'spark') {
            A('chest', 'frame', G.rbox(0.15, 0.17, 0.08, 0.03), [0, H * 0.55, 0.15 * bd]);
            for (i = 0; i < 2; i++) {
                s = i ? 1 : -1;
                A('chest', 'accent', G.plate([[0, 0], [0.05, 0], [0.016, 0.38], [-0.012, 0.35]], 0.014, 0.007), [s * 0.06, H * 0.42, 0.18], [-0.32, s * 0.3, -s * 0.36]);
                if (std) A('chest', 'glow', G.rbox(0.008, 0.2, 0.016, 0.003), [s * 0.1, H * 0.42 + 0.16, 0.235], [-0.32, s * 0.3, -s * 0.36]);
            }
        } else if (ch === 'sentinel') {
            A('chest', 'frame', G.rbox(0.32, 0.26, 0.13, 0.04), [0, H * 0.55, 0.19 * bd]);
            A('chest', 'metal', G.cyl(0.085, 0.085, 0.07), [0, H * 0.55, 0.26 * bd], [PI / 2, 0, 0]);
            A('chest', 'glow', G.cyl(0.06, 0.06, 0.012), [0, H * 0.55, 0.297 * bd], [PI / 2, 0, 0]);
            for (i = 0; i < 2; i++) {
                s = i ? 1 : -1;
                for (var k = 0; k < (std ? 3 : 1); k++) A('chest', 'metal', G.rbox(0.012, 0.2, 0.06, 0.004), [s * (0.11 + k * 0.022), H * 0.6 + 0.04, 0.24 * bd]);
            }
            for (i = 0; i < 2; i++) {
                s = i ? 1 : -1;
                A('chest', 'frame', G.cyl(0.03, 0.037, 0.42, 10), [s * 0.1, H * 0.75 + 0.2, 0.25 * bd], [-0.1, 0, s * 0.08]);
                A('chest', 'metal', G.cyl(0.041, 0.035, 0.055, 10), [s * 0.117, H * 0.75 + 0.405, 0.229 * bd], [-0.1, 0, s * 0.08]);
                A('chest', 'glow', G.cyl(0.027, 0.027, 0.01, 10), [s * 0.119, H * 0.75 + 0.435, 0.226 * bd], [-0.1, 0, s * 0.08]);
            }
            // gorget
            A('chest', 'plate', G.lathe([[0.17, H - 0.03], [0.165, H + 0.04], [0.13, H + 0.08], [0.1, H + 0.085]]), [0, 0, 0], [0, 0, 0], [1.05, 1, 0.95]);
        } else {
            A('chest', 'frame', G.rbox(0.13, 0.3, 0.075, 0.025), [0, H * 0.48, 0.16 * bd]);
            A('chest', 'glow', G.rbox(0.03, 0.2, 0.012, 0.005), [-0.03, H * 0.48, 0.2 * bd]);
            A('chest', 'glow', G.rbox(0.03, 0.2, 0.012, 0.005), [0.03, H * 0.48, 0.2 * bd]);
        }

        /* ---------- shoulders (on chest, so they stay stable) ---------- */
        for (i = 0; i < 2; i++) {
            s = i ? 1 : -1;
            var R = pauldronR(ch, s), tilt = -s * (ch === 'sentinel' ? 0.42 : 0.55);
            var px = s * (sp.sw + 0.012), py = H + 0.012;
            var dsc = [1, 0.82, 1.12];
            A('chest', 'plate', G.dome(R, R * 0.92, 0.016), [px, py, 0], [0, 0, tilt], dsc);
            A('chest', 'accent', G.ring(R * 0.985, 0.011), [px, py, 0], [PI / 2, 0, tilt, 'ZYX'], [1, 1.12, 1]);
            var t2 = tilt - s * 0.5, r2 = R * 0.84;
            if (ch !== 'spark' || std) A('chest', 'plate2', G.dome(r2, r2 * 0.75, 0.014), [px + s * R * 0.32, py - R * 0.42, 0.0], [0, 0, t2], [1, 0.82, 1.05]);
            if (ch === 'sentinel') {
                A('chest', 'plate2', G.dome(R * 0.7, R * 0.6, 0.014), [px + s * R * 0.52, py - R * 0.78, 0.0], [0, 0, t2 - s * 0.35], [1, 0.82, 1.0]);
                A('chest', 'plate', G.rbox(0.05, 0.07, R * 1.5, 0.02), [px - s * R * 0.25, py + R * 0.82, 0], [0, 0, tilt * 0.4]);
            }
        }
        C.decals.push({ p: [0, H * 0.6, 0.115 * bd + 0.0175 + 0.016 + 0.003], r: [-0.1, 0, 0], size: 0.1 });

        /* ---------- arms ---------- */
        for (i = 0; i < 2; i++) {
            s = i ? 1 : -1;
            var ua = i ? 'upperR' : 'upperL', fa2 = i ? 'foreR' : 'foreL', L1 = sp.upper, L2 = sp.fore, aw = w * (ch === 'sentinel' ? 0.92 : 1);
            A(ua, 'metal', G.sph(0.062 * aw), [0, 0, 0]);
            A(ua, 'suit', G.taper(0.05 * aw, 0.042 * aw, L1 - 0.03), [0, -0.01, 0]);
            A(ua, 'plate', G.lathe([[0, -L1 * 0.8], [0.05 * aw, -L1 * 0.79], [0.064 * aw, -L1 * 0.62], [0.066 * aw, -L1 * 0.35], [0.057 * aw, -L1 * 0.2], [0, -L1 * 0.18]]));
            A(ua, 'accent', G.cyl(0.067 * aw, 0.067 * aw, 0.022), [0, -L1 * 0.5, 0]);
            A(fa2, 'metal', G.cyl(0.046 * aw, 0.046 * aw, 0.105 * aw), [0, 0, 0], [0, 0, PI / 2]);
            A(fa2, 'suit', G.taper(0.044 * aw, 0.036 * aw, L2 - 0.05), [0, -0.01, 0]);
            A(fa2, 'plate', G.lathe([[0, -L2 + 0.045], [0.048 * aw, -L2 + 0.05], [0.066 * aw, -L2 * 0.5], [0.06 * aw, -L2 * 0.2], [0, -L2 * 0.13]]));
            A(fa2, 'accent', G.cyl(0.054 * aw, 0.052 * aw, 0.018), [0, -L2 + 0.075, 0]);
            // hand (gauntlet fist around grip)
            A(fa2, 'frame', G.rbox(0.07 * aw, 0.085, 0.085 * aw, 0.026), [0, -L2 - 0.025, 0]);
            A(fa2, 'plate2', G.rbox(0.076 * aw, 0.045, 0.05, 0.016), [0, -L2 - 0.012, -0.03 * aw]);
            if (std) A(fa2, 'dark', G.rbox(0.03, 0.055, 0.03, 0.01), [s * -0.03, -L2 - 0.02, 0.03], [0, 0, s * 0.4]);
            if (ch === 'sentinel' && s < 0) {
                var sh0 = [[-0.08, -0.17], [0.08, -0.17], [0.11, -0.05], [0.1, 0.13], [0.04, 0.18], [-0.04, 0.18], [-0.1, 0.13], [-0.11, -0.05]];
                A(fa2, 'plate', G.plate(sh0, 0.03, 0.014, 1.2), [0.085, -L2 * 0.52, 0], [0, PI / 2, 0]);
                A(fa2, 'accent', G.trap(0.12, 0.1, 0.035, 0.012, 0.005, 1.0), [0.118, -L2 * 0.38, 0], [0, PI / 2, 0]);
                if (std) A(fa2, 'glow', G.rbox(0.012, 0.012, 0.1, 0.004), [0.12, -L2 * 0.62, 0]);
            }
        }

        /* ---------- head (origin = neck pivot, centre at hc) ---------- */
        var hc = sp.neck - 0.06;
        A('head', 'metal', G.cyl(0.042, 0.05, hc + 0.02, std ? 10 : 6), [0, (hc - 0.08) / 2, 0]);
        if (std) A('head', 'frame', G.cyl(0.05, 0.05, 0.016, 10), [0, 0.03, 0]);
        if (ch === 'striker') {
            var helm = [[0, -0.105], [0.07, -0.1], [0.104, -0.07], [0.121, -0.025], [0.124, 0.02], [0.117, 0.062], [0.098, 0.1], [0.068, 0.127], [0.034, 0.14], [0, 0.143]];
            A('head', 'plate', G.lathe(helm), [0, hc, 0.005], [0, 0, 0], [1, 1, 1.1]);
            A('head', 'dark', G.cyl(0.126, 0.124, 0.058, 0, true, PI - 1.2, 2.4), [0, hc + 0.004, 0.005], [0, 0, 0], [1, 1, 1.1]);
            A('head', 'glow', G.cyl(0.129, 0.128, 0.02, 0, true, PI - 1.0, 2.0), [0, hc + 0.008, 0.005], [0, 0, 0], [1, 1, 1.1]);
            A('head', 'plate2', G.rbox(0.15, 0.06, 0.09, 0.022), [0, hc - 0.065, -0.07], [-0.35, 0, 0]);
            A('head', 'accent', G.rbox(0.024, 0.05, 0.2, 0.01), [0, hc + 0.14, 0.008], [-0.1, 0, 0]);
            for (i = 0; i < 2; i++) {
                s = i ? 1 : -1;
                A('head', 'metal', G.cyl(0.04, 0.044, 0.035), [s * 0.122, hc - 0.005, 0.015], [0, 0, PI / 2]);
                if (std) A('head', 'glow', G.cyl(0.014, 0.014, 0.008, 8), [s * 0.142, hc - 0.005, 0.015], [0, 0, PI / 2]);
            }
        } else if (ch === 'spark') {
            var hs = [[0, -0.095], [0.065, -0.09], [0.097, -0.06], [0.11, -0.015], [0.108, 0.03], [0.095, 0.07], [0.065, 0.1], [0.03, 0.113], [0, 0.115]];
            A('head', 'plate', G.lathe(hs), [0, hc, 0.012], [0, 0, 0], [0.95, 1, 1.22]);
            A('head', 'dark', G.cyl(0.112, 0.108, 0.024, 0, true, PI - 1.2, 2.4), [0, hc + 0.008, 0.012], [0.12, 0, 0], [0.97, 1, 1.24]);
            A('head', 'glow', G.cyl(0.115, 0.11, 0.012, 0, true, PI - 1.05, 2.1), [0, hc + 0.008, 0.012], [0.12, 0, 0], [0.97, 1, 1.24]);
            for (i = 0; i < 2; i++) {
                s = i ? 1 : -1;
                A('head', 'accent', G.plate([[0, 0], [0.12, 0.0], [0.13, 0.028], [0.03, 0.03]], 0.012, 0.006), [s * 0.085, hc + 0.0, 0.045], [0, s * (PI / 2 - 0.25), 0.18 * s]);
            }
            A('head', 'accent', G.plate([[-0.08, 0], [0.09, 0], [0.12, 0.03], [-0.04, 0.035]], 0.016, 0.007), [0, hc + 0.105, 0.02], [0, PI / 2, 0.2]);
            A('head', 'metal', G.cyl(0.005, 0.008, 0.24, 6), [-0.07, hc + 0.16, 0.05], [-0.12, 0, 0.1]);
            A('head', 'glow', G.sph(0.013), [-0.082, hc + 0.28, 0.065]);
            A('head', 'plate2', G.rbox(0.12, 0.05, 0.08, 0.02), [0, hc - 0.07, -0.065], [-0.4, 0, 0]);
        } else if (ch === 'sentinel') {
            A('head', 'plate', G.rbox(0.23, 0.2, 0.25, 0.055), [0, hc, 0.01]);
            A('head', 'dark', G.rbox(0.2, 0.055, 0.03, 0.012), [0, hc + 0.01, -0.112]);
            A('head', 'glow', G.rbox(0.165, 0.016, 0.012, 0.005), [0, hc + 0.012, -0.126]);
            A('head', 'accent', G.rbox(0.05, 0.035, 0.2, 0.012), [0, hc + 0.105, 0.0]);
            A('head', 'plate2', G.trap(0.16, 0.12, 0.07, 0.04, 0.012, 1.2), [0, hc - 0.075, -0.1], [-0.3, 0, 0]);
            for (i = 0; i < 2; i++) {
                s = i ? 1 : -1;
                A('head', 'plate2', G.rbox(0.04, 0.13, 0.17, 0.016), [s * 0.12, hc - 0.01, 0.0], [0, 0, s * 0.08]);
                if (std) for (var v2 = 0; v2 < 3; v2++) A('head', 'metal', G.rbox(0.012, 0.01, 0.1, 0.003), [s * 0.142, hc - 0.045 + v2 * 0.032, 0.01]);
            }
        } else {
            A('head', 'plate', G.sph(0.118), [0, hc, 0.012], [0, 0, 0], [1, 0.98, 1.05]);
            A('head', 'plate2', G.rbox(0.17, 0.05, 0.2, 0.022), [0, hc + 0.085, 0.0], [0.08, 0, 0]);
            A('head', 'frame', G.cyl(0.074, 0.084, 0.07), [0, hc, -0.095], [PI / 2, 0, 0]);
            A('head', 'metal', G.ring(0.066, 0.012), [0, hc, -0.13]);
            A('head', 'glow', G.cyl(0.056, 0.056, 0.01), [0, hc, -0.131], [PI / 2, 0, 0]);
            A('head', 'dark', G.cyl(0.024, 0.024, 0.012), [0, hc, -0.135], [PI / 2, 0, 0]);
            A('head', 'accent', G.plate([[0, 0], [0.17, 0.03], [0.16, 0.06], [0.02, 0.04]], 0.012, 0.006), [0.1, hc + 0.02, 0.07], [0.1, PI / 2 - 0.25, 0.32]);
            A('head', 'metal', G.cyl(0.026, 0.026, 0.05), [-0.115, hc - 0.01, 0.0], [0, 0, PI / 2]);
            A('head', 'plate2', G.plate([[0, 0], [0.16, 0], [0.125, 0.16], [0.095, 0.16]], 0.014, 0.006), [0, hc + 0.08, -0.03], [0, -PI / 2, 0]);
            if (std) A('head', 'glow', G.rbox(0.01, 0.075, 0.02, 0.004), [0, hc + 0.17, 0.077], [0.2, 0, 0]);
            if (std) A('head', 'glow', G.cyl(0.012, 0.012, 0.008, 8), [-0.142, hc - 0.01, 0.0], [0, 0, PI / 2]);
        }

        /* ---------- weapons (origin = receiver, forward -Z) ---------- */
        var W = 'weapon';
        if (ch === 'striker') {
            A(W, 'frame', G.rbox(0.075, 0.105, 0.36, 0.022), [0, 0, -0.02]);
            A(W, 'plate', G.rbox(0.085, 0.06, 0.2, 0.02), [0, 0.03, -0.11]);
            A(W, 'accent', G.rbox(0.088, 0.016, 0.12, 0.006), [0, -0.006, -0.11]);
            A(W, 'dark', G.cyl(0.03, 0.034, 0.2), [0, 0.012, -0.3], [PI / 2, 0, 0]);
            A(W, 'metal', G.cyl(0.04, 0.036, 0.045), [0, 0.012, -0.405], [PI / 2, 0, 0]);
            A(W, 'glow', G.cyl(0.022, 0.022, 0.012), [0, 0.012, -0.428], [PI / 2, 0, 0]);
            A(W, 'glow', G.rbox(0.09, 0.022, 0.12, 0.006), [0, -0.035, 0.02]);
            A(W, 'frame', G.rbox(0.04, 0.11, 0.05, 0.014), [0, -0.085, 0.07], [0.3, 0, 0]);
            A(W, 'frame', G.rbox(0.035, 0.075, 0.04, 0.012), [0, -0.075, -0.16], [-0.1, 0, 0]);
            A(W, 'frame', G.rbox(0.05, 0.085, 0.15, 0.02), [0, -0.012, 0.23]);
            A(W, 'metal', G.rbox(0.028, 0.03, 0.08, 0.008), [0, 0.068, -0.04]);
            if (std) A(W, 'glow', G.rbox(0.02, 0.016, 0.008, 0.003), [0, 0.072, -0.082]);
        } else if (ch === 'spark') {
            A(W, 'frame', G.rbox(0.07, 0.085, 0.24, 0.02), [0, 0, 0.0]);
            A(W, 'plate', G.rbox(0.078, 0.04, 0.14, 0.014), [0, 0.028, -0.05]);
            for (i = 0; i < 2; i++) {
                s = i ? 1 : -1;
                A(W, 'dark', G.cyl(0.016, 0.018, 0.17, 10), [s * 0.022, -0.002, -0.2], [PI / 2, 0, 0]);
                A(W, 'glow', G.cyl(0.011, 0.011, 0.01, 8), [s * 0.022, -0.002, -0.288], [PI / 2, 0, 0]);
                A(W, 'accent', G.rbox(0.008, 0.03, 0.12, 0.003), [s * 0.04, 0.0, -0.02]);
            }
            A(W, 'metal', G.rbox(0.07, 0.022, 0.035, 0.008), [0, -0.002, -0.27]);
            A(W, 'glow', G.rbox(0.03, 0.014, 0.1, 0.004), [0, 0.05, -0.03]);
            A(W, 'frame', G.rbox(0.035, 0.1, 0.045, 0.012), [0, -0.07, 0.06], [0.3, 0, 0]);
            A(W, 'frame', G.rbox(0.03, 0.06, 0.035, 0.01), [0, -0.055, -0.13]);
            A(W, 'frame', G.rbox(0.03, 0.05, 0.1, 0.01), [0, 0.0, 0.16]);
        } else if (ch === 'sentinel') {
            A(W, 'frame', G.rbox(0.13, 0.15, 0.48, 0.035), [0, 0, -0.08]);
            A(W, 'plate', G.rbox(0.145, 0.09, 0.28, 0.03), [0, 0.04, -0.12]);
            A(W, 'accent', G.rbox(0.148, 0.025, 0.2, 0.008), [0, -0.025, -0.12]);
            var barrel = [[0, -0.2], [0.05, -0.2], [0.058, -0.16], [0.05, -0.14], [0.058, -0.1], [0.05, -0.08], [0.058, -0.04], [0.052, 0.12], [0.07, 0.15], [0.07, 0.19], [0, 0.2]];
            A(W, 'dark', G.lathe(barrel), [0, 0.0, -0.46], [-PI / 2, 0, 0]);
            A(W, 'glow', G.cyl(0.045, 0.045, 0.012), [0, 0, -0.655], [PI / 2, 0, 0]);
            for (i = 0; i < 3; i++) A(W, 'glow', G.cyl(0.062, 0.062, 0.012), [0, 0, -0.38 - i * 0.06], [PI / 2, 0, 0]);
            A(W, 'frame', G.rbox(0.05, 0.13, 0.06, 0.016), [0, -0.1, 0.1], [0.2, 0, 0]);
            A(W, 'metal', G.rbox(0.035, 0.1, 0.035, 0.01), [0, 0.12, -0.2]);
            A(W, 'frame', G.rbox(0.13, 0.02, 0.035, 0.008), [0, 0.17, -0.2]);
            A(W, 'frame', G.rbox(0.1, 0.12, 0.14, 0.03), [0, -0.01, 0.22]);
            if (std) A(W, 'glow', G.rbox(0.105, 0.02, 0.08, 0.005), [0, 0.05, 0.22]);
        } else {
            A(W, 'frame', G.rbox(0.06, 0.1, 0.42, 0.02), [0, 0, -0.04]);
            A(W, 'plate', G.rbox(0.068, 0.05, 0.26, 0.016), [0, 0.03, -0.06]);
            for (i = 0; i < 2; i++) {
                s = i ? 1 : -1;
                A(W, 'dark', G.rbox(0.018, 0.03, 0.66, 0.006), [0, 0.015 + s * 0.022, -0.6]);
            }
            A(W, 'glow', G.rbox(0.01, 0.012, 0.6, 0.003), [0, 0.015, -0.6]);
            A(W, 'metal', G.rbox(0.05, 0.075, 0.03, 0.008), [0, 0.015, -0.42]);
            A(W, 'metal', G.rbox(0.05, 0.075, 0.03, 0.008), [0, 0.015, -0.78]);
            A(W, 'metal', G.rbox(0.055, 0.085, 0.05, 0.01), [0, 0.015, -0.96]);
            A(W, 'accent', G.rbox(0.07, 0.018, 0.16, 0.006), [0, -0.022, -0.08]);
            A(W, 'dark', G.cyl(0.024, 0.024, 0.26, 12), [0, 0.095, -0.06], [PI / 2, 0, 0]);
            A(W, 'metal', G.cyl(0.032, 0.026, 0.05, 12), [0, 0.095, -0.2], [PI / 2, 0, 0]);
            A(W, 'glow', G.cyl(0.024, 0.024, 0.006, 12), [0, 0.095, -0.226], [PI / 2, 0, 0]);
            A(W, 'frame', G.rbox(0.02, 0.04, 0.03, 0.006), [0, 0.06, -0.08]);
            A(W, 'frame', G.rbox(0.038, 0.11, 0.05, 0.012), [0, -0.085, 0.07], [0.3, 0, 0]);
            A(W, 'frame', G.rbox(0.03, 0.06, 0.05, 0.01), [0, -0.06, -0.2]);
            A(W, 'frame', G.plate([[-0.0, -0.06], [0.2, -0.09], [0.22, 0.04], [0.0, 0.03]], 0.04, 0.012), [0, 0.0, 0.18], [0, -PI / 2, 0]);
            if (std) A(W, 'glow', G.rbox(0.044, 0.016, 0.1, 0.004), [0, -0.012, 0.25]);
        }
    }

    /* ------------------------------------------------------------------ */
    /* Hologram shader                                                     */
    /* ------------------------------------------------------------------ */
    var HOLO_VS = [
        'varying vec3 vW; varying vec3 vN; varying vec3 vV;',
        'void main(){',
        '  vec4 w = modelMatrix * vec4(position, 1.0);',
        '  vW = w.xyz;',
        '  vN = normalize((modelMatrix * vec4(normal, 0.0)).xyz);',
        '  vV = cameraPosition - w.xyz;',
        '  gl_Position = projectionMatrix * viewMatrix * w;',
        '}'
    ].join('\n');
    var HOLO_FS = [
        'uniform vec3 uColor; uniform float uTime; uniform float uCut; uniform float uBase; uniform float uMode; uniform float uAlpha;',
        'varying vec3 vW; varying vec3 vN; varying vec3 vV;',
        'float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }',
        'float noise(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);',
        '  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),',
        '             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }',
        'void main(){',
        '  float h = vW.y - uBase;',
        '  float n = noise(vW * 11.0 + vec3(0.0, uTime * 2.0, 0.0));',
        '  float d = h - uCut + (n - 0.5) * 0.22;',
        '  float s = mix(d, -d, uMode);',
        '  if (s < 0.0) discard;',
        '  float edge = 1.0 - smoothstep(0.0, 0.07, s);',
        '  vec3 nn = normalize(vN); vec3 vv = normalize(vV);',
        '  float fres = pow(1.0 - abs(dot(nn, vv)), 2.0);',
        '  float scan = 0.55 + 0.45 * sin(vW.y * 150.0 - uTime * 16.0);',
        '  float band = step(0.93, fract(vW.y * 6.0 - uTime * 1.3));',
        '  float flick = 0.82 + 0.18 * sin(uTime * 61.0) * sin(uTime * 23.0);',
        '  vec3 col = uColor * (0.75 + 0.6 * fres) * (0.7 + 0.3 * scan) + uColor * band * 0.4 + vec3(0.55) * edge;',
        '  float a = (0.3 + 0.55 * fres) * scan * flick + band * 0.25 + edge;',
        '  gl_FragColor = vec4(col, clamp(a * uAlpha, 0.0, 1.0));',
        '}'
    ].join('\n');

    /* ------------------------------------------------------------------ */
    /* Kit                                                                 */
    /* ------------------------------------------------------------------ */
    function build(THREE, opts) {
        opts = opts || {};
        var q = opts.quality === 'low' ? 0 : opts.quality === 'high' ? 2 : 1;
        var hasDoc = typeof document !== 'undefined' && document.createElement;
        var G = GeoLib(THREE, q);
        var variants = {}, teamRes = {}, owned = [];
        function own(x) { owned.push(x); return x; }

        function makeTex(draw, wd, ht) {
            if (!hasDoc) return null;
            var c = document.createElement('canvas'); c.width = wd; c.height = ht;
            draw(c.getContext('2d'), wd, ht);
            var t = new THREE.CanvasTexture(c);
            return own(t);
        }
        var flashTex = makeTex(function (g, wd) {
            var c = wd / 2, grd = g.createRadialGradient(c, c, 0, c, c, c);
            grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.18, 'rgba(255,255,255,0.85)');
            grd.addColorStop(0.45, 'rgba(255,255,255,0.25)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
            g.fillStyle = grd; g.fillRect(0, 0, wd, wd);
            g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,255,255,0.55)';
            for (var k = 0; k < 6; k++) {
                g.save(); g.translate(c, c); g.rotate(k * PI / 3);
                g.beginPath(); g.moveTo(0, -3); g.lineTo(c * 0.95, 0); g.lineTo(0, 3); g.fill(); g.restore();
            }
        }, 64, 64);

        function team(tn) {
            if (teamRes[tn]) return teamRes[tn];
            var pal = PALETTE[tn];
            var armor = own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: tn === 'blue' ? 0.4 : 0.42, metalness: tn === 'blue' ? 0.12 : 0.2 }));
            var frame = own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, metalness: 0.34 }));
            if (q === 0) { armor.roughness = 0.5; armor.metalness = 0.2; }
            var glowC = new THREE.Color(pal.glow);
            var glow = own(new THREE.MeshBasicMaterial({ color: glowC.clone() }));
            var flash = own(new THREE.MeshBasicMaterial({
                color: glowC.clone().lerp(new THREE.Color(0xffffff), 0.45), map: flashTex, transparent: true,
                blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
            }));
            var debris = own(new THREE.MeshBasicMaterial({
                color: glowC.clone().lerp(new THREE.Color(0xffffff), 0.2), transparent: true, opacity: 0.85, depthWrite: false
            }));
            var decalTex = makeTex(function (g, wd, ht) {
                g.clearRect(0, 0, wd, ht);
                var nums = ['07', '12', '21', '33'];
                for (var k = 0; k < 4; k++) {
                    var x0 = k * ht;
                    g.fillStyle = pal.ink;
                    g.font = 'bold ' + Math.round(ht * 0.52) + 'px Arial, sans-serif';
                    g.textAlign = 'center'; g.textBaseline = 'middle';
                    g.fillText(nums[k], x0 + ht / 2, ht * 0.4);
                    g.beginPath(); g.moveTo(x0 + ht * 0.22, ht * 0.74); g.lineTo(x0 + ht * 0.5, ht * 0.9); g.lineTo(x0 + ht * 0.78, ht * 0.74);
                    g.lineWidth = ht * 0.08; g.strokeStyle = pal.ink; g.stroke();
                }
            }, 256, 64);
            var decal = decalTex ? own(new THREE.MeshStandardMaterial({
                map: decalTex, transparent: true, alphaTest: 0.35, roughness: 0.5, metalness: 0.1,
                polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
            })) : null;
            return (teamRes[tn] = { pal: pal, armor: armor, frame: frame, glow: glow, flash: flash, debris: debris, decal: decal, glowC: glowC });
        }

        var flashGeo = (function () {
            var parts = [], g, m = new THREE.Matrix4(), list = [];
            for (var k = 0; k < 3; k++) {
                g = new THREE.PlaneGeometry(0.16, 0.42); g.translate(0, -0.17, 0);
                m.makeRotationX(PI / 2); g.applyMatrix4(m); m.makeRotationZ(k * PI / 3); g.applyMatrix4(m);
                list.push(g);
            }
            g = new THREE.PlaneGeometry(0.26, 0.26); list.push(g);
            var pos = [], uv = [], idx = [], base = 0;
            for (var j = 0; j < list.length; j++) {
                var P = list[j].attributes.position, U = list[j].attributes.uv, I = list[j].index.array;
                for (var v = 0; v < P.count; v++) { pos.push(P.getX(v), P.getY(v), P.getZ(v)); uv.push(U.getX(v), U.getY(v)); }
                for (v = 0; v < I.length; v++) idx.push(I[v] + base);
                base += P.count; list[j].dispose();
            }
            var out = new THREE.BufferGeometry();
            out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
            out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
            out.setIndex(idx); out.computeVertexNormals(); out.computeBoundingSphere();
            void parts;
            return own(out);
        })();
        var debrisGeo = own(new THREE.BoxGeometry(0.045, 0.045, 0.045));

        function decalGeo(ci, places) {
            var list = [], pos = [], uv = [], nor = [], idx = [], base = 0, m = new THREE.Matrix4(), e = new THREE.Euler();
            for (var k = 0; k < places.length; k++) {
                var pl = places[k], g = new THREE.PlaneGeometry(pl.size || 0.065, pl.size || 0.065), U = g.attributes.uv;
                for (var v = 0; v < U.count; v++) U.setX(v, (ci + U.getX(v)) / 4);
                e.set(pl.r[0], pl.r[1], pl.r[2], pl.r[3] || 'XYZ');
                m.makeRotationFromEuler(e); g.applyMatrix4(m);
                g.translate(pl.p[0], pl.p[1], pl.p[2]);
                list.push(g);
            }
            for (var j = 0; j < list.length; j++) {
                var P = list[j].attributes.position, N = list[j].attributes.normal, UV = list[j].attributes.uv, I = list[j].index.array;
                for (var v2 = 0; v2 < P.count; v2++) {
                    pos.push(P.getX(v2), P.getY(v2), P.getZ(v2)); nor.push(N.getX(v2), N.getY(v2), N.getZ(v2)); uv.push(UV.getX(v2), UV.getY(v2));
                }
                for (v2 = 0; v2 < I.length; v2++) idx.push(I[v2] + base);
                base += P.count; list[j].dispose();
            }
            var out = new THREE.BufferGeometry();
            out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
            out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
            out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
            out.setIndex(idx); out.computeBoundingSphere();
            return own(out);
        }

        function variant(ch, tn) {
            var key = ch + ':' + tn;
            if (variants[key]) return variants[key];
            var sp = SPEC[ch], res = team(tn);
            var C = new Collector(THREE, res.pal, q === 0);
            C.boneScale.weapon = sp.ws;
            design(ch, C, G, sp, q);
            var bones = C.build();
            G.dispose(); // build-time templates are merged; never uploaded
            for (var b in bones) for (var mk in bones[b]) own(bones[b][mk]);
            var dg = (q > 0 && res.decal && C.decals.length) ? decalGeo(CHASSIS.indexOf(ch), C.decals) : null;
            return (variants[key] = { sp: sp, bones: bones, decal: dg, res: res });
        }

        /* ---------------- scratch (shared by all robots; update is synchronous) ---------------- */
        var V = function () { return new THREE.Vector3(); };
        var sD = V(), sDir = V(), sPo = V(), sU = V(), sF = V(), sX = V(), sY = V(), sZ = V(), sT = V(), sRoot = V(), sPole = V();
        var sM = new THREE.Matrix4(), sInv = new THREE.Matrix4(), sQa = new THREE.Quaternion(), sQb = new THREE.Quaternion(), sQc = new THREE.Quaternion();
        var sE = new THREE.Euler(0, 0, 0, 'YXZ');

        /* Two-bone IK in the parent space of `upper`. Bones extend along local -Y, hinge = local X. */
        function ik(upper, lower, rootPos, target, L1, L2, pole) {
            sD.subVectors(target, rootPos);
            var dist = sD.length();
            if (dist < 1e-5) { sD.set(0, -1, 0); dist = 1; }
            sDir.copy(sD).multiplyScalar(1 / dist);
            dist = clamp(dist, Math.abs(L1 - L2) + 0.02, (L1 + L2) * 0.9995);
            var cosA = clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
            sPo.copy(pole).addScaledVector(sDir, -pole.dot(sDir));
            if (sPo.lengthSq() < 1e-8) { sPo.set(0, 0, -1).addScaledVector(sDir, -sDir.z); }
            sPo.normalize();
            sU.copy(sDir).multiplyScalar(cosA).addScaledVector(sPo, sinA);
            sF.copy(sDir).multiplyScalar(dist).addScaledVector(sU, -L1).normalize();
            sX.crossVectors(sDir, sPo).normalize();
            sY.copy(sU).negate(); sZ.crossVectors(sX, sY);
            sM.makeBasis(sX, sY, sZ); upper.quaternion.setFromRotationMatrix(sM);
            sY.copy(sF).negate(); sZ.crossVectors(sX, sY);
            sM.makeBasis(sX, sY, sZ); sQa.setFromRotationMatrix(sM);
            lower.quaternion.copy(upper.quaternion).invert().multiply(sQa);
        }

        function make(ch, tn) {
            if (!SPEC[ch]) ch = 'striker';
            if (!PALETTE[tn]) tn = 'blue';
            var vr = variant(ch, tn), sp = vr.sp, res = vr.res;
            var armorMat = res.armor.clone(), glowMat = res.glow.clone();
            var holoMat = new THREE.ShaderMaterial({
                uniforms: {
                    uColor: { value: res.glowC.clone() }, uTime: { value: 0 }, uCut: { value: 0 },
                    uBase: { value: 0 }, uMode: { value: 0 }, uAlpha: { value: 1 }
                },
                vertexShader: HOLO_VS, fragmentShader: HOLO_FS, transparent: true, depthWrite: true
            });
            var root = new THREE.Group(); root.name = 'robot-' + ch + '-' + tn;
            var body = new THREE.Group(); root.add(body);
            var meshes = [];
            function bone(name, parent, x, y, z) {
                var g = new THREE.Group(); g.name = name; g.position.set(x, y, z); parent.add(g);
                var parts = vr.bones[name];
                if (parts) {
                    for (var mk in parts) {
                        var mat = mk === 'A' ? armorMat : mk === 'F' ? res.frame : glowMat;
                        var m = new THREE.Mesh(parts[mk], mat);
                        m.castShadow = mk !== 'G'; m.receiveShadow = false;
                        m.userData.mat0 = mat; g.add(m); meshes.push(m);
                    }
                }
                return g;
            }
            var hipJ = sp.thigh + sp.shin + sp.ankle;
            var pelvis = bone('pelvis', body, 0, hipJ, 0);
            var thighL = bone('thighL', pelvis, -sp.hipW, 0, 0), thighR = bone('thighR', pelvis, sp.hipW, 0, 0);
            var shinL = bone('shinL', thighL, 0, -sp.thigh, 0), shinR = bone('shinR', thighR, 0, -sp.thigh, 0);
            var footL = bone('footL', shinL, 0, -sp.shin, 0), footR = bone('footR', shinR, 0, -sp.shin, 0);
            var abdomen = bone('abdomen', pelvis, 0, 0.07, 0);
            var chest = bone('chest', abdomen, 0, sp.spine - 0.07, 0);
            var head = bone('head', chest, 0, sp.H + 0.06, 0);
            var upperL = bone('upperL', chest, -sp.sw, sp.H, 0), upperR = bone('upperR', chest, sp.sw, sp.H, 0);
            var foreL = bone('foreL', upperL, 0, -sp.upper, 0), foreR = bone('foreR', upperR, 0, -sp.upper, 0);
            var weapon = bone('weapon', chest, 0, sp.H, -0.25);
            weapon.rotation.order = 'YXZ';
            if (vr.decal && res.decal) {
                var dm = new THREE.Mesh(vr.decal, res.decal); dm.userData.mat0 = res.decal; chest.add(dm); meshes.push(dm);
            }
            var headMark = new THREE.Object3D(); headMark.name = 'head'; headMark.position.set(0, sp.neck - 0.06, 0); head.add(headMark);
            var muzzle = new THREE.Object3D(); muzzle.name = 'muzzle'; muzzle.position.fromArray(sp.muzzle).multiplyScalar(sp.ws); weapon.add(muzzle);
            var flash = new THREE.Mesh(flashGeo, res.flash); flash.position.copy(muzzle.position); flash.visible = false;
            flash.renderOrder = 3; weapon.add(flash);
            var fx = new THREE.Group(); fx.visible = false; root.add(fx);
            var cubes = [];
            for (var k = 0; k < 7; k++) { var cb = new THREE.Mesh(debrisGeo, res.debris); cb.renderOrder = 3; fx.add(cb); cubes.push(cb); }

            var gripR = new THREE.Vector3().fromArray(sp.gripR).multiplyScalar(sp.ws), gripL = new THREE.Vector3().fromArray(sp.gripL).multiplyScalar(sp.ws);
            var poleL = new THREE.Vector3(-0.55, -1, 0.35), poleR = new THREE.Vector3(0.75, -1, 0.4);
            var legPoleL = new THREE.Vector3(-0.08, 0, -1), legPoleR = new THREE.Vector3(0.08, 0, -1);
            var footTL = new THREE.Vector3(), footTR = new THREE.Vector3();
            var baseGlow = res.glowC.clone().multiplyScalar(1.0), whiteC = new THREE.Color(1, 1, 1);
            var seed = Math.random() * 100;
            var hipY0 = hipJ;
            var st0 = {
                phase: seed, spd: 0, mx: 0, mz: -1, alert: 0, crouch: 0, air: 0, stun: 0, yawTw: 0,
                holo: false, mode: -1, hurt: 0, sag: 0
            };
            var height = SIZE[ch].height;

            function setHolo(on) {
                if (st0.holo === on) return;
                st0.holo = on;
                for (var j = 0; j < meshes.length; j++) {
                    var m = meshes[j];
                    m.material = on ? holoMat : m.userData.mat0;
                    m.castShadow = on ? false : m.userData.mat0 !== glowMat && m.userData.mat0 !== res.decal;
                }
            }

            function update(dt, st) {
                st = st || {};
                dt = clamp(dt || 0, 0, 0.1);
                var t = st.time || 0;
                var down = !!st.down, downT = st.downT || 0, spawnT = st.spawnT === undefined ? 99 : st.spawnT;
                var speed = clamp(st.speed || 0, 0, 9), ma = st.moveAngle || 0;
                if (down && downT >= 1.4) { // fully shut down: nothing visible, skip the rig
                    body.visible = false; fx.visible = false; flash.visible = false; st0.sag = 1;
                    return;
                }

                /* ---- smoothed inputs ---- */
                st0.spd = damp(st0.spd, down ? 0 : speed, 10, dt);
                var tx = Math.sin(ma), tz = -Math.cos(ma);
                st0.mx = damp(st0.mx, tx, 12, dt); st0.mz = damp(st0.mz, tz, 12, dt);
                var ml = Math.sqrt(st0.mx * st0.mx + st0.mz * st0.mz) || 1;
                var mx = st0.mx / ml, mz = st0.mz / ml;
                st0.alert = damp(st0.alert, down ? 0 : clamp(st.alert === undefined ? 1 : st.alert, 0, 1), 8, dt);
                st0.crouch = damp(st0.crouch, clamp(st.crouch || 0, 0, 1), 12, dt);
                st0.air = damp(st0.air, clamp(st.airborne || 0, 0, 1), 12, dt);
                st0.sag = down ? smooth01(downT / 0.42) : damp(st0.sag, 0, 14, dt);
                var stun = clamp(st.stun || 0, 0, 1), hurt = clamp(st.hurt || 0, 0, 1), fire = clamp(st.fire || 0, 0, 1);
                var alert = st0.alert, crouch = st0.crouch, air = st0.air, sag = st0.sag;
                var spd = st0.spd, w = smooth01(spd / 1.2), run = smooth01((spd - 2.6) / 3.2);

                /* ---- gait phase ---- */
                var cycle = 1.15 + 0.15 * Math.min(spd, 9);
                st0.phase += spd * dt / cycle * 2 * PI * (1 - air * 0.8);
                if (st0.phase > 1e4) st0.phase -= 2 * PI * 1000;
                var ph = st0.phase;
                var fwd = -mz; // + forward, - backward
                var side = mx;

                /* ---- pelvis ---- */
                var twTarget = -clamp(side * (fwd >= -0.2 ? 1 : -1) * 0.42 * w, -0.45, 0.45);
                st0.yawTw = damp(st0.yawTw, down ? 0 : twTarget, 8, dt);
                var yawTw = st0.yawTw;
                var bob = w * (0.018 + 0.035 * run) * (0.5 - 0.5 * Math.cos(2 * ph));
                var breath = Math.sin(t * 1.9 + seed) * (1 - w);
                pelvis.position.set(0, hipY0 - 0.012 - bob - crouch * 0.34 - run * 0.05 - sag * 0.5 + 0.006 * breath, 0);
                pelvis.rotation.set(
                    -0.06 * run * fwd - 0.14 * crouch - 0.22 * sag + 0.05 * run * Math.max(0, -fwd),
                    yawTw + 0.1 * w * Math.sin(ph) * (1 - Math.abs(side) * 0.7),
                    0.05 * w * Math.cos(ph) - 0.04 * run * side, 'YXZ');
                pelvis.rotation.order = 'YXZ';
                if (stun > 0) { pelvis.rotation.z += stun * 0.035 * Math.sin(t * 47 + seed); }
                pelvis.updateMatrix();
                sInv.copy(pelvis.matrix).invert();

                /* ---- legs (foot placement + IK) ---- */
                var stride = Math.min(cycle / 4, 0.5) * w * (1 - 0.45 * Math.abs(side)) * (1 - air);
                var lift = w * (0.09 + 0.1 * run) * (1 - air);
                for (var li = 0; li < 2; li++) {
                    var s = li ? 1 : -1, ft = li ? footTR : footTL;
                    var u = (((ph + (li ? PI : 0)) / (2 * PI)) % 1 + 1) % 1, along, up = 0, toe = 0;
                    if (u < 0.5) { along = stride * (1 - 4 * u); }
                    else { var tt = (u - 0.5) * 2; along = stride * (-1 + 2 * smooth01(tt)); up = lift * Math.sin(PI * tt); toe = -0.35 * Math.sin(PI * tt) * w; }
                    var lane = sp.hipW * (1 + 0.25 * crouch + 0.2 * sag) + 0.012;
                    var cy = Math.cos(yawTw), sy = Math.sin(yawTw);
                    var lx = s * lane * cy, lz = -s * lane * sy;
                    var stance = (1 - w) * (li ? 0.07 : -0.05) * (0.6 + crouch);
                    ft.set(lx + mx * along, sp.ankle + up + air * 0.32 + sag * 0.0, lz + mz * along + stance + air * 0.08 + sag * 0.16 * (li ? 1 : -0.4));
                    // into pelvis space
                    sT.copy(ft).applyMatrix4(sInv);
                    var thigh = li ? thighR : thighL, shin = li ? shinR : shinL, foot = li ? footR : footL;
                    sRoot.copy(thigh.position);
                    ik(thigh, shin, sRoot, sT, sp.thigh, sp.shin, li ? legPoleR : legPoleL);
                    // foot: keep level in root space with slight yaw follow
                    sE.set(toe + 0.25 * air - 0.6 * sag * (li ? 1 : 0.3), yawTw * 0.6, 0, 'YXZ');
                    sQb.setFromEuler(sE);
                    sQa.copy(pelvis.quaternion).multiply(thigh.quaternion).multiply(shin.quaternion).invert();
                    foot.quaternion.copy(sQa).multiply(sQb);
                }

                /* ---- spine / aim ---- */
                var pitch = clamp(st.pitch || 0, -1.15, 1.15) * (1 - sag);
                var pelvisPitch = pelvis.rotation.x;
                var flinch = hurt * 0.2;
                var twitchX = stun * 0.06 * Math.sin(t * 37 + seed * 3), twitchZ = stun * 0.07 * Math.sin(t * 29 + seed);
                abdomen.rotation.set(pitch * 0.2 + 0.012 * breath + flinch * 0.4 - 0.08 * sag - pelvisPitch * 0.5 + twitchX,
                    -yawTw * 0.5 - 0.05 * w * Math.sin(ph) * (1 - Math.abs(side)), twitchZ - pelvis.rotation.z * 0.6);
                abdomen.rotation.order = 'YXZ';
                var blade = sp.blade * (0.55 + 0.45 * alert);
                chest.rotation.set(pitch * 0.25 + 0.01 * breath + flinch * 0.6 - 0.32 * sag - pelvisPitch * 0.4, -yawTw * 0.5 + blade, -twitchZ * 0.5 + 0.06 * sag, 'YXZ');
                chest.rotation.order = 'YXZ';
                var bodyPitch = pelvisPitch + abdomen.rotation.x + chest.rotation.x;

                /* ---- weapon pose ---- */
                var ready = alert * (1 - sag);
                var wy = sp.low[1] + (sp.aim[1] - sp.low[1]) * ready, wx = sp.low[0] + (sp.aim[0] - sp.low[0]) * ready, wz = sp.low[2] + (sp.aim[2] - sp.low[2]) * ready;
                var wpitch = (sp.lowPitch * (1 - ready) - 0.25 * sag) + (pitch - bodyPitch) * ready + (-bodyPitch) * (1 - ready) * 0.5;
                var wyaw = -blade + sp.lowYaw * (1 - ready) + yawTw * 0.0;
                var kick = fire * fire;
                var sway = w * (0.012 + 0.02 * run);
                weapon.position.set(wx + sway * Math.sin(ph) * 0.5, sp.H + wy + sway * Math.abs(Math.cos(ph)) - 0.03 * sag, wz + kick * 0.055);
                weapon.rotation.set(wpitch + kick * 0.1 + twitchX * 0.6 + 0.01 * breath, wyaw + stun * 0.05 * Math.sin(t * 31), -0.04 * ready + 0.25 * (1 - ready) * 0.4);
                weapon.updateMatrix();
                /* ---- arms (IK to grips) ---- */
                sT.copy(gripR).applyMatrix4(weapon.matrix);
                ik(upperR, foreR, upperR.position, sT, sp.upper, sp.fore + 0.025, poleR);
                sT.copy(gripL).applyMatrix4(weapon.matrix);
                ik(upperL, foreL, upperL.position, sT, sp.upper, sp.fore + 0.025, poleL);

                /* ---- head ---- */
                var scan = (1 - alert) * 0.55 * Math.sin(t * 0.55 + seed) * Math.pow(Math.max(0, Math.sin(t * 0.27 + seed * 0.7)), 3);
                head.rotation.set(pitch * 0.9 - bodyPitch + flinch * 0.5 - 0.45 * sag + stun * 0.1 * Math.sin(t * 41),
                    -blade - chest.rotation.y * 0 + scan + stun * 0.12 * Math.sin(t * 23 + seed), -0.08 * sag, 'YXZ');
                head.rotation.y = -(chest.rotation.y + abdomen.rotation.y + pelvis.rotation.y) + scan + stun * 0.12 * Math.sin(t * 23 + seed);
                head.rotation.order = 'YXZ';

                /* ---- muzzle flash ---- */
                if (fire > 0.04 && !down) {
                    flash.visible = true;
                    var fs = 0.45 + fire * 0.9;
                    flash.scale.set(fs, fs, fs * (0.8 + 0.4 * Math.sin(t * 90)));
                    flash.rotation.z = t * 37 % (2 * PI);
                } else flash.visible = false;

                /* ---- lights / armour flash ---- */
                var gk = 1.0;
                if (stun > 0) gk *= 1 - stun * (Math.sin(t * 53) * Math.sin(t * 17 + seed) > 0.1 ? 0.85 : 0.1);
                if (down) gk *= (1 - 0.8 * sag) * (Math.sin(t * 71) > -0.2 ? 1 : 0.3);
                glowMat.color.copy(baseGlow).multiplyScalar(gk + fire * 0.35);
                var spawnFlash = spawnT < 0.6 ? clamp((0.6 - spawnT) / 0.15, 0, 1) : 0;
                armorMat.emissive.copy(whiteC).multiplyScalar(hurt * 0.75);
                if (spawnFlash > 0) armorMat.emissive.r += res.glowC.r * spawnFlash * 0.5, armorMat.emissive.g += res.glowC.g * spawnFlash * 0.5, armorMat.emissive.b += res.glowC.b * spawnFlash * 0.5;

                /* ---- hologram (shutdown / spawn) ---- */
                var holoDown = down && downT >= 0.32;
                var holoSpawn = !down && spawnT < 0.45;
                body.visible = !(down && downT >= 1.4);
                if (holoDown || holoSpawn) {
                    setHolo(true);
                    root.updateWorldMatrix(true, false);
                    var baseY = root.matrixWorld.elements[13], sc = root.matrixWorld.elements[5] || 1;
                    var U2 = holoMat.uniforms;
                    U2.uTime.value = t; U2.uBase.value = baseY;
                    if (holoDown) {
                        var k2 = clamp((downT - 0.3) / 1.08, 0, 1);
                        k2 = k2 * k2 * (1.6 - 0.6 * k2);
                        U2.uMode.value = 0; U2.uCut.value = (-0.12 + k2 * (height * 0.8 + 0.3)) * sc;
                        U2.uAlpha.value = 1.1 - 0.35 * k2;
                    } else {
                        var k3 = clamp(spawnT / 0.45, 0, 1);
                        U2.uMode.value = 1; U2.uCut.value = (-0.1 + k3 * (height + 0.3)) * sc;
                        U2.uAlpha.value = 1.0;
                    }
                } else setHolo(false);
                // debris cubes rising from the dissolve front
                if (holoDown && downT < 1.4) {
                    fx.visible = true;
                    var k4 = clamp((downT - 0.3) / 1.08, 0, 1);
                    for (var ci = 0; ci < cubes.length; ci++) {
                        var cb2 = cubes[ci], a = seed + ci * 2.399, life = clamp((downT - 0.32 - ci * 0.07) / 0.75, 0, 1);
                        var r0 = 0.12 + 0.18 * ((ci * 0.37 + seed) % 1);
                        cb2.visible = life > 0 && life < 1;
                        cb2.position.set(Math.cos(a) * r0 * (1 + life * 0.6), Math.min(height * 0.85, k4 * height * 0.75 + 0.1 + (ci * 0.11) % 0.4) + life * 0.55, Math.sin(a) * r0 * (1 + life * 0.6));
                        cb2.rotation.set(life * 4 + ci, life * 3 + a, 0);
                        var cs = (1 - life) * (0.7 + 0.5 * ((ci * 0.53) % 1));
                        cb2.scale.set(cs, cs, cs);
                    }
                } else fx.visible = false;
            }

            update(0, { speed: 0, alert: 1, time: 0 });

            var disposed = false;
            return {
                root: root, muzzle: muzzle, head: headMark, chassis: ch, team: tn, meshCount: meshes.length,
                update: update,
                dispose: function () {
                    if (disposed) return; disposed = true;
                    if (root.parent) root.parent.remove(root);
                    armorMat.dispose(); glowMat.dispose(); holoMat.dispose();
                }
            };
        }

        return {
            quality: ['low', 'standard', 'high'][q],
            make: make,
            dispose: function () {
                for (var i = 0; i < owned.length; i++) if (owned[i] && owned[i].dispose) owned[i].dispose();
                owned.length = 0; G.dispose();
                for (var k in variants) delete variants[k];
                for (var k2 in teamRes) delete teamRes[k2];
            }
        };
    }

    var api = { build: build, chassis: CHASSIS.slice(), size: SIZE };
    if (typeof window !== 'undefined') window.CaptureRobots = api;
    else if (global) global.CaptureRobots = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
