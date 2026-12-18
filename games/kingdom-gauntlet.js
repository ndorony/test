// First-person regalia. Each surface is swept along a local profile, then
// merged by finish. The scene owns all geometry, materials and texture maps.
var KingdomGauntlet = (function () {
    'use strict';

    function create(T, hands) {
        const V = T.Vector3, tau = Math.PI * 2;
        let seed = 927;
        const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
        function grain(kind) {
            const n = 256, pixels = new Uint8Array(n*n*4);
            for (let i=0; i<n; i++) {
                const streak = random();
                for (let j=0; j<n; j++) {
                    const cut = Math.sin((i+Math.sin(j*tau/n)*2)*Math.PI/2);
                    const weave = ((i ^ j) & 2) ? 1 : 0;
                    const fleck = random();
                    const h = kind==='cloth' ? 140+weave*64+fleck*50 :
                        kind==='steel' ? 195+streak*28+fleck*29 :
                        kind==='oak' ? 167+cut*24+streak*27+fleck*35 :
                        171+fleck*74+cut*8;
                    const k = (j*n+i)*4;
                    pixels[k]=pixels[k+1]=pixels[k+2]=h;
                    pixels[k+3]=255;
                }
            }
            const tex = new T.DataTexture(pixels,n,n,T.RGBAFormat);
            tex.wrapS=tex.wrapT=T.RepeatWrapping;
            tex.generateMipmaps=true;
            tex.minFilter=T.LinearMipmapLinearFilter;
            tex.magFilter=T.LinearFilter;
            tex.needsUpdate=true;
            return tex;
        }
        const steel=grain('steel'), hide=grain('hide'), oak=grain('oak'), wool=grain('cloth');
        function finish(map, specular, shininess, bumpScale) {
            return new T.MeshPhongMaterial({vertexColors:true,map,bumpMap:map,bumpScale,
                specular,shininess,side:T.DoubleSide});
        }
        const iron=finish(steel,0x808fa0,36,.0004), brass=finish(steel,0xa97432,29,.00035);
        const leather=finish(hide,0x1a1612,12,.0007), wood=finish(oak,0x352319,26,.0005);
        const cloth=finish(wool,0x0a1015,6,.0006);
        const gold=0xc29851, edge=0xd6b16c, blue=0x18374d, gunmetal=0x405069;
        const batches = new Map();
        function bucket(mat) {
            if (!batches.has(mat)) batches.set(mat,{p:[],uv:[],col:[],idx:[]});
            return batches.get(mat);
        }
        function flush(group) {
            for (const [material,b] of batches) {
                const g=new T.BufferGeometry();
                g.setAttribute('position',new T.Float32BufferAttribute(b.p,3));
                g.setAttribute('color',new T.Float32BufferAttribute(b.col,3));
                g.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2));
                g.setIndex(b.idx);
                g.computeVertexNormals();
                group.add(new T.Mesh(g,material));
            }
            batches.clear();
        }

        // Each ring is [x,y,z,halfWidth,halfDepth,optionalTint].
        function sweep(mat, tint, rings, sides=16, guide=[1,0,0], phase=0) {
            const {p,uv,col,idx}=bucket(mat), points=rings.map(r=>new V(...r.slice(0,3)));
            let dist=0;
            rings.forEach((r,i)=>{
                const c=points[i], last=points[i-1]||c, next=points[i+1]||c;
                const axis=next.clone().sub(last).normalize();
                const b=axis.clone().cross(new V(...guide)).normalize(), a=b.clone().cross(axis);
                const color=new T.Color(r[5]||tint).convertSRGBToLinear();
                dist+=last.distanceTo(c);
                for(let j=0;j<=sides;j++){
                    const angle=phase+j*tau/sides, k=p.length/3;
                    const pt=c.clone().addScaledVector(a,r[3]*Math.cos(angle))
                        .addScaledVector(b,(r[4]||r[3])*Math.sin(angle));
                    p.push(pt.x,pt.y,pt.z);
                    uv.push(j/sides,dist*4);
                    col.push(color.r,color.g,color.b);
                    if(i && j) idx.push(k-sides-2,k-sides-1,k,k-sides-2,k,k-1);
                }
            });
        }
        function bead(mat,tint,x,y,z,w,h=w,d=w,sides=12) {
            const rows=[];
            for(let j=0;j<=8;j++){
                const t=(j/8-.5)*Math.PI;
                rows.push([x,y+h*Math.sin(t),z,w*Math.cos(t),d*Math.cos(t)]);
            }
            sweep(mat,tint,rows,sides);
        }
        function wire(mat,color,points,r,guide=[1,0,0]){
            sweep(mat,color,points.map(p=>[...p,r]),7,guide);
        }
        const wrist=new T.Group();
        // Recessed seams separate the flared overlapping plates.
        function cuff(mat,tint,start,end,r1,r2) {
            const profile=[[start,.94*r1],[start+.002,r1],[end-.002,r2],[end,r2*.93]];
            sweep(mat,tint,profile.map(([u,r])=>[.014+.30*u,-.012-.48*u,.032+.84*u,r,.88*r]),24);
        }
        cuff(cloth,blue,.035,.38,.058,.105);
        cuff(leather,0x43261b,.045,.235,.061,.089);
        for(let j=0;j<4;j++){
            const u=.055+j*.032, r=.073+j*.004;
            cuff(iron,j===3?gunmetal:0x69778c,u,u+.033,r,r+.006);
            cuff(iron,0x172035,u+.022,u+.027,r+.0055,r+.006);
            cuff(brass,j===3?gold:0xae8146,u+.027,u+.033,r+.006,r+.006);
            bead(brass,edge,.013+.3*u-r*.93,-.01-.48*u,.04+.84*u,.004);
        }
        cuff(brass,gold,.186,.2,.096,.097);
        cuff(iron,gunmetal,.201,.277,.096,.106);
        const forearm=new T.Group();
        flush(forearm);
        wrist.add(forearm);
        bead(leather,0x39231e,.009,0,.003,.064,.073,.06);
        bead(iron,gunmetal,.045,.004,.023,.042,.067,.047);
        for(let i=0;i<4;i++){
            const y=.044-i*.029, x=-.049+i*.002, r=.0155-i*.00075;
            sweep(leather,0x4e3022,[
                [.002,y,-.044,.014],[-.032,y,-.041,r],[x,y,-.024,r],
                [x-.004,y,.002,r],[x+.003,y,.021,r],[x+.018,y,.034,r*.87],
                [x+.022,y,.036,.001]],14,[0,1,0]);
            bead(iron,0x65738a,x-.007,y,.012,.017,r*.89,.019);
            bead(iron,0x97a1ac,x+.003,y,.031,.014,r*.77,.013);
            bead(brass,gold,x-.015,y,.027,.0032);
        }
        flush(wrist);
        // Pivot at the base of the thumb. Ranged grips retain the neutral wrap.
        const thumb=new T.Group(), thumbSkin=new T.Group();
        thumb.name='thumb';
        thumb.position.set(.042,.001,.045);
        thumbSkin.position.copy(thumb.position).negate();
        wrist.add(thumb);
        thumb.add(thumbSkin);
        sweep(leather,0x69432a,[[.042,.001,.045,.025],[.019,.021,.055,.024],[-.01,.033,.05,.021],
            [-.036,.046,.041,.018],[-.047,.052,.034,.012],[-.051,.053,.032,.001]],18,[0,1,0]);
        bead(iron,gunmetal,.014,.032,.067,.029,.021,.013);
        bead(iron,0x8594a4,-.026,.046,.054,.017,.017,.012);
        bead(brass,gold,.004,.037,.079,.005);
        flush(thumbSkin);

        const equipment=[];
        for(const slot of [0,1,3]){
            const g=new T.Group(), assembly=new T.Group();
            assembly.position.set(-.028,.036,0);
            g.kit=slot;
            g.add(assembly);
            const fist=wrist.clone();
            assembly.add(fist);
            if(slot===0) {
                const curve=y=>.66-Math.sqrt(.66*.66-y*y);
                const profile=[];
                for(let j=-25;j<=25;j++){
                    const y=j*.022, r=.023-.008*Math.abs(y);
                    profile.push([0,y,curve(y),r,r*.77]);
                }
                sweep(wood,0x8e4f29,profile,18);
                for(const sign of [-1,1]){
                    const line=profile.map(([x,y,z,r])=>[sign*r*.75,y,z+r*.52]);
                    wire(brass,gold,line,.0017);
                    for(const y of [.078,.165,.36,.49]){
                        const radius=.027-.008*y;
                        const ring=[-.016,-.012,-.008,.008,.012,.016].map((u,k)=>{
                            const q=y+u, r=radius+(k===1||k===4?.002:0);
                            return [0,sign*q,curve(q),r,r*.87,k===2||k===3?gunmetal:gold];
                        });
                        sweep(brass,gold,ring,20);
                    }
                }
                const limbs=new T.Group(), arrow=new T.Group();
                flush(limbs);
                assembly.add(limbs,arrow);
                const strings=[-1,1].map(()=>{
                    const cord=new T.Mesh(new T.CylinderGeometry(.00155,.00155,1,6),
                        new T.MeshBasicMaterial({color:0xffe2ae}));
                    assembly.add(cord);
                    return cord;
                });
                // Two leather finger tabs grip the string above and below the nock.
                const fingers=new T.Group();
                for (const side of [-1,1]) {
                    const y=side*.017;
                    sweep(leather,0x66412a,[[.078,y-.018,.035,.016],[.041,y,.016,.014],
                        [.018,y,.006,.012],[.003,y,-.006,.011],[-.005,y,-.004,.007],[-.006,y,.003,.001]],14,[0,1,0]);
                    bead(iron,gunmetal,.038,y,.022,.016,.012,.009);
                    bead(brass,gold,.037,y,.03,.003);
                }
                bead(leather,0x3c281e,.1,-.035,.046,.055,.063,.042);
                flush(fingers);
                assembly.add(fingers);
                const tip=new V(), nock=new V(), axis=new V(0,1,0);
                g.pull=(amount,loaded,release,grip,withdraw,alignment)=>{
                    limbs.scale.set(1,1-.055*amount,1+.21*amount);
                    arrow.visible=loaded;
                    nock.set(-.022-.024*amount,.092,.232+.155*amount);
                    // Pivot about the nock so it stays on the string in portrait as well.
                    arrow.rotation.y=alignment;
                    arrow.position.set(.022,0,-.3).applyQuaternion(arrow.quaternion).add(nock);
                    arrow.position.y-=.092;
                    arrow.position.x-=.042*release;
                    arrow.position.z-=.72*release;
                    fingers.visible=grip;
                    fingers.position.copy(nock);
                    fingers.position.x+=withdraw*.34;
                    fingers.position.y-=withdraw*.12;
                    strings.forEach((cord,i)=>{
                        tip.set(0,(i?1:-1)*.55*limbs.scale.y,curve(.55)*limbs.scale.z);
                        cord.position.lerpVectors(tip,nock,.5);
                        cord.scale.y=tip.distanceTo(nock);
                        cord.quaternion.setFromUnitVectors(axis,tip.sub(nock).normalize());
                    });
                };
                sweep(wood,0xc49254,[[-.164,.092,-.68,.006],[-.022,.092,.30,.006]]);
                sweep(iron,0x8893a4,[[-.18,.092,-.79,.0001],[-.164,.092,-.68,.023,.012],[-.163,.092,-.67,.006]],4);
                for (const side of [-1,1]) {
                    sweep(cloth,blue,[[-.047,.092,.127,.003],[-.042,.092+side*.011,.168,.005,.012],
                        [-.027,.092+side*.011,.267,.005,.018],[-.026,.092,.272,.003]],8);
                }
                for (const side of [-1,1]) {
                    wire(cloth,0xffe2a2,[[-.043,.092+side*.021,.165],[-.026,.092+side*.029,.266]],.003);
                }
                bead(brass,gold,-.022,.092,.3,.0065);
                flush(arrow);
                g.projectile=arrow;
                g.tip=new V(-.18,.092,-.79);
                g.tail=new V(-.022,.092,.30);
                for(const y of [.215,.251,.287]){
                    sweep(brass,gold,[[0,y-.019,curve(y-.019)+.017,.001],
                        [0,y,curve(y)+.017,.011,.003],[0,y+.019,curve(y+.019)+.017,.001]],4);
                }
                flush(limbs);
            } else {
                // Build along the fist's grip axis. Rotate shaft, knuckles and
                // forearm together about the hand instead of sliding through it.
                const axe=slot===3, thrown=new T.Group(), palm=new T.Group();
                assembly.add(thrown,palm);
                g.projectile=thrown;
                const ring=(y,r)=>[0,y,0,r];
                if(axe){
                    // A bearded head with a bright curved bevel and a brass inlay.
                    g.tip=new V(0,.32,-.215);
                    g.tail=new V(0,.32,.074);
                    g.balance=new V(0,.235,-.034);
                    sweep(wood,0xab6332,[ring(-.175,.024),ring(-.10,.019),ring(.21,.022),ring(.39,.029)]);
                    for(let j=-6;j<6;j++){
                        const y=j*.017;
                        sweep(leather,j%2?0x602c1a:0x824531,[ring(y,.023),ring(y+.003,.026),ring(y+.017,.023)]);
                    }
                    for(const y of [-.176,-.115,.10,.225,.375])
                        sweep(brass,gold,[ring(y,.025),ring(y+.004,.031),ring(y+.016,.031),ring(y+.019,.025)]);
                    bead(iron,gunmetal,0,-.175,0,.03,.016,.03);
                    bead(brass,edge,0,.39,0,.029,.012,.028);
                    sweep(iron,gunmetal,[[0,.32,.074,.035,.04],[0,.32,.062,.039,.046],
                        [0,.32,0,.046,.067],[0,.325,-.065,.026,.049],
                        [0,.30,-.135,.021,.091],[0,.295,-.17,.015,.118]],12);
                    const curve=Array.from({length:19},(_,j)=>[0,.166+.251*j/18,-.171-.045*Math.sin(Math.PI*j/18)]);
                    sweep(iron,0x57687e,curve.map(([x,y,z])=>[0,y,(z-.105)/2,.023,(-z-.105)/2]),12);
                    sweep(iron,0xe2edf7,curve.map(([x,y,z])=>[x,y,z+.014,.014,.024]),4);
                    wire(brass,edge,curve.map(([x,y,z])=>[.019,y,z+.045]),.004);
                    for(const side of [-1,1]){
                        bead(brass,gold,.041*side,.32,0,.01,.026,.026);
                        bead(iron,gunmetal,.05*side,.32,0,.006,.014,.014);
                        wire(brass,gold,[[.024*side,.32,-.07],[.024*side,.354,-.112],[.024*side,.32,-.144],[.024*side,.286,-.112],[.024*side,.32,-.07]],.004);
                    }
                }else{
                    g.tip=new V(0,1.12,0);
                    g.tail=new V(0,-.84,0);
                    sweep(wood,0x985c32,[ring(-.82,.016),ring(-.3,.021),ring(.32,.021),ring(.82,.017)]);
                    for(let j=-7;j<8;j++){
                        const y=j*.019;
                        sweep(leather,0x613922,[ring(y,.022),ring(y+.004,.024),ring(y+.018,.023)]);
                    }
                    for(const y of [-.81,-.146,.15,.64,.72,.81])
                        sweep(brass,gold,[ring(y,.021),ring(y+.004,.025),ring(y+.013,.025),ring(y+.017,.021)]);
                    sweep(iron,gunmetal,[ring(-.84,.004),ring(-.81,.021),ring(-.79,.021)]);
                    sweep(iron,gunmetal,[ring(.734,.023),ring(.804,.026),ring(.854,.016)]);
                    sweep(iron,0xd7e1ec,[[0,.825,0,.018,.012],[0,.875,0,.061,.014],
                        [0,.938,0,.051,.012],[0,1.12,0,.001,.001]],4);
                    sweep(brass,edge,[[0,.819,0,.012,.016],[0,.88,0,.012,.019],[0,1.065,0,.001,.004]],4);
                }
                flush(thrown);
                // Open gauntlet for the follow-through.
                cuff(iron,gunmetal,.034,.24,.062,.085);
                for (let j=0;j<4;j++) {
                    const u=.06+j*.038;
                    cuff(iron,j%2?0x69778c:gunmetal,u,u+.038,.074,.08);
                    cuff(brass,gold,u+.03,u+.036,.081,.081);
                }
                cuff(brass,gold,.046,.059,.067,.069);
                bead(leather,0x492c21,.008,0,.02,.059,.073,.04);
                for(let j=0;j<4;j++){
                    const y=.043-.028*j, x=-.115+.008*Math.abs(j-1);
                    sweep(leather,0x623b25,[[0,y,.01,.017],[-.056,y,.003,.015],
                        [x,y*1.4,-.025,.011],[x-.009,y*1.4,-.029,.001]],12,[0,1,0]);
                    bead(iron,gunmetal,-.046,y,.012,.022,.013,.011);
                }
                bead(leather,0x633a26,.019,.048,-.014,.018,.024,.056);
                flush(palm);
                // Keep the sleeve connected to the shoulder at full reach.
                cuff(cloth,blue,.21,.94,.081,.145);
                cuff(leather,0x412519,.267,.34,.104,.109);
                cuff(brass,gold,.269,.28,.106,.107);
                cuff(brass,gold,.33,.34,.111,.112);
                flush(assembly);
                const roll=new T.Quaternion(), up=new V(0,1,0), dir=new V();
                g.pose=(draw,age,loaded,aspect,calm)=>{
                    const smooth=v=>{v=Math.max(0,Math.min(1,v));return v*v*(3-2*v);};
                    const throwT=smooth(age/.19), follow=smooth((age-.19)/.23);
                    const returning=smooth((age-.43)/.29);
                    const wind=age<.19 ? 1-throwT : smooth(draw);
                    const extend=throwT*(1-returning);
                    const lower=follow*(1-returning);
                    const side=Math.min(.31,aspect*.255);
                    const motion=calm ? .48 : 1;
                    g.position.set(side+motion*(Math.min(.105,aspect*.08)*wind-Math.min(.155,side*.58)*extend),
                        -.18+motion*(.255*wind+.145*extend-.8*lower),
                        -.56+motion*(.14*wind-.24*extend));
                    assembly.position.set(0,0,0);
                    dir.set(-Math.min(.23,aspect*.29)+.085*wind+.1*extend,.43-.44*wind-.415*extend-.24*lower,-1).normalize();
                    g.quaternion.setFromUnitVectors(up,dir).multiply(roll.setFromAxisAngle(up,2.14+.3*wind+.04*extend));
                    palm.visible=age>=.19 && age<.48;
                    fist.visible=!palm.visible;
                    if(axe){
                        g.position.set(side+motion*(.042*wind-.19*extend),
                            -.16+motion*(.238*wind+.115*extend-.72*lower),
                            -.55+motion*(.105*wind-.26*extend));
                        g.rotation.set(-.21+motion*(.94*wind-.42*extend-.36*lower),
                            .81-.63*extend,.16-.32*wind+.1*extend,'YXZ');
                    }
                    thrown.visible=!palm.visible;
                    g.visible=g.visible && (age<.48 || loaded);
                };
            }
            flush(assembly);
            equipment.push(g);
            hands.add(g);
        }
        const bounce=new T.DirectionalLight(0xa5cfff,.68);
        bounce.position.set(2,1,3);
        hands.add(bounce);
        // The sword arm has a separate elbow. Add it after cloning the ranged grips.
        cuff(leather,0x412519,.345,.38,.105,.107);
        cuff(brass,gold,.35,.358,.108,.109);
        flush(forearm);
        const upper=new T.Group();
        wrist.add(upper);
        bead(leather,0x35241c,0,0,0,.106,.105,.105,20);
        bead(iron,gunmetal,0,-.021,0,.114,.107,.112,24);
        sweep(cloth,blue,[[0,0,0,.087],[0,.105,0,.095],[0,.24,0,.099],[0,.45,0,.11]],24);
        for(let i=0;i<3;i++){
            const y=.067+i*.058,r=.096+i*.004;
            sweep(iron,gunmetal,[[0,y,0,r],[0,y+.008,0,r+.005],[0,y+.061,0,r+.002]],24);
            sweep(brass,i===0?gold:0x946634,[[0,y,0,r+.003],[0,y+.008,0,r+.006]],24);
        }
        flush(upper);
        // Fill the shaded inner sleeve without lighting up the rest of the weapon.
        for(const part of upper.children){
            part.material=part.material.clone();
            part.material.emissive.setHex(part.material.map===steel ? 0x0c121d :
                part.material.map===wool ? 0x050d16 : part.material.map===hide ? 0x120803 : 0x251406);
        }
        equipment.upper=upper;
        equipment.wrist=wrist;
        equipment.forearm=forearm;
        return equipment;
    }
    return {create};
})();
