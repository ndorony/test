/* Capture Point match rules, shared by the offline page and the optional room
 * host. Domination at Harbor Lab 7: the blue team (players plus training-robot
 * allies) and the rival Iron Unit robots fight over stations A, B and C; every
 * held station scores over time. No clocks, browser objects, educational data
 * or persistence enter this module. Randomness is seeded inside the state. */
var CaptureSim = (function () {
    'use strict';
    const M = typeof CaptureMap !== 'undefined' ? CaptureMap : require('./map');
    const cache = new Map();
    function forMap(id) {
        const map = M.select(id);
        if (!cache.has(map.id)) cache.set(map.id, make(map));
        return cache.get(map.id);
    }
    return Object.assign(forMap('harbor'), {forWorld:make});
    function make(M) {
        const zones = M.zones, bunker = M.bunker;
        // Rifle ammunition is earned. A player deploys empty; every correct answer
        // in a shelter loads the selected difficulty’s reward. There are no free rounds. Everything else
        // earned by study (armour plates, equipment charges, specials) counts
        // correct answers, not rounds, and takes more of them than it used to
        // (plate 10, charge 6 in a row, special 25), since rounds now come faster.
        const ammo = {mag:15, start:0, max:985, reload:1.5, study:5, plate:10};
        const stance = {stand:1.6, crouch:1.05, slide:.95, top:1.85, low:1.2, jump:5.5, gravity:16,
            slideTime:.75, slideCool:.9, chest:1.25, crouchChest:.85};
        // Loadout classes. The magazine is the same 15 rounds for every class, so
        // studying pays the same; how the rounds are spent differs.
        const kits = [
            {key:'ranger', damage:24, rate:.115, auto:true, hip:.026, sight:.003, speed:1, zoom:1.45, reload:1.5, near:40, far:.75, slide:1},
            {key:'swift', damage:15, rate:.075, auto:true, hip:.03, sight:.011, speed:1.14, zoom:1.25, reload:1.1, near:22, far:.6, slide:1.25},
            {key:'focus', damage:60, rate:.38, auto:false, hip:.07, sight:0, speed:.92, zoom:2.6, reload:1.9, near:999, far:1, slide:.9}
        ];
        const match = {limit:200, tick:2, length:480, respawn:4, botRespawn:5, protect:2.5, humans:16};
        // The app and new rooms start on Easy. Unspecified simulations retain Normal.
        const levels = {
            beginner:{enemies:2, allies:3, damage:.3, reaction:2, assist:3, rounds:15, respawn:1, protect:6},
            easy:    {enemies:3, allies:3, damage:.6, reaction:1.5, assist:1.8, rounds:10, respawn:2, protect:match.protect},
            normal:  {enemies:4, allies:3, damage:1, reaction:1, assist:1, rounds:ammo.study, respawn:match.respawn, protect:match.protect},
            hard:    {enemies:6, allies:2, damage:1.2, reaction:.75, assist:.4, rounds:5, respawn:5, protect:match.protect}
        };
        function difficultyKey(key) {
            return typeof key === 'string' && Object.prototype.hasOwnProperty.call(levels, key) ? key : 'easy';
        }
        // Match types. Every mode runs on the same map, robots, shelters and study
        // loop; only the objective and the win condition change.
        //  domination: hold stations A/B/C, a point per held station every 2 s.
        //  hardpoint:  one live station at a time; it moves every `move` s, with a warning first.
        //  datarun:    shut-down units drop holographic data cores; carry them to a
        //              bank point (bunker door or a held station) to score.
        //  defense:    blue starts holding every station; Iron Unit waves try to
        //              break the base. Hold out through every wave.
        const modes = {
            domination:{limit:200, length:480},
            hardpoint:{limit:120, length:480, move:60, warn:10, tick:1},
            datarun:{limit:25, length:480, carry:10, life:35, grab:1.5},
            defense:{limit:100, length:540, waves:5, first:14, gap:16, tick:2, drain:1}
        };
        const modeList = Object.keys(modes);
        // Field equipment. Nothing is held at deployment. Correct answers in a row
        // fill an equipment charge (separate from the round each answer loads); a
        // charge is spent at a shelter armory, never automatically. Specials also need
        // a bigger study goal this match plus a combat condition since the last
        // redeploy. Every item has a per-match cooldown, a held limit and an arming time.
        const gear = {
            every:6, maxCharges:3, special:{study:25, elims:3, caps:1}, throwGap:.6, swap:.45,
            items:{
                grenade:{slot:'lethal', cost:1, hold:2, cooldown:18, arm:1.5},
                flash:{slot:'tactical', cost:1, hold:2, cooldown:18, arm:1.5},
                shield:{slot:'support', cost:2, hold:1, cooldown:40, arm:2},
                storm:{slot:'heavy', cost:2, hold:1, cooldown:70, arm:3, special:true, ammo:90},
                launcher:{slot:'heavy', cost:2, hold:1, cooldown:70, arm:3, special:true, ammo:1},
                sentry:{slot:'support', cost:2, hold:1, cooldown:70, arm:3, special:true},
                drone:{slot:'support', cost:2, hold:1, cooldown:55, arm:3, special:true}
            },
            // Projectiles: fuse seconds, blast radius, peak damage, stun seconds.
            nades:{grenade:{fuse:2.4, r:6.5, dmg:115, stun:1.6, speed:14}, flash:{fuse:1.2, r:10, dmg:0, stun:3.2, blind:4.5, speed:15},
                rocket:{fuse:3, r:6, dmg:170, stun:1, speed:34}, robot:{fuse:2.2, r:5.5, dmg:46, stun:0}},
            storm:{damage:13, rate:.065, spin:.35, hip:.04, sight:.016, near:30, far:.7},
            gadgets:{shield:{hp:420, life:16, w:3.2, h:2.2}, sentry:{hp:130, life:30, ammo:140, rate:.22, damage:8, range:24},
                drone:{hp:60, life:26, range:36}}
        };
        const GRAVITY = 18;
        // Robot chassis: readable silhouettes with distinct strengths.
        const chassis = {
            striker:{hp:100, speed:4.3, bolt:9, burst:3, gap:.17, rest:[1.3,2], spread:.05, range:34, react:.85, bolt_v:24},
            spark:{hp:80, speed:5.5, bolt:6, burst:5, gap:.1, rest:[1.2,1.7], spread:.07, range:26, react:.7, bolt_v:26},
            sentinel:{hp:150, speed:3.5, bolt:14, burst:2, gap:.32, rest:[1.7,2.5], spread:.045, range:32, react:1, bolt_v:20},
            longshot:{hp:90, speed:4, bolt:22, burst:1, gap:.2, rest:[2.6,3.4], spread:.016, range:55, react:1.3, bolt_v:42, charge:.55}
        };
        // Personalities: preferred fighting distance, appetite for the chase,
        // flanking, holding ground, retreat threshold and patience.
        const personas = {
            rusher:{keep:[5,11], chase:1, flank:0, hold:0, retreat:.2, react:.9, crouch:.05, jump:.25},
            anchor:{keep:[11,22], chase:.2, flank:0, hold:1, retreat:.45, react:1, crouch:.45, jump:0},
            flanker:{keep:[8,17], chase:.7, flank:1, hold:0, retreat:.35, react:1, crouch:.15, jump:.1},
            sniper:{keep:[18,40], chase:.1, flank:0, hold:.6, retreat:.5, react:1.1, crouch:.6, jump:0, high:true},
            escort:{keep:[8,18], chase:.5, flank:.3, hold:0, retreat:.4, react:1, crouch:.2, jump:.1, escort:true}
        };
        const roster = {
            red:[['Rivet','spark','rusher'],['Bolt','sentinel','anchor'],['Gizmo','striker','flanker'],
                ['Sprocket','longshot','sniper'],['Clank','striker','rusher'],['Widget','spark','flanker'],
                ['Ratchet','striker','anchor'],['Piston','sentinel','rusher'],['Torque','spark','flanker'],
                ['Servo','striker','rusher'],['Gasket','longshot','sniper'],['Dynamo','sentinel','anchor'],
                ['Flux','spark','rusher'],['Cog','striker','flanker']],
            blue:[['Nova','striker','escort'],['Pixel','spark','flanker'],['Orbit','sentinel','anchor'],['Echo','striker','rusher']]
        };
        const enemyOf = team => team === 'red' ? 'blue' : 'red';
        const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
        const axis = n => Number.isFinite(n) ? clamp(n, -1, 1) : 0;
        const flat = (a, b) => Math.hypot(a.x-b.x, a.z-b.z);
        const team = s => Object.values(s.players);
        const active = p => !p.protected && !p.recovery;
        const low = p => !!(p.crouch || p.slide);
        const eye = p => (p.slide ? stance.slide : p.crouch ? stance.crouch : stance.stand)+(p.y || 0);
        const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
        function rand(s) { s.rng = s.rng*16807 % 2147483647; return s.rng/2147483647; }
        function settle(p) { p.crouch = false; p.slide = 0; p.vy = 0; p.vx = p.vz = 0; }

        // AI memory never goes on the wire: a hidden, rebuildable property.
        function brain(b) {
            if (!b.ai) Object.defineProperty(b, 'ai', {value:{t:0, see:0, aware:{}, known:{}, path:null, pi:0,
                mode:'objective', goal:null, react:0, cool:1, burst:0, strafe:1, flip:0, stuck:0, last:null, lastAt:0,
                hurtBy:{}, alarm:0, bias:[0,0,0], firedAt:-9, charge:0, alertAt:-9, repath:0, crouchT:0, look:0},
                enumerable:false, writable:true, configurable:true});
            return b.ai;
        }

        function emit(s, type, o) {
            const e = Object.assign({seq:++s.seq, type, id:'', x:0, y:1.5, z:0}, o);
            s.events.push(e);
            if (s.events.length > 48) s.events.shift();
            return e;
        }

        // ---------------- shelters ----------------
        // A player shelter: the bunker, or the hut of a station the team holds. The
        // protected area is the whole roofed footprint, with no extra margin.
        function sheltered(s, p) {
            if (M.inBunker(p)) return true;
            const side = p.team || 'blue';
            for (let i = 0; i < zones.length; i++)
                if (s.zones[i].owner === side && M.inside(p.x, p.z, zones[i].shelter)) return true;
            return false;
        }
        // In the open and able to fight: the only players machines can see or hit.
        const exposed = (s, p) => active(p) && !sheltered(s, p);
        // Rival robots never enter a blue shelter, and blue robots stay out of them too
        // so a player studying inside is never crowded.
        function closedTo(s, a, x, z) {
            if (M.inBunker({x, z})) return true;
            for (let i = 0; i < zones.length; i++) {
                if (!M.inside(x, z, zones[i].shelter)) continue;
                if (a.team === 'red' ? s.zones[i].owner === 'blue' : true) return true;
            }
            if (a.team !== 'red' && M.inHangar({x, z})) return true;
            return false;
        }

        // ---------------- state ----------------
        function create(opts) {
            const mode = opts && modes[opts.mode] ? opts.mode : 'domination', R = modes[mode];
            const difficulty = opts && opts.difficulty !== undefined ? difficultyKey(opts.difficulty) : 'normal';
            const s = {version:8, mapId:M.id, difficulty, time:0, clock:0, seq:0, uid:0, rng:opts && opts.seed || 7919, phase:'live', mode,
                winner:'', limit:R.limit, length:R.length, tick:0, final:false, lead:'',
                // Mode state: hardpoint live/next station and move time, data cores on
                // the ground, defense wave counter. Pings: one marker per pilot.
                active:-1, next:-1, moveAt:0, warned:false, cores:[], wave:0, waves:R.waves || 0, waveOn:false, waveAt:0, marks:[],
                score:{blue:0, red:0}, zones:zones.map(z => ({id:z.id, x:z.x, y:z.y, z:z.z, r:z.r, owner:'', progress:0,
                    contested:false, blue:0, red:0})),
                players:Object.create(null), bots:[], shots:[], events:[], ease:1, nades:[], gadgets:[], redNade:20};
            if (mode === 'hardpoint') {
                s.active = Math.floor(rand(s)*zones.length);
                s.next = (s.active+1+Math.floor(rand(s)*(zones.length-1))) % zones.length;
                s.moveAt = R.move;
            }
            if (mode === 'defense') {
                for (const z of s.zones) { z.owner = 'blue'; z.progress = 1; }
                s.waveAt = R.first;
            }
            balance(s);
            return s;
        }

        // More robots than spawn pads: later ones stand in a small ring around a pad.
        function spawnPoint(s, side, i) {
            const list = M.spawns[side], at = list[i % list.length], k = Math.floor(i/list.length);
            return k ? {x:at.x+Math.cos(i*2.1)*1.3*k, z:at.z+Math.sin(i*2.1)*1.3*k} : at;
        }

        function makeBot(s, side, row, i) {
            const [name, kind, persona] = row, C = chassis[kind], at = spawnPoint(s, side, i);
            const b = {id:'r'+(++s.uid), team:side, name, chassis:kind, persona, x:at.x, y:0, z:at.z, vx:0, vz:0, vy:0,
                yaw:side === 'red' ? Math.PI : 0, pitch:0, hp:C.hp, maxHp:C.hp, down:false, downT:0, spawnT:0,
                crouch:false, alert:0, fired:-9, stun:0, blind:0, marked:0, windup:0, mode:'objective', elims:0, caps:0, cores:0};
            const ai = brain(b);
            ai.bias = [rand(s)*6, rand(s)*6, rand(s)*6];
            ai.t = rand(s)*.4;
            ai.cool = 1+rand(s);
            return b;
        }

        // Team sizes follow the humans in the match. Blue robot allies fill the team
        // only while there are few humans (players take their places); the Iron Unit
        // grows by one per extra human up to three humans, then more slowly, so a
        // whole class still meets a readable fight. Defense waves size themselves.
        function rivals(humans) {
            return rivalCount(humans, 'normal');
        }
        function rivalCount(humans, difficulty) {
            const base = humans <= 3 ? 3+Math.max(1, humans) : 6+Math.ceil((humans-3)*.8);
            return Math.min(roster.red.length, base + levels[difficulty].enemies - 4);
        }
        function balance(s) {
            const humans = team(s).length;
            const minAllies = s.difficulty === 'beginner' ? 1 : 0;
            const want = {blue:Math.max(minAllies, levels[s.difficulty].allies+1-humans), red:rivalCount(humans, s.difficulty)};
            for (const side of s.mode === 'defense' ? ['blue'] : ['blue', 'red']) {
                let mine = s.bots.filter(b => b.team === side);
                while (mine.length > want[side]) {
                    const gone = mine.pop();
                    s.bots.splice(s.bots.indexOf(gone), 1);
                }
                const names = new Set(mine.map(b => b.name));
                for (const row of roster[side]) {
                    if (mine.length >= want[side]) break;
                    if (names.has(row[0])) continue;
                    const b = makeBot(s, side, row, mine.length);
                    s.bots.push(b);
                    mine.push(b);
                }
            }
        }

        function add(s, id, name, kit) {
            if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(id) ||
                id in Object.prototype || s.players[id] || team(s).length >= match.humans) return false;
            const at = M.spawns.player;
            s.players[id] = {id, name:String(name || 'Pilot').slice(0, 24), team:'blue',
                kit:Number.isInteger(kit) && kit >= 0 && kit < kits.length ? kit : 0,
                x:at.x, y:0, z:at.z, vx:0, vz:0, vy:0, yaw:0, pitch:0, hp:100, armor:0, shield:0,
                mag:0, reserve:ammo.start, reload:0, cool:0, held:false, studyRounds:0, answers:0,
                recovery:0, calm:9, protected:false, input:null, crouch:false, slide:0, slideCd:0, slideYaw:0,
                shots:0, hits:0, heads:0, elims:0, assists:0, defends:0, caps:0, deaths:0, xp:0, streak:0, best:0,
                scan:0, charge:0, ping:0, shotAt:-9, spawnT:0,
                // Equipment: all empty at deployment.
                charges:0, chargeStreak:0, lifeElims:0, lifeCaps:0, gear:{grenade:0, flash:0}, support:'', heavy:'',
                heavyAmmo:0, heavyShots:0, weapon:0, swap:0, spin:0, throwAt:0,
                arm:{lethal:0, tactical:0, support:0, heavy:0},
                cd:{grenade:0, flash:0, shield:0, storm:0, launcher:0, sentry:0, drone:0},
                gearStats:{claims:0, thrown:0, blastElims:0, stuns:0, heavyElims:0, sentryElims:0, blocked:0},
                // Match-type tallies: carried and banked data cores, seconds on the hardpoint.
                cores:0, banked:0, pointTime:0};
            balance(s);
            emit(s, 'join', {id, name:s.players[id].name});
            return s.players[id];
        }

        function remove(s, id) {
            const p = s.players[id];
            if (!p) return;
            if (p.cores) dropCores(s, p, p.cores);
            emit(s, 'leave', {id, name:p.name});
            s.marks = s.marks.filter(m => m.owner !== id);
            delete s.players[id];
            s.shots = s.shots.filter(q => q.owner !== id);
            s.nades = s.nades.filter(g => g.owner !== id);
            s.gadgets = s.gadgets.filter(g => g.owner !== id);
            balance(s);
        }

        function available(s, id) {
            const p = s.players[id];
            if (!p || p.recovery || s.phase !== 'live') return '';
            if (sheltered(s, p)) return p.mag < ammo.mag || p.reserve < ammo.max ? 'study' : p.charges > 0 ? 'armory' : '';
            return '';
        }

        // ---------------- equipment ----------------
        const heldCount = (p, kind) => {
            const it = gear.items[kind];
            if (it.slot === 'lethal' || it.slot === 'tactical') return p.gear[kind] || 0;
            return p[it.slot] === kind ? 1 : 0;
        };
        // Why an item cannot be claimed right now ('' when it can).
        function claimBlock(s, p, kind) {
            const it = gear.items[kind];
            if (!it) return 'unknown';
            if (s.phase !== 'live' || p.recovery || !sheltered(s, p)) return 'shelter';
            if (it.special) {
                if (p.answers < gear.special.study) return 'study';
                if (p.lifeElims < gear.special.elims && p.lifeCaps < gear.special.caps) return 'combat';
            }
            if (p.cd[kind] > s.time) return 'cooldown';
            if (heldCount(p, kind) >= it.hold) return 'held';
            if (it.slot === 'support' && p.support) return 'held';
            if (it.slot === 'heavy' && p.heavy) return 'held';
            // One special at a time across the heavy and support slots.
            if (it.special && ((p.heavy && gear.items[p.heavy].special) || (p.support && gear.items[p.support].special))) return 'held';
            if (p.charges < it.cost) return 'charges';
            return '';
        }
        // The armory as a player sees it: one row per item with its state.
        function armory(s, id) {
            const p = s.players[id];
            if (!p) return [];
            return Object.keys(gear.items).map(kind => {
                const it = gear.items[kind];
                return {kind, slot:it.slot, cost:it.cost, special:!!it.special, block:claimBlock(s, p, kind), held:heldCount(p, kind),
                    hold:it.hold, wait:Math.max(0, p.cd[kind]-s.time)};
            });
        }
        function claim(s, p, kind) {
            if (typeof kind !== 'string' || !Object.prototype.hasOwnProperty.call(gear.items, kind) || claimBlock(s, p, kind)) return false;
            const it = gear.items[kind];
            p.charges -= it.cost;
            p.cd[kind] = s.time+it.cooldown;
            p.arm[it.slot] = s.time+it.arm;
            if (it.slot === 'lethal' || it.slot === 'tactical') p.gear[kind]++;
            else if (it.slot === 'support') p.support = kind;
            else { p.heavy = kind; p.heavyAmmo = it.ammo; }
            p.gearStats.claims++;
            emit(s, 'claim', {id:p.id, x:p.x, z:p.z, kind});
            return true;
        }
        // Initial state of a thrown or fired projectile from a player's eye.
        function launch(p, yaw, pitch, kind, out) {
            const N = gear.nades[kind], h = eye(p)-.15, cp = Math.cos(pitch);
            const dx = Math.sin(yaw)*cp, dy = Math.sin(pitch), dz = -Math.cos(yaw)*cp;
            let x = p.x+dx*.5, y = h+dy*.5, z = p.z+dz*.5;
            if (M.ray(p.x, h, p.z, x, y, z).t < 1) { x = p.x; y = h; z = p.z; }
            const lift = kind === 'rocket' ? 0 : 3.2, carry = kind === 'rocket' ? 0 : .4;
            const o = out || {};
            o.x = x; o.y = y; o.z = z;
            o.vx = dx*N.speed+(p.vx || 0)*carry; o.vy = dy*N.speed+lift; o.vz = dz*N.speed+(p.vz || 0)*carry;
            return o;
        }
        // One physics step of a bouncing projectile against the map's boxes and
        // floors. The whole step is swept with a ray, so it never tunnels through a
        // wall. Returns the impact speed when it bounced, else 0.
        function fly(g, dt, heavy) {
            g.vy -= (heavy ? 2 : GRAVITY)*dt;
            const tx = g.x+g.vx*dt, ty = g.y+g.vy*dt, tz = g.z+g.vz*dt;
            const h = M.ray(g.x, g.y, g.z, tx, ty, tz);
            let hit = 0;
            if (h.t < 1) {
                const k = Math.max(0, h.t-.02);
                g.x += (tx-g.x)*k; g.y += (ty-g.y)*k; g.z += (tz-g.z)*k;
                hit = Math.abs(h.nx ? g.vx : h.ny ? g.vy : g.vz) || .01;
                if (h.nx) { g.vx = -g.vx*.42; g.vz *= .75; g.vy *= .8; }
                else if (h.ny) { g.vy = -g.vy*.38; g.vx *= .7; g.vz *= .7; }
                else { g.vz = -g.vz*.42; g.vx *= .75; g.vy *= .8; }
            } else { g.x = tx; g.y = ty; g.z = tz; }
            const ground = M.floor(g.x, g.z, g.y+.05);
            if (g.y < ground+.08) {
                g.y = ground+.08;
                if (g.vy < 0) {
                    const impact = -g.vy;
                    g.vy = impact > 2.4 ? impact*.36 : 0;
                    g.vx *= .62; g.vz *= .62;
                    if (impact > 2.4) hit = hit || impact;
                }
                if (!g.vy) { const f = Math.max(0, 1-4*dt); g.vx *= f; g.vz *= f; }
            }
            return hit;
        }
        // Predicted path for the throw preview: fills out with x,y,z triples and
        // returns the number of points. Uses exactly the simulation's physics.
        const probe = {x:0, y:0, z:0, vx:0, vy:0, vz:0};
        function trajectory(start, fuse, out) {
            Object.assign(probe, start);
            const max = Math.floor(out.length/3), dt = 1/30;
            let n = 0, t = 0;
            out[0] = probe.x; out[1] = probe.y; out[2] = probe.z; n = 1;
            while (n < max && t < fuse) {
                fly(probe, dt, false);
                t += dt;
                out[n*3] = probe.x; out[n*3+1] = probe.y; out[n*3+2] = probe.z;
                n++;
                if (!probe.vy && Math.hypot(probe.vx, probe.vz) < .2) break;
            }
            return n;
        }
        function throwNade(s, p, c) {
            const kind = c.kind, it = gear.items[kind];
            if ((kind !== 'grenade' && kind !== 'flash') || !exposed(s, p) || s.phase !== 'live' || !p.gear[kind] ||
                p.arm[it.slot] > s.time || p.throwAt > s.time || !Number.isFinite(c.yaw) || !Number.isFinite(c.pitch)) return false;
            const N = gear.nades[kind];
            const cook = kind === 'grenade' && Number.isFinite(c.cook) ? clamp(c.cook, 0, N.fuse-.45) : 0;
            const g = launch(p, c.yaw % (Math.PI*2), clamp(c.pitch, -1.45, 1.45), kind);
            p.gear[kind]--;
            p.throwAt = s.time+gear.throwGap;
            p.gearStats.thrown++;
            s.nades.push(Object.assign(g, {id:++s.uid, kind, owner:p.id, team:p.team, fuse:N.fuse-cook, age:0, bounces:0}));
            emit(s, 'throw', {id:p.id, x:p.x, z:p.z, kind});
            return true;
        }
        function deploy(s, p) {
            const kind = p.support;
            if (!kind || !exposed(s, p) || s.phase !== 'live' || p.arm.support > s.time) return false;
            const G = gear.gadgets[kind], sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
            let x = p.x, z = p.z;
            const ahead = kind === 'shield' ? 1.8 : kind === 'sentry' ? 1.6 : 0;
            // The sentry stands ahead and to one side so it never blocks the owner's sights.
            const side = kind === 'sentry' ? 1.1 : 0;
            if (ahead) {
                const fx = p.x+sin*ahead+cos*side, fz = p.z-cos*ahead+sin*side;
                const h = M.ray(p.x, (p.y || 0)+.6, p.z, fx, (p.y || 0)+.6, fz);
                if (h.t >= 1 && !M.solid(fx, fz, .3, p.y || 0) && !closedTo(s, {team:'red'}, fx, fz)) { x = fx; z = fz; }
            }
            if (kind !== 'drone' && closedTo(s, {team:'red'}, x, z)) return false;
            const y = kind === 'drone' ? (p.y || 0)+3.2 : M.floor(x, z, (p.y || 0)+.3);
            s.gadgets.push({id:'g'+(++s.uid), kind, owner:p.id, team:p.team, x, y, z, yaw:p.yaw, hp:G.hp, maxHp:G.hp,
                life:G.life, cool:.6, ammo:G.ammo || 0, target:''});
            p.support = '';
            emit(s, 'deploy', {id:p.id, x, z, kind});
            return true;
        }
        function swap(s, p, slot) {
            if (slot !== 0 && slot !== 1) return false;
            if (slot === p.weapon || !active(p) || s.phase !== 'live') return false;
            if (slot === 1 && (!p.heavy || p.arm.heavy > s.time)) return false;
            p.weapon = slot;
            p.swap = gear.swap;
            p.reload = 0;
            p.spin = 0;
            emit(s, 'swap', {id:p.id, x:p.x, z:p.z, kind:slot ? p.heavy : 'rifle'});
            return true;
        }
        // A special weapon is temporary: once spent, the class rifle comes back.
        function spendHeavy(s, p) {
            if (--p.heavyAmmo > 0) return;
            emit(s, 'drop', {id:p.id, x:p.x, z:p.z, kind:p.heavy});
            p.heavy = '';
            p.heavyAmmo = 0;
            p.weapon = 0;
            p.swap = gear.swap+.15;
            p.spin = 0;
        }

        function reward(s, p, c) {
            // A wrong answer only breaks the run toward the next equipment charge;
            // stored charges stay. No item, answer or score is carried.
            if (c.kind === 'miss') {
                if (p.recovery || !sheltered(s, p) || !p.chargeStreak) return false;
                p.chargeStreak = 0;
                emit(s, 'unstreak', {id:p.id, x:p.x, z:p.z});
                return true;
            }
            if (p.recovery || c.kind !== 'study' || available(s, p.id) !== 'study') return false;
            // Difficulty determines the reward: into the rifle while it has room (and no reload
            // runs), the rest into the reserve, never past the reserve's limit.
            const rounds = levels[s.difficulty].rounds;
            const direct = !p.reload ? Math.min(rounds, ammo.mag-p.mag) : 0;
            const packed = Math.min(rounds-direct, ammo.max-p.reserve);
            p.mag += direct;
            p.reserve += packed;
            p.studyRounds += direct+packed;
            p.answers++;
            p.xp += 10;
            emit(s, 'study', {id:p.id, x:p.x, z:p.z, kind:direct ? 'rifle' : 'reserve', n:direct+packed});
            // Every tenth correct answer also adds a protective armour plate.
            if (p.answers % ammo.plate === 0 && p.armor < 50) {
                p.armor = Math.min(50, p.armor+10);
                emit(s, 'armor', {id:p.id, x:p.x, z:p.z});
            }
            // Equipment charge: every sixth correct answer in a row fills one.
            if (p.charges < gear.maxCharges) {
                p.chargeStreak++;
                if (p.chargeStreak >= gear.every) {
                    p.chargeStreak = 0;
                    p.charges++;
                    emit(s, 'charged', {id:p.id, x:p.x, z:p.z, kind:String(p.charges)});
                }
            } else p.chargeStreak = Math.min(gear.every-1, p.chargeStreak+1);
            return true;
        }

        function command(s, id, c) {
            const p = s.players[id];
            if (!p || !c || typeof c.type !== 'string') return false;
            switch (c.type) {
            case 'protect':
                if (typeof c.on !== 'boolean') return false;
                p.protected = c.on;
                p.input = null;
                p.crouch = false; p.slide = 0; p.vx = p.vz = 0;
                return true;
            case 'reward':
                return reward(s, p, c);
            case 'input': {
                if (!active(p) || s.phase !== 'live') return false;
                if (Number.isFinite(c.yaw)) p.yaw = c.yaw % (2*Math.PI);
                if (Number.isFinite(c.pitch)) p.pitch = clamp(c.pitch, -1.45, 1.45);
                // Jump is taken on the press only, so a held command cannot bounce.
                const jump = c.jump === true && !(p.input && p.input.jumpHeld);
                p.input = {crouch:c.crouch === true, jump, jumpHeld:c.jump === true, forward:axis(c.forward), right:axis(c.right),
                    fire:c.fire === true && !sheltered(s, p),
                    aimYaw:Number.isFinite(c.aimYaw) ? c.aimYaw % (Math.PI*2) : p.yaw,
                    aimPitch:Number.isFinite(c.aimPitch) ? clamp(c.aimPitch, -1.45, 1.45) : p.pitch,
                    sprint:c.sprint === true, ads:c.ads === true, touch:c.touch === true, until:s.time+.45};
                return true;
            }
            case 'reload':
                return active(p) && !p.weapon && reload(p);
            case 'ping': {
                // A team marker where the pilot is looking (or at their feet), seen by
                // every teammate for a few seconds. One per pilot.
                if (p.ping > s.time || p.recovery || s.phase !== 'live') return false;
                p.ping = s.time+2;
                const h = eye(p), cp = Math.cos(p.pitch), R = 60;
                const dx = Math.sin(p.yaw)*cp, dy = Math.sin(p.pitch), dz = -Math.cos(p.yaw)*cp;
                const hit = M.ray(p.x, h, p.z, p.x+dx*R, h+dy*R, p.z+dz*R);
                let k = hit.t < 1 ? Math.max(0, hit.t*R-.3) : R;
                if (dy < -.02) k = Math.min(k, (h-.05)/-dy);
                const x = clamp(p.x+dx*k, M.bounds.x0, M.bounds.x1), z = clamp(p.z+dz*k, M.bounds.z0, M.bounds.z1);
                const y = M.floor(x, z, Math.max(0, h+dy*k)+.2);
                s.marks = s.marks.filter(m => m.owner !== p.id);
                s.marks.push({id:++s.uid, owner:p.id, name:p.name, x, y, z, until:s.time+8});
                emit(s, 'ping', {id:p.id, x, y, z, name:p.name});
                return true;
            }
            case 'pulse':
                if (!exposed(s, p) || !p.charge) return false;
                p.charge = 0;
                emit(s, 'pulse', {id:p.id, x:p.x, z:p.z});
                for (const b of s.bots) {
                    if (b.team === p.team || b.down || flat(b, p) > 20) continue;
                    b.stun = 4;
                    damage(s, p, b, 60, false);
                }
                return true;
            case 'claim': return claim(s, p, c.kind);
            case 'throw': return throwNade(s, p, c);
            case 'deploy': return deploy(s, p);
            case 'swap': return swap(s, p, c.slot);
            default: return false;
            }
        }

        function reload(p) {
            if (p.reload || p.mag >= ammo.mag || !p.reserve) return false;
            p.reload = kits[p.kit].reload;
            return true;
        }

        // ---------------- bodies: walking, slopes, ledges, jumps ----------------
        function body(s, a, dt, wx, wz, accel) {
            // Velocity eases toward the wanted velocity: quick to start, quick to stop.
            const dx = wx-a.vx, dz = wz-a.vz, len = Math.hypot(dx, dz), k = Math.min(1, accel*dt/Math.max(1e-6, len));
            a.vx += dx*k; a.vz += dz*k;
            const sx = a.vx*dt, sz = a.vz*dt;
            // A body that dropped off a ledge can land overlapping the block's side; every move from
            // there would be rejected, so first ease it out to the nearest free spot.
            if (M.solid(a.x, a.z, .4, a.y, a.team)) unstick(s, a);
            if (sx || sz) {
                const r = .4, side = a.team;
                const x = a.x+sx, z = a.z+sz;
                let nx = M.solid(x, a.z, r, a.y, side) ? a.x : x;
                if (nx === a.x && sx) a.vx *= .2;
                let nz = M.solid(nx, z, r, a.y, side) ? a.z : z;
                if (nz === a.z && sz) a.vz *= .2;
                if (a.chassis && closedTo(s, a, nx, nz) && !closedTo(s, a, a.x, a.z)) { nx = a.x; nz = a.z; a.vx = a.vz = 0; }
                if (!a.chassis && a.team === 'blue' && M.inHangar({x:nx, z:nz})) { nx = a.x; nz = a.z; }
                a.x = nx; a.z = nz;
            }
            const g = M.floor(a.x, a.z, a.y);
            const air = a.vy > 0 || a.y-g > (a.ground ? M.STEP : .02);
            if (air) {
                a.vy -= stance.gravity*dt;
                a.y += a.vy*dt;
                const land = M.floor(a.x, a.z, a.y);
                if (a.y <= land) {
                    const impact = -a.vy;
                    a.y = land; a.vy = 0;
                    if (!a.ground && impact > 4 && !a.chassis) emit(s, 'land', {id:a.id, x:a.x, z:a.z, kind:impact > 9 ? 'hard' : ''});
                    a.ground = true;
                } else a.ground = false;
            } else {
                a.y = g; a.vy = 0; a.ground = true;
            }
        }

        function unstick(s, a) {
            for (let d = .1; d <= 1.2; d += .1) {
                for (let i = 0; i < 8; i++) {
                    const t = i*Math.PI/4, x = a.x+Math.cos(t)*d, z = a.z+Math.sin(t)*d;
                    if (M.solid(x, z, .4, a.y, a.team) || (a.chassis && closedTo(s, a, x, z))) continue;
                    if (!a.chassis && a.team === 'blue' && M.inHangar({x, z})) continue;
                    a.x = x; a.z = z; return;
                }
            }
        }

        // Vault: jumping into a waist-high obstacle hops up and over it.
        function vaultHeight(a) {
            const sin = Math.sin(a.yaw), cos = Math.cos(a.yaw);
            for (const d of [.55, .9]) {
                const x = a.x+sin*d, z = a.z-cos*d;
                const top = M.floor(x, z, a.y+M.RISE-M.STEP);
                if (top-a.y > M.STEP && top-a.y <= M.RISE+.05) return top-a.y;
            }
            return 0;
        }

        // ---------------- player ----------------
        function stepPlayer(s, p, dt) {
            p.shield = Math.max(0, p.shield-dt);
            p.scan = Math.max(0, p.scan-dt);
            if (p.recovery > 0) {
                p.recovery -= dt;
                if (p.recovery <= 0) respawn(s, p);
                return;
            }
            if (!active(p) || s.phase !== 'live') return;
            p.calm += dt;
            p.spawnT += dt;
            const beginner = s.difficulty === 'beginner';
            if (p.calm > (beginner ? 2 : 4) && p.hp < 100) p.hp = Math.min(100, p.hp+(beginner ? 40 : 22)*dt);
            p.cool = Math.max(0, p.cool-dt);
            p.swap = Math.max(0, p.swap-dt);
            if (p.reload) {
                p.reload = Math.max(0, p.reload-dt);
                if (!p.reload) {
                    const take = Math.min(ammo.mag-p.mag, p.reserve);
                    p.mag += take;
                    p.reserve -= take;
                }
            }
            const kit = kits[p.kit], keys = p.input, live = !!keys && keys.until >= s.time;
            p.slideCd = Math.max(0, p.slideCd-dt);
            const crouch = live && keys.crouch;
            const sprint = live && keys.sprint && keys.forward > .3 && !keys.ads;
            // Dropping into a crouch while sprinting on the ground starts a slide.
            if (crouch && !p.crouch && sprint && p.ground !== false && !p.slideCd && Math.hypot(p.vx, p.vz) > 5) {
                p.slide = stance.slideTime;
                p.slideCd = stance.slideTime+stance.slideCool;
                p.slideYaw = p.yaw+Math.atan2(keys.right, keys.forward);
                const v = 9.6*kit.slide;
                p.vx = Math.sin(p.slideYaw)*v; p.vz = -Math.cos(p.slideYaw)*v;
                emit(s, 'slide', {id:p.id, x:p.x, z:p.z});
            }
            p.crouch = !!crouch;
            if (!p.crouch) p.slide = 0;
            if (live && keys.jump) {
                keys.jump = false;
                if (p.ground !== false && !p.vy) {
                    if (p.crouch && !p.slide) p.crouch = false;
                    const up = vaultHeight(p);
                    p.vy = up ? Math.sqrt(2*stance.gravity*(up+.32)) : stance.jump;
                    p.slide = 0;
                    p.ground = false;
                    emit(s, up ? 'vault' : 'jump', {id:p.id, x:p.x, z:p.z});
                }
            }
            let wx = 0, wz = 0, accel = p.ground === false ? 9 : 52;
            if (p.slide) {
                p.slide = Math.max(0, p.slide-dt);
                const v = Math.hypot(p.vx, p.vz), keep = Math.max(0, v-7.5*dt);
                wx = v ? p.vx/v*keep : 0; wz = v ? p.vz/v*keep : 0;
                accel = 200;
                if (!p.slide) p.crouch = true;
            } else if (live) {
                const {forward, right} = keys, sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
                const heavy = p.weapon && p.heavy === 'storm' ? .86 : 1;
                const speed = (p.crouch ? 2.7 : sprint ? 7.6 : keys.ads ? 3.6 : 5.2)*kit.speed*heavy;
                const len = Math.max(1, Math.hypot(right, forward));
                wx = (sin*forward+cos*right)/len*speed;
                wz = (-cos*forward+sin*right)/len*speed;
                if (!forward && !right && p.ground !== false) accel = 40;
            }
            body(s, p, dt, wx, wz, accel);
            if (live) {
                if (keys.fire && sheltered(s, p)) keys.fire = false;
                if (p.swap) { if (p.weapon) p.spin = 0; }
                else if (p.weapon) fireHeavy(s, p, keys, dt);
                else if (keys.fire && !p.cool && (kit.auto || !p.held)) fire(s, p);
                p.held = !!keys.fire;
            } else { p.held = false; p.spin = Math.max(0, p.spin-dt/.6); }
        }

        function respawn(s, p) {
            // Redeploy at the held station hut nearest to where the player fell, else the bunker.
            let at = M.spawns.player, best = Infinity;
            s.zones.forEach((z, i) => {
                if (z.owner !== p.team || z.contested) return;
                const d = Math.hypot(z.x-p.x, z.z-p.z);
                if (d < best) { best = d; at = zones[i].spawn; }
            });
            Object.assign(p, {x:at.x, z:at.z, y:0, vx:0, vz:0, vy:0, hp:100, recovery:0, shield:levels[s.difficulty].protect,
                calm:9, reload:0, spawnT:0, ground:true, weapon:0, swap:0, spin:0});
            settle(p);
            emit(s, 'respawn', {id:p.id, x:p.x, z:p.z, kind:at === M.spawns.player ? 'bunker' : 'post'});
        }

        // Ray against a robot body: a vertical capsule with a head on top.
        function bodyHit(b, ox, oy, oz, dx, dy, dz, range) {
            const fx = ox-b.x, fz = oz-b.z, r = b.chassis === 'sentinel' ? .5 : .42;
            const a = dx*dx+dz*dz, bb = 2*(fx*dx+fz*dz), c = fx*fx+fz*fz-r*r;
            if (a < 1e-9) return null;
            const disc = bb*bb-4*a*c;
            if (disc < 0) return null;
            const root = Math.sqrt(disc);
            for (const t of [(-bb-root)/(2*a), (-bb+root)/(2*a)]) {
                if (t < 0 || t > range) continue;
                const y = oy+dy*t-b.y, top = b.crouch ? 1.4 : stance.top+(b.chassis === 'sentinel' ? .1 : 0);
                if (y >= 0 && y <= top) return {t, head:y > top-.4};
            }
            return null;
        }

        function fire(s, p) {
            const kit = kits[p.kit];
            if (!exposed(s, p)) return;
            if (!kit.melee && (p.reload || !p.mag)) { reload(p); return; }
            p.shots++;
            shootRay(s, p, kit, '');
            p.cool = kit.rate;
            if (!kit.melee && !--p.mag) reload(p);
        }

        // The Storm rotary gun spins up while the trigger is held, then empties its
        // drum fast; the rail launcher sends one heavy round. Neither touches the
        // rifle magazine, so studied rounds are never spent here.
        function fireHeavy(s, p, keys, dt) {
            const want = !!keys.fire && exposed(s, p);
            if (p.heavy === 'storm') {
                p.spin = clamp(p.spin+(want ? dt/gear.storm.spin : -dt/.6), 0, 1);
                if (!want || p.spin < 1 || p.cool) return;
                p.heavyShots++;
                shootRay(s, p, gear.storm, 'storm');
                p.cool = gear.storm.rate;
                spendHeavy(s, p);
            } else if (p.heavy === 'launcher') {
                if (!want || p.held || p.cool) return;
                const g = launch(p, keys.aimYaw, keys.aimPitch, 'rocket');
                s.nades.push(Object.assign(g, {id:++s.uid, kind:'rocket', owner:p.id, team:p.team, fuse:gear.nades.rocket.fuse, age:0, bounces:0}));
                p.heavyShots++;
                p.shotAt = s.time;
                p.cool = 1;
                emit(s, 'rocket', {id:p.id, x:p.x, z:p.z});
                spendHeavy(s, p);
            }
        }

        function shootRay(s, p, kit, via) {
            const {ads, touch} = p.input;
            let yaw = p.input.aimYaw, pitch = p.input.aimPitch;
            const height = eye(p);
            p.shotAt = s.time;
            // Deterministic scatter so client and host agree without shared randomness.
            const moving = Math.min(1, Math.hypot(p.vx, p.vz)/6);
            const stable = p.slide ? 1.5 : p.ground === false ? 1.8 : p.crouch ? .6 : 1;
            const spread = ads ? kit.sight*(1+moving) : kit.hip*stable*(1+.6*moving)*(touch ? .8 : 1);
            const n = p.shots+p.heavyShots*7;
            yaw += spread*Math.sin(n*12.9898)*Math.cos(n*4.1414);
            pitch += spread*.7*Math.sin(n*78.233+1.3);
            const range = kit.reach || 95;
            let dx = Math.sin(yaw)*Math.cos(pitch), dy = Math.sin(pitch), dz = -Math.cos(yaw)*Math.cos(pitch);
            // Light aim help: a round that only just misses a visible robot is guided
            // onto its chest. Wider for touch, tight through the sights.
            let target = null, best = range, head = false;
            for (const b of s.bots) {
                if (b.team === p.team || b.down) continue;
                const h = bodyHit(b, p.x, height, p.z, dx, dy, dz, best);
                if (h) { best = h.t; target = b; head = h.head; }
            }
            if (!target) {
                const slack = (ads ? .008 : touch ? .045 : .016)*levels[s.difficulty].assist;
                let snap = null, err = Infinity;
                for (const b of s.bots) {
                    if (b.team === p.team || b.down) continue;
                    const d = flat(p, b);
                    if (d > 60) continue;
                    const cy = b.y+1.2, bear = Math.atan2(b.x-p.x, p.z-b.z), up = Math.atan2(cy-height, d);
                    const e = Math.hypot(wrap(bear-yaw), up-pitch);
                    if (e < slack+Math.atan2(.4, d) && e < err && M.clear(p.x, height, p.z, b.x, cy, b.z)) { err = e; snap = b; }
                }
                if (snap) {
                    const d = flat(p, snap);
                    yaw = Math.atan2(snap.x-p.x, p.z-snap.z);
                    pitch = Math.atan2(snap.y+1.2-height, d);
                    dx = Math.sin(yaw)*Math.cos(pitch); dy = Math.sin(pitch); dz = -Math.cos(yaw)*Math.cos(pitch);
                    const h = bodyHit(snap, p.x, height, p.z, dx, dy, dz, range);
                    if (h) { target = snap; best = h.t; head = false; }
                }
            }
            const wall = M.ray(p.x, height, p.z, p.x+dx*range, height+dy*range, p.z+dz*range);
            const wallT = wall.t*range;
            let end = wallT;
            if (target && best < wallT) {
                end = best;
                const k = best > kit.near ? kit.far : 1;
                if (!via) p.hits++;
                if (head && !via) p.heads++;
                damage(s, p, target, Math.round(kit.damage*k*(head ? 1.75 : 1)), head, via);
            } else if (wall.t < 1 && (!via || p.heavyShots % 2)) {
                emit(s, 'impact', {id:p.id, x:p.x+dx*wallT, y:height+dy*wallT, z:p.z+dz*wallT,
                    kind:(wall.b && (wall.b.mat || wall.b.kind)) || '', nx:wall.nx, ny:wall.ny, nz:wall.nz});
            }
            if (s.shots.length < 120) s.shots.push({id:++s.uid, trace:true, owner:p.id, team:p.team, kit:via ? 3 : p.kit,
                x:p.x, y:height-.12, z:p.z, ex:p.x+dx*end, ey:height+dy*end, ez:p.z+dz*end, life:.07});
        }

        function hurt(s, p, n, from) {
            if (!exposed(s, p) || p.shield > 0 || s.phase !== 'live') return;
            n = Math.round(n*s.ease*levels[s.difficulty].damage);
            const soak = Math.min(p.armor, Math.round(n*.6));
            p.armor -= soak;
            p.hp = Math.max(0, p.hp-(n-soak));
            p.calm = 0;
            emit(s, 'hurt', {id:p.id, x:from.x, y:from.y || 1.5, z:from.z, kind:n >= 14 ? 'heavy' : '', by:from.name || ''});
            if (!p.hp) {
                p.recovery = levels[s.difficulty].respawn;
                p.deaths++;
                p.streak = 0;
                p.input = null;
                p.reload = 0;
                // Combat conditions count since the last redeploy; a special weapon is
                // lost with the pilot. Stored charges and throwables stay.
                p.lifeElims = p.lifeCaps = 0;
                if (s.mode === 'datarun') dropCores(s, p, 1+p.cores);
                if (p.heavy) emit(s, 'drop', {id:p.id, x:p.x, z:p.z, kind:p.heavy});
                p.heavy = ''; p.heavyAmmo = 0; p.weapon = 0; p.spin = 0; p.swap = 0;
                settle(p);
                emit(s, 'down', {id:p.id, x:p.x, z:p.z, kind:'player', by:from.name || '', team:p.team});
                if (from.ai) from.elims++;
            }
        }

        // ---------------- robots ----------------
        function damage(s, src, b, n, head, via) {
            if (b.down || s.phase !== 'live') return;
            if (b.spawnT < 1.2) n = Math.round(n*.3); // brief spawn shielding
            b.hp = Math.max(0, b.hp-n);
            const ai = brain(b);
            ai.hurtBy[src.id] = s.time;
            ai.alarm = 3;
            ai.calm = 0;
            if (src.x !== undefined) ai.known[src.id] = {x:src.x, y:src.y || 0, z:src.z, t:s.time};
            emit(s, 'hit', {id:src.id, target:b.id, x:b.x, y:b.y+(head ? 1.65 : 1.15), z:b.z, kind:head ? 'head' : 'body', team:src.team});
            if (!b.hp) neutralise(s, b, src, head, via);
        }

        function neutralise(s, b, src, head, via) {
            b.down = true;
            b.downT = 0;
            b.stun = 0;
            b.windup = 0;
            b.vx = b.vz = 0;
            const ai = brain(b);
            ai.windup = 0;
            if (s.mode === 'datarun') dropCores(s, b, 1+(b.cores || 0));
            emit(s, 'elim', {id:src.id, target:b.id, x:b.x, y:b.y+1, z:b.z, kind:b.chassis, head:!!head,
                team:b.team, name:b.name, by:src.name || '', via:via || ''});
            if (src.chassis) { src.elims++; return; }
            const p = s.players[src.id];
            if (!p) return;
            p.elims++;
            p.lifeElims++;
            if (via === 'grenade') p.gearStats.blastElims++;
            else if (via === 'storm' || via === 'rocket') p.gearStats.heavyElims++;
            else if (via === 'sentry') p.gearStats.sentryElims++;
            p.streak++;
            p.best = Math.max(p.best, p.streak);
            p.xp += 100+(head ? 50 : 0);
            // Defending: the robot fell on or next to one of our stations.
            if (s.zones.some(z => z.owner === p.team && Math.hypot(z.x-b.x, z.z-b.z) < z.r+3)) {
                p.defends++;
                p.xp += 50;
                emit(s, 'defend', {id:p.id, x:b.x, z:b.z});
            }
            for (const [id, at] of Object.entries(ai.hurtBy)) {
                const mate = s.players[id];
                if (mate && id !== p.id && s.time-at < 6) {
                    mate.assists++;
                    mate.xp += 50;
                    emit(s, 'assist', {id, x:b.x, z:b.z, name:b.name});
                }
            }
            ai.hurtBy = {};
            if (p.streak === 3) { p.scan = 12; emit(s, 'streak', {id:p.id, kind:'scan', x:p.x, z:p.z}); }
            if (p.streak === 5) { p.charge = 1; emit(s, 'streak', {id:p.id, kind:'emp', x:p.x, z:p.z}); }
        }

        function respawnBot(s, b) {
            const mates = s.bots.filter(o => o.team === b.team);
            const at = spawnPoint(s, b.team, mates.indexOf(b)+Math.floor(rand(s)*3));
            Object.assign(b, {x:at.x, z:at.z, y:0, vx:0, vz:0, vy:0, hp:b.maxHp, down:false, downT:0, spawnT:0,
                crouch:false, alert:0, stun:0, blind:0, marked:0, windup:0});
            const ai = brain(b);
            Object.assign(ai, {path:null, goal:null, mode:'objective', target:null, aware:{}, react:0, burst:0,
                cool:.8, t:0, alarm:0, known:{}});
            emit(s, 'spawn', {id:b.id, x:b.x, z:b.z, team:b.team});
        }

        // Everything a robot may fight: exposed players and robots of the other side.
        function foes(s, b) {
            const out = [];
            for (const p of team(s)) if (p.team !== b.team && exposed(s, p)) out.push(p);
            for (const o of s.bots) if (o.team !== b.team && !o.down && !(o.team === 'red' && M.inHangar(o))) out.push(o);
            for (const g of s.gadgets) if (g.kind === 'sentry' && g.team !== b.team && g.hp > 0) out.push(g);
            return out;
        }
        const chestOf = u => u.y+(u.chassis ? 1.25 : low(u) ? stance.crouchChest : stance.chest);
        const eyeOf = b => b.y+(b.crouch ? 1.15 : 1.65);

        function perceive(s, b, ai, C) {
            const list = foes(s, b), vision = Math.max(42, C.range*1.15), span = .4;
            let best = null, score = Infinity;
            for (const e of list) {
                const d = flat(b, e);
                const seenBefore = ai.aware[e.id] || 0;
                if (d > vision) { if (seenBefore) ai.aware[e.id] = Math.max(0, seenBefore-span*.6); continue; }
                const bear = Math.atan2(e.x-b.x, b.z-e.z);
                const inView = Math.abs(wrap(bear-b.yaw)) < 1.35 || ai.alarm > 0 || d < 4;
                const los = inView && M.clear(b.x, eyeOf(b), b.z, e.x, chestOf(e), e.z);
                if (!los) { ai.aware[e.id] = Math.max(0, seenBefore-span*.35); continue; }
                const loud = e.shotAt !== undefined && s.time-e.shotAt < 1 ? 2 : e.fired !== undefined && s.time-e.fired < 1 ? 1.5 : 1;
                const rate = (1.7-d/vision)*loud*(low(e) ? .7 : 1)*(e.chassis ? 1.2 : 1);
                const aware = Math.min(1.6, seenBefore+span*rate*1.6);
                ai.aware[e.id] = aware;
                if (aware < 1) continue;
                ai.known[e.id] = {x:e.x, y:e.y, z:e.z, t:s.time};
                const pick = d*(e.id === ai.target ? .7 : 1)*(e.chassis ? 1.15 : 1);
                if (pick < score) { score = pick; best = e; }
            }
            const before = ai.target;
            ai.target = best ? best.id : null;
            ai.targetObj = best;
            if (best && best.id !== before) {
                const reaction = b.team === 'red' ? levels[s.difficulty].reaction : 1;
                ai.react = reaction*C.react*personas[b.persona].react*(.8+rand(s)*.4)*(best.chassis ? .8 : s.ease)+(C.charge || 0);
                if (!best.chassis && s.time-ai.alertAt > 4) {
                    ai.alertAt = s.time;
                    emit(s, 'alert', {id:b.id, x:b.x, y:b.y+1.7, z:b.z, kind:b.chassis, team:b.team, target:best.id});
                }
            }
        }

        function zoneScore(s, b, ai, i) {
            const z = s.zones[i], P = personas[b.persona], side = b.team, foe = enemyOf(side);
            let v = 0;
            if (z.owner !== side) v += 10;
            if (z.owner === foe) v += 3;
            if (z.owner === side && (z.contested || z[foe] > 0 || Math.abs(z.progress) < .95)) v += 15;
            if (z.owner === side && P.hold) v += 5;
            v -= Math.hypot(z.x-b.x, z.z-b.z)/7;
            const crowd = s.bots.filter(o => o !== b && o.team === side && !o.down && o.ai && o.ai.zone === i).length;
            if (s.mode === 'hardpoint') {
                // Only the live station counts. After the warning, a few move ahead.
                if (i === s.active) return 40+v+ai.bias[i]-crowd*1.5;
                if (i === s.next && s.warned) return 18+v+ai.bias[i]-crowd*4;
                return -80;
            }
            v -= crowd*5;
            return v+ai.bias[i];
        }

        // Choose what to do next: fight, chase, retreat, escort or play the objective.
        function decide(s, b, ai, C) {
            const P = personas[b.persona], side = b.team;
            // Nova keeps close even while tracking an opponent. Other allies play the objectives.
            if (P.escort && side === 'blue' && s.difficulty === 'beginner') {
                const mates = team(s).filter(p => exposed(s, p));
                const mate = mates.find(p => p.id === ai.buddy) || mates[0];
                ai.buddy = mate && mate.id;
                if (mate) {
                    ai.mode = 'escort';
                    const a = mate.yaw+Math.PI*.8;
                    setGoal(s, b, ai, mate.x+Math.sin(a)*3.5, mate.y, mate.z-Math.cos(a)*3.5);
                    return;
                }
            }
            const hurt = b.hp/b.maxHp;
            if (ai.mode === 'retreat' && hurt < .8 && ai.targetObj && flat(ai.targetObj, b) > 10) return;
            if (hurt < .35 && rand(s) < P.retreat && ai.mode !== 'retreat') {
                ai.mode = 'retreat';
                const safe = s.zones.map((z, i) => ({z, i})).filter(o => o.z.owner === side && !o.z.contested)
                    .sort((a, c) => flat(a.z, b)-flat(c.z, b))[0];
                const home = side === 'red' ? {x:0, z:-64} : {x:0, z:8};
                const at = safe ? {x:safe.z.x+(rand(s)-.5)*4, z:safe.z.z+(rand(s)-.5)*4} : home;
                setGoal(s, b, ai, at.x, safe ? safe.z.y : 0, at.z);
                return;
            }
            if (ai.mode === 'retreat' && hurt < .8) return;
            if (ai.targetObj) {
                ai.mode = 'fight';
                const t = ai.targetObj, d = flat(t, b);
                if (P.flank && d > P.keep[0] && rand(s) < .6) {
                    // Swing wide: approach from the side instead of head-on.
                    const bear = Math.atan2(t.x-b.x, b.z-t.z)+(ai.strafe > 0 ? 1 : -1)*Math.PI/2;
                    setGoal(s, b, ai, t.x+Math.sin(bear)*8, t.y, t.z-Math.cos(bear)*8);
                } else if (d > P.keep[1]) setGoal(s, b, ai, t.x, t.y, t.z);
                else ai.goal = null;
                return;
            }
            // Chase the last known position for a while, if it is in our nature.
            let recent = null;
            for (const k of Object.keys(ai.known)) {
                const m = ai.known[k];
                if (s.time-m.t < 7 && (!recent || m.t > recent.t)) recent = m;
            }
            if (recent && rand(s) < P.chase && flat(recent, b) > 3 && !nearBase(s, b, recent)) {
                ai.mode = 'hunt';
                setGoal(s, b, ai, recent.x, recent.y, recent.z);
                return;
            }
            // Allies sometimes stick with a human teammate.
            if (P.escort) {
                const mate = team(s).find(p => p.team === side && exposed(s, p));
                if (mate && flat(mate, b) < 45 && rand(s) < .55) {
                    ai.mode = 'escort';
                    const a = mate.yaw+Math.PI*.8;
                    setGoal(s, b, ai, mate.x+Math.sin(a)*3.5, mate.y, mate.z-Math.cos(a)*3.5);
                    return;
                }
            }
            if (s.mode === 'datarun') {
                const g = coreGoal(s, b, ai);
                if (g) {
                    ai.mode = g.mode;
                    if (!ai.goal || Math.hypot(ai.goal.x-g.x, ai.goal.y-(g.y || 0), ai.goal.z-g.z) > 1.5 || !ai.path) setGoal(s, b, ai, g.x, g.y || 0, g.z);
                    return;
                }
            }
            let pick = 0, value = -Infinity;
            for (let i = 0; i < s.zones.length; i++) {
                const v = zoneScore(s, b, ai, i);
                if (v > value) { value = v; pick = i; }
            }
            const z = s.zones[pick];
            ai.zone = pick;
            if (P.high && z.owner !== '' && rand(s) < .7) {
                const perch = perchFor(pick, b, s);
                if (perch) { ai.mode = 'perch'; setGoal(s, b, ai, perch.x, perch.y, perch.z); return; }
            }
            ai.mode = 'objective';
            if (!ai.goal || ai.goalZone !== pick || Math.abs(ai.goal.y-z.y) > .1 || (Math.abs(b.y-z.y) < 1.2 && flat(ai.goal, b) < 1.2)) {
                // Wander inside the station circle so robots do not stack on one spot.
                const a = rand(s)*Math.PI*2, r = rand(s)*(z.r-1.2);
                setGoal(s, b, ai, z.x+Math.cos(a)*r, z.y, z.z+Math.sin(a)*r);
                ai.goalZone = pick;
            }
        }

        // Data run: carriers walk their cores to the nearest bank; others go for a
        // core nearby that no teammate is already after.
        function coreGoal(s, b, ai) {
            if (b.cores >= 2 || (b.cores && !s.cores.length)) {
                let best = null, bd = Infinity;
                for (const k of bankSpots(s, b.team)) {
                    if (k.bunker) continue;   // robots never enter the bunker: its door bank is k.door
                    const d = Math.hypot(k.x-b.x, k.z-b.z);
                    if (d < bd) { bd = d; best = k; }
                }
                if (best) return {x:best.x, y:best.y, z:best.z, mode:'bank'};
            }
            let best = null, bd = 30;
            for (const c of s.cores) {
                const d = Math.hypot(c.x-b.x, c.z-b.z);
                if (d >= bd || (b.team === 'red' && nearBase(s, b, c))) continue;
                if (s.bots.some(o => o !== b && o.team === b.team && !o.down && o.ai && o.ai.core === c.id)) continue;
                bd = d; best = c;
            }
            ai.core = best ? best.id : 0;
            return best ? {x:best.x, y:best.y, z:best.z, mode:'collect'} : null;
        }

        // Rivals do not linger at the blue bunker door unless they can see a target.
        function nearBase(s, b, at) {
            return b.team === 'red' ? Math.hypot(at.x-bunker.x, at.z-bunker.z) < 13 : M.inHangar(at) || Math.hypot(at.x, at.z+70) < 8;
        }

        // High vantage points near each station, found once from the navigation grid.
        let perches = null;
        function perchFor(i, b, s) {
            if (!perches) {
                const g = M.graph();
                perches = zones.map(z => g.nodes.filter(n => g.reach[n.i] && n.y > 2 && Math.hypot(n.x-z.x, n.z-z.z) < 30 &&
                    M.clear(n.x, n.y+1.6, n.z, z.x, z.y+1, z.z)).map(n => ({x:n.x, y:n.y, z:n.z})));
            }
            const list = perches[i];
            if (!list.length) return null;
            return list[Math.floor(rand(s)*list.length)];
        }

        function allowFor(s, b) {
            return n => {
                if (n.bunker) return false;
                if (n.hut >= 0 && (b.team === 'blue' || s.zones[n.hut].owner === 'blue')) return false;
                if (n.hangar && b.team !== 'red') return false;
                return true;
            };
        }

        function setGoal(s, b, ai, x, y, z) {
            // Rivals fight anywhere in the open, but never plan a route onto the
            // bunker doorstep: no camping the only way out of the start shelter.
            if (b.team === 'red') {
                const dx = x-bunker.x, dz = z-bunker.z, d = Math.hypot(dx, dz);
                if (d < 14) { x = bunker.x+dx/Math.max(d, .01)*14; z = bunker.z+(d > .01 ? dz/d : -1)*14; y = 0; }
            }
            if (ai.goal && Math.hypot(ai.goal.x-x, ai.goal.y-y, ai.goal.z-z) < 1.5 && ai.path && s.time-ai.repath < 2) return;
            ai.goal = {x, y, z};
            plan(s, b, ai);
        }

        function plan(s, b, ai) {
            if (!ai.goal) { ai.path = null; return; }
            const P = personas[b.persona];
            // Personal route costs: flankers avoid the centre line, rushers take it.
            const extra = n => P.flank ? Math.max(0, 6-Math.abs(n.x))*.35 : 0;
            ai.path = M.path(b.x, b.y, b.z, ai.goal.x, ai.goal.y || 0, ai.goal.z, b.team, allowFor(s, b), extra);
            ai.pi = 0;
            ai.repath = s.time;
        }

        function stepBot(s, b, dt) {
            const C = chassis[b.chassis], P = personas[b.persona], ai = brain(b);
            if (b.down) {
                b.downT += dt;
                // Defense waves do not redeploy: a wave is over when every robot is down.
                if (b.downT >= match.botRespawn && !(s.mode === 'defense' && b.team === 'red')) respawnBot(s, b);
                return;
            }
            b.spawnT += dt;
            b.stun = Math.max(0, b.stun-dt);
            b.blind = Math.max(0, (b.blind || 0)-dt);
            b.marked = Math.max(0, (b.marked || 0)-dt);
            ai.alarm = Math.max(0, ai.alarm-dt);
            ai.calm = (ai.calm || 0)+dt;
            if (ai.calm > 3.5 && b.hp < b.maxHp) b.hp = Math.min(b.maxHp, b.hp+12*dt);
            if (b.stun) { body(s, b, dt, 0, 0, 30); b.alert = 0; b.windup = ai.windup = 0; return; }
            ai.see -= dt;
            ai.t -= dt;
            if (ai.see <= 0) {
                ai.see = .18+rand(s)*.08;
                // Flashed sensors see nothing until they recover.
                if (b.blind) { ai.target = null; ai.targetObj = null; } else perceive(s, b, ai, C);
            }
            if (ai.t <= 0) { ai.t = .45+rand(s)*.35; decide(s, b, ai, C); }
            const t = ai.targetObj && !ai.targetObj.down && (ai.targetObj.chassis || exposed(s, ai.targetObj)) ? ai.targetObj : null;
            if (!t) { ai.targetObj = null; ai.target = null; }
            b.mode = ai.mode;
            b.alert += ((t ? 1 : 0)-b.alert)*Math.min(1, dt*4);
            // ----- movement -----
            let wx = 0, wz = 0, speed = C.speed;
            let face = null;
            if (t) {
                const d = flat(t, b), bear = Math.atan2(t.x-b.x, b.z-t.z);
                face = bear;
                ai.flip -= dt;
                if (ai.flip <= 0) { ai.flip = .7+rand(s)*1.2; ai.strafe = rand(s) < .5 ? -1 : 1; }
                const sx = Math.cos(bear)*ai.strafe, sz = Math.sin(bear)*ai.strafe;
                if (ai.mode === 'escort' && ai.buddy) {
                    if (ai.path) { const v = follow(s, b, ai); wx = v.x; wz = v.z; }
                } else if (ai.goal && ai.path && (d > P.keep[1] || ai.mode === 'retreat')) {
                    const v = follow(s, b, ai);
                    wx = v.x; wz = v.z;
                    if (ai.mode === 'retreat') face = null;
                } else if (d < P.keep[0]) {
                    wx = -Math.sin(bear)*.8+sx*.6; wz = Math.cos(bear)*.8+sz*.6;
                } else {
                    const k = P.hold ? .35 : .85;
                    wx = sx*k; wz = sz*k;
                }
                speed *= ai.mode === 'retreat' || ai.buddy ? 1 : .7;
                ai.crouchT -= dt;
                if (ai.crouchT <= 0) { ai.crouchT = 1.5+rand(s)*2; b.crouch = rand(s) < P.crouch; }
                if (P.jump && b.ground !== false && rand(s) < P.jump*dt) { b.vy = stance.jump; b.ground = false; }
            } else {
                b.crouch = false;
                if (ai.path) {
                    const v = follow(s, b, ai);
                    wx = v.x; wz = v.z;
                }
                if (ai.mode === 'perch' && (!ai.path || ai.pi >= ai.path.length)) { b.crouch = true; wx = wz = 0; }
            }
            // Keep a little room between robots.
            for (const o of s.bots) {
                if (o === b || o.down) continue;
                const dx = b.x-o.x, dz = b.z-o.z, d = Math.hypot(dx, dz);
                if (d > 0 && d < 1.2) { wx += dx/d*(1.2-d)*1.5; wz += dz/d*(1.2-d)*1.5; }
            }
            // ...and never walk through a player (allies would fill the camera).
            for (const id in s.players) {
                const o = s.players[id];
                if (o.down) continue;
                const dx = b.x-o.x, dz = b.z-o.z, d = Math.hypot(dx, dz);
                if (d > 0 && d < 1.3) { wx += dx/d*(1.3-d)*2.5; wz += dz/d*(1.3-d)*2.5; }
            }
            const len = Math.hypot(wx, wz);
            if (len > 1) { wx /= len; wz /= len; }
            if (b.crouch) speed *= .55;
            body(s, b, dt, wx*speed, wz*speed, 18);
            // Turn toward the target, or along the way.
            if (face === null && Math.hypot(b.vx, b.vz) > .6) face = Math.atan2(b.vx, -b.vz);
            if (face === null) {
                ai.look -= dt;
                if (ai.look <= 0) { ai.look = 1.5+rand(s)*2.5; ai.lookYaw = b.yaw+(rand(s)-.5)*2.2; }
                face = ai.lookYaw === undefined ? b.yaw : ai.lookYaw;
            }
            const turn = wrap(face-b.yaw);
            b.yaw = wrap(b.yaw+clamp(turn, -6*dt, 6*dt));
            // Stuck: not getting anywhere while trying to move.
            ai.lastAt += dt;
            if (ai.lastAt > 1.1) {
                const moved = ai.last ? Math.hypot(ai.last.x-b.x, ai.last.z-b.z) : 9;
                if (moved < .35 && len > .3 && (ai.path || t)) {
                    ai.stuck++;
                    plan(s, b, ai);
                    ai.raw = s.time+2;
                    if (ai.stuck > 1 && b.ground !== false) { b.vy = stance.jump; b.ground = false; ai.strafe *= -1; }
                } else ai.stuck = 0;
                ai.last = {x:b.x, z:b.z};
                ai.lastAt = 0;
            }
            // ----- combat -----
            ai.cool -= dt;
            if (!t) { ai.charge = 0; b.windup = ai.windup = 0; return; }
            const d = flat(t, b);
            b.pitch = Math.atan2(chestOf(t)-eyeOf(b), d);
            if (ai.react > 0) { ai.react -= dt; return; }
            // A rival grenade is always telegraphed: the arm glows for a moment first.
            if (ai.windup > 0) {
                ai.windup -= dt;
                b.windup = Math.max(0, ai.windup);
                if (ai.windup <= 0) robotThrow(s, b, ai, t);
                return;
            }
            if (d > C.range || ai.cool > 0 || M.inHangar(b)) return;
            if (b.team === 'red' && s.players[t.id] && !ai.burst && d > 7 && d < 24 && b.persona !== 'sniper' &&
                s.time >= (ai.nadeAt || 12) && s.time >= s.redNade) {
                const covered = !M.clear(b.x, eyeOf(b), b.z, t.x, chestOf(t), t.z);
                if (covered || rand(s) < .2) {
                    ai.windup = b.windup = .8;
                    s.redNade = s.time+(7+rand(s)*5)/Math.max(.35, s.ease);
                    ai.nadeAt = s.time+15+rand(s)*9;
                    emit(s, 'windup', {id:b.id, x:b.x, y:b.y+1.8, z:b.z, team:b.team, target:t.id});
                    return;
                }
                ai.nadeAt = s.time+2.5+rand(s)*3;
            }
            if (!M.clear(b.x, eyeOf(b), b.z, t.x, chestOf(t), t.z)) return;
            if (!ai.burst) {
                ai.burst = C.burst;
                if (!t.chassis) emit(s, 'aim', {id:b.id, x:b.x, y:b.y+1.6, z:b.z, kind:b.chassis, team:b.team, target:t.id});
            }
            shoot(s, b, t, C);
            ai.burst--;
            ai.cool = ai.burst ? C.gap : C.rest[0]+rand(s)*(C.rest[1]-C.rest[0]);
        }

        // Lob toward where the target stands now, with a little honest error. The
        // fuse leaves time to see the warning ring and move away.
        function robotThrow(s, b, ai, t) {
            b.windup = ai.windup = 0;
            ai.cool = 1.2;
            if (!exposed(s, t)) return;
            const N = gear.nades.robot, err = 1.4/Math.max(.5, s.ease);
            const tx = t.x+(rand(s)-.5)*err, tz = t.z+(rand(s)-.5)*err;
            const d = Math.hypot(tx-b.x, tz-b.z), T = clamp(d/11, .7, 1.5);
            const h = b.y+1.7, sx = b.x+(tx-b.x)/Math.max(d, .1)*.5, sz = b.z+(tz-b.z)/Math.max(d, .1)*.5;
            const clearStart = M.ray(b.x, h, b.z, sx, h, sz).t >= 1;
            const x = clearStart ? sx : b.x, z = clearStart ? sz : b.z;
            const dy = (t.y || 0)+.2-h;
            s.nades.push({id:++s.uid, kind:'robot', owner:b.id, team:b.team, x, y:h, z,
                vx:(tx-x)/T, vy:(dy+.5*GRAVITY*T*T)/T, vz:(tz-z)/T, fuse:T+N.fuse*.4, age:0, bounces:0});
            emit(s, 'rthrow', {id:b.id, x:b.x, y:h, z:b.z, team:b.team, target:t.id});
        }

        function follow(s, b, ai) {
            const path = ai.path;
            if (!path || ai.pi >= path.length) return {x:0, z:0};
            // String pulling: skip ahead to the furthest waypoint in a clear straight walk.
            if (s.time-(ai.pull || 0) > .35 && s.time > (ai.raw || 0)) {
                ai.pull = s.time;
                for (let k = Math.min(path.length-1, ai.pi+5); k > ai.pi; k--) {
                    if (Math.abs(path[k].y-b.y) < .3 && M.direct(b, path[k], b.team)) { ai.pi = k; break; }
                }
            }
            let w = path[ai.pi];
            while (w && Math.hypot(w.x-b.x, w.z-b.z) < .6 && Math.abs(w.y-b.y) < 1.2) {
                ai.pi++;
                w = path[ai.pi];
            }
            if (!w) { ai.path = null; return {x:0, z:0}; }
            const dx = w.x-b.x, dz = w.z-b.z, d = Math.hypot(dx, dz);
            if (w.y-b.y > M.STEP && d < 1.7 && b.ground !== false) {
                b.vy = Math.sqrt(2*stance.gravity*(w.y-b.y+.35));
                b.ground = false;
            }
            return {x:dx/Math.max(d, 1e-6), z:dz/Math.max(d, 1e-6)};
        }

        function shoot(s, b, t, C) {
            if (s.shots.length >= 120) return;
            const ox = b.x, oy = eyeOf(b)-.15, oz = b.z;
            const d = Math.max(1, Math.hypot(t.x-ox, t.z-oz));
            const moving = Math.min(1, Math.hypot(t.vx || 0, t.vz || 0)/5);
            const spread = C.spread*(1+d/30)*(1+moving*.4)*(t.chassis ? 1.3 : s.ease)*(b.crouch ? .8 : 1);
            const yaw = Math.atan2(t.x-ox, oz-t.z)+(rand(s)-.5)*2*spread;
            const pitch = Math.atan2(chestOf(t)-oy, d)+(rand(s)-.5)*1.4*spread;
            const v = C.bolt_v;
            s.shots.push({id:++s.uid, owner:b.id, team:b.team, chassis:b.chassis, x:ox, y:oy, z:oz,
                vx:Math.sin(yaw)*Math.cos(pitch)*v, vy:Math.sin(pitch)*v, vz:-Math.cos(yaw)*Math.cos(pitch)*v,
                n:C.bolt, life:2.4, hostile:b.team === 'red'});
            b.fired = s.time;
        }

        function advance(s, q, dt) {
            q.life -= dt;
            if (q.trace) return q.life > 0;
            const px = q.x, py = q.y, pz = q.z;
            q.x += q.vx*dt; q.z += q.vz*dt; q.y += q.vy*dt;
            if (q.life <= 0 || q.y < -1 || q.y > 40) return false;
            const owner = s.bots.find(b => b.id === q.owner);
            // Units first along this short step: closest approach of the whole segment,
            // so a fast bolt never tunnels through a body between two substeps.
            const sx = q.x-px, sz = q.z-pz, ss = sx*sx+sz*sz;
            const near = (ux, uz) => {
                const t = ss > 1e-9 ? Math.max(0, Math.min(1, ((ux-px)*sx+(uz-pz)*sz)/ss)) : 1;
                near.t = t;
                return Math.hypot(px+sx*t-ux, pz+sz*t-uz);
            };
            for (const g of s.gadgets) {
                if (g.team === q.team || g.hp <= 0 || g.kind === 'drone') continue;
                let stop = false;
                if (g.kind === 'shield') stop = crossShield(g, px, py, pz, q.x, q.y, q.z) >= 0;
                else {
                    const d = near(g.x, g.z), y = py+(q.y-py)*near.t;
                    stop = d < .55 && y > g.y && y < g.y+1.35;
                }
                if (!stop) continue;
                g.hp -= q.n;
                const p = s.players[g.owner];
                if (g.kind === 'shield' && p) p.gearStats.blocked++;
                if (s.time-(g.blockAt || -9) > .15) {
                    g.blockAt = s.time;
                    emit(s, 'block', {id:g.owner, x:q.x, y:q.y, z:q.z, kind:g.kind, team:g.team});
                }
                return false;
            }
            for (const p of team(s)) {
                if (p.team === q.team || !exposed(s, p)) continue;
                const foot = p.y-.1, top = (low(p) ? stance.low : stance.top)+p.y;
                const d = near(p.x, p.z), y = py+(q.y-py)*near.t;
                if (d < .55 && y < top && y > foot) {
                    hurt(s, p, q.n, owner || {x:px, y:py, z:pz});
                    return false;
                }
            }
            for (const o of s.bots) {
                if (o.team === q.team || o.down) continue;
                const top = o.y+(o.crouch ? 1.4 : 1.9);
                const d = near(o.x, o.z), y = py+(q.y-py)*near.t;
                if (d < .5 && y < top && y > o.y) {
                    if (owner) damage(s, owner, o, Math.round(q.n*.85), false);
                    return false;
                }
            }
            const hit = M.ray(px, py, pz, q.x, q.y, q.z);
            if (hit.t < 1 || q.y < M.floor(q.x, q.z, q.y)-.05) {
                const k = hit.t < 1 ? hit.t : 1;
                emit(s, 'spark', {id:q.owner, x:px+(q.x-px)*k, y:py+(q.y-py)*k, z:pz+(q.z-pz)*k, team:q.team,
                    nx:hit.nx, ny:hit.t < 1 ? hit.ny : 1, nz:hit.nz});
                return false;
            }
            return true;
        }

        // ---------------- projectiles: grenades, flashes, rockets ----------------
        // Segment against a deployed holo-shield: a vertical panel facing its yaw.
        function crossShield(g, ax, ay, az, bx, by, bz) {
            const nx = Math.sin(g.yaw), nz = -Math.cos(g.yaw), G = gear.gadgets.shield;
            const d0 = (ax-g.x)*nx+(az-g.z)*nz, d1 = (bx-g.x)*nx+(bz-g.z)*nz;
            if ((d0 > 0) === (d1 > 0) || d0 === d1) return -1;
            const t = d0/(d0-d1), x = ax+(bx-ax)*t, y = ay+(by-ay)*t, z = az+(bz-az)*t;
            const side = (x-g.x)*Math.cos(g.yaw)+(z-g.z)*Math.sin(g.yaw);
            return Math.abs(side) <= G.w/2 && y >= g.y-.1 && y <= g.y+G.h ? t : -1;
        }
        function stepNades(s, dt) {
            for (let i = s.nades.length-1; i >= 0; i--) {
                const g = s.nades[i], N = gear.nades[g.kind];
                const px = g.x, py = g.y, pz = g.z;
                g.age += dt;
                g.fuse -= dt;
                const hit = fly(g, dt, g.kind === 'rocket');
                let boom = g.fuse <= 0;
                if (g.team === 'red') {
                    // Rival grenades never enter a blue shelter and glance off holo-shields.
                    if (closedTo(s, g, g.x, g.z)) { g.x = px; g.z = pz; g.vx *= -.35; g.vz *= -.35; }
                    for (const sh of s.gadgets) {
                        if (sh.kind !== 'shield' || sh.team === g.team || sh.hp <= 0) continue;
                        if (crossShield(sh, px, py, pz, g.x, g.y, g.z) >= 0) { g.x = px; g.y = py; g.z = pz; g.vx *= -.35; g.vz *= -.35; }
                    }
                }
                if (g.kind === 'rocket') {
                    if (hit) boom = true;
                    for (const b of s.bots) {
                        if (b.team === g.team || b.down) continue;
                        if (Math.hypot(b.x-g.x, b.z-g.z) < .8 && g.y > b.y && g.y < b.y+2) boom = true;
                    }
                } else if (hit > 2.5 && g.bounces++ < 4) emit(s, 'bounce', {id:g.owner, x:g.x, y:g.y, z:g.z, kind:g.kind, team:g.team});
                if (g.x < M.bounds.x0-6 || g.x > M.bounds.x1+6 || g.z < M.bounds.z0-6 || g.z > M.bounds.z1+6 || g.y < -4) {
                    s.nades.splice(i, 1);
                    continue;
                }
                if (!boom) continue;
                s.nades.splice(i, 1);
                detonate(s, g, N);
                if (s.phase !== 'live') return;
            }
        }
        function detonate(s, g, N) {
            const owner = s.players[g.owner] || s.bots.find(b => b.id === g.owner) || null;
            const cy = g.y+.25;
            emit(s, g.kind === 'flash' ? 'flash' : 'blast', {id:g.owner, x:g.x, y:g.y, z:g.z, kind:g.kind, team:g.team});
            const reach = (u, top) => {
                const d = Math.hypot(u.x-g.x, (u.y || 0)+top*.5-cy, u.z-g.z);
                return d <= N.r && M.clear(g.x, cy, g.z, u.x, (u.y || 0)+top*.6, u.z) ? d : -1;
            };
            if (g.team === 'red') {
                // A rival device: hurts exposed pilots (never inside a shelter, scaled
                // by ease inside hurt), blue robots and blue gadgets.
                const from = {x:g.x, y:g.y, z:g.z, name:owner ? owner.name : ''};
                for (const p of team(s)) {
                    if (p.team === g.team || !exposed(s, p)) continue;
                    const d = reach(p, 1.6);
                    if (d < 0) continue;
                    hurt(s, p, Math.round(8+N.dmg*(1-d/N.r)), from);
                    if (p.recovery && owner && owner.chassis) owner.elims++;
                }
                for (const b of s.bots) {
                    if (b.team === g.team || b.down) continue;
                    const d = reach(b, 1.8);
                    if (d >= 0 && owner) damage(s, owner, b, Math.round(N.dmg*.8*(1-d/N.r)), false, 'robot');
                }
                for (const o of s.gadgets) {
                    if (o.team === g.team || o.kind === 'drone') continue;
                    const d = Math.hypot(o.x-g.x, o.z-g.z);
                    if (d <= N.r) o.hp -= Math.round(N.dmg*(1-d/N.r));
                }
                return;
            }
            const src = owner || {id:g.owner, team:g.team, name:''};
            const p = s.players[g.owner];
            for (const b of s.bots) {
                if (b.team === g.team || b.down) continue;
                const d = reach(b, 1.8);
                if (d < 0) continue;
                const k = 1-d/N.r;
                if (g.kind === 'flash') {
                    // Holographic flash: sensors blind and the chassis stalls. No damage.
                    b.stun = Math.max(b.stun, N.stun*(.45+.55*k));
                    b.blind = Math.max(b.blind || 0, N.blind*(.5+.5*k));
                    const ai = brain(b);
                    ai.aware = {}; ai.target = null; ai.targetObj = null; ai.burst = 0; ai.windup = 0;
                    if (p) p.gearStats.stuns++;
                    emit(s, 'stun', {id:g.owner, target:b.id, x:b.x, y:b.y+1.7, z:b.z, team:b.team});
                    continue;
                }
                b.stun = Math.max(b.stun, N.stun*k);
                damage(s, src, b, Math.max(20, Math.round(N.dmg*Math.pow(k, .7))), false, g.kind);
            }
        }

        // ---------------- deployed gadgets ----------------
        function stepGadgets(s, dt) {
            for (let i = s.gadgets.length-1; i >= 0; i--) {
                const g = s.gadgets[i], owner = s.players[g.owner];
                g.life -= dt;
                if (g.kind === 'drone' && owner && !owner.recovery) {
                    // The scan drone shadows its pilot and reveals rivals to the team.
                    g.x += (owner.x-g.x)*Math.min(1, dt*2.5);
                    g.z += (owner.z-g.z)*Math.min(1, dt*2.5);
                    g.y = (owner.y || 0)+3.2;
                    g.yaw = wrap(g.yaw+dt*.8);
                    for (const p of team(s)) if (p.team === g.team) p.scan = Math.max(p.scan, .5);
                    g.cool -= dt;
                    if (g.cool <= 0) {
                        g.cool = .5;
                        const R = gear.gadgets.drone.range;
                        for (const b of s.bots) {
                            if (b.team === g.team || b.down || flat(b, g) > R) continue;
                            if (M.clear(g.x, g.y, g.z, b.x, b.y+1.2, b.z)) b.marked = 1.2;
                        }
                    }
                }
                if (g.kind === 'sentry') stepSentry(s, g, owner, dt);
                if (g.life <= 0 || g.hp <= 0 || (g.kind === 'drone' && (!owner || owner.recovery))) {
                    g.down = true;
                    s.gadgets.splice(i, 1);
                    emit(s, 'gadgetDown', {id:g.owner, x:g.x, y:g.y, z:g.z, kind:g.kind, team:g.team, target:g.id});
                }
            }
        }
        // Allied auto-turret: tracks the nearest visible rival, fires short traced
        // rounds, credited to the pilot who placed it.
        function stepSentry(s, g, owner, dt) {
            const S = gear.gadgets.sentry;
            g.cool -= dt;
            let best = null, bd = S.range;
            for (const b of s.bots) {
                if (b.team === g.team || b.down) continue;
                const d = flat(b, g);
                if (d < bd && M.clear(g.x, g.y+1.05, g.z, b.x, b.y+1.15, b.z)) { bd = d; best = b; }
            }
            g.target = best ? best.id : '';
            if (!best) return;
            const want = Math.atan2(best.x-g.x, g.z-best.z), turn = wrap(want-g.yaw);
            g.yaw = wrap(g.yaw+clamp(turn, -5*dt, 5*dt));
            if (g.cool > 0 || Math.abs(turn) > .25 || g.ammo <= 0) return;
            g.cool = S.rate;
            g.ammo--;
            g.shotAt = s.time;
            const k = bd > 15 ? .7 : 1;
            const src = {id:owner ? owner.id : g.id, team:g.team, name:owner ? owner.name : '', x:g.x, y:g.y, z:g.z};
            damage(s, src, best, Math.round(S.damage*k), false, 'sentry');
            if (s.shots.length < 120) s.shots.push({id:++s.uid, trace:true, owner:g.id, team:g.team, kit:4,
                x:g.x+Math.sin(g.yaw)*.4, y:g.y+1.05, z:g.z-Math.cos(g.yaw)*.4, ex:best.x, ey:best.y+1.15, ez:best.z, life:.07});
            if (g.ammo <= 0) g.life = Math.min(g.life, .3);
        }

        // ---------------- stations and score ----------------
        function stepZones(s, dt) {
            const units = [];
            for (const p of team(s)) if (active(p)) units.push(p);
            for (const b of s.bots) if (!b.down) units.push(b);
            s.zones.forEach((z, i) => {
                if (s.mode === 'hardpoint' && i !== s.active) {
                    z.owner = ''; z.progress = 0; z.contested = false; z.blue = z.red = 0;
                    return;
                }
                let blue = 0, red = 0;
                const inside = [];
                for (const u of units) {
                    if (!onStation(u, z)) continue;
                    if (u.team === 'red') red++; else blue++;
                    inside.push(u);
                }
                // Planted standards count for presence only, never for personal XP.
                if (z.standard && z.standard.hp>0 && z.standard.until>s.time) blue++;
                const was = z.contested;
                z.blue = blue; z.red = red;
                z.contested = blue > 0 && red > 0;
                if (z.contested && !was) emit(s, 'contest', {x:z.x, y:z.y+1.5, z:z.z, kind:z.id, team:z.owner});
                if (z.contested) return;
                const side = blue ? 'blue' : red ? 'red' : '';
                if (!side) {
                    const rest = z.owner === 'blue' ? 1 : z.owner === 'red' ? -1 : 0;
                    z.progress += clamp(rest-z.progress, -.12*dt, .12*dt);
                    return;
                }
                const sign = side === 'blue' ? 1 : -1, n = side === 'blue' ? blue : red;
                if (z.owner === side) { z.progress += clamp(sign-z.progress, -.5*dt, .5*dt); return; }
                const rate = Math.min(.36, .2*(1+.3*(n-1)))*(s.mode === 'hardpoint' ? 1.7 : 1);
                const before = z.progress;
                z.progress = clamp(z.progress+sign*rate*dt, -1, 1);
                if (z.owner && Math.sign(before) !== Math.sign(z.progress) || (z.owner && z.progress === 0)) {
                    emit(s, 'neutral', {x:z.x, y:z.y+1.5, z:z.z, kind:z.id, team:z.owner});
                    z.owner = '';
                }
                if (Math.abs(z.progress) >= 1) {
                    z.progress = sign;
                    z.owner = side;
                    emit(s, 'capture', {x:z.x, y:z.y+1.5, z:z.z, kind:z.id, team:side});
                    for (const u of inside) {
                        if (u.chassis) { u.caps++; continue; }
                        u.caps++;
                        u.lifeCaps++;
                        u.xp += 150;
                        emit(s, 'captor', {id:u.id, x:z.x, y:z.y+1.5, z:z.z, kind:z.id});
                    }
                }
            });
        }

        function stepScore(s, dt) {
            const R = modes[s.mode];
            s.clock += dt;
            s.tick += dt;
            if (s.mode === 'domination') {
                while (s.tick >= match.tick) {
                    s.tick -= match.tick;
                    for (const z of s.zones) if (z.owner) s.score[z.owner] = Math.min(s.limit, s.score[z.owner]+1);
                }
            } else if (s.mode === 'hardpoint') {
                while (s.tick >= R.tick) {
                    s.tick -= R.tick;
                    const z = s.zones[s.active];
                    // The live station only pays while its holders stand on it.
                    if (!z.owner || z.contested || !z[z.owner]) continue;
                    s.score[z.owner] = Math.min(s.limit, s.score[z.owner]+1);
                    for (const p of team(s)) {
                        if (p.team !== z.owner || !active(p) || !onStation(p, z)) continue;
                        p.pointTime += R.tick;
                        p.xp += 10;
                    }
                }
                if (!s.warned && s.clock >= s.moveAt-R.warn) {
                    s.warned = true;
                    const n = zones[s.next];
                    emit(s, 'hpwarn', {kind:n.id, x:n.x, z:n.z});
                }
                if (s.clock >= s.moveAt) {
                    const old = s.zones[s.active];
                    Object.assign(old, {owner:'', progress:0, contested:false});
                    s.active = s.next;
                    s.next = (s.active+1+Math.floor(rand(s)*(zones.length-1))) % zones.length;
                    s.moveAt += R.move;
                    s.warned = false;
                    const n = zones[s.active];
                    emit(s, 'hpmove', {kind:n.id, x:n.x, z:n.z});
                }
            } else if (s.mode === 'defense') {
                while (s.tick >= R.tick) {
                    s.tick -= R.tick;
                    for (const z of s.zones) if (z.owner === 'red') s.score.red = Math.min(s.limit, s.score.red+R.drain);
                }
                stepWaves(s, R);
            } else s.tick = 0;
            const {blue, red} = s.score;
            const lead = blue > red ? 'blue' : red > blue ? 'red' : s.lead;
            if (lead !== s.lead && Math.max(blue, red) >= s.limit*.04 && s.mode !== 'defense') emit(s, 'lead', {kind:lead});
            s.lead = lead;
            const late = s.mode === 'defense' ? (s.wave >= s.waves && s.waveOn) || red >= s.limit*.7 : Math.max(blue, red) >= s.limit*.85;
            if (!s.final && (late || s.clock >= s.length-30)) {
                s.final = true;
                emit(s, 'final', {kind:lead});
            }
            if (blue >= s.limit || red >= s.limit || s.clock >= s.length) {
                s.phase = 'over';
                // Defense: the base stands unless the Iron Unit broke it.
                s.winner = s.mode === 'defense' ? (red >= s.limit ? 'red' : 'blue') : blue > red ? 'blue' : red > blue ? 'red' : 'draw';
                s.shots.length = 0;
                s.nades.length = 0;
                for (const p of team(s)) { p.input = null; settle(p); }
                emit(s, 'win', {kind:s.winner});
            }
        }

        // Defense waves: a break to study, a warning, then a wave that grows each
        // time. A wave ends when every robot in it is shut down.
        function stepWaves(s, R) {
            if (!s.waveOn) {
                if (s.wave >= s.waves) return;
                if (!s.warned && s.clock >= s.waveAt-6) { s.warned = true; emit(s, 'waveSoon', {kind:String(s.wave+1)}); }
                if (s.clock < s.waveAt) return;
                s.wave++;
                s.waveOn = true;
                s.warned = false;
                const n = rivalCount(team(s).length, s.difficulty)-2+s.wave, rows = roster.red;
                for (let i = 0; i < n; i++) {
                    const b = makeBot(s, 'red', rows[(i+s.wave*3) % rows.length], i);
                    // Later waves arrive tougher.
                    b.maxHp = b.hp = Math.round(b.hp*(1+(s.wave-1)*.08));
                    s.bots.push(b);
                }
                emit(s, 'wave', {kind:String(s.wave), n});
                return;
            }
            const gone = b => b.team === 'red' && b.down && b.downT >= match.botRespawn;
            if (s.bots.some(gone)) s.bots = s.bots.filter(b => !gone(b));
            if (s.bots.some(b => b.team === 'red' && !b.down)) return;
            s.bots = s.bots.filter(b => b.team !== 'red');
            s.waveOn = false;
            s.score.blue = Math.round(s.wave/s.waves*s.limit);
            s.waveAt = s.clock+R.gap;
            emit(s, 'waveClear', {kind:String(s.wave)});
        }

        // ---------------- data cores ----------------
        function dropCores(s, u, n) {
            if (u.cores !== undefined) u.cores = 0;
            if (!n || s.mode !== 'datarun') return;
            s.cores.push({id:++s.uid, x:u.x, y:u.y || 0, z:u.z, n, t:s.time});
            if (s.cores.length > 40) s.cores.shift();
            emit(s, 'coreDrop', {x:u.x, z:u.z, n});
        }
        // Where a team banks its cores: the bunker and its door (blue), the hangar
        // apron (red), and every station circle the team holds.
        function bankSpots(s, side) {
            const out = side === 'red' ? [{x:0, z:-70, r:10}] :
                [{x:bunker.x, z:bunker.z, r:0, bunker:true}, {x:bunker.exit.x+2.5, z:bunker.exit.z, r:5, door:true}];
            s.zones.forEach(z => { if (z.owner === side) out.push({x:z.x, y:z.y, z:z.z, r:z.r}); });
            return out;
        }
        function atBank(s, u) {
            if (u.team !== 'red' && M.inBunker(u)) return true;
            return bankSpots(s, u.team).some(k => !k.bunker && onStation(u, k));
        }
        function stepCores(s) {
            const R = modes.datarun;
            for (let i = s.cores.length-1; i >= 0; i--) if (s.time-s.cores[i].t > R.life) s.cores.splice(i, 1);
            const units = [];
            for (const p of team(s)) if (active(p) && !p.recovery) units.push(p);
            for (const b of s.bots) if (!b.down) units.push(b);
            for (const u of units) {
                for (let i = s.cores.length-1; i >= 0 && u.cores < R.carry; i--) {
                    const c = s.cores[i];
                    if (Math.hypot(u.x-c.x, u.z-c.z) > R.grab || Math.abs((u.y || 0)-c.y) > 1.8) continue;
                    const take = Math.min(c.n, R.carry-u.cores);
                    u.cores += take;
                    c.n -= take;
                    if (!c.n) s.cores.splice(i, 1);
                    if (!u.chassis) u.xp += 15*take;
                    emit(s, 'core', {id:u.id, team:u.team, x:c.x, z:c.z, kind:String(u.cores)});
                }
                if (!u.cores || !atBank(s, u)) continue;
                const n = u.cores;
                u.cores = 0;
                s.score[u.team] = Math.min(s.limit, s.score[u.team]+n);
                if (u.chassis) u.caps += n;
                else { u.banked += n; u.xp += 60*n; }
                emit(s, 'bank', {id:u.id, team:u.team, x:u.x, z:u.z, kind:String(n)});
            }
        }

        // Client-side movement prediction for a networked pilot: steps only that
        // pilot's own body on a throwaway state (never fires, never touches robots),
        // using exactly the simulation's movement code.
        function predict(s, p, c, dt) {
            const scratch = {difficulty:s.difficulty || 'normal', time:s.time, phase:s.phase, mode:s.mode, zones:s.zones, events:[], seq:0, uid:0, rng:1, ease:1,
                players:{[p.id]:p}, bots:[], shots:[], nades:[], gadgets:[], marks:[], cores:[]};
            command(scratch, p.id, Object.assign({}, c, {type:'input', fire:false}));
            let left = Math.min(Math.max(0, dt), .1);
            while (left > 1e-6) {
                const k = Math.min(left, 1/45);
                left -= k;
                scratch.time += k;
                stepPlayer(scratch, p, k);
            }
            return p;
        }

        // Limit catch-up after a suspended tab. Short substeps keep collisions exact.
        function step(s, dt) {
            if (!Number.isFinite(dt) || dt <= 0) return;
            let left = Math.min(dt, .25);
            while (left > 1e-8) {
                const slice = Math.min(left, 1/45);
                left -= slice;
                s.time += slice;
                if (s.phase !== 'live') continue;
                for (const p of team(s)) stepPlayer(s, p, slice);
                for (const b of s.bots) stepBot(s, b, slice);
                for (let i = s.shots.length-1; i >= 0; i--) {
                    if (!advance(s, s.shots[i], slice)) s.shots.splice(i, 1);
                    if (s.phase !== 'live') break;
                }
                stepNades(s, slice);
                stepGadgets(s, slice);
                stepZones(s, slice);
                if (s.mode === 'datarun') stepCores(s);
                stepScore(s, slice);
                if (s.marks.length && s.marks[0].until <= s.time) s.marks = s.marks.filter(m => m.until > s.time);
            }
        }

        return {forMap, onStation, map:M, zones, bunker, ammo, stance, kits, match, chassis, personas, roster, eye, inBunker:M.inBunker,
            sheltered, exposed, create, add, remove, command, available, step, brain,
            levels, difficultyKey, gear, armory, claimBlock, launch, trajectory, fly, modes, modeList, rivals, predict, bankSpots, rebalance:balance};
    }
    function onStation(u, z) {
        return Math.abs((u.y || 0)-(z.y || 0)) <= 1.6 && Math.hypot(u.x-z.x, u.z-z.z) <= z.r;
    }
})();
if (typeof module !== 'undefined' && module.exports) module.exports = CaptureSim;
