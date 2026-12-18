/* Harbor Lab 7: an abandoned coastal research facility. Layout, collision,
 * surfaces and the navigation grid shared by the simulation, the robot AI,
 * the renderer and the minimap. Pure data and geometry queries: no clocks,
 * DOM, randomness or learning data. Units are metres; x is east, -z is north
 * (towards the rival hangar), y is up. */
var CaptureMap = (function () {
    'use strict';
    const layouts = typeof CaptureLayouts !== 'undefined' ? CaptureLayouts : require('./layouts');
    const cache = new Map();
    function select(id) {
        const spec = layouts.find(m => m.id === id) || layouts[0];
        if (!cache.has(spec.id)) cache.set(spec.id, build(spec));
        return cache.get(spec.id);
    }
    function build(spec) {
        const {id, width} = spec;
        const STEP = .55;      // highest ledge a body walks up without jumping
        const HEIGHT = 1.75;   // standing body height used for head room
        const RISE = 1.4;      // highest ledge a robot jumps onto
        const DROP = 4.6;      // deepest ledge a robot steps down from
        const WALL = .4;
        const bounds = {x0:-width, x1:width, z0:-86, z1:40};
        const blocks = [], ramps = [], buildings = [];

        // A collision box: centre x/z, size w (x) by d (z), from y0 up to h.
        // pass: a team that walks through it (energy door); noshot: rounds and
        // sight lines pass; hide: drawn by special scenery instead of as a box.
        function add(x, z, w, d, h, kind, o) {
            const b = Object.assign({x, z, w, d, y0:0, h, kind:kind || 'crate'}, o || {});
            blocks.push(b);
            return b;
        }
        // A walkable slope, solid underneath. h0 at the low coordinate end of its axis.
        function ramp(x0, x1, z0, z1, axis, h0, h1, mat) {
            const r = {x0, x1, z0, z1, axis, h0, h1, mat:mat || 'steel'};
            ramps.push(r);
            return r;
        }
        // Enclosed building: walls with door and window openings, a roof slab and,
        // for walkable roofs, a parapet with gaps where ramps arrive.
        function building(name, x0, z0, x1, z1, h, o) {
            o = o || {};
            const openings = (o.doors || []).map(d => Object.assign({sill:0, top:2.5}, d))
                .concat((o.windows || []).map(d => Object.assign({sill:1, top:2.1, glass:true}, d)));
            const b = {name, x0, z0, x1, z1, h, kind:o.kind || 'building', mat:o.mat || 'concrete',
                openings, walk:!!o.walk, roof:h+.25, gaps:o.gaps || []};
            buildings.push(b);
            const sides = {
                n:{fixed:z0+WALL/2, a:x0, b:x1, along:'x'}, s:{fixed:z1-WALL/2, a:x0, b:x1, along:'x'},
                w:{fixed:x0+WALL/2, a:z0, b:z1, along:'z'}, e:{fixed:x1-WALL/2, a:z0, b:z1, along:'z'}
            };
            for (const side of Object.keys(sides)) {
                const S = sides[side];
                const holes = openings.filter(p => p.side === side).sort((p, q) => p.at-q.at);
                const piece = (a, c, y0, top, part) => {
                    if (c-a < .05 || top-y0 < .05) return;
                    const mid = (a+c)/2, len = c-a;
                    const opts = {y0, bld:name, mat:b.mat, side, part};
                    if (S.along === 'x') add(mid, S.fixed, len, WALL, top, 'wall', opts);
                    else add(S.fixed, mid, WALL, len, top, 'wall', opts);
                };
                let start = S.a;
                for (const p of holes) {
                    const a = p.at-p.w/2, c = p.at+p.w/2;
                    piece(start, a, 0, h, 'wall');
                    piece(a, c, 0, p.sill, 'sill');
                    piece(a, c, p.top, h, 'lintel');
                    start = c;
                }
                piece(start, S.b, 0, h, 'wall');
            }
            if (o.roof !== false) add((x0+x1)/2, (z0+z1)/2, x1-x0, z1-z0, h+.25, 'roof', {y0:h, bld:name, mat:o.roofMat || 'roof'});
            if (b.walk) {
                // Parapet: a waist-high lip around the roof, open where a ramp lands.
                const lip = (x, z, w, d) => add(x, z, w, d, h+.85, 'parapet', {y0:h+.25, bld:name, mat:b.mat});
                const run = (a, c, fixed, along) => {
                    const cuts = b.gaps.filter(g => g.along === along && Math.abs(g.fixed-fixed) < .01)
                        .sort((p, q) => p.a-q.a);
                    let s = a;
                    for (const g of cuts) {
                        if (g.a-s > .05) along === 'x' ? lip((s+g.a)/2, fixed, g.a-s, .25) : lip(fixed, (s+g.a)/2, .25, g.a-s);
                        s = g.c;
                    }
                    if (c-s > .05) along === 'x' ? lip((s+c)/2, fixed, c-s, .25) : lip(fixed, (s+c)/2, .25, c-s);
                };
                run(x0, x1, z0+.125, 'x'); run(x0, x1, z1-.125, 'x');
                run(z0+.25, z1-.25, x0+.125, 'z'); run(z0+.25, z1-.25, x1-.125, 'z');
            }
            return b;
        }

        // ---------------- natural boundaries ----------------
        // Sea wall (west), cliffs (east and north) and the hills behind the bunker.
        add(bounds.x0-.6, -23, 1.2, 130, 9, 'bound', {hide:true, noshot:true});
        add(bounds.x1+.6, -23, 1.2, 130, 9, 'bound', {hide:true, noshot:true});
        add(0, 40.6, 92, 1.2, 9, 'bound', {hide:true, noshot:true});
        add(0, -86.6, 92, 1.2, 9, 'bound', {hide:true, noshot:true});

        // ---------------- blue base: the bunker and its yard ----------------
        // Solid front and rear, one doorway on the east (+X) wall, as in every
        // earlier version. The roof covers the whole sheltered footprint.
        const bunker = {x:0, z:30, width:8.3, depth:5.7, exit:{x:4.7, z:30}};
        for (const [x, z, w, d] of [[0,27.5,7.7,.7],[0,32.5,7.7,.7],[-3.5,30,.7,4.3],[3.5,28.2,.7,.7],[3.5,31.8,.7,.7]])
            add(x, z, w, d, 2.6, 'bunker', {mat:'bunker'});
        add(0, 30, 8.3, 5.7, 2.9, 'roof', {y0:2.6, mat:'bunker', bld:'bunker'});
        add(-11, 30, 2.5, 6.1, 2.6, 'container', {tint:0});
        add(12, 33, 6.1, 2.5, 2.6, 'container', {tint:1});
        add(-6, 21, 3.2, .7, 1, 'barrier');
        add(7, 20, 3.2, .7, 1, 'barrier');
        add(-14, 22, 2.2, 4.2, 1.7, 'vehicle', {tint:0});
        add(8.6, 26.2, 1.3, 1.3, 1.3, 'crate');

        // ---------------- rival hangar and yard (north) ----------------
        building('hangar', -12, -84, 12, -72, 8, {kind:'hangar', mat:'panel', roofMat:'tin',
            doors:[{side:'s', at:0, w:8, top:5}]});
        // The rival bay door: robots walk through it, rounds and sight do not.
        add(0, -72.2, 8, .4, 5, 'forcefield', {pass:'red'});
        const {zones, grounds} = (spec.layout || harbor)({add, ramp, building, bounds});
        for (const zone of zones) {
            zone.y = zone.y || 0;
            const h = zone.hut;
            zone.shelter = {x0:h.x0, x1:h.x1, z0:h.z0, z1:h.z1};
            zone.spawn = {x:(h.x0+h.x1)/2, z:(h.z0+h.z1)/2};
        }
        const hangar = {x0:-12, x1:12, z0:-84, z1:-72};
        const spawns = {
            player:{x:bunker.x, z:bunker.z},
            blue:[{x:7,z:24},{x:-7,z:24.5},{x:9.5,z:22},{x:-9,z:19}],
            red:[{x:-7,z:-78},{x:-2.5,z:-80},{x:2.5,z:-80},{x:7,z:-78},{x:0,z:-76.5},{x:-5,z:-75}]
        };

        // Ground surfaces for footsteps and the renderer: first match wins.
        // ---------------- spatial hash ----------------
        const CELL = 4, cols = Math.ceil((bounds.x1-bounds.x0+8)/CELL), rows = Math.ceil((bounds.z1-bounds.z0+8)/CELL);
        const hash = Array.from({length:cols*rows}, () => []);
        const cellX = x => Math.max(0, Math.min(cols-1, Math.floor((x-bounds.x0+4)/CELL)));
        const cellZ = z => Math.max(0, Math.min(rows-1, Math.floor((z-bounds.z0+4)/CELL)));
        function index(item, x0, x1, z0, z1) {
            for (let i = cellX(x0); i <= cellX(x1); i++)
                for (let j = cellZ(z0); j <= cellZ(z1); j++) hash[i+j*cols].push(item);
        }
        for (const b of blocks) index(b, b.x-b.w/2, b.x+b.w/2, b.z-b.d/2, b.z+b.d/2);
        for (const r of ramps) index(r, r.x0, r.x1, r.z0, r.z1);
        let stamp = 0;
        const seen = new Map();
        // Visit every item near a point once; fn returning true stops early.
        function near(x, z, r, fn) {
            stamp++;
            for (let i = cellX(x-r); i <= cellX(x+r); i++)
                for (let j = cellZ(z-r); j <= cellZ(z+r); j++)
                    for (const item of hash[i+j*cols]) {
                        if (seen.get(item) === stamp) continue;
                        seen.set(item, stamp);
                        if (fn(item)) return true;
                    }
            return false;
        }

        // Height of a ramp surface at a point, clamped to the ramp.
        function slope(r, x, z) {
            const k = r.axis === 'x' ? (Math.max(r.x0, Math.min(r.x1, x))-r.x0)/(r.x1-r.x0)
                : (Math.max(r.z0, Math.min(r.z1, z))-r.z0)/(r.z1-r.z0);
            return r.h0+(r.h1-r.h0)*k;
        }
        const isRamp = item => item.axis !== undefined;

        // The surface under a body whose feet are at `feet`: the highest top it can
        // stand on (no higher than a step above the feet). Edges are a little generous
        // so a body half over a ledge stays on it.
        function floor(x, z, feet) {
            let best = 0;
            const reach = feet+STEP;
            near(x, z, .3, item => {
                if (isRamp(item)) {
                    if (x < item.x0-.05 || x > item.x1+.05 || z < item.z0-.05 || z > item.z1+.05) return;
                    const h = slope(item, x, z);
                    if (h <= reach && h > best) best = h;
                    return;
                }
                const b = item;
                if (b.kind === 'bound' || b.h > reach || b.h <= best) return;
                if (Math.abs(x-b.x) <= b.w/2+.22 && Math.abs(z-b.z) <= b.d/2+.22) best = b.h;
            });
            return best;
        }

        // Does a body of radius r with feet at `feet` overlap anything it cannot walk
        // over? `team` walks through doors keyed to it.
        function solid(x, z, r, feet, team) {
            const top = feet+STEP, head = feet+HEIGHT;
            if (x < bounds.x0+r || x > bounds.x1-r || z < bounds.z0+r || z > bounds.z1-r) return true;
            return near(x, z, r+.1, item => {
                if (isRamp(item)) {
                    if (x < item.x0-r || x > item.x1+r || z < item.z0-r || z > item.z1+r) return false;
                    // The highest point of the wedge under the body's footprint.
                    const h = Math.max(slope(item, x-r, z-r), slope(item, x+r, z+r));
                    return h > top;
                }
                const b = item;
                if (b.pass && b.pass === team) return false;
                return b.y0 < head && b.h > top && Math.abs(x-b.x) < b.w/2+r && Math.abs(z-b.z) < b.d/2+r;
            });
        }

        // First hit along a segment, as a fraction 0..1 (1 = clear). Rounds and sight
        // stop at walls, roofs, cover and closed energy doors, not at railings.
        const rayHit = {t:1, b:null, nx:0, ny:0, nz:0};
        function ray(x0, y0, z0, x1, y1, z1) {
            const dx = x1-x0, dy = y1-y0, dz = z1-z0;
            let best = 1, hit = null, nx = 0, ny = 0, nz = 0;
            const test = (bx0, bx1, by0, by1, bz0, bz1, item) => {
                let t0 = 0, t1 = best, ax = 0;
                const axes = [[x0, dx, bx0, bx1], [y0, dy, by0, by1], [z0, dz, bz0, bz1]];
                for (let k = 0; k < 3; k++) {
                    const [o, v, lo, hi] = axes[k];
                    if (Math.abs(v) < 1e-9) { if (o < lo || o > hi) return; continue; }
                    let a = (lo-o)/v, c = (hi-o)/v;
                    if (a > c) { const s = a; a = c; c = s; }
                    if (a > t0) { t0 = a; ax = k; }
                    if (c < t1) t1 = c;
                    if (t0 > t1) return;
                }
                if (t0 < best && t0 >= 0) {
                    best = t0; hit = item;
                    nx = ax === 0 ? -Math.sign(dx) : 0; ny = ax === 1 ? -Math.sign(dy) : 0; nz = ax === 2 ? -Math.sign(dz) : 0;
                }
            };
            for (const b of blocks) {
                if (b.noshot) continue;
                test(b.x-b.w/2, b.x+b.w/2, b.y0, b.h, b.z-b.d/2, b.z+b.d/2, b);
            }
            for (const r of ramps) test(r.x0, r.x1, 0, Math.max(r.h0, r.h1)*.5, r.z0, r.z1, r);
            rayHit.t = best; rayHit.b = hit; rayHit.nx = nx; rayHit.ny = ny; rayHit.nz = nz;
            return rayHit;
        }
        const clear = (x0, y0, z0, x1, y1, z1) => ray(x0, y0, z0, x1, y1, z1).t >= 1;

        // Under a roof? Used for acoustics and first-person light.
        function indoor(x, z, feet) {
            return near(x, z, .1, item => !isRamp(item) && item.kind === 'roof' && item.y0 > feet+1 &&
                Math.abs(x-item.x) < item.w/2 && Math.abs(z-item.z) < item.d/2);
        }
        function inside(x, z, a) { return x >= a.x0 && x <= a.x1 && z >= a.z0 && z <= a.z1; }
        const inBunker = p => Math.abs(p.x-bunker.x) <= bunker.width/2 && Math.abs(p.z-bunker.z) <= bunker.depth/2;
        const inHangar = p => inside(p.x, p.z, hangar);

        // What is underfoot: roof, container, catwalk... or the ground surface.
        function surface(x, z, feet) {
            if (feet > .3) {
                let mat = 'concrete';
                near(x, z, .3, item => {
                    if (isRamp(item)) {
                        if (inside(x, z, item) && Math.abs(slope(item, x, z)-feet) < .3) { mat = item.mat === 'snow' ? 'gravel' : 'metal'; return true; }
                        return false;
                    }
                    if (Math.abs(item.h-feet) < .2 && Math.abs(x-item.x) <= item.w/2+.25 && Math.abs(z-item.z) <= item.d/2+.25) {
                        mat = ['container','catwalk','train','vehicle','tank'].includes(item.kind) || item.mat === 'tin' ? 'metal' :
                            item.kind === 'crate' ? 'wood' : 'concrete';
                        return true;
                    }
                    return false;
                });
                return mat;
            }
            for (const b of buildings) if (inside(x, z, b))
                return b.mat === 'wood' ? 'wood' : 'concrete';
            if (id === 'harbor' && inside(x, z, {x0:20, x1:24, z0:-4, z1:14})) return 'concrete';
            for (const g of grounds) if (inside(x, z, g)) return g.mat === 'asphalt' || g.mat === 'plaza' ? 'concrete' : g.mat;
            return 'grass';
        }

        // ---------------- navigation grid ----------------
        // Nodes on every standable surface at 1.5 m spacing, linked to their eight
        // neighbours when a robot can walk, hop up (jump) or step down between them.
        const GRID = 1.5;
        let nav = null;
        function walk(ax, ay, az, bx, by, bz, team, r) {
            r = r || .4;
            const len = Math.hypot(bx-ax, bz-az), n = Math.max(1, Math.ceil(len/.3));
            let y = ay, flags = 0;
            for (let i = 1; i <= n; i++) {
                const x = ax+(bx-ax)*i/n, z = az+(bz-az)*i/n;
                // Highest surface a hop reaches, else whatever a step reaches.
                const up = floor(x, z, y+RISE-STEP);
                let next = up;
                if (up-y > STEP) flags |= 2;
                else next = floor(x, z, y);
                if (y-next > STEP) {
                    if (y-next > DROP) return -1;
                    flags |= 4;
                }
                y = next;
                if (solid(x, z, r, y, team)) return -1;
            }
            return Math.abs(y-by) < .35 ? flags : -1;
        }
        function buildNav() {
            const nodes = [], cells = new Map();
            const nx = Math.floor((bounds.x1-bounds.x0-2)/GRID), nz = Math.floor((bounds.z1-bounds.z0-2)/GRID);
            for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
                const x = bounds.x0+1+i*GRID, z = bounds.z0+1+j*GRID;
                const levels = new Set([0]);
                near(x, z, .3, item => {
                    if (isRamp(item)) { if (inside(x, z, item)) levels.add(+slope(item, x, z).toFixed(3)); return; }
                    if (item.kind !== 'bound' && Math.abs(x-item.x) <= item.w/2 && Math.abs(z-item.z) <= item.d/2) levels.add(item.h);
                });
                const here = [];
                for (const y of levels) {
                    if (Math.abs(floor(x, z, y)-y) > .02) continue;
                    const red = solid(x, z, .5, y, 'blue') && !solid(x, z, .5, y, 'red');
                    if (solid(x, z, .5, y, 'red')) continue;
                    const node = {i:nodes.length, x, y, z, gx:i, gz:j, links:[],
                        hut:-1, bunker:inBunker({x, z}), hangar:inHangar({x, z})};
                    zones.forEach((zone, k) => { if (inside(x, z, zone.shelter)) node.hut = k; });
                    if (red) node.red = true;
                    nodes.push(node);
                    here.push(node);
                }
                if (here.length) cells.set(i+','+j, here);
            }
            for (const a of nodes) {
                for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
                    if (!di && !dj) continue;
                    const list = cells.get((a.gx+di)+','+(a.gz+dj));
                    if (!list) continue;
                    for (const b of list) {
                        if (Math.abs(b.y-a.y) > DROP) continue;
                        let flags = walk(a.x, a.y, a.z, b.x, b.y, b.z, 'blue');
                        let red = false;
                        if (flags < 0) { flags = walk(a.x, a.y, a.z, b.x, b.y, b.z, 'red'); red = flags >= 0; }
                        if (flags < 0) continue;
                        const cost = Math.hypot(b.x-a.x, b.z-a.z)+(flags & 2 ? .8 : 0)+(flags & 4 ? .4 : 0);
                        a.links.push({to:b.i, cost, jump:!!(flags & 2), drop:!!(flags & 4), red});
                    }
                }
            }
            // Keep what a robot can actually reach from either base.
            const reach = new Uint8Array(nodes.length), queue = [];
            const start = (x, z) => {
                const n = nearestIn(nodes, cells, x, 0, z);
                if (n && !reach[n.i]) { reach[n.i] = 1; queue.push(n.i); }
            };
            start(spawns.blue[0].x, spawns.blue[0].z);
            start(spawns.red[0].x, spawns.red[0].z);
            while (queue.length) {
                const n = nodes[queue.pop()];
                for (const l of n.links) if (!reach[l.to]) { reach[l.to] = 1; queue.push(l.to); }
            }
            nav = {nodes, cells, reach};
            return nav;
        }
        function nearestIn(nodes, cells, x, y, z, test) {
            const gi = Math.round((x-bounds.x0-1)/GRID), gj = Math.round((z-bounds.z0-1)/GRID);
            let best = null, score = Infinity;
            for (let r = 0; r <= 3 && !best; r++) {
                for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) {
                    if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
                    const list = cells.get((gi+di)+','+(gj+dj));
                    if (!list) continue;
                    for (const n of list) {
                        if (test && !test(n)) continue;
                        const s = Math.hypot(n.x-x, n.z-z)+Math.abs(n.y-y)*3;
                        if (s < score) { score = s; best = n; }
                    }
                }
            }
            return best;
        }
        function graph() { return nav || buildNav(); }
        function nearest(x, y, z, test) {
            const g = graph();
            return nearestIn(g.nodes, g.cells, x, y, z, n => g.reach[n.i] && (!test || test(n)));
        }

        // A* over the grid. `allow(node)` filters nodes (shelters, rival bays);
        // `extra(node)` adds a personal cost so robots take different routes.
        const heap = [];
        let marks = null, gscore = null, from = null, epoch = 0;
        function path(sx, sy, sz, tx, ty, tz, team, allow, extra) {
            const g = graph(), N = g.nodes.length;
            if (!marks) { marks = new Uint32Array(N); gscore = new Float64Array(N); from = new Int32Array(N); }
            const ok = n => (team === 'red' || !n.red) && (!allow || allow(n));
            const a = nearest(sx, sy, sz, ok), b = nearest(tx, ty, tz, ok);
            if (!a || !b) return null;
            epoch++;
            heap.length = 0;
            const push = (i, f) => {
                heap.push([f, i]);
                let k = heap.length-1;
                while (k) { const p = (k-1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; }
            };
            const pop = () => {
                const top = heap[0], last = heap.pop();
                if (heap.length) {
                    heap[0] = last;
                    let k = 0;
                    for (;;) {
                        const l = 2*k+1, r = l+1;
                        let m = k;
                        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
                        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
                        if (m === k) break;
                        [heap[m], heap[k]] = [heap[k], heap[m]]; k = m;
                    }
                }
                return top;
            };
            const h = n => Math.hypot(n.x-b.x, n.z-b.z)+Math.abs(n.y-b.y);
            marks[a.i] = epoch; gscore[a.i] = 0; from[a.i] = -1;
            push(a.i, h(a));
            let found = false, guard = 0;
            while (heap.length && guard++ < 20000) {
                const [, i] = pop();
                if (i === b.i) { found = true; break; }
                const n = g.nodes[i];
                for (const l of n.links) {
                    if (l.red && team !== 'red') continue;
                    const m = g.nodes[l.to];
                    if (!g.reach[m.i] || !ok(m)) continue;
                    const cost = gscore[i]+l.cost+(extra ? extra(m) : 0);
                    if (marks[m.i] === epoch && cost >= gscore[m.i]) continue;
                    marks[m.i] = epoch; gscore[m.i] = cost; from[m.i] = i;
                    push(m.i, cost+h(m));
                }
            }
            if (!found) return null;
            const out = [];
            for (let i = b.i; i !== -1; i = from[i]) {
                const n = g.nodes[i];
                out.push({x:n.x, y:n.y, z:n.z});
            }
            out.reverse();
            out.push({x:tx, y:b.y, z:tz});
            return out;
        }
        // Straight walk between two points (string pulling): same rules as the grid.
        const direct = (a, b, team, r) => walk(a.x, a.y, a.z, b.x, b.y, b.z, team, r || .55) === 0;

        const nameOf = b => b.name;
        return {id, spec, STEP, HEIGHT, RISE, bounds, blocks, ramps, buildings, zones, bunker, hangar, spawns, grounds,
            floor, solid, ray, clear, indoor, surface, inBunker, inHangar, inside, slope,
            graph, nearest, path, direct, walk, nameOf};
    }
    function harbor({add, ramp, building}) {
        // ---------------- centre road ----------------
        add(-3.4, 9, 2.2, 4.4, 1.7, 'vehicle', {tint:1});
        add(3, 2, 3.2, .7, 1, 'barrier');
        add(4.2, -8, 2.2, 4.4, 1.7, 'vehicle', {tint:2});
        add(-2.2, -11, 3.2, .7, 1, 'barrier');
        add(-3, -37, 3.2, .7, 1, 'barrier');
        add(2.5, -47, 3.2, .7, 1, 'barrier');
        add(-4, -57, 2.2, 4.4, 1.7, 'vehicle', {tint:3});

        // ---------------- research lab (walkable roof) ----------------
        building('lab', -16, -8, -5, 1, 4.2, {walk:true,
            doors:[{side:'e', at:-3.5, w:2.6}, {side:'w', at:-2, w:2.6}, {side:'s', at:-11, w:2.6}],
            windows:[{side:'n', at:-9, w:2.2}, {side:'n', at:-12.6, w:1.8}, {side:'e', at:-6.6, w:1.8},
                {side:'s', at:-14, w:1.8}, {side:'s', at:-7.5, w:1.8}, {side:'w', at:-6, w:1.8}],
            gaps:[{along:'x', fixed:-7.875, a:-16, c:-12.4}]});
        ramp(-15, -6, -10.6, -8.2, 'x', 4.45, 0, 'steel');
        add(-12.5, -5, 3, 1, 1, 'bench');
        add(-8.5, -1.5, 1, 3, 1, 'bench');

        // ---------------- A: the boathouse quay ----------------
        const hutA = building('hutA', -37, -1, -31, 5, 3.2, {kind:'hut', mat:'wood', roofMat:'tin',
            doors:[{side:'e', at:2, w:2.4}]});
        add(-24, 2, .8, .8, 1.2, 'beacon', {zone:0});
        add(-19, 11, 6.1, 2.5, 2.6, 'container', {tint:2});
        add(-30, 13, 2.5, 6.1, 5.2, 'container', {tint:3, stack:2});
        add(-27, -5.5, 3, .9, 1.1, 'crate');
        add(-19, -1, 1.4, 1.4, 1.4, 'crate');
        add(-20.5, 5.5, 1.2, 1.2, 1, 'crate');
        for (const [x, z] of [[-31,-8],[-23,-8],[-31,-13],[-23,-13]]) add(x, z, .9, .9, 14, 'crane');
        // Container perch over the quay and the plaza, reached by a steel stair.
        add(-16, -16, 6.1, 2.5, 2.6, 'container', {tint:1, walk:true});
        ramp(-18.5, -16, -14.75, -9.5, 'z', 2.6, 0, 'steel');
        building('shed', -41, -23, -35, -17, 3, {mat:'tin', roofMat:'tin',
            doors:[{side:'n', at:-38, w:2.4}, {side:'s', at:-38, w:2.4}],
            windows:[{side:'e', at:-20, w:1.6}]});
        add(-36, -34, 2.5, 6.1, 2.6, 'container', {tint:0});
        add(-16, -34, 6.1, 2.5, 2.6, 'container', {tint:2});
        add(-34, -62, 6.1, 2.5, 2.6, 'container', {tint:1});
        add(-38.5, 9, 1.3, 1.3, 1.3, 'crate');

        // ---------------- generator hall and workshop (north-west) ----------------
        building('gen', -30, -52, -20, -42, 4.5, {mat:'brick',
            doors:[{side:'e', at:-47, w:2.6}, {side:'s', at:-25, w:2.6}, {side:'n', at:-27, w:2.6}],
            windows:[{side:'w', at:-47, w:2}, {side:'s', at:-28.4, w:1.6}, {side:'n', at:-23, w:1.8}]});
        add(-25, -47, 3, 2, 1.8, 'machine');
        building('workshop', -12, -50, -4, -43, 3.4, {mat:'tin', roofMat:'tin',
            doors:[{side:'e', at:-46.5, w:2.6}, {side:'w', at:-46.5, w:2.6}],
            windows:[{side:'s', at:-8, w:2}, {side:'n', at:-8, w:2}]});
        add(-8, -48.4, 2.4, .9, 1, 'bench');

        // ---------------- B: the comms tower plaza ----------------
        const hutB = building('hutB', -13, -25, -8, -19, 3.2, {kind:'hut', mat:'concrete', roofMat:'tin',
            doors:[{side:'e', at:-22, w:2.4}]});
        add(0, -22, .8, .8, 1.2, 'beacon', {zone:1});
        for (const [x, z] of [[6.5,-24.5],[10.5,-24.5],[6.5,-20.5],[10.5,-20.5]]) add(x, z, .7, .7, 30, 'tower');
        add(-3.5, -15, 3, 1, .95, 'planter');
        add(3.5, -29, 3, 1, .95, 'planter');
        add(-5, -28, 1, 2.6, .95, 'planter');
        add(5.2, -15.5, 1, 2.6, .95, 'planter');

        // ---------------- data centre (walkable roof) ----------------
        building('data', 5, -42, 15, -33, 4.2, {walk:true, mat:'panel',
            doors:[{side:'w', at:-37.5, w:2.6}, {side:'s', at:10, w:2.6}, {side:'n', at:11.5, w:2.6}],
            windows:[{side:'s', at:7, w:1.6}, {side:'s', at:13, w:1.6}, {side:'w', at:-34.6, w:1.4}, {side:'n', at:7.5, w:2}],
            gaps:[{along:'z', fixed:14.875, a:-42, c:-38.6}]});
        ramp(15.2, 17.6, -42, -33.4, 'z', 4.45, 0, 'steel');
        add(8, -38.6, .8, 4, 2.2, 'rack');
        add(12, -38.6, .8, 4, 2.2, 'rack');

        // ---------------- warehouse, mezzanine and service tunnel (east) ----------------
        building('warehouse', 18, -24, 34, -4, 7, {mat:'tin', roofMat:'tin',
            doors:[{side:'s', at:22, w:3.2, top:3}, {side:'w', at:-14, w:3, top:3}, {side:'n', at:21, w:3.2, top:3}],
            windows:[{side:'w', at:-8, w:2.4, sill:4.4, top:5.6}, {side:'w', at:-20, w:2.4, sill:4.4, top:5.6},
                {side:'s', at:29, w:3, sill:4.4, top:5.6}, {side:'n', at:27, w:3, sill:4.4, top:5.6}]});
        add(23, -15, .9, 7, 3.2, 'shelf');
        add(27, -15, .9, 7, 3.2, 'shelf');
        add(21, -20.5, 1.4, 1.4, 1.4, 'crate');
        add(25.5, -7.5, 2, 1.4, 1.2, 'crate');
        add(29.4, -17, 1.4, 1.4, 1.4, 'crate');
        add(32, -15.3, 3.2, 16.6, 3, 'catwalk', {y0:2.7, mat:'grate'});
        add(30.5, -14.1, .2, 14.2, 3.95, 'rail', {y0:3, noshot:true});
        ramp(24, 30.4, -23.6, -21.2, 'x', 0, 3, 'grate');
        add(20.2, -1, .4, 6, 3, 'tunnel', {mat:'concrete'});
        add(20.2, 9.3, .4, 9.4, 3, 'tunnel', {mat:'concrete'});
        add(23.8, 5, .4, 18, 3, 'tunnel', {mat:'concrete'});
        add(22, 5, 4.4, 18, 3.35, 'roof', {y0:3, mat:'concrete', bld:'tunnel'});
        add(32, 8, 2.5, 6.1, 2.6, 'container', {tint:3});
        add(38, 22, 4, 3, 2.2, 'rock');
        add(40, -14, 4, 5, 3, 'rock');

        // ---------------- C: the reactor yard ----------------
        const hutC = building('hutC', 28.5, -40, 33.5, -35, 3.2, {kind:'hut', mat:'panel', roofMat:'tin',
            doors:[{side:'w', at:-37.5, w:2.4}]});
        add(24, -46, .8, .8, 1.2, 'beacon', {zone:2});
        add(38, -44, 6, 6, 9, 'tank');
        add(38, -54, 6, 6, 9, 'tank');
        add(19.2, -49.5, .9, 3, 1, 'barrier');
        add(27.5, -51.2, 3, .9, 1, 'barrier');
        add(21, -41.2, 1.4, 1.4, 1.4, 'crate');
        add(24, -57, 9, 2.8, 3, 'train', {tint:0});
        add(9, -50, 2.8, 8, 3, 'train', {tint:1});

        add(-8, -64, 3.2, .7, 1, 'barrier');
        add(8.5, -63, 3.2, .7, 1, 'barrier');
        add(-17, -66, 2.5, 6.1, 2.6, 'container', {tint:2});
        add(17, -70, 6.1, 2.5, 2.6, 'container', {tint:0});

        // ---------------- objectives, shelters and spawns ----------------
        const zones = [
            {id:'A', x:-24, z:2, r:5, hut:hutA},
            {id:'B', x:0, z:-22, r:5, hut:hutB},
            {id:'C', x:24, z:-46, r:5, hut:hutC}
        ];
        const grounds = [
            {x0:-44, x1:-37, z0:-12, z1:16, mat:'wood'},
            {x0:-4.5, x1:4.5, z0:-72, z1:25, mat:'asphalt'},
            {x0:-9, x1:9, z0:-32, z1:-12, mat:'plaza'},
            {x0:-17, x1:17, z0:17, z1:39, mat:'concrete'},
            {x0:-37, x1:-13, z0:-17, z1:15, mat:'concrete'},
            {x0:-22, x1:22, z0:-72, z1:-56, mat:'concrete'},
            {x0:16, x1:44, z0:-62, z1:-26, mat:'concrete'},
            {x0:17, x1:35, z0:-25, z1:15, mat:'concrete'},
            {x0:-44, x1:-14, z0:-72, z1:-17, mat:'gravel'},
            {x0:-14, x1:16, z0:-56, z1:-32, mat:'gravel'}
        ];

        return {zones, grounds};
    }
    const maps = layouts.map(({id, he, en, hint, hintEn}) => ({id, he, en, hint, hintEn}));
    return Object.assign(select('harbor'), {select, maps, build});
}());
if (typeof module !== 'undefined' && module.exports) module.exports = CaptureMap;
