/* A private world instance keeps the modern arenas and their network IDs unchanged. */
var KingdomWorld = (function () {
    'use strict';
    const maps = typeof CaptureMap === 'undefined' ? require('./capture-point/map') : CaptureMap;
    const engine = typeof CaptureSim === 'undefined' ? require('./capture-point/simulation') : CaptureSim;
    function island({add, building, ramp}) {
        const zones = [[-23,3,-21,12],[0,-21,10,-21],[17,-51,26,-51]].map(([x,z,hx,hz],i) => {
            const id = 'ABC'[i];
            const hut = building('hut'+id,hx-3,hz-3,hx+3,hz+3,3.5,{kind:'hut',
                doors:[{side:'s',at:hx,w:2.6},{side:'n',at:hx,w:2.6}]});
            add(x,z,.5,.5,4.9,'mast',{zone:i});
            return {id,x,z,hut,r:5};
        });
        // An elevated curtain wall, main arch, breach and western shore path.
        for (const [x,w] of [[-19,28],[10,14],[29,12]]) add(x,-8,w,4,4,'wallWalk');
        add(-1,-8,8,4,4,'wallWalk',{y0:3.2});
        ramp(9,13,-6,6,'z',4,0);
        ramp(-15,-11,-22,-10,'z',0,4);
        for (const [x,z] of [[-30,-8],[-6,-8],[4,-8],[31,-8],[-12,-39],[9,-39],[30,-39],[30,-63],[-12,-63]])
            add(x,z,4.6,4.6,8,'tower');
        for (const [x,z,w,d] of [[-1,-39,18,2],[25,-39,9,2],[-12,-51,2,21],[30,-51,2,20],[18,-63,23,2]])
            add(x,z,w,d,4,'wallWalk');
        for (const [x,z,w,d] of [[-29,14,6,8],[24,17,8,6],[27,3,6,7],[-14,1,5,6],
            [-23,-25,7,6],[21,-28,7,7],[-25,-48,6,9],[2,-55,8,9]])
            add(x,z,w,d,4,'house');
        for (const [x,z] of [[-8,-19],[-7,-27],[6,-30],[19,-16],[-29,1],[13,-58],[-18,18],[18,10]])
            add(x,z,3.4,2,1.35,'stall');
        add(-3,-23,2,2,1,'well');
        add(18,18,4,4,8,'mill');
        return {zones,grounds:[]};
    }
    const intervals=Object.freeze({magic:10,spear:8,shield:12,banner:15,axe:16});
    let castle;
    function create(mode, difficulty, fullStock=false) {
        castle = castle || maps.build({id:'crown',width:36,layout:island});
        const sim = engine.forWorld(castle);
        const s = sim.create({mode,difficulty});
        sim.add(s,'hero','Crown',0);
        const p = s.players.hero;
        Object.assign(p,{x:5,z:25,mag:0,reserve:0});
        s.redNade = Infinity;
        if (mode === 'domination') s.limit = 100;
        const slots = [
            {key:'bow',damage:65,rate:.62,hip:.005,reload:.65},
            {key:'spear',damage:125,rate:.8,hip:.008,reach:45},
            {key:'mistblade',melee:true,reach:3.6,damage:110,rate:.52,hip:0,auto:true}
        ];
        slots.forEach((kit,i) => Object.assign(sim.kits[i],kit,{auto:!!kit.auto,speed:1.2,far:1}));
        // Inventory slots 2 and 3 are consumables. Combat kit 2 is the sword.
        const kitForSlot=[0,1,null,null,3];
        sim.kits.push({...sim.kits[1],key:'axe',damage:150,reach:28,rate:.92,hip:.012});
        for (const c of Object.values(sim.chassis)) {
            c.bolt *= c.burst;
            c.burst = 1;
        }
        // The shared engine spends p.mag. Keep the other weapon's stock separate.
        const state = {sim,s,p,renown:0,magic:0,strikes:0,sword:null,spell:null,slot:0,stock:[0,0,0,0,0],draw:0,triggered:false,flight:null};
        if (fullStock) {
            state.stock.fill(99);
            state.magic=99;
            p.mag=state.stock[0];
        }
        let waitForRelease=false;
        function select(i) {
            if (!Number.isInteger(i) || i<0 || i>=state.stock.length || p.recovery) return false;
            if (kitForSlot[i]!=null) {
                if (i!==state.slot || state.sword) {
                    state.sword=null;
                    state.draw=0;
                    state.slot=i;
                    p.kit=kitForSlot[i];
                    p.mag=state.stock[i];
                }
            } else {
                if (!state.stock[i]) return false;
                if (i===2) { state.shieldAt=s.time; p.shield+=12; }
                else {
                    const zone=s.zones.find(z=>sim.onStation(p,z));
                    if(!zone || s.phase!=='live' || (zone.standard?.hp && zone.standard.until>s.time)) return false;
                    // Keep the foot of the pole inside the same circle, even at the edge.
                    const sin=Math.sin(p.yaw), cos=Math.cos(p.yaw);
                    for(const distance of [2.6,1.7,.9,0]){
                        const x=p.x+distance*(sin-.28*cos), z=p.z-distance*(cos+.28*sin);
                        const y=sim.map.floor(x,z,p.y+.35);
                        if(!sim.onStation({x,y,z},zone)) continue;
                        if(distance && (Math.abs(y-p.y)>1 || !sim.map.clear(p.x,sim.eye(p),p.z,x,y+.2,z))) continue;
                        zone.standard={x,y,z,yaw:p.yaw,start:s.time,until:s.time+22,hp:3,nextHit:s.time+.7};
                        break;
                    }
                    if(zone.standard?.start!==s.time) return false;
                }
                state.stock[i]--;
            }
            return true;
        }
        function cast(kind) {
            if (p.recovery || s.phase!=='live') return 0;
            if (kind==='sword') {
                if (state.sword) return 0;
                // Re-equipping a partially used blade never spends another charge.
                if (!state.strikes) {
                    if (!state.magic) return 0;
                    state.magic--;
                    state.strikes=10;
                }
                state.draw=0;
                state.sword={start:s.time,ready:s.time+1.15,fadeAt:null};
                p.kit=2;
                return 1;
            }
            if (!state.magic) return 0;
            if (kind==='frost') {
                state.magic--;
                state.frost={kind,start:s.time,until:s.time+5,radius:16,x:p.x,y:p.y,z:p.z,eye:sim.eye(p)};
                state.spell=state.frost;
                freezeInside();
                return 1;
            }
            if (kind!=='heal') return 0;
            const targets=[p,...s.bots].filter(b=>b.team===p.team && !b.down && b.hp<(b.maxHp || 100));
            if (!targets.length) return 0;
            state.magic--;
            state.spell={kind,start:s.time,x:p.x,y:p.y,z:p.z};
            for (const unit of targets) {
                unit.hp=Math.min(unit.maxHp || 100,unit.hp+45);
                unit.healedUntil=s.time+1.2;
            }
            return targets.length;
        }
        function freezeInside() {
            const f=state.frost;
            if (!f || f.until<=s.time) return;
            for(const b of s.bots){
                if (b.team===p.team || b.down || b.frozenUntil>=f.until ||
                    Math.hypot(b.x-f.x,b.z-f.z)>f.radius ||
                    !sim.map.clear(f.x,f.eye,f.z,b.x,b.y+1,b.z)) continue;
                b.stun=Math.max(b.stun||0,f.until-s.time);
                b.frozenUntil=f.until;
            }
        }
        function reward() {
            state.renown++;
            state.stock[0]++;
            if (state.renown%intervals.magic===0) state.magic++;
            if (state.renown%intervals.spear===0) state.stock[1]++;
            if (state.renown%intervals.shield===0) state.stock[2]++;
            if (state.renown%intervals.banner===0) state.stock[3]++;
            if (state.renown%intervals.axe===0) state.stock[4]++;
            p.mag=state.stock[state.slot];
        }
        function attackStandards(){
            for(const zone of s.zones){
                const flag=zone.standard;
                if(!flag || flag.until<=s.time || !flag.hp || flag.nextHit>s.time) continue;
                const enemy=s.bots.find(b=>b.team==='red' && !b.down && !b.stun &&
                    sim.onStation(b,zone) && sim.map.clear(b.x,b.y+1,b.z,flag.x,flag.y+1,flag.z));
                if(!enemy) continue;
                enemy.fired=s.time;
                enemy.standardStrike={time:s.time,yaw:Math.atan2(flag.x-enemy.x,enemy.z-flag.z)};
                flag.lastHit=s.time;
                flag.nextHit=s.time+1;
                flag.hp--;
                if(!flag.hp){
                    flag.until=s.time;
                    state.lostFlag={id:zone.id,time:s.time};
                }
            }
        }
        function step(dt,input) {
            freezeInside();
            attackStandards();
            if (state.sword) {
                const blade=state.sword, before=p.shots;
                const fire=input.fire && s.time>=blade.ready && state.strikes>0;
                sim.command(s,p.id,{...input,type:'input',fire});
                sim.step(s,dt);
                // Only an accepted swing counts, including a miss. Finish its
                // animation before putting the previous weapon back in hand.
                if (p.shots>before) {
                    blade.stroke=(10-state.strikes)%5;
                    if (--state.strikes===0) blade.fadeAt=p.shotAt+.50;
                }
                if (blade.fadeAt!==null && s.time>=blade.fadeAt+.48) {
                    waitForRelease=!!input.fire;
                    p.kit=kitForSlot[state.slot];
                    state.sword=null;
                }
                return;
            }
            if (waitForRelease) {
                waitForRelease=!!input.fire;
                input={...input,fire:false};
            }
            // Sight-only draws can be lowered without spending an arrow.
            // Only the trigger commits a shot, including a tap during a walk.
            const ready=p.mag && sim.exposed(s,p);
            const sight=!!input.ads && state.slot===0;
            if (!state.draw) state.triggered=false;
            if (ready && input.fire && !p.cool) state.triggered=true;
            if (!ready || (!sight && !state.triggered)) state.draw=0;
            else if (!p.cool) state.draw=Math.min(1,state.draw+dt/(state.slot ? .24 : .46));
            const fire=state.triggered && state.draw===1 && !input.fire && !p.cool;
            const before=p.shots, seq=s.seq;
            // Keep both movement axes on the draw and release frames.
            const sprint=!!input.sprint && !state.draw && !sight && !input.fire;
            sim.command(s,p.id,{...input,type:'input',fire,sprint});
            // Read the engine's actual endpoint before the short-lived trace expires.
            const slice=fire?Math.min(.03,dt):dt;
            sim.step(s,slice);
            if (p.shots!==before) {
                state.stock[state.slot]=p.mag;
                const q=s.shots.find(q=>q.trace && q.owner===p.id);
                if (q) {
                    const distance=Math.hypot(q.ex-q.x,q.ey-q.y,q.ez-q.z);
                    // Presentation only. The simulation already resolved this shot.
                    const hit=s.events.find(e=>e.seq>seq && e.type==='hit' && e.id===p.id);
                    const surface=s.events.some(e=>e.seq>seq && e.type==='impact' && e.id===p.id);
                    const target=hit && s.bots.find(b=>b.id===hit.target);
                    const release=q.kit ? .19 : .09;
                    const duration=Math.min(.58,.19+distance/(q.kit===3 ? 36 : q.kit ? 54 : 85));
                    state.flight={...q,start:s.time,release,duration,arrival:s.time+release+duration,
                        surface,target,offset:target && {x:q.ex-target.x,y:q.ey-target.y,z:q.ez-target.z}};
                }
            }
            if (fire) state.draw=0;
            if (dt>slice) sim.step(s,dt-slice);
        }
        return Object.assign(state,{reward,step,select,cast});
    }
    return {create,island,intervals};
})();
if (typeof module !== 'undefined') module.exports = KingdomWorld;
