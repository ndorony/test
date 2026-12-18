// Kingdom Siege spell effects. All resources belong to the two renderer scenes.
// Timings use simulation time so studying freezes both the magic and its cost.
var KingdomMagic=(function(){
    'use strict';
    function create(T,scene,hands,wrist,forearm,shieldLayer,upper) {
        const clamp=x=>Math.min(1,Math.max(0,x));
        const smooth=x=>{const k=clamp(x);return k*k*(3-2*k);};
        function mesh(parent,geometry,material,x=0,y=0,z=0) {
            const m=new T.Mesh(geometry,material);
            m.position.set(x,y,z);
            parent.add(m);
            return m;
        }
        const sword=new T.Group(), hilt=new T.Group();
        hands.add(sword);
        sword.add(hilt,wrist);
        const thumb=wrist.getObjectByName('thumb');
        const gilded=new T.MeshPhongMaterial({color:0xe7ad48,specular:0xffefa2,shininess:55});
        const black=new T.MeshPhongMaterial({color:0x201537,specular:0x73588f});
        const gem=new T.MeshBasicMaterial({color:0xffcaff,toneMapped:false});
        const steel=new T.MeshPhongMaterial({color:0x76679a,specular:0xffffff,flatShading:true});
        function collar(y,r,h,mat) {
            mesh(hilt,new T.CylinderGeometry(r,r,h,12),mat,0,y);
        }
        collar(-.005,.022,.27,black);
        for(let j=-5;j<6;j++) collar(j*.022,.023,.003,gilded);
        for(const side of [-1,1]) {
            collar(side*.114,.033,.021,gilded);
            const wing=new T.Group();
            wing.position.y=.118;
            hilt.add(wing);
            for(let i=0;i<3;i++){
                const feather=mesh(wing,new T.OctahedronGeometry(1),i===1?steel:gilded,
                    side*(.09-i*.012),.023*i-.004,.001*i);
                feather.scale.set(.109-i*.009,.019,.023);
                feather.rotation.z=side*(.14+i*.22);
            }
            const hook=mesh(wing,new T.OctahedronGeometry(1),gilded,side*.179,.035);
            hook.scale.set(.014,.043,.013);
            hook.rotation.z=-side*.57;
        }
        for(const y of [.132,-.147]){
            const r=y>0?.066:.042;
            mesh(hilt,new T.OctahedronGeometry(r),gilded,0,y).scale.z=.64;
            mesh(hilt,new T.OctahedronGeometry(r*.73),black,0,y,.017).scale.z=.65;
            mesh(hilt,new T.OctahedronGeometry(r*.46),gem,0,y,.038).scale.set(.64,1,.39);
        }
        // The forging front exposes a faceted blade, its fuller and etched diamonds.
        const positions=[],uv=[],indices=[];
        for(const [height,width] of [[0,.039],[.045,.055],[.095,.044],[.82,.028],[1,.0002]]) {
            const base=positions.length/3;
            for(const k of [-1,-.78,-.28,0,.28,.78,1]){
                positions.push(k*width,.14+height*.80,.014*(1-Math.abs(k)));
                uv.push(k,height);
                const j=positions.length/3-1;
                if(base && j>base) indices.push(j-8,j-7,j,j-8,j,j-1);
            }
        }
        // Mirror the bevel so the cutting edge has thickness when seen end-on.
        const frontCount=positions.length/3;
        for(let i=0;i<frontCount;i++) positions.push(positions[i*3],positions[i*3+1],-positions[i*3+2]);
        uv.push(...uv);
        indices.push(...indices.map(i=>i+frontCount));
        const geo=new T.BufferGeometry();
        geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
        geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
        geo.setIndex(indices);
        const uniforms={front:{value:0},time:{value:0},intensity:{value:1}};
        const vertexShader=`varying vec2 v;
            void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
        const bladeMat=new T.ShaderMaterial({uniforms,vertexShader,side:T.DoubleSide,
            fragmentShader:`varying vec2 v; uniform float front,time;
            void main(){
                float d=front-v.y+.016*sin(v.x*4.+time*8.)+.008*cos(v.x*11.-time*6.);
                if(d<0.)discard;
                float x=abs(v.x);
                vec3 col=mix(vec3(.15,.05,.34),vec3(.57,.29,.89),x);
                if(x>.77)col=v.x>0.?vec3(.75,.95,1.):vec3(.64,.52,.98);
                if(x>.95)col=vec3(1.);
                float sigil=abs(x*1.4+abs(fract(v.y*11.)-.5)-.37);
                if(x<.04 || (sigil<.05 && v.y<.8))col=vec3(1.,.85,1.);
                col+=.25*pow(max(0.,sin(13.*v.y-time*3.)),6.);
                gl_FragColor=vec4(col+vec3(.7,1.,1.)*exp(-d*35.),1.);
            }`});
        const blade=mesh(sword,geo,bladeMat);
        const mist=mesh(sword,new T.PlaneGeometry(.68,1.44),new T.ShaderMaterial({
            uniforms,vertexShader,transparent:true,depthWrite:false,side:T.DoubleSide,
            fragmentShader:`varying vec2 v;uniform float front,time,intensity;
            float hash(vec2 p){return fract(sin(dot(p,vec2(17.59,67.23)))*4375.73);}
            float noise(vec2 p){
                vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
                return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
                    mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
            }
            float cloud(vec2 p){
                float a=.55,n=0.;
                for(int i=0;i<4;i++){n+=a*noise(p);p=mat2(1.62,1.23,-1.23,1.62)*p+3.;a*=.51;}
                return n;
            }
            void main(){
                vec2 p=(v-.5)*vec2(2.,1.8);p.y+=.45;
                vec2 q=p*vec2(2.7,6.)-vec2(0.,time*1.45);
                float n=cloud(q+vec2(cloud(q+time*.45),cloud(q+3.7))*2.5);
                float trail=exp(-abs(p.x)*7.)*smoothstep(-.3,.1,p.y)*(1.-smoothstep(front-.15,front+.1,p.y));
                float halo=max(0.,1.-length(vec2(p.x,p.y-front)*vec2(1.05,2.6)));
                float veil=smoothstep(.25,.84,n)*max(halo,trail*.75);
                float thread=pow(max(0.,1.-abs(p.x-.28*sin(p.y*21.-time*6.+n*3.))*6.),3.)*halo;
                vec3 tint=mix(vec3(.13,.035,.31),vec3(.71,.39,1.),n);
                tint+=vec3(.34,.64,.7)*(thread+halo*halo);
                float fade=smoothstep(0.,.09,v.y)*(1.-smoothstep(.91,1.,v.y));
                gl_FragColor=vec4(tint,fade*min(.94,veil*intensity+thread*.54+trail*.22));
            }`
        }),0,.50,.025);
        mist.renderOrder=3;
        const sparks=Array.from({length:32},(_,i)=>mesh(sword,new T.OctahedronGeometry(.004),i%3?gem:gilded));
        const ribbon=new T.PlaneGeometry(1,1,1,16);
        const band=ribbon.attributes.position,pt=new T.Vector3(),rotation=new T.Euler();
        const slash=mesh(hands,ribbon,new T.ShaderMaterial({
            vertexShader,uniforms:{fade:{value:1}},side:T.DoubleSide,transparent:true,depthWrite:false,
            fragmentShader:`varying vec2 v;uniform float fade;
                void main(){
                    float line=pow(v.x,8.);
                    gl_FragColor=vec4(mix(vec3(.45,.18,.97),vec3(.91,.84,1.),line),
                        fade*v.y*v.x*(.45+.55*line));
                }`
        }));
        slash.frustumCulled=false;
        const cuffAxis=new T.Vector3(.30,-.48,.84).normalize();
        const elbow=new T.Vector3(),inverse=new T.Quaternion();
        const handPos=new T.Vector3();
        const shoulder=new T.Vector3(), reach=new T.Vector3(), bendDirection=new T.Vector3();
        const upperAxis=new T.Vector3(0,1,0);
        // Two fixed-length links. Project the preferred elbow direction onto
        // the plane perpendicular to the shoulder-to-grip line.
        function bendArm(elapsed,index,aspect) {
            const fold=smooth(elapsed/.115)*(1-smooth((elapsed-.17)/.093));
            const cross=index===3 ? fold*smooth((elapsed-.065)/.105) : 0;
            const side=Math.min(1,aspect*1.24);
            shoulder.set((.31+.035*fold)*side,-.285+.16*fold+.03*cross,-.145-.04*fold);
            reach.subVectors(handPos,shoulder);
            const length=reach.length();
            reach.normalize();
            // Open the forearm-to-blade angle on cuts without changing thrusts.
            const cutPose=!!cuts[index];
            const open=cutPose ? smooth(elapsed/.11)*(1-smooth((elapsed-.35)/.15)) : 0;
            const retract=cutPose ? 1.27*smooth((elapsed-.065)/.105)*(1-smooth((elapsed-.17)/.08)) : 0;
            // Lead the return with the elbow outside the grip, then extend.
            const flare=cutPose ? smooth(elapsed/.065)*(1-smooth((elapsed-.19)/.10)) : 0;
            bendDirection.set(.86-.96*cross+1.12*flare,-1+.18*fold+.19*cross-.25*open+.49*flare,
                -.15-1.18*fold+retract+(index===3 ? .42 : .82)*open);
            bendDirection.addScaledVector(reach,-bendDirection.dot(reach)).normalize();
            const arm=.43, lower=.415;
            const along=(arm*arm-lower*lower+length*length)/(2*length);
            elbow.copy(shoulder).addScaledVector(reach,along)
                .addScaledVector(bendDirection,Math.sqrt(Math.max(0,arm*arm-along*along)));
            // Keep the thumb up against the guard as the edge rolls into the cut.
            const grip=cutPose ? smooth(elapsed/.13)*(1-smooth((elapsed-.35)/.15)) : 0;
            wrist.rotation.y=(index===0 ? -1.39 : index===4 ? -2.18 : -.61)*grip;
            thumb.rotation.z=-.57*grip;
            inverse.copy(sword.quaternion).multiply(wrist.quaternion).invert();
            upper.position.subVectors(elbow,handPos).applyQuaternion(inverse);
            forearm.quaternion.setFromUnitVectors(cuffAxis,reach.copy(upper.position).normalize());
            forearm.position.set(-.014,.012,-.032).applyQuaternion(forearm.quaternion);
            upper.quaternion.setFromUnitVectors(upperAxis,reach.subVectors(shoulder,elbow).normalize().applyQuaternion(inverse));
        }
        // Cut keys: seconds, hand xyz, blade pitch and lateral tilt. The hand
        // draws down to the right hip before circling up and forward.
        const drawRight=[.065,.345,-.209,-.425,-1.15,-.17];
        const overhead=[
            [0,.27,-.235,-.55,-.76,.24],
            drawRight,
            [.115,.27,-.056,-.36,-.30,-.43],
            [.17,.046,.093,-.415,1.10,-.055],
            [.207,.028,.036,-.53,.75,.065],
            [.26,.032,-.24,-.86,-1.12,.058],
            [.324,.085,-.333,-.91,-1.95,-.10],
            [.40,.25,-.296,-.55,-1.56,-.32],
            [.50,.27,-.235,-.55,-.76,.24]
        ];
        const diagonal=[
            [0,.27,-.235,-.55,-.76,.24],
            drawRight,
            [.115,.072,-.04,-.371,-.30,.54],
            [.17,-.184,.052,-.405,1.22,.64],
            [.205,-.085,.042,-.504,.85,.46],
            [.26,.26,-.19,-.90,-1.16,.50],
            [.325,.37,-.295,-.94,-1.94,-.31],
            [.41,.32,-.286,-.56,-1.35,-.48],
            [.50,.27,-.235,-.55,-.76,.24]
        ];
        // Right shoulder to lower left. Shorten the reach as the right arm
        // crosses the chest to keep the elbow bent through the follow-through.
        const rightDiagonal=[
            [0,.27,-.235,-.55,-.76,.24],
            [.065,.345,-.209,-.425,-.56,.12],
            [.115,.316,-.055,-.408,-.32,-.54],
            [.17,.254,.052,-.428,1.12,-.68],
            [.205,.178,.044,-.54,.78,-.53],
            [.26,-.19,-.17,-.77,-1.16,-.43],
            [.325,-.264,-.305,-.68,-1.98,.33],
            [.41,.085,-.305,-.52,-1.42,.69],
            [.50,.27,-.235,-.55,-.76,.24]
        ];
        const cuts=[overhead,null,null,diagonal,rightDiagonal];
        // Time-weighted cubic tangents preserve velocity through contact.
        const sample=new Float64Array(6);
        function cutPoseAt(keys,age,held,roll,form,bob,aspect) {
            let j=1;
            while(j<keys.length-1 && keys[j][0]<age) j++;
            const a=keys[j-1],b=keys[j],prev=keys[j-2],next=keys[j+1];
            const dt=b[0]-a[0],t=clamp((age-a[0])/dt),u=1-t;
            for(let i=1;i<=5;i++){
                const v0=prev ? (b[i]-prev[i])/(b[0]-prev[0]) : 0;
                const v1=next ? (next[i]-a[i])/(next[0]-a[0]) : 0;
                sample[i]=a[i]+(b[i]-a[i])*t*t*(1+2*u)+dt*t*u*(u*v0-t*v1);
            }
            const grip=smooth(age/.13)*(1-smooth((age-.35)/.15)),idle=1-grip;
            const draw=smooth(age/.065)*(1-smooth((age-.065)/.08));
            const side=held/.27;
            handPos.set(sample[1]*(side+draw*(Math.min(side,.61*aspect)-side)),sample[2]+bob*idle,sample[3]);
            rotation.set(sample[4]+.13*(form-1)*idle,.08*idle,sample[5]+(roll-.24)*idle);
            const angle=keys===overhead ? Math.PI/2 : keys===rightDiagonal ? 3*Math.PI/4 : Math.PI/4;
            pose.setFromEuler(rotation).multiply(twist.setFromAxisAngle(bladeAxis,angle*grip));
        }
        const thrusts=[
            [[.105,-.195,-.39,-1.71,.16],[.085,-.32,-.86,-1.222,.091],[.08,-.25,-.91,-1.29,.085]],
            [[.218,-.096,-.355,-1.39,.39],[.18,-.10,-.96,-1.462,.193],[.16,-.09,-.88,-1.47,.17]]
        ];
        // Fold the elbow to draw the grip in to the sternum before loading a shoulder.
        const chest=[.085,-.107,-.325,-.80,.18];
        const bladeAxis=new T.Vector3(0,1,0), twist=new T.Quaternion(), pose=new T.Quaternion();
        function strikePose(index,age,held,roll,form,bob,aspect) {
            if(cuts[index]) return cutPoseAt(cuts[index],age,held,roll,form,bob,aspect);
            const [load,hit,finish]=thrusts[index-1];
            const pull=smooth(age/.085), wind=smooth((age-.038)/.092);
            const recover=smooth((age-.35)/.15);
            const cut=clamp((age-.17)/.09)**2, follow=1-(1-clamp((age-.277)/.073))**2;
            const tuck=pull*(1-wind);
            const a=wind*(1-cut)*(1-recover), b=cut*(1-follow)*(1-recover), c=follow*(1-recover);
            const idle=1-tuck-a-b-c;
            const blend=(i,base)=>idle*base+tuck*chest[i]+a*load[i]+b*hit[i]+c*finish[i];
            handPos.set(blend(0,.27)*held/.27,blend(1,-.235+bob),blend(2,-.55));
            rotation.set(blend(3,-.89+.13*form),.08*idle,blend(4,roll));
            pose.setFromEuler(rotation);
        }
        function bladeFrame(w,aspect,calm) {
            const a=w.sword, now=w.s.time;
            sword.visible=!!a && !w.p.recovery;
            if(!sword.visible)return;
            const t=calm?0:now,age=now-a.start;
            const fade=a.fadeAt===null ? 1 : 1-smooth((now-a.fadeAt)/.48);
            const form=calm ? 1 : smooth((age-.08)/.99)*fade;
            const elapsed=calm || w.p.shotAt<a.ready ? 1 : now-w.p.shotAt;
            const swing=Math.sin(Math.PI*clamp((elapsed-.105)/.285));
            const held=Math.min(.27,aspect*.335),roll=Math.min(.24,aspect*.21);
            const bob=.009*Math.sin(t*2.4);
            const index=a.stroke||0;
            strikePose(index,elapsed,held,roll,form,bob,aspect);
            sword.position.copy(handPos);
            sword.quaternion.copy(pose);
            bendArm(elapsed,index,aspect);
            hilt.scale.setScalar(calm ? 1 : smooth(age/.34)*fade);
            uniforms.front.value=form*1.08-.035;
            uniforms.time.value=t;
            uniforms.intensity.value=form<.995 ? 1.95 : .44;
            blade.visible=form>.02;
            mist.visible=true;
            uniforms.intensity.value+=swing*1.6;
            const edge=clamp((elapsed-.105)/.285);
            slash.visible=!!cuts[index] && elapsed>.17 && edge<1;
            if(slash.visible){
                // Sample the same wrist arc backwards from the cutting edge.
                for(let j=0;j<=16;j++){
                    strikePose(index,Math.max(.17,Math.min(.35,elapsed)-j*.0045),held,roll,form,bob,aspect);
                    for(let k=0;k<2;k++){
                        pt.set(k ? .002 : .052,k ? .93 : .31,0).applyQuaternion(pose);
                        band.setXYZ(2*j+k,pt.x+handPos.x,pt.y+handPos.y,pt.z+handPos.z);
                    }
                }
                band.needsUpdate=true;
                slash.material.uniforms.fade.value=1-smooth((edge-.62)/.38);
            }
            sparks.forEach((m,i)=>{
                const angle=i*2.4+t*(2+i%6),radius=(.042+.01*(i%11))*(1.2-.42*form);
                const h=form<.995 ? form+(i%13-6)*.036 : (i/32+t*.23)%1;
                m.position.set(radius*Math.cos(angle),.14+.8*h,.05+radius*Math.sin(angle));
                m.scale.set(1,1.8+i%3,1).multiplyScalar((.65+.34*Math.sin(i+t*7))*(form<.995?2:1));
            });
        }
        // One reusable travelling wave plus small effects on affected units.
        // A translucent wash and rising motes at the edges give first-person feedback
        // even when every affected teammate is behind the player.
        const veil=mesh(hands,new T.PlaneGeometry(2,2),new T.ShaderMaterial({
            uniforms:{f:{value:0},ice:{value:0}},transparent:true,depthTest:false,depthWrite:false,
            vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
            fragmentShader:`varying vec2 v;uniform float f,ice;
                void main(){
                    vec2 p=abs(2.*v-1.);
                    float d=max(p.x,p.y);
                    float glow=pow(d,4.)*.58;
                    vec2 cell=v*vec2(24.,14.);
                    cell.y-=f*5.+sin(floor(cell.x)*154.)*8.;
                    vec2 r=abs(fract(cell)-.5);
                    float star=max(0.,1.-min(r.x*25.+r.y*4.,r.x*4.+r.y*25.));
                    vec3 hue=mix(vec3(.10,1.,.50),vec3(.31,.83,1.),ice);
                    gl_FragColor=vec4(hue+star*.7,(glow+d*d*star)*sin(f*3.14159));
                }`
        }));
        veil.frustumCulled=false;
        veil.renderOrder=5;
        const wave=new T.Group();
        scene.add(wave);
        const ringMat=new T.MeshBasicMaterial({toneMapped:false,transparent:true,depthWrite:false,side:T.DoubleSide});
        for(const r of [.93,1]) mesh(wave,new T.RingGeometry(r-.012,r,80),ringMat).rotation.x=-Math.PI/2;
        const bursts=Array.from({length:28},()=>mesh(wave,new T.OctahedronGeometry(1),ringMat));
        const frostMat=new T.MeshPhongMaterial({color:0x60dbff,emissive:0x075ca1,flatShading:true,
            transparent:true,opacity:.88,shininess:90,specular:0xffffff});
        const light=new T.MeshBasicMaterial({color:0xc3ffff});
        const leaf=new T.MeshBasicMaterial({color:0x5dffa2,toneMapped:false});
        const effects=new Map();
        function aura(unit,ice) {
            const key=unit.id, group=new T.Group();
            scene.add(group);
            effects.set(key,group);
            if(ice) {
                for(let i=0;i<9;i++){
                    const angle=i*2*Math.PI/9;
                    const shard=mesh(group,new T.OctahedronGeometry(1),i%3?frostMat:light,
                        .47*Math.cos(angle),.23,.47*Math.sin(angle));
                    shard.scale.set(.14,.55+.13*(i%4),.13);
                    shard.rotation.set(.25*Math.sin(angle),angle,-.25*Math.cos(angle));
                }
            } else {
                for(let i=0;i<7;i++) {
                    const cross=new T.Group();
                    group.add(cross);
                    mesh(cross,new T.BoxGeometry(.17,.046,.046),leaf);
                    mesh(cross,new T.BoxGeometry(.046,.17,.046),leaf);
                }
            }
            return group;
        }
        // The scutum follows the camera. The standard stays rooted in the world.
        const guard=new T.Group(), standard=new T.Group();
        shieldLayer.add(guard);
        scene.add(standard);
        // Roman scutum with a straight brass lip and curved wooden backing.
        const bronze=new T.MeshPhongMaterial({color:0x88410b,specular:0xbb8c56,shininess:48});
        const iron=new T.MeshPhongMaterial({color:0x091324,specular:0x334963,shininess:24});
        const halo=new T.MeshBasicMaterial({color:0x79edff,transparent:true,depthWrite:false});
        const oak=document.createElement('canvas');
        oak.width=1024; oak.height=256;
        const wood=oak.getContext('2d');
        const stain=wood.createLinearGradient(0,0,0,256);
        stain.addColorStop(0,'#291609');stain.addColorStop(.32,'#824523');stain.addColorStop(1,'#26120a');
        wood.fillStyle=stain;wood.fillRect(0,0,1024,256);
        for(let i=0;i<1024;i+=2){
            wood.strokeStyle=i%6?'#18070145':'#ffd27922';
            wood.beginPath();
            for(let y=0;y<=256;y+=8)
                wood.lineTo(i+3*Math.sin(i*.17+y*.04)+2*Math.sin(y*.08+i),y);
            wood.stroke();
        }
        for(let i=32;i<1024;i+=64){
            wood.fillStyle='#160b07';wood.fillRect(i,0,3,256);
            wood.fillStyle='#ffc07966';wood.fillRect(i+3,0,1,256);
        }
        const grain=new T.CanvasTexture(oak);
        grain.colorSpace=T.SRGBColorSpace;
        const timber=new T.MeshBasicMaterial({map:grain});
        function rim(x){
            return new T.Vector3(.155*x,.006*x*x,.019*x*x);
        }
        function shieldBand(offset,height,depth,mat){
            const geo=new T.PlaneGeometry(1,1,64,1);
            const {position,uv}=geo.attributes;
            for(let i=0;i<position.count;i++){
                const v=rim(2*uv.getX(i)-1);
                position.setXYZ(i,v.x,v.y-offset-height*(1-uv.getY(i)),v.z+depth);
            }
            geo.computeVertexNormals();
            mesh(guard,geo,mat);
        }
        shieldBand(0,.09,0,timber);
        const lacquer=new T.MeshPhongMaterial({color:0x240b05,specular:0x1d1009,shininess:38});
        shieldBand(0,.014,.001,lacquer);
        shieldBand(.013,.001,.0016,bronze);
        shieldBand(.0015,.00055,.0015,halo);
        shieldBand(.010,.002,.0016,bronze);
        const rail=new T.CatmullRomCurve3(Array.from({length:17},(_,i)=>rim(i/8-1)));
        mesh(guard,new T.TubeGeometry(rail,64,.0017,8,false),bronze);
        const stud=new T.SphereGeometry(.00145,10,6);
        for(let i=-9;i<=9;i++){
            const v=rim(i/10);
            mesh(guard,stud,bronze,v.x,v.y-.006,v.z+.001);
        }
        for(const sign of [-1,1]){
            const v=rim(sign*.38);
            const strap=mesh(guard,new T.BoxGeometry(.013,.068,.002),lacquer,v.x,v.y-.046,v.z+.001);
            const loop=new T.CatmullRomCurve3([new T.Vector3(v.x,v.y-.016,v.z+.002),
                new T.Vector3(v.x,v.y-.023,v.z+.009),new T.Vector3(v.x,v.y-.037,v.z+.011),
                new T.Vector3(v.x,v.y-.055,v.z+.002)]);
            mesh(guard,new T.TubeGeometry(loop,14,.003,8,false),lacquer);
            strap.rotation.y=-sign*.125;
            mesh(guard,stud,bronze,v.x,v.y-.017,v.z+.002);
        }
        const pole=new T.MeshPhongMaterial({color:0x56321c});
        mesh(standard,new T.CylinderGeometry(.031,.043,2.72,12),pole,0,-1.33);
        for(const h of [0,-.79,-2.43]) mesh(standard,new T.CylinderGeometry(.049,.049,.055,12),bronze,0,h);
        mesh(standard,new T.ConeGeometry(.045,.23,8),iron,0,-2.79).rotation.x=Math.PI;
        mesh(standard,new T.OctahedronGeometry(.067),bronze,0,.185).scale.set(1,2.25,.48);
        for(const h of [.04,.08,-.82,-2.38])
            mesh(standard,new T.TorusGeometry(.043,.009,8,16),bronze,0,h).rotation.x=Math.PI/2;
        for(const h of [-.055,-.37,-.72])
            mesh(standard,new T.TorusGeometry(.045,.008,8,16),bronze,.026,h).rotation.y=Math.PI/2;
        const cord=new T.CatmullRomCurve3([new T.Vector3(0,0,0),new T.Vector3(-.09,-.08,.04),
            new T.Vector3(-.068,-.26,.055),new T.Vector3(-.08,-.35,.055)]);
        mesh(standard,new T.TubeGeometry(cord,18,.008,6,false),bronze);
        mesh(standard,new T.CylinderGeometry(.012,.036,.116,12),bronze,-.08,-.403,.055);
        const silk=document.createElement('canvas');
        silk.width=900; silk.height=600;
        const ctx=silk.getContext('2d');
        const edge=new Path2D('M0 0 H900 L740 300 L900 600 H0 Z');
        ctx.clip(edge);
        ctx.fillStyle='#0b2453';ctx.fillRect(0,0,900,600);
        ctx.strokeStyle='#1c4271';ctx.lineWidth=3;
        for(let x=0;x<960;x+=64)for(let y=0;y<640;y+=64){
            ctx.beginPath();ctx.moveTo(x,y-32);ctx.lineTo(x+32,y);ctx.lineTo(x,y+32);ctx.lineTo(x-32,y);ctx.closePath();ctx.stroke();
        }
        const thread=ctx.createLinearGradient(0,0,140,580);
        ['#99601d','#ffeab1','#b47a28','#ffdc7c','#88531b'].forEach((c,i)=>thread.addColorStop(i/4,c));
        ctx.strokeStyle=ctx.fillStyle=thread;
        ctx.lineWidth=28;ctx.stroke(edge);
        ctx.lineWidth=5;ctx.stroke(new Path2D('M30 31 H848 L704 300 L848 569 H30 Z'));
        ctx.setLineDash([8,7]);ctx.lineWidth=3;ctx.stroke(new Path2D('M44 45 H822 L687 300 L822 555 H44 Z'));
        ctx.translate(375,300);
        for(const side of [-1,1]){
            ctx.save();ctx.scale(side,1);
            for(const path of [
                'M-2 195 L-2 39 L54 16 L94 26 L74 64 L55 71 L32 154 Z',
                'M57 31 Q67 -17 132 -6 Q112 33 57 31',
                'M38 29 C66 -54 203 -42 192 -205 Q240 -76 106 -15 L71 29 Z',
                'M105 -12 Q68 -72 101 -155 Q88 -78 124 -31 Z',
                'M149 -44 Q108 -126 147 -209 Q128 -124 165 -66 Z',
                'M193 -89 Q248 -115 260 -172 Q253 -85 175 -65 Z',
                'M202 41 L210 66 L237 75 L210 82 L202 109 L194 82 L169 75 L194 66 Z'
            ])ctx.fill(new Path2D(path));
            ctx.fillStyle='#091735';ctx.fill(new Path2D('M27 63 L57 49 L49 68 Z'));
            ctx.restore();
        }
        ctx.fill(new Path2D('M0 -214 L16 -150 L60 -130 L16 -113 L0 -44 L-16 -113 L-60 -130 L-16 -150 Z'));
        ctx.resetTransform();
        for(let i=0;i<900;i+=2){
            ctx.fillStyle=i%4?'#160c0740':'#ffdfa617';
            ctx.fillRect(i,0,1,600);ctx.fillRect(0,i,900,1);
        }
        const crest=new T.CanvasTexture(silk);
        crest.colorSpace=T.SRGBColorSpace;
        const cloth=new T.PlaneGeometry(1,1,44,18);
        const fabric=new T.MeshPhongMaterial({map:crest,side:T.DoubleSide,alphaTest:.48,shininess:6,specular:0x18130c});
        const textile=mesh(standard,cloth,fabric);
        textile.name='silk';
        textile.frustumCulled=false;
        const standards=[standard];
        function support(w,aspect,calm,entry) {
            const now=w.s.time, rest=entry || w.p.recovery>0;
            shieldLayer.visible=!rest && w.p.shield>0;
            for(const model of standards) if(model) model.visible=false;
            if(shieldLayer.visible){
                const t=now-(w.shieldAt??-10);
                const lift=calm?1:smooth(t/.3)*smooth(w.p.shield/.32);
                const settle=calm?1:smooth((t-.48)/.54);
                // Raise to just under the reticle, then brace against the lower frame.
                // Leave more room for the shaft and fingers while drawing.
                const released=w.flight?.kit===0 ? 1-smooth((now-w.flight.start-.18)/.38) : 0;
                const aim=w.slot===0 && !w.sword ? Math.max(smooth(w.draw),released) : 0;
                guard.scale.set(Math.min(1.35,aspect*.54),1,1);
                guard.position.set(0,-.037-.016*settle-.006*aim-.066*(1-lift),-.128);
                guard.rotation.x=.14*(1-lift);
                halo.opacity=calm ? .85 : .72+.26*Math.sin(now*5);
            }
            if(entry)return;
            for(let index=0;index<w.s.zones.length;index++){
                const flag=w.s.zones[index].standard;
                if(!flag || now>=flag.until+(flag.hp?0:.65)) continue;
                if(!standards[index]){
                    const copy=standard.clone();
                    copy.getObjectByName('silk').geometry=cloth.clone();
                    standards[index]=copy;
                    scene.add(copy);
                }
                const model=standards[index];
                model.visible=true;
                const t=now-flag.start,end=flag.until-now;
                const fall=flag.hp?0:smooth(-end/.49);
                const hit=now-(flag.lastHit??-10);
                const plunge=calm?1:smooth(t/.32);
                const open=calm?1:smooth((t-.16)/.46);
                const wobble=calm?0:Math.sin(Math.max(0,t-.32)*27)*Math.exp(-7*Math.max(0,t-.32));
                const size=calm?1:smooth((end+(flag.hp?0:.65))/.32);
                const tilt=calm?0:.24*(1-plunge)+.045*wobble+1.52*fall+.09*Math.sin(hit*29)*Math.exp(-hit*7);
                model.scale.setScalar(size);
                model.rotation.set(0,Math.PI-flag.yaw,tilt,'YXZ');
                model.position.set(0,2.58*size,0).applyQuaternion(model.quaternion);
                model.position.x+=flag.x;model.position.z+=flag.z;
                model.position.y+=flag.y+1.12*(1-plunge);
                const fabricGeo=model.getObjectByName('silk').geometry;
                const {position,uv}=fabricGeo.attributes;
                for(let i=0;i<position.count;i++){
                    const u=uv.getX(i),v=uv.getY(i),phase=11*u+1.2*v-(calm?0:now*4.7);
                    const fold=.056*Math.sin(phase*1.94+v*3)+.115*Math.sin(phase);
                    position.setXYZ(i,.048+1.12*u*(.04+.96*open),.765*(v-1)+u*(.037*Math.sin(phase)-.09)-.08*Math.sin(Math.PI*u),
                        (.35+.65*u)*fold*Math.min(1,u*10));
                }
                position.needsUpdate=true;
                fabricGeo.computeVertexNormals();
            }
        }
        // The ground seal outlives the initial wave and can coexist with healing.
        const seal=mesh(scene,new T.PlaneGeometry(2,2),new T.ShaderMaterial({
            uniforms:{radius:{value:1},opacity:{value:1}},vertexShader,
            transparent:true,depthWrite:false,side:T.DoubleSide,
            fragmentShader:`varying vec2 v;uniform float radius,opacity;
            void main(){
                vec2 p=2.*v-1.;
                float r=length(p);
                if(r>radius)discard;
                float a=atan(p.y,p.x);
                float rim=1.-smoothstep(.004,.024,abs(radius-r));
                float branch=abs(sin(18.*a+sin(40.*r+sin(7.*a))*.18));
                float ice=1.-smoothstep(.01,.06,branch);
                float rings=1.-smoothstep(.001,.006,abs(r-.94));
                gl_FragColor=vec4(mix(vec3(.12,.58,.89),vec3(.74,.99,1.),max(rim,ice)),
                    opacity*(.18+.7*rim+.28*ice+.5*rings));
            }`
        }));
        seal.rotation.x=-Math.PI/2;
        function draw(w,aspect,calm,entry,camera) {
            const f=w.frost;
            seal.visible=!!f && !entry && f.until>w.s.time;
            if(seal.visible){
                seal.position.set(f.x,f.y+.045,f.z);
                seal.scale.setScalar(f.radius);
                seal.material.uniforms.radius.value=calm?1:1-(1-clamp((w.s.time-f.start)/.96))**2;
                seal.material.uniforms.opacity.value=calm?1:smooth((f.until-w.s.time)/.45);
            }
            support(w,aspect,calm,entry);
            const now=w.s.time,spell=w.spell;
            sword.visible=wave.visible=slash.visible=veil.visible=false;
            for(const g of effects.values()) g.visible=false;
            if(entry)return;
            bladeFrame(w,aspect,calm);
            if(spell && now-spell.start<.96){
                const f=(now-spell.start)/.96, ice=spell.kind==='frost';
                veil.visible=!calm;
                veil.material.uniforms.f.value=f;
                veil.material.uniforms.ice.value=ice?1:0;
                wave.visible=true;
                wave.position.set(spell.x,spell.y+.1,spell.z);
                wave.scale.setScalar(calm?3:1+(ice?15:9)*(1-(1-f)**2));
                ringMat.color.setHex(ice?0x70ccff:0x4ffb91);
                ringMat.opacity=.86*(1-f*f);
                bursts.forEach((m,i)=>{
                    const a=i*Math.PI/14;
                    m.position.set(Math.cos(a),calm ? .07 : .015+f*(.08+i%5*.024),Math.sin(a));
                    m.scale.set(.012,.038+.013*(i%4),.012);
                    m.rotation.z=ice ? .3 : 0;
                });
            }
            for(const b of w.s.bots) {
                const ice=b.frozenUntil>now && b.stun>0;
                if(b.down || (!ice && !(b.healedUntil>now)))continue;
                const g=effects.get(b.id)||aura(b,ice);
                g.visible=true;
                g.position.set(b.x,b.y,b.z);
                if(ice) {
                    g.scale.y=calm?1:smooth((5-b.frozenUntil+now)*4)*smooth((b.frozenUntil-now)*3);
                } else g.children.forEach((m,i)=>{
                    const f=calm ? .65 : 1-(b.healedUntil-now)/1.2,a=i*2.4+f*2;
                    m.position.set(.58*Math.sin(a),.25+f*1.6+(i%3)*.28,.58*Math.cos(a));
                    m.quaternion.copy(camera.quaternion);
                    m.scale.setScalar(Math.sin(f*Math.PI));
                });
            }
        }
        return {draw};
    }
    return {create};
})();
