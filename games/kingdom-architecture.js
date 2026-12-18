/* Kingdom Siege. Original procedural masonry, shingles, heraldry and timber.
 * The simulation supplies every footprint. Bake static geometry in spatial
 * batches so distant streets can be culled without one draw per detail. */
var KingdomArchitecture = (function () {
    'use strict';
    function build(T, scene, map) {
        let seed = 78342;
        const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
        const pick = a => a[Math.floor(rnd()*a.length)];
        const tau = 2*Math.PI;
        const ink = 0x281e1a, oak = 0x795036, brass = 0xe8ac51, slate = 0x425266;
        const stone = 0xc9bdab, trim = 0xe4d7bc, bone = 0xffe9ba, blue = 0x254976, red = 0x963329;
        const grey = n => 'rgb('+n+','+n+','+n+')';

        // Tileable fractal noise over offset courses. Texture density is in
        // metres rather than fitted to each individual wall or roof.
        let mineralNoise;
        function surface(type) {
            const canvas = document.createElement('canvas');
            canvas.width = canvas.height = 512;
            const c = canvas.getContext('2d'), shingles = type==='shingle', wood = type==='wood';
            c.fillStyle = '#646464';
            c.fillRect(0,0,512,512);
            if (type==='crest') {
                c.fillStyle='#faf4e4'; c.fillRect(0,0,512,512);
                c.fillStyle='#103464'; c.fillRect(5,0,502,512);
                c.strokeStyle='#ebbd63'; c.lineWidth=6; c.strokeRect(24,12,464,488);
                // A white hart with branching antlers and a seven-point coronet.
                c.translate(256,208);
                c.fillStyle='#fcd578';
                for(const side of [-1,1]){
                    c.save(); c.scale(side,1);
                    c.fill(new Path2D('M-1 92 L14 87 23 59 51 36 41 14 99 -4 55 -8 28 -2 -1 -6 Z'));
                    c.fill(new Path2D('M20 0 Q30 -23 93 -37 Q166 -52 197 -115 L155 -78 163 -137 139 -71 86 -55 111 -149 84 -104 75 -136 68 -92 65 -51 37 -35 20 -72 20 -30 0 -7Z'));
                    c.fill(new Path2D('M0 152 L0 264 48 186 10 211 18 166Z'));
                    c.fillStyle='#112a4f'; c.fill(new Path2D('M12 31 L33 22 24 34Z'));
                    c.restore();
                }
                c.fill(new Path2D('M-44 -112 L-60 -160 -33 -141 -18 -165 0 -140 18 -165 33 -141 60 -160 44 -112Z'));
                c.fillRect(-44,-106,88,7);
            } else if(type==='plaster') {
                c.fillStyle='#e7e7e7'; c.fillRect(0,0,512,512);
            } else if(wood) {
                c.fillStyle='#bcbcbc'; c.fillRect(0,0,512,512);
                for(let i=0;i<425;i++){
                    const y=rnd()*512;
                    c.strokeStyle=grey(130+rnd()*109); c.lineWidth=rnd()*2;
                    c.beginPath(); c.moveTo(0,y); c.bezierCurveTo(130,y+rnd()*7,356,y-rnd()*7,512,y); c.stroke();
                }
            } else {
                const h = shingles?32:64;
                for(let j=0;j<512/h;j++){
                    const n=shingles?13:pick([4,5,6]), step=512/n;
                    let last = j%2 ? -step/2 : 0;
                    for(let i=0;i<=n;i++){
                        const x=last;
                        last+=step*(1+(shingles?0:(rnd()-.5)*.32));
                        if(i===n-1) last=(j%2 ? 512-step/2:512);
                        const y=j*h, w=last-x, a=shingles?1:2;
                        const tone=shingles?158+rnd()*90:174+rnd()*58;
                        const g=c.createLinearGradient(0,y,0,y+h);
                        g.addColorStop(0,grey(tone*(shingles?.48:.96)));
                        g.addColorStop(.09,grey(tone*(shingles?.7:1.1)));
                        g.addColorStop(.87,grey(tone));
                        g.addColorStop(1,grey(tone*.72));
                        c.fillStyle=g; c.beginPath();
                        c.roundRect(x+a,y+a,w-2*a,h-2*a,shingles?[1,1,6,6]:3+rnd()*5); c.fill();
                    }
                }
            }
            const img=c.getImageData(0,0,512,512), pixels=img.data;
            const reuse=mineralNoise && !wood;
            const field = reuse || new Float32Array(512*512);
            for(let size=4;!reuse && size<=512;size*=2){
                const rows=wood?Math.min(512,size*4):size;
                const cols=wood?Math.max(1,size/8):size;
                const noise=Float32Array.from({length:cols*rows},()=>rnd()-.5);
                for(let j=0,k=0;j<512;j++){
                    const v=j*rows/512, row=Math.floor(v), dy=v-row;
                    const p=row*cols,q=((row+1)%rows)*cols;
                    for(let i=0;i<512;i++,k++){
                        const u=i*cols/512, a=Math.floor(u), b=(a+1)%cols, dx=u-a;
                        field[k]+=((noise[p+a]*(1-dx)+noise[p+b]*dx)*(1-dy)+(noise[q+a]*(1-dx)+noise[q+b]*dx)*dy);
                    }
                }
            }
            if(!wood) mineralNoise=field;
            for(let k=0;k<field.length;k++){
                const delta=field[k]*(type==='crest'?9:type==='plaster'?17:24);
                for(let i=0;i<3;i++) pixels[k*4+i]+=delta;
            }
            c.putImageData(img,0,0);
            const tex=new T.CanvasTexture(canvas);
            tex.encoding=T.sRGBEncoding;
            tex.wrapS=tex.wrapT=T.RepeatWrapping;
            tex.anisotropy=4;
            return tex;
        }
        const materials = {};
        for(const name of ['rock','wood','shingle','crest','plaster','plain','light']){
            const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.9});
            if(name==='light'){
                mat.emissive.setHex(0xff9b36); mat.emissiveIntensity=1.8;
            } else if(name!=='plain'){
                mat.map=surface(name);
                if(name!=='crest'){
                    mat.bumpMap=mat.map; mat.bumpScale=name==='rock'?.048:.018;
                }
            }
            materials[name]=mat;
        }

        const cube = new T.BoxGeometry(), shapes=new Map(), groups=new Map();
        const v=new T.Vector3(), n=new T.Vector3(), color=new T.Color(), rotation=new T.Euler();
        let district=0;
        function emit(shape,x,y,z,w,h,d,col,mat='plain',yaw=0,roll=0,tilt=0){
            const key=district+mat;
            if(!groups.has(key)) groups.set(key,{fallback:typeof district==='string'?district:'',mat,pos:[],norm:[],uv:[],rgb:[],index:[]});
            const b=groups.get(key), offset=b.pos.length/3;
            const a=shape.attributes;
            rotation.set(tilt,yaw,roll,'YXZ');
            color.setHex(col).convertSRGBToLinear();
            const textureScale=mat==='wood'?2.4:mat==='shingle'?3.7:4;
            for(let i=0;i<a.position.count;i++){
                v.fromBufferAttribute(a.position,i);
                n.fromBufferAttribute(a.normal,i);
                const u=a.uv.getX(i), t=a.uv.getY(i);
                if(mat==='crest') b.uv.push(u,t);
                else if(shape===cube) {
                    const width=Math.abs(n.x)>.5?d:w, height=Math.abs(n.y)>.5?d:h;
                    if(mat==='wood' && height>width) b.uv.push(t*height/textureScale,u*width/textureScale);
                    else b.uv.push(u*width/textureScale,t*height/textureScale);
                } else b.uv.push(u*Math.max(1,Math.round(w*Math.PI/textureScale)),t*h/textureScale);
                v.set(v.x*w,v.y*h,v.z*d).applyEuler(rotation);
                n.set(n.x/w,n.y/h,n.z/d).normalize().applyEuler(rotation);
                b.pos.push(v.x+x,v.y+y,v.z+z);
                b.norm.push(n.x,n.y,n.z);
                const shade=.72+.28*Math.min(1,Math.max(0,(v.y+y)*.82));
                b.rgb.push(color.r*shade,color.g*shade,color.b*shade);
            }
            for(let i=0;i<shape.index.count;i++) b.index.push(offset+shape.index.getX(i));
        }
        const box=(...a)=>emit(cube,...a);
        function round(x,y,z,r,h,c,mat='plain',top=1,sides=16){
            const key=top+':'+sides;
            if(!shapes.has(key)) shapes.set(key,new T.CylinderGeometry(.5*top,.5,1,sides,1,false,Math.PI/sides));
            emit(shapes.get(key),x,y,z,2*r,h,2*r,c,mat);
        }
        function lamp(x,y,z){
            box(x,y,z,.23,.35,.23,0xffac38,'light');
            for(const k of [-1,1]){
                box(x+k*.115,y,z,.032,.4,.26,ink);
                box(x,y+.2*k,z,.31,.056,.31,ink);
            }
            round(x,y+.31,z,.23,.2,ink,'plain',0,4);
        }
        function standard(x,y,z,h,team){
            round(x,y+h/2,z,.052,h,oak,'wood',1,6);
            round(x,y+h+.14,z,.13,.35,brass,'plain',0,6);
            for(let i=0;i<10;i++){
                const f=i/10;
                box(x+.11+i*.218,y+h-.79+.16*f,z+Math.sin(f*5)*.16,.245,1.22-.42*f,.04,team,'plain',-.32*Math.cos(f*5));
                box(x+.11+i*.218,y+h-.22-.05*f,z+Math.sin(f*5)*.16,.245,.045,.055,brass,'plain',-.32*Math.cos(f*5));
            }
        }
        function tower(x,z,h){
            const gate=z===-8 && (x===4||x===-6);
            const height=h+(gate?1.75:z===-63?3:0);
            round(x,height/2,z,2.48,height,stone,'rock');
            round(x,.7,z,2.73,1.4,0x9f9787,'rock',.92);
            for(const y of [1.47,height-3.45,height-1.48,height-.12])
                round(x,y,z,y>height-1?2.96:2.58,.22,trim,'rock');
            round(x,height-.7,z,2.89,1.12,stone,'rock');
            for(let j=0;j<16;j++){
                const a=tau*j/16, dx=Math.sin(a), dz=Math.cos(a);
                box(x+dx*2.56,height-1.52,z+dz*2.56,.41,.69,.49,trim,'rock',a);
                box(x+dx*2.64,height+.37,z+dz*2.64,.57,.87,.5,stone,'rock',a);
                box(x+dx*2.64,height+.84,z+dz*2.64,.65,.13,.58,trim,'rock',a);
                if(j%2===1) {
                    box(x+dx*2.47,height-2.52,z+dz*2.47,.34,1.08,.09,ink,'plain',a);
                    box(x+dx*2.5,height-3.1,z+dz*2.5,.53,.1,.2,trim,'rock',a);
                    box(x+dx*2.5,height-1.96,z+dz*2.5,.48,.17,.2,trim,'rock',a,Math.PI/4);
                }
            }
            const spire=gate?6.9:4.8;
            round(x,height+.81,z,2.26,1.68,oak,'wood');
            round(x,height+1.48,z,3.07,.58,slate,'shingle',.79);
            round(x,height+1.2+spire/2,z,2.72,spire,slate,'shingle',.048);
            round(x,height+1.13,z,3.1,.12,ink,'wood');
            round(x,height+1.34+spire,z,.2,.45,brass,'plain',.51);
            standard(x,height+1.5+spire,z,2.85,z===-8?blue:red);
            for(const side of [-1,1]){
                const f=z+side*2.55;
                box(x,4.08,f,1.61,3.92,.08,0xffffff,'crest',side>0?0:Math.PI);
                box(x,6.06,f,2.03,.096,.12,brass);
                for(const dx of [-1,1]) box(x+dx*.78,4.08,f,.045,3.92,.105,brass);
            }
        }


        function curtain(b) {
            const {x,z,w,d,h,y0}=b, across=w>d;
            const length=across?w:d, depth=across?d:w, angle=across?0:Math.PI/2;
            const section=(i,y,k,width,height,thick,col,mat,roll=0)=>
                box(x+(across?i:k),y,z+(across?k:-i),width,height,thick,col,mat,angle,roll);
            section(0,(h+y0)/2,0,length,h-y0,depth,stone,'rock');
            section(0,h-.15,0,length+.03,.28,depth+.21,trim,'rock');
            if(!y0) {
                section(0,.42,0,length,.84,depth+.27,0x9d9385,'rock');
                section(0,2.9,0,length,.15,depth+.13,trim,'rock');
            }
            const count=Math.floor(length/1.45);
            for(const face of [-1,1]){
                for(let i=0;i<count;i++){
                    const t=((i+.5)/count-.5)*length, edge=face*(depth/2-.18);
                    // Leave the simulation's two ramp landings open.
                    if (across && z===-8 && Math.abs(x+t-(face>0?11:-13))<2.6) continue;
                    section(t,h+.32,edge,.87,.66,.47,stone,'rock');
                    section(t,h+.69,edge,.95,.11,.57,trim,'rock');
                    section(t,h-.51,edge+face*.26,.36,.44,.34,stone,'rock');
                    if(!y0 && i%3===1) {
                        section(t,1.67,edge+face*.18,.74,3.34,.64,stone,'rock');
                        section(t,3.32,edge+face*.18,.87,.22,.77,trim,'rock');
                        section(t,.48,edge+face*.18,.97,.96,.97,0x968979,'rock');
                    }
                }
            }
            if (!y0) return;
            // Layered voussoirs, recessed portcullis and a raised gatehouse.
            const y=h+1.3;
            // Leave an open corridor above the arch for the wall walk.
            for(const side of [-1,1]) section(0,y,side*1.59,5.62,2.65,.34,stone,'rock');
            section(0,h+2.6,0,5.85,.19,3.84,trim,'rock');
            for(const side of [-1,1]){
                for(let i=-5;i<=5;i++){
                    const a=i*.18;
                    section(3.38*Math.sin(a),.03+3.48*Math.cos(a),2*side,.61,.58,.52,i%2?trim:stone,'rock',-a);
                }
                for(let i=-2;i<=2;i++){
                    section(i*1.09,y,.01+1.82*side,.38,1.43,.17,ink,'plain');
                    section(i*1.09,y-.78,.01+1.82*side,.59,.14,.29,trim,'rock');
                    section(i*1.09,y+.74,.01+1.82*side,.39,.39,.21,ink,'plain',Math.PI/4);
                }
                section(0,h+.28,2.24*side,1.27,1.27,.28,ink,'wood',Math.PI/4);
                section(0,h+.28,2.41*side,1.11,1.11,.13,brass,'plain',Math.PI/4);
                section(0,h+.28,2.49*side,.95,.95,.08,blue,'plain',Math.PI/4);
                for(let i=-1;i<=1;i++) section(.21*i,h+.3,2.54*side,.145,i?.36:.54,.06,brass,'plain',i*-.22);
                for(let i=0;i<5;i++)
                    section(1.15*i-2.3,h+3,1.48*side,.68,.7,.56,stone,'rock');
                for(const sign of [-1,1]){
                    section(2.54*sign,1.6,2*side,.59,3.2,.59,stone,'rock');
                    section(2.54*sign,2.69,2*side,.78,.19,.75,trim,'rock');
                    lamp(x+sign*2.53,2.32,z+2.47*side);
                }
            }
        }

        function roof(x,z,w,d,h,finish){
            // Rise of the roof scaled to the narrow dimension of the building.
            const along=w>d, span=along?d:w, len=along?w:d;
            const rise=Math.min(4,span*.49), a=Math.atan2(2*rise,span);
            const place=(u,y,v,width,height,depth,col,mat,rot=0,tilt=0)=>
                box(x+(along?u:v),y,z+(along?v:-u),width,height,depth,col,mat,along?0:Math.PI/2,rot,tilt);
            place(0,h,0,len+.44,.25,span+.46,ink,'wood');
            for(const side of [-1,1]){
                const length=Math.hypot(span/2,rise)+.77;
                place(0,h+rise/2-.12,side*(span/4+.1),len+.95,.21,length,finish,'shingle',0,a*side);
                place(0,h-.31,side*(span/2+.44),len+1,.25,.16,oak,'wood');
                // Half-timbered gable. Horizontal overlapping boards fill the triangle.
                for(let j=0;j<14;j++){
                    const ratio=(j+.5)/14;
                    place(side*(len/2-.06),h+rise*ratio,0,.18,rise/14+.01,span*(1-ratio),0xad8059,'wood');
                }
                place(side*(len/2+.1),h+rise/2,0,.19,rise,.19,ink,'wood');
                place(side*(len/2+.12),h+rise*.37,0,.13,.85,.63,ink,'plain');
                place(side*(len/2+.19),h+rise*.37,0,.07,.67,.42,0xffb669,'light');
                place(side*(len/2+.26),h+rise*.37,0,.07,.7,.065,oak,'wood');
                for(const sign of [-1,1]){
                    place(side*(len/2+.45),h+rise/2-.12,sign*(span/4+.1),.18,.29,length,oak,'wood',0,a*sign);
                    place(side*(len/2+.17),h+rise*.18,sign*span*.27,.16,rise*.36,.16,ink,'wood');
                }
            }
            place(0,h+rise,0,len+1.16,.28,.34,ink,'wood');
            const chimney=h+rise+.43;
            place(len*.28,chimney-1.2,.86,.74,2.42,.73,stone,'rock');
            place(len*.28,chimney,.86,.9,.22,.88,trim,'rock');
            place(len*.28,chimney+.14,.86,.64,.11,.61,ink,'plain');
        }
        function cottage(b){
            const {x,z,w,d,h}=b;
            box(x,h/2,z,w,h,d,pick([0xe2ceb0,0xcdaa86,0xf1d5a4]),'plaster');
            box(x,.33,z,w+.22,.66,d+.22,stone,'rock');
            for(const y of [.69,2.36,h-.09]) box(x,y,z,w+.28,.19,d+.28,0x5d3926,'wood');
            for(let i=0;i<4;i++){
                const a=i*Math.PI/2, sn=Math.sin(a), cs=Math.cos(a);
                const width=i%2?d:w, depth=i%2?w:d;
                const panel=(u,y,k,l,H,D,col,mat='wood',roll=0)=>{
                    const v=depth/2+k;
                    box(x+u*cs+v*sn,y,z-u*sn+v*cs,l,H,D,col,mat,a,roll);
                };
                for(const side of [-1,1]){
                    panel(side*(width/2-.09),h/2,.046,.22,h,.19,ink);
                    panel(side*width*.155,h/2,.05,.16,h,.18,oak);
                    panel(side*width*.334,1.54,.065,width*.36,.14,.11,oak,'wood',side*.49);
                }
                for(const f of [-.33,0,.33]){
                    const u=f*width;
                    panel(u,3.16,.038,1.04,1.27,.15,ink);
                    panel(u,3.15,.12,.79,1.02,.065,rnd()>.48?0xf7ac5a:0x373435,rnd()>.76?'light':'plain');
                    panel(u,3.14,.18,.072,1.04,.06,oak);
                    panel(u,3.14,.18,.87,.073,.07,oak);
                    panel(u,2.57,.15,1.29,.13,.39,oak);
                    for(const side of [-1,1]) panel(u+.56*side,3.13,.14,.28,1.01,.1,0x68412d);
                }
                if (i%2) {
                    panel(0,1.42,.09,1.33,1.56,.16,ink);
                    panel(0,1.42,.18,1.1,1.29,.05,0x523c2f);
                    for(let j=-2;j<=2;j++) panel(j*.21,1.42,.24,.045,1.33,.06,ink);
                    panel(0,.88,.34,1.42,.36,.48,oak);
                    panel(0,.98,.36,1.48,.08,.5,ink);
                    for(let j=-4;j<=4;j++){
                        const hg=1.13+rnd()*.15;
                        panel(j*.14,hg,.38,.18,.32,.23,pick([0x446331,0x63843a,0x3a5632]),'plain',rnd()-.5);
                        panel(j*.14,hg+.12,.49,.12,.1,.11,pick([0xbc4738,0xeeac34,0xe6bf8e]),'plain',rnd());
                    }
                    continue;
                }
                panel(0,1.08,.15,1.45,2.16,.14,ink);
                for(let j=-3;j<=3;j++) panel(j*.178,1.03,.235,.168,2.04,.07,oak);
                for(const y of [.39,1.69]) panel(0,y,.291,1.16,.1,.07,ink,'plain');
                panel(.39,1.05,.32,.11,.11,.11,brass,'plain');
                if(!i) {
                    lamp(x+1.21,1.77,z+d/2+.26);
                    box(x,2.31,z+d/2+.44,2.08,.11,.95,0x813d2d,'shingle',0,0,.28);
                    box(x,2.17,z+d/2+.9,2.14,.13,.09,oak,'wood');
                    for(const side of [-1,1])
                        box(x+side*.82,1.97,z+d/2+.46,.095,.092,.87,oak,'wood',0,0,-.59);
                }
            }
            roof(x,z,w,d,h,pick([0x914733,0xc6603e,0x764437,0x6e7376]));
        }

        function cargo(x,z,w,d,h){
            box(x,h/2,z,w,h,d,0xaa744a,'wood');
            for(const face of [-1,1]){
                for(const edge of [-1,1]){
                    box(x+edge*(w/2-.057),h/2,z+face*d/2,.125,h,.15,oak,'wood');
                    box(x,h/2+edge*(h/2-.072),z+face*d/2,w,.14,.15,oak,'wood');
                    box(x+face*w/2,h/2+edge*(h/2-.072),z,.15,.14,d,oak,'wood');
                }
                box(x,h/2,z+face*(d/2+.04),Math.hypot(w-.16,h-.22),.14,.09,0x9e653a,'wood',0,Math.atan2(h-.22,w-.16));
                box(x+face*(w/2+.04),h/2,z,Math.hypot(d-.16,h-.22),.14,.09,0x9e653a,'wood',Math.PI/2,Math.atan2(h-.22,d-.16));
            }
        }
        function stall({x,z,w,d}){
            const textile=pick([0x7d3026,0x354a52,0x4d5b44,0x8e5736]);
            cargo(x,z,w,d,.88);
            for(const edge of [-1,1]){
                for(const side of [-1,1]){
                    box(x+edge*1.56,1.19,z+side*.88,.104,2.48,.104,oak,'wood');
                }
                box(x+edge*1.56,2.48,z,.15,.15,2.59,ink,'wood',0,0,.18);
            }
            for(let i=-4;i<=4;i++){
                const c=i%2?textile:0xddc697;
                box(x+i*.431,2.54,z,.436,.071,2.68,c,'plaster',0,0,.18);
                box(x+i*.431,2.12,z+1.296,.433,.38,.055,c,'plaster');
                box(x+i*.431,1.95,z+1.296,.304,.304,.053,c,'plaster',0,.785);
            }
            for(let j=-1;j<=1;j++){
                box(x+j*1.05,1.014,z+.47,.96,.23,.78,oak,'wood');
                for(let i=0;i<12;i++){
                    round(x+j*1.05+(i%4-1.5)*.192,1.18+rnd()*.074,z+.3+Math.floor(i/4)*.2,.085,.155,
                        pick([[0xaf3726,0xc84c34],[0xeab234,0xdf8228],[0x86a04c,0x6b923f]][j+1]),'plaster',.82,9);
                }
            }
        }
        function mill({x,z,h}){
            round(x,h*.5,z,2.27,h,trim,'rock',.71);
            for(const y of [1.2,4.92,7.48]){
                round(x,y,z,2.39-y*.079,.23,oak,'wood');
            }
            round(x,h+1.2,z,2.29,2.98,0x773f30,'shingle',.07);
            box(x,1.11,z+2.1,1.22,2.22,.15,ink,'wood');
            box(x,5.7,z+2.08,.32,.32,.8,ink,'wood');
        }


        function ramp(r) {
            const center=(r.x0+r.x1)/2, width=r.x1-r.x0;
            const dz=r.z1-r.z0, rise=r.h1-r.h0, run=Math.hypot(dz,rise);
            const angle=Math.atan2(-rise,dz), count=Math.ceil(run/.48);
            const pitch=run/count, step=dz/count;
            const beam=(x,y,z,w,h,d,c,mat='wood')=>box(x,y,z,w,h,d,c,mat,0,0,angle);
            const midZ=(r.z0+r.z1)/2, midY=(r.h0+r.h1)/2;
            // Cross-cut oak planks attached to three longitudinal stringers.
            // Their top faces follow the exact slope used by the simulation.
            for(const side of [-1,0,1])
                beam(center+side*(width/2-.26),midY-.265,midZ,.31,.31,run,ink);
            for(let i=0;i<count;i++){
                const t=(i+.5)/count, z=r.z0+t*dz, y=r.h0+t*rise;
                beam(center,y-.056,z,width,.115,pitch-.009,pick([0xa3754b,0x915f3a,0xb07a50,0x92643e]));
                for(const side of [-1,1]){
                    const x=center+side*(width/2-.26);
                    round(x,y+.028,z,.046,.025,0x463930,'plain',.69,6);
                    if(i%4!==1 || y<.68) continue;
                    box(x,(y-.32)/2,z,.29,y-.32,.3,oak,'wood');
                    box(x,.14,z,.47,.28,.46,stone,'rock');
                    box(x,y-.51,z,.32,.091,.33,0x413b39);
                    if(y<1.3) continue;
                    const along=Math.sign(rise);
                    box(x,y-.79,z+step*along,.16,.18,1.48,oak,'wood',0,0,-along*.77);
                }
            }
            for(const side of [-1,1]){
                const x=center+side*(width/2-.056);
                beam(x,midY-.07,midZ,.115,.25,run,0x67442f);
                for(let j=0;j<5;j++){
                    const t=(j+.5)/5;
                    beam(x,r.h0+rise*t-.064,r.z0+dz*t,.14,.27,.15,0x554943,'plain');
                }
            }
        }
        for(const r of map.ramps || []) {
            district=Math.floor(((r.z0+r.z1)/2+86)/42);
            ramp(r);
        }
        for(const b of map.blocks) {
            if(b.hide||b.kind==='mast') continue;
            const {x,z,w,d,h,y0,kind}=b;
            district=KingdomModels.modelFor(b)||Math.floor((z+86)/42);
            switch(kind){
            case 'wallWalk': curtain(b); break;
            case 'tower': tower(x,z,h); break;
            case 'house': cottage(b); break;
            case 'stall': stall(b); break;
            case 'mill': mill(b); break;
            case 'well':
                round(x,.51,z,1,1,stone,'rock');
                round(x,1,z,1.1,.18,trim,'rock');
                round(x,1.1,z,.89,.035,0x163541);
                for(const sign of [-1,1]){
                    box(x+sign*.91,1.82,z,.16,2.06,.17,oak,'wood');
                    box(x,2.61,z+sign*.37,2.54,.16,1.17,0x884635,'shingle',0,0,.62*sign);
                }
                box(x,2.17,z,2.27,.18,.18,ink,'wood');
                break;
            case 'wall': case 'bunker':
                box(x,(h+y0)/2,z,w,h-y0,d,stone,'rock');
                box(x,h-.17,z,w+.055,.24,d+.055,oak,'wood');
                if(y0) box(x,y0+.117,z,w,.23,d+.14,ink,'wood');
                break;
            case 'roof':
                box(x,(h+y0)/2,z,w,h-y0,d,oak,'wood');
                roof(x,z,w,d,h,z<-70?slate:0x814734);
                break;
            case 'forcefield':
                for(let i=-5;i<=5;i++) box(x+i*.74,h*.72,z,.106,h*.56,.105,ink,'wood');
                for(let j=0;j<3;j++) box(x,h-.4-j,z,w,.146,.132,ink,'wood');
                break;
            case 'barrier':
                for(let j=-1;j<=1;j++) {
                    box(x,h*.51,z+j*.19,w,.85,.18,oak,'wood');
                    box(x+j*1.38,.56,z,.144,1.12,d,0x604027,'wood');
                    box(x+j*1.38,.76,z,.161,.18,d+.03,0x313432);
                }
                for(let i=-7;i<=7;i++) box(x+i*.211,.54,z+.296,.201,.81,.082,pick([0xba8853,0x936039,0xa37549]),'wood');
                break;
            default: cargo(x,z,w,d,h);
            }
        }
        for(const {fallback,mat,pos,norm,uv,rgb,index} of groups.values()){
            const geo=new T.BufferGeometry();
            geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
            geo.setAttribute('normal',new T.Float32BufferAttribute(norm,3));
            geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
            geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
            geo.setIndex(index);
            const mesh=new T.Mesh(geo,materials[mat]);
            mesh.userData.fallback=fallback;
            mesh.name='Kingdom • '+mat;
            mesh.receiveShadow=mesh.castShadow=true;
            scene.add(mesh);
        }
        cube.dispose();
        shapes.forEach(g=>g.dispose());
    }
    return {build};
})();

