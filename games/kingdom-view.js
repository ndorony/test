/* Kingdom Siege island renderer. Pure drawing: reads a KingdomWorld state and
 * paints one frame. Owns no timers or listeners; the component drives it. */
var KingdomView = (function () {
    'use strict';
    const FILL = {
        tower:'#8d8478', wallWalk:'#a39887', house:'#b7774d', stall:'#d9a441', well:'#6d8fa8',
        mill:'#c9b48a', mast:'#5d4630', hut:'#9b6a43', wall:'#a39887'
    };
    const TEAM = {blue:'#2f6fd6', red:'#c8342b'};

    // Pick the nearest standing rival the current weapon can reach in a clear line.
    function target(world) {
        const {sim, s, p} = world, kit = sim.kits[p.kit], reach = kit.reach || 34;
        let best = null, bestD = reach;
        for (const b of s.bots) {
            if (b.team !== 'red' || b.down) continue;
            const d = Math.hypot(b.x-p.x, b.z-p.z);
            if (d >= bestD) continue;
            const hit = sim.map.ray(p.x, 1.5, p.z, b.x, 1.2, b.z);
            if (!kit.melee && hit && hit.t < .98) continue;
            best = b; bestD = d;
        }
        return best;
    }

    function block(ctx, b, k) {
        ctx.fillStyle = FILL[b.kind] || '#9e9384';
        ctx.fillRect((b.x-b.w/2)*k, (b.z-b.d/2)*k, b.w*k, b.d*k);
        ctx.strokeStyle = 'rgba(40,30,20,.55)';
        ctx.lineWidth = 1;
        ctx.strokeRect((b.x-b.w/2)*k, (b.z-b.d/2)*k, b.w*k, b.d*k);
        if (b.kind === 'tower') {
            ctx.fillStyle = 'rgba(0,0,0,.18)';
            ctx.fillRect((b.x-b.w/4)*k, (b.z-b.d/4)*k, b.w/2*k, b.d/2*k);
        }
    }

    function unit(ctx, u, k, color, time, me) {
        const x = u.x*k, z = u.z*k, r = Math.max(5, .75*k);
        ctx.save();
        ctx.translate(x, z);
        if (u.down || u.recovery > 0) {
            // Defeat: seated and dazed, a ring of little stars, never blood.
            ctx.globalAlpha = .55;
            ctx.fillStyle = color;
            ctx.beginPath(); ctx.ellipse(0, 0, r, r*.6, 0, 0, Math.PI*2); ctx.fill();
            ctx.globalAlpha = 1;
            ctx.fillStyle = '#ffd84a';
            for (let i = 0; i < 3; i++) {
                const a = time*2+i*2.1;
                ctx.fillRect(Math.cos(a)*r-1.5, -r+Math.sin(a)*r*.3-1.5, 3, 3);
            }
            ctx.restore();
            return;
        }
        ctx.fillStyle = color;
        ctx.strokeStyle = me ? '#ffd84a' : '#1b1410';
        ctx.lineWidth = me ? 3 : 1.5;
        ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI*2); ctx.fill(); ctx.stroke();
        // A small crest marks the side.
        ctx.fillStyle = '#f3e7c8';
        ctx.beginPath(); ctx.moveTo(0, -r*.55); ctx.lineTo(r*.45, r*.35); ctx.lineTo(-r*.45, r*.35); ctx.closePath(); ctx.fill();
        if (u.maxHp && u.hp < u.maxHp) {
            ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(-r, -r-6, r*2, 3);
            ctx.fillStyle = '#6fd36b'; ctx.fillRect(-r, -r-6, r*2*Math.max(0, u.hp/u.maxHp), 3);
        }
        ctx.restore();
    }

    function draw(ctx, world, opts) {
        const {s, p, sim} = world, M = sim.map;
        const W = opts.width, H = opts.height, k = opts.scale, time = s.time;
        ctx.save();
        ctx.fillStyle = '#3d7fa6';
        ctx.fillRect(0, 0, W, H);
        ctx.translate(W/2,H/2);
        ctx.rotate(-p.yaw);
        ctx.translate(-p.x*k,-p.z*k);
        const B = M.bounds;
        ctx.fillStyle = '#7fa55a';
        ctx.fillRect(B.x0*k, B.z0*k, (B.x1-B.x0)*k, (B.z1-B.z0)*k);
        for (const r of M.ramps || []) {
            ctx.fillStyle = '#b9a98a';
            const x0 = Math.min(r.x0, r.x1), z0 = Math.min(r.z0, r.z1);
            if (Number.isFinite(x0) && Number.isFinite(z0)) ctx.fillRect(x0*k, z0*k, Math.abs(r.x1-r.x0)*k, Math.abs(r.z1-r.z0)*k);
        }
        for (const z of s.zones) {
            const own = z.owner ? TEAM[z.owner] : '#f3e7c8';
            ctx.fillStyle = own+'44';
            ctx.strokeStyle = z.contested ? '#ffd84a' : own;
            ctx.lineWidth = 3;
            ctx.beginPath(); ctx.arc(z.x*k, z.z*k, z.r*k, 0, Math.PI*2); ctx.fill(); ctx.stroke();
            const prog = Math.abs(z.progress);
            if (prog > 0 && prog < 1) {
                ctx.strokeStyle = TEAM[z.progress > 0 ? 'blue' : 'red'];
                ctx.lineWidth = 5;
                ctx.beginPath(); ctx.arc(z.x*k, z.z*k, z.r*k+4, -Math.PI/2, -Math.PI/2+prog*Math.PI*2); ctx.stroke();
            }
        }
        for (const b of M.blocks) if (!b.hide) block(ctx, b, k);
        for (const z of s.zones) {
            ctx.fillStyle = '#1b1410';
            ctx.font = 'bold '+Math.round(1.6*k)+'px serif';
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(z.id, z.x*k, z.z*k-z.r*k-10);
        }
        for (const b of s.bots) {
            unit(ctx, b, k, TEAM[b.team], time, false);
        }
        unit(ctx, {...p, maxHp:100}, k, TEAM.blue, time, true);
        const t = opts.target;
        if (t) {
            ctx.strokeStyle = '#ffd84a'; ctx.lineWidth = 2;
            ctx.setLineDash([4, 4]);
            ctx.beginPath(); ctx.arc(t.x*k, t.z*k, 1.3*k, 0, Math.PI*2); ctx.stroke();
            ctx.setLineDash([]);
        }
        if(world.sword) {
            const a=world.sword, swing=opts.calm ? 0 : Math.sin(Math.PI*Math.min(1,(time-p.shotAt)/.39));
            ctx.save();
            ctx.translate(p.x*k,p.z*k);
            ctx.rotate(p.yaw+.55-swing*1.4);
            ctx.shadowBlur=15;ctx.shadowColor='#cb8cff';ctx.strokeStyle='#f6dfff';ctx.lineWidth=4;
            ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,-k*3.6*Math.min(1,(time-a.start)/1.15));ctx.stroke();
            ctx.restore();
        }
        for(const b of [p,...s.bots]) {
            if(b.down || !(b.frozenUntil>time || b.healedUntil>time))continue;
            ctx.lineWidth=3;ctx.strokeStyle=b.frozenUntil>time?'#96ebff':'#6bffab';
            ctx.beginPath();ctx.arc(b.x*k,b.z*k,k,0,Math.PI*2);ctx.stroke();
        }
        const q=world.flight;
        if (q && time>=q.start+q.release && time<q.arrival) {
            const f=(time-q.start-q.release)/q.duration;
            ctx.translate((q.x+(q.ex-q.x)*f)*k,(q.z+(q.ez-q.z)*f)*k);
            ctx.rotate(Math.atan2(q.ez-q.z,q.ex-q.x));
            ctx.strokeStyle='#fff3c4'; ctx.lineWidth=3;
            ctx.beginPath();ctx.moveTo(-14,0);ctx.lineTo(4,0);ctx.lineTo(-1,4);
            ctx.moveTo(4,0);ctx.lineTo(-1,-4);ctx.stroke();
        }
        ctx.restore();
    }


    // Batch static scenery by landmark and cache each actor across frames.
    function realm(canvas, map, refresh) {
        const T = THREE, renderer = new T.WebGLRenderer({canvas, antialias:true, alpha:false});
        const scene = new T.Scene(), camera = new T.PerspectiveCamera(54,1,.15,230);
        renderer.outputEncoding=T.sRGBEncoding;
        renderer.toneMapping=T.ACESFilmicToneMapping;
        renderer.toneMappingExposure=1.06;
        renderer.shadowMap.type=T.PCFSoftShadowMap;
        scene.fog = new T.FogExp2(0xb2b4b5,.0107);
        const sun = new T.DirectionalLight(0xffe0b6,1.72);
        sun.position.set(-42,50,-65);
        sun.target.position.z = -23;
        Object.assign(sun.shadow.camera,{left:-72,right:72,top:72,bottom:-72,near:1,far:180});
        sun.shadow.camera.updateProjectionMatrix();
        sun.shadow.mapSize.set(2048,2048);
        sun.shadow.bias = -.00035;
        sun.shadow.normalBias = .035;
        sun.castShadow = renderer.shadowMap.enabled = true;
        renderer.shadowMap.autoUpdate = false;
        renderer.shadowMap.needsUpdate = true;
        scene.add(sun,sun.target,new T.HemisphereLight(0xbfdcff,0xa98771,.75));
        const landscape=KingdomLandscape.build(T,scene,map,renderer);
        const shapes = [new T.BoxGeometry(),new T.CylinderGeometry(.5,.5,1,12),
            new T.ConeGeometry(.5,1,12),new T.DodecahedronGeometry(.5),new T.ConeGeometry(.71,1,4).rotateY(Math.PI/4)]
            .map(g=>g.index ? g.toNonIndexed() : g);
        const paint = new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:1});
        const wood=0x653428, gold=0xffb72e, ivory=0xffdfa3;
        const red=0xc72536, blue=0x105bc9, actors=new Map(), flags=[];
        let positions=[], colors=[];
        const v=new T.Vector3(), rot=new T.Euler();
        function part(x,y,z,w,h,d,tint,shape=0,rz=0,ry=0,rx=0){
            const a=shapes[shape].attributes.position, c=new T.Color(tint).convertSRGBToLinear();
            rot.set(rx,ry,rz);
            for(let i=0;i<a.count;i++){
                v.fromBufferAttribute(a,i);
                v.set(v.x*w,v.y*h,v.z*d).applyEuler(rot);
                positions.push(v.x+x,v.y+y,v.z+z);
                colors.push(c.r,c.g,c.b);
            }
        }
        function batch(parent=scene,cast=true){
            const g=new T.BufferGeometry();
            g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
            g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
            g.computeVertexNormals();
            positions=[]; colors=[];
            const mesh=new T.Mesh(g,paint);
            mesh.castShadow=cast; mesh.receiveShadow=true;
            parent.add(mesh);
            return mesh;
        }
        part(0,-1.1,-23,72,2,126,0x79553c);
        // A fishing quay and lateen sails just outside the western island edge.
        for(let i=0;i<26;i++){
            part(-37,.06,i*.57-4,4,.15,.54,i%2?0x915336:0xa86842);
            if(i%4===0) part(-38.7,-.22,i*.57-4,.33,1.75,.33,wood,1);
        }
        for(const [x,z] of [[-42,0],[-46,8],[-57,-6]]){
            part(x,-.24,z,4,1.8,8,wood,3);
            part(x,3,z,.18,7,.18,wood,1);
            for(let j=0;j<12;j++){
                const w=4.4-j*.34;
                part(x,1+j*.43,z+w/2,.12,.45,w,j===3?red:ivory);
            }
        }
        batch();
        function pennant(z){
            part(z.x,2.42,z.z,.143,4.84,.143,wood,1);
            for(const y of [.2,.4,3.11,4.62])part(z.x,y,z.z,.19,.09,.19,gold,1);
            part(z.x,4.93,z.z,.24,.47,.24,gold,2);
            batch(scene,false);
            const cloth=document.createElement('canvas');
            cloth.width=512;cloth.height=320;
            const c=cloth.getContext('2d');
            c.fillStyle='#ddd2af';c.fillRect(0,0,512,320);
            c.strokeStyle='#492f1f';c.lineWidth=5;c.strokeRect(12,12,488,296);
            c.translate(176,160);c.rotate(.785);c.fillStyle='#4c3624';c.fillRect(-85,-85,170,170);
            c.rotate(-.785);c.font='bold 132px Georgia';c.textAlign='center';c.fillStyle='#fff3c4';c.fillText(z.id,0,46);
            c.resetTransform();
            c.fillStyle='#35281e20';
            for(let i=0;i<512;i+=3){c.fillRect(i,0,1,320);c.fillRect(0,i,512,1);}
            const mapTex=new T.CanvasTexture(cloth);
            mapTex.encoding=T.sRGBEncoding;
            const g=new T.PlaneGeometry(2.26,1.44,30,12).translate(1.13,-.72,0);
            const flag=new T.Mesh(g,new T.MeshStandardMaterial({map:mapTex,roughness:1,side:T.DoubleSide}));
            flag.position.set(z.x,4.6,z.z);flag.receiveShadow=true;
            scene.add(flag);
            return flag;
        }
        KingdomArchitecture.build(T,scene,map);
        const sails=new T.Group();
        scene.add(sails);
        sails.position.set(18,5.7,20.4);
        for(let i=0;i<4;i++){
            const a=i*Math.PI/2;
            part(-Math.sin(a)*2,Math.cos(a)*2,0,.82,3.6,.14,ivory,0,a);
            part(-Math.sin(a)*2+.44*Math.cos(a),Math.cos(a)*2+.44*Math.sin(a),0,.12,4,.2,wood,0,a);
        }
        part(0,0,0,.74,.74,.74,gold,3);
        batch(sails,false);
        for(const z of map.zones){
            const mast=pennant(z);
            const ring=new T.Mesh(new T.RingGeometry(z.r-.085,z.r,64),new T.MeshBasicMaterial({side:T.DoubleSide}));
            ring.material.transparent=true;
            ring.material.opacity=.64;
            ring.material.depthWrite=false;
            ring.rotation.x=-Math.PI/2;
            ring.position.set(z.x,.09,z.z);
            scene.add(ring);
            const arc=new T.Mesh(new T.RingGeometry(z.r-.52,z.r-.25,64),new T.MeshBasicMaterial({side:T.DoubleSide}));
            arc.rotation.copy(ring.rotation);arc.position.copy(ring.position);scene.add(arc);
            flags.push({ring,arc,mast});
        }
        // A separate first-person layer keeps equipment clear of nearby walls.
        const hands=new T.Scene(), lens=new T.PerspectiveCamera(65,1,.01,5);
        hands.add(new T.HemisphereLight(0xfff1da,0x707386,.76));
        const rim=new T.DirectionalLight(0xffdfad,.55);
        rim.position.set(-2,4,1); hands.add(rim);
        const models=KingdomModels.attach(T,scene,map,renderer,refresh);
        const equipment=KingdomGauntlet.create(T,hands);
        // The shield stands between the battlefield and the player’s hands.
        const shieldLayer=new T.Scene();
        hands.children.filter(o=>o.isLight).forEach(light=>shieldLayer.add(light.clone()));
        const magic=KingdomMagic.create(T,scene,hands,equipment.wrist,equipment.forearm,shieldLayer,equipment.upper);
        // Reuse the actual hand models in flight, pivoted at the metal tip.
        const weapons=equipment.map(g=>{
            const pivot=new T.Group(), mesh=g.projectile.clone();
            mesh.position.copy(g.balance || g.tip).multiplyScalar(-1);
            pivot.add(mesh);
            pivot.visible=false;
            scene.add(pivot);
            return pivot;
        });
        const start=new T.Vector3(), end=new T.Vector3(), direction=new T.Vector3();
        const initial=new T.Quaternion(), turn=new T.Quaternion(), tangent=new T.Vector3();
        const dust=new T.Group();
        const chip=new T.OctahedronGeometry(1);
        for(let i=0;i<9;i++) {
            dust.add(new T.Mesh(chip,new T.MeshBasicMaterial({color:i%2 ? 0xe4ceaa : 0x816345})));
        }
        scene.add(dust);
        let previous=null;
        function fly(q,time,aspect,calm) {
            dust.visible=false;
            for(const weapon of weapons) weapon.visible=false;
            if (!q || time>q.arrival+(q.target ? .19 : q.surface ? .68 : 0)) return;
            const index=equipment.findIndex(item=>item.kit===q.kit);
            if(index<0)return;
            const g=equipment[index], weapon=weapons[index];
            if (q!==previous) {
                previous=q;
                // Sample the exact release pose, even when a slow frame skips it.
                if(q.kit) g.pose(0,q.release,true,aspect,calm);
                else bowPose(g,0,q.release,true,aspect,calm,0);
                g.updateMatrixWorld(true);
                const obj=g.projectile;
                start.copy(g.balance || g.tip).applyMatrix4(obj.matrixWorld);
                obj.getWorldQuaternion(initial);
                initial.premultiply(camera.quaternion);
                direction.subVectors(g.tip,g.tail).normalize().applyQuaternion(initial);
                // Match the foreground lens to the field camera at hand-off.
                const scale=Math.tan(camera.fov*Math.PI/360)/Math.tan(lens.fov*Math.PI/360);
                start.x*=scale; start.y*=scale;
                start.applyQuaternion(camera.quaternion).add(camera.position);
            }
            const age=time-q.start-q.release;
            if (age<0) return;
            weapon.visible=true;
            end.set(q.ex,q.ey,q.ez);
            if (q.target) end.copy(q.target).add(q.offset);
            const progress=Math.min(1,age/q.duration);
            const f=progress*(.23+.77*progress);
            const lift=Math.min(q.kit ? 1.25 : .96,start.distanceTo(end)*.072);
            weapon.position.lerpVectors(start,end,f);
            weapon.position.y+=4*lift*f*(1-f);
            tangent.subVectors(end,start);
            tangent.y+=4*lift*(1-2*f);
            if(tangent.lengthSq()>.0001) {
                turn.setFromUnitVectors(direction,tangent.normalize());
                weapon.quaternion.copy(initial).slerp(turn.multiply(initial),Math.min(1,progress*(q.kit ? 1.55 : 1.12)));
            }
            // Keep the shaft legible in perspective without a luminous tracer.
            const size=1+Math.min(q.kit ? .55 : 1.45,start.distanceTo(weapon.position)*.16);
            weapon.scale.setScalar(size);
            if(g.balance){
                // Rotate around the mass of the head, then seat the edge at the hit.
                const turns=calm ? 0 : q.duration>.42 ? 2 : 1;
                weapon.rotateX(-Math.PI*2*turns*progress);
                tangent.subVectors(g.tip,g.balance).applyQuaternion(weapon.quaternion);
                weapon.position.addScaledVector(tangent,-size*f);
            }
            // Brief settling motion when the point sticks into the surface.
            const elapsed=time-q.arrival;
            if(elapsed>=0 && !calm && q.surface) {
                if(elapsed<.26) {
                    dust.visible=true;
                    dust.position.copy(end);
                    dust.quaternion.copy(camera.quaternion);
                    const spread=Math.min(1.65,.38+start.distanceTo(end)*.045);
                    dust.children.forEach((piece,i)=>{
                        const a=i*2.4, r=spread*(.025+elapsed*(1.12+i%3*.42));
                        piece.position.set(Math.cos(a)*r,Math.sin(a)*r-3*elapsed*elapsed,r*.85);
                        piece.scale.setScalar(spread*.025*(1-elapsed/.26));
                        piece.rotation.set(i,elapsed*18,a);
                    });
                }
                weapon.rotateX(.105*Math.sin(74*elapsed)*Math.exp(-12*elapsed));
            }
        }
        // Keep the sight picture through string release, then ease back as the arrow flies.
        function bowFocus(draw,age) {
            const t=Math.max(draw,1-Math.min(1,Math.max(0,age-.22)/.38));
            return t*t*(3-2*t);
        }
        function bowPose(g,draw,age,loaded,aspect,calm,bob) {
            const snap=Math.min(1,age/.06);
            const vibration=calm || age<.06 || age>.29 ? 0 :
                -.14*Math.sin((age-.06)*92)*Math.exp(-15*(age-.06));
            const pull=snap<1 ? Math.cos(snap*Math.PI/2) : (draw || vibration);
            const raise=bowFocus(draw,age);
            const release=Math.min(1,Math.max(0,(age-.06)/.03));
            const withdraw=age<.12 ? age/.12 : Math.max(0,(.46-age)/.1);
            const x=Math.min(.23,aspect*.24)-(aiming ? .055 : 0);
            g.pull(pull,loaded || age<.09,age<=.09 ? release : 0,
                loaded || age<.12,withdraw,Math.min(0,x-.23)*(1-raise)-.115*raise);
            const action=calm ? 0 : Math.sin(Math.PI*Math.min(1,age/.32));
            g.rotation.set(action*.045,0,-.36*(1-raise));
            g.position.set(x+(.108-x)*raise,-.265+.107*raise+bob*(1-raise),-.57);
        }
        let aiming=false;
        function draw(world,o){
            const {s,p}=world,t=o.calm?0:s.time,aspect=o.width/o.height;
            const density=Math.min(window.devicePixelRatio||1,1.75,Math.sqrt(2400000/(o.width*o.height)));
            const w=Math.round(o.width*density),h=Math.round(o.height*density);
            if(canvas.width!==w || canvas.height!==h) renderer.setSize(w,h,false);
            camera.aspect=aspect;
            const q=world.flight;
            const age=q?.kit===0 ? s.time-q.start : Infinity;
            const focus=p.kit===0 && !p.recovery && !o.calm ? bowFocus(world.draw,age) : 0;
            const wide=Math.min(89,72+Math.max(0,1.3-aspect)*20);
            camera.fov=o.entry?49:o.ads?48:wide+(48-wide)*focus;
            camera.updateProjectionMatrix();
            camera.rotation.order='YXZ';
            if(o.entry){
                camera.position.set(7,5.4,22);
                camera.lookAt(aspect<1?0:7,8.8,-8);
            }else{
                camera.position.set(p.x,world.sim.eye(p),p.z);
                camera.rotation.set(p.pitch,-p.yaw,0,'YXZ');
            }
            aiming=o.ads;
            fly(o.entry?null:q,s.time,aspect,o.calm);
            sails.rotation.z=.53+t*.33;
            const bob = !o.calm && p.ground && Math.hypot(p.vx,p.vz)>.3 ? Math.sin(t*11)*.009 : 0;
            equipment.forEach(g=>{
                const i=g.kit;
                g.visible=!o.entry && !p.recovery && i===p.kit;
                if (!g.visible) return;
                const age=q?.kit===i ? s.time-q.start : Infinity;
                if (i===0) bowPose(g,world.draw,age,p.mag>0 && age>.36 && (!q || s.time>=q.arrival),aspect,o.calm,bob);
                else g.pose(world.draw,age,p.mag>0,aspect,o.calm);
            });
            magic.draw(world,aspect,o.calm,o.entry,camera);
            models.update();
            for(const a of actors.values()) a.group.visible=false;
            for(const u of s.bots){
                if(o.entry||Math.hypot(camera.position.x-u.x,camera.position.z-u.z)<.74) continue;
                if(!actors.has(u.id)) actors.set(u.id,KingdomKnights.create(T,scene,u.team==='red'?red:blue,false));
                const a=actors.get(u.id);
                const awaitingHit=q?.target===u && s.time<q.arrival;
                const down=!awaitingHit && (u.down || u.recovery>0);
                models.dress(a);
                a.group.visible=true;
                a.group.position.set(u.x,u.y||0,u.z);
                const strike=u.standardStrike && s.time-u.standardStrike.time<.34;
                a.group.rotation.y=-(strike?u.standardStrike.yaw:u.yaw||0);
                const walking=Math.hypot(u.vx||0,u.vz||0)>.2;
                const age=s.time-(strike?u.standardStrike.time:u.fired);
                const swing=o.calm?0:Math.sin(Math.PI*Math.min(1,Math.max(0,age/.31)));
                a.animate(u.stun ? 0 : t,walking && !u.stun,down,1,u.stun ? 0 : swing);
            }
            flags.forEach(({ring,arc,mast},i)=>{
                const z=s.zones[i];
                ring.material.color.setHex(z.contested?gold:z.owner==='red'?red:z.owner==='blue'?blue:ivory);
                arc.material.color.setHex(z.progress>0?blue:red);
                arc.geometry.setDrawRange(0,6*Math.floor(64*Math.abs(z.progress)));
                mast.material.color.setHex(z.owner==='red'?0xc64939:z.owner==='blue'?0x477acd:0xffedce).convertSRGBToLinear();
                const g=mast.geometry, pos=g.attributes.position,uv=g.attributes.uv;
                for(let j=0;j<pos.count;j++){
                    const u=uv.getX(j),v=uv.getY(j),wave=u*9-t*4.3+i;
                    pos.setXYZ(j,u*(2.26-.52*(1-Math.abs(v*2-1))*Math.pow(u,6)),
                        (v-1)*1.44+u*(.082*Math.sin(wave)-.19),u*.235*Math.sin(wave+v*.82));
                }
                pos.needsUpdate=true;g.computeVertexNormals();
            });
            landscape.update(camera,t);
            renderer.autoClear=true;
            renderer.render(scene,camera);
            if(!o.entry){
                lens.aspect=aspect; lens.updateProjectionMatrix();
                renderer.autoClear=false;
                if(shieldLayer.visible){
                    renderer.clearDepth();
                    renderer.render(shieldLayer,lens);
                }
                renderer.clearDepth(); renderer.render(hands,lens);
            }
        }
        function dispose(){
            models.dispose();
            const resources=new Set();
            for(const layer of [scene,hands,shieldLayer]) layer.traverse(obj=>{
                if(obj.skeleton)resources.add(obj.skeleton);
                if(obj.geometry) resources.add(obj.geometry);
                if(obj.isInstancedMesh) resources.add(obj);
                for(const m of [].concat(obj.material||[])){
                    resources.add(m);
                    for(const value of Object.values(m)) if(value?.isTexture) resources.add(value);
                }
            });
            resources.forEach(resource=>resource.dispose());
            shapes.forEach(g=>g.dispose());
            if(sun.shadow.map) sun.shadow.map.dispose();
            renderer.dispose();
        }
        return {draw,dispose};
    }
    function create(canvas,map,refresh){
        if(typeof THREE!=='undefined' && (canvas.getContext('webgl2',{alpha:false,antialias:true})||canvas.getContext('webgl',{alpha:false,antialias:true})))
            return realm(canvas,map,refresh);
        const ctx=canvas.getContext('2d');
        return {draw(w,o){
            if(canvas.width!==o.width||canvas.height!==o.height){canvas.width=o.width;canvas.height=o.height;}
            draw(ctx,w,o);
        },dispose(){}};
    }

    return {create, draw, target, TEAM};
})();
if (typeof module !== 'undefined') module.exports = KingdomView;
