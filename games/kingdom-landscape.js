/* Island landscape. World-space distances drive the lane material, stones and
 * plant scatter together, so the verges stay clear on every machine. */
var KingdomLandscape = (function () {
    'use strict';
    function build(T, scene, map, renderer) {
        let seed=5187;
        const rand=()=> (seed=seed*16807%2147483647)/2147483647;
        const clamp=x=>Math.min(1,Math.max(0,x));
        const hex=c=>new T.Color(c).convertSRGBToLinear();
        const mesh=(g,m,cast=false)=>{
            const a=new T.Mesh(g,m);
            a.receiveShadow=true;
            a.castShadow=cast;
            scene.add(a);
            return a;
        };
        const roads=[[5,32,-1,-8],[-1,-8,0,-21],[0,-21,17,-51],[-23,3,1,9],[17,-51,0,-75],[0,-21,-26,-24],[1,8,23,12],[-34,3,-23,3],[0,-21,20,-18]];
        function road(x,z){
            let d=1e5;
            for(const [X,Z,u,v] of roads){
                const dx=u-X,dz=v-Z;
                const t=clamp(((x-X)*dx+(z-Z)*dz)/(dx*dx+dz*dz));
                d=Math.min(d,(x-X-t*dx)**2+(z-Z-t*dz)**2);
            }
            return Math.sqrt(d);
        }
        // Periodic fractal noise. Pack weather, surface relief and gravel into
        // independent channels of one mipmapped texture.
        const size=512, values=Float32Array.from({length:65536},rand);
        function noise(x,y,n){
            const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j,mask=n-1;
            const p=(i&mask)*256, q=((i+1)&mask)*256;
            return (values[p+(j&mask)]*(1-a)+values[q+(j&mask)]*a)*(1-b)
                +(values[p+((j+1)&mask)]*(1-a)+values[q+((j+1)&mask)]*a)*b;
        }
        const data=new Uint8Array(size*size*4);
        for(let j=0;j<size;j++) for(let i=0;i<size;i++){
            const k=(j*size+i)*4, x=i/size,y=j/size;
            let coarse=0,fine=0;
            for(let n=4;n<=256;n*=2){
                const f=noise(x*n,y*n,n)-.5;
                coarse+=f*2/Math.sqrt(n);
                if(n>=32) fine+=f;
            }
            data[k]=255*clamp(.5+.76*coarse);
            data[k+1]=255*clamp(.48+.23*fine+.32*(rand()-.5));
            data[k+2]=255*rand();
            data[k+3]=255;
        }
        const tex=new T.DataTexture(data,size,size,T.RGBAFormat);
        tex.wrapS=tex.wrapT=T.RepeatWrapping;
        tex.generateMipmaps=true;
        tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
        tex.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),4);
        tex.needsUpdate=true;
        const sky=new T.Mesh(new T.SphereGeometry(188,32,18),new T.ShaderMaterial({
            side:T.BackSide,depthWrite:false,
            uniforms:{clouds:{value:tex}},
            vertexShader:`varying vec3 ray;
                void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
            fragmentShader:`varying vec3 ray;uniform sampler2D clouds;
                void main(){
                    vec3 d=normalize(ray);
                    float h=max(d.y,0.);
                    float angle=length(d-normalize(vec3(-.54,.41,-.88)));
                    vec3 sky=mix(vec3(.91,.76,.60),vec3(.085,.25,.47),1.-exp(-h*3.9));
                    vec2 uv=.22*d.xz/(h+.09);
                    float n=texture2D(clouds,uv).r+.16*texture2D(clouds,uv*3.).r;
                    float edge=texture2D(clouds,uv+vec2(-.009,-.012)).r;
                    vec3 vapor=mix(vec3(.37,.43,.52),vec3(1.17,1.03,.87),smoothstep(-.34,.35,n-edge));
                    sky=mix(sky,vapor,smoothstep(.44,.76,n)*smoothstep(.01,.24,h));
                    sky+=vec3(1.,.66,.32)*(.038/(.019+angle*angle)+3.*exp(-angle*19.)+8.*(1.-smoothstep(.023,.026,angle)));
                    gl_FragColor=vec4(sky,1.);
                    #include <tonemapping_fragment>
                    #include <encodings_fragment>
                }`
        }));
        sky.renderOrder=-10;
        scene.add(sky);

        // Ground and contact darkening beneath foundations.
        const field=new T.PlaneGeometry(72,126,144,252).rotateX(-Math.PI/2).translate(0,0,-23);
        const pos=field.attributes.position, shade=[],blocks=map.blocks.filter(b=>!b.hide&&!b.y0);
        for(let i=0;i<pos.count;i++){
            const x=pos.getX(i),z=pos.getZ(i),d=road(x,z);
            let r=2;
            for(const b of blocks) r=Math.min(r,Math.max(Math.abs(x-b.x)-b.w/2,Math.abs(z-b.z)-b.d/2));
            shade.push(d,.49+.51*clamp(r*.86),rand());
        }
        field.setAttribute('lane',new T.Float32BufferAttribute(shade,3));
        const earth=new T.MeshStandardMaterial({roughness:.94,map:tex});
        earth.onBeforeCompile=shader=>{
            shader.vertexShader='attribute vec3 lane; varying vec3 soil; varying vec2 place;\n'+shader.vertexShader.replace('#include <begin_vertex>',
                '#include <begin_vertex>\nsoil=lane;place=position.xz;');
            shader.fragmentShader='varying vec3 soil; varying vec2 place;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
                vec3 patchNoise=texture2D(map,place*.031).rgb;
                vec3 grit=texture2D(map,place*.163).rgb;
                vec3 sand=texture2D(map,place*.49).rgb;
                float distanceToRoad=soil.x+.83*(grit.r-.5)+.69*(patchNoise.r-.5)+.3*(sand.g-.5);
                float dirt=1.-smoothstep(1.73,2.68,distanceToRoad);
                float wheel=exp(-18.*pow(abs(distanceToRoad-1.23),2.));
                vec3 turf=mix(vec3(.032,.047,.016),vec3(.255,.24,.082),smoothstep(.12,.86,patchNoise.r+.45*(grit.g-.5)));
                vec3 clay=mix(vec3(.092,.054,.032),vec3(.345,.26,.162),grit.r*.68+.32*patchNoise.g);
                vec3 loam=mix(turf,clay*(1.-.28*wheel),dirt);
                diffuseColor.rgb=loam*soil.y*(.34+.68*grit.g+.39*sand.g+.31*sand.b+.17*soil.z);
            `).replace('#include <normal_fragment_maps>',`
                #include <normal_fragment_maps>
                normal=normalize(normal+mat3(viewMatrix)*vec3(grit.g-.5,0.,sand.g-.5)*.9);
            `);
        };
        mesh(field,earth);
        const sea=mesh(new T.PlaneGeometry(340,340).rotateX(-Math.PI/2),new T.MeshStandardMaterial({
            color:hex(0x276877),roughness:.32,metalness:.26
        }));
        sea.position.set(0,-.52,-23);
        const mountains=new T.PlaneGeometry(1,1,336,44);
        const m=mountains.attributes.position, rock=[];
        for(let i=0;i<m.count;i++){
            const u=(m.getX(i)+.5)*Math.PI*2,v=m.getY(i)+.5;
            const x=Math.sin(u),z=Math.cos(u);
            let alt=0;
            for(let f=2;f<=32;f*=2) alt+=Math.abs(noise(x*f+v*2,z*f+v*2,256)-.5)*68/Math.pow(f,.78);
            const y=-4+Math.sin(v*Math.PI)*(6+alt*1.8+4*Math.cos(u*8));
            const r=73+v*54;
            m.setXYZ(i,x*r,y,z*r-23);
            const c=hex(y>28+rand()*4?0xc2c1b9:y>13?0x625e5c:0x233e37).multiplyScalar(.65+rand()*.5);
            rock.push(c.r,c.g,c.b);
        }
        mountains.computeVertexNormals();
        mountains.setAttribute('color',new T.Float32BufferAttribute(rock,3));
        mesh(mountains,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));

        // Instanced cobbles with worn bevels and broken edges.
        const stone=new T.DodecahedronGeometry(.5,0);
        const worn=new T.MeshStandardMaterial({roughness:.93,map:tex});
        worn.onBeforeCompile=shader=>{
            shader.vertexShader='varying vec3 rockPosition;\n'+shader.vertexShader.replace('#include <begin_vertex>',
                '#include <begin_vertex>\nrockPosition=(instanceMatrix*vec4(position,1.)).xyz;');
            shader.fragmentShader='varying vec3 rockPosition;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
                vec3 grain=texture2D(map,rockPosition.xz*.42).rgb;
                vec3 wear=texture2D(map,rockPosition.xz*1.57).rgb;
                float edge=smoothstep(-.01,.042,rockPosition.y);
                diffuseColor.rgb*= (.46+.54*edge)*(.16+.54*grain.g+.43*wear.r+.28*grain.b+.34*wear.g);
            `).replace('#include <normal_fragment_maps>',`
                #include <normal_fragment_maps>
                normal=normalize(normal+mat3(viewMatrix)*vec3(grain.g-.5,0.,wear.g-.5)*.68);
            `);
        };
        const cobbles=new T.InstancedMesh(stone,worn,7200);
        const transform=new T.Object3D();
        let count=0;
        function placeStone(x,z,w,d,h,tint,angle){
            if(count>=7200)return;
            transform.position.set(x,-h*.27,z);
            transform.scale.set(w,h,d);
            transform.rotation.set(rand()*.14,angle,rand()*.12);
            transform.updateMatrix();
            cobbles.setMatrixAt(count,transform.matrix);
            cobbles.setColorAt(count++,hex(tint).multiplyScalar(.59+rand()*.61));
        }
        for(const [x,z,X,Z] of roads){
            const len=Math.hypot(X-x,Z-z),a=Math.atan2(X-x,Z-z);
            for(let j=0;j<len/.34;j++) for(let i=-5;i<=5;i++){
                if(rand()<.13+Math.abs(i)*.052)continue;
                const f=j*.34/len,l=i*.39+(j%2)*.16+rand()*.07;
                placeStone(x+(X-x)*f+l*Math.cos(a),z+(Z-z)*f-l*Math.sin(a),.37+rand()*.23,.43+rand()*.1,.12+rand()*.14,0xaf9880,a+rand()*.44);
            }
        }
        for(let j=0;j<1800;j++){
            const x=rand()*72-36,z=rand()*126-86,r=.04+rand()**4*.41;
            placeStone(x,z,r,r*1.4,r*.64,0x8d8271,rand()*6);
        }
        cobbles.count=count;cobbles.receiveShadow=true;cobbles.frustumCulled=false;scene.add(cobbles);


        // Group grass into cullable plots. Root-to-tip colours simulate occlusion.
        let points=[],colors=[];
        function vertex(x,y,z,c,k=1){
            points.push(x,y,z); colors.push(c.r*k,c.g*k,c.b*k);
        }
        const wind={value:0};
        const foliage=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
        foliage.onBeforeCompile=shader=>{
            shader.uniforms.seasonTime=wind;
            shader.vertexShader='uniform float seasonTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
                #include <begin_vertex>
                transformed.x+=position.y*.13*sin(2.1*seasonTime+position.z*1.23+sin(position.x));
            `);
        };
        function flush(cast,mat=foliage){
            if(!points.length)return;
            const g=new T.BufferGeometry();
            g.setAttribute('position',new T.Float32BufferAttribute(points,3));
            g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
            g.computeVertexNormals();
            mesh(g,mat,cast);
            points=[];colors=[];
        }
        for(let u=-36;u<36;u+=12) for(let v=-86;v<40;v+=14){
            for(let j=0;j<540;j++){
                const x=u+rand()*12,z=v+rand()*14,d=road(x,z);
                if(d<1.97+rand()*.54)continue;
                const n=noise(x*.42,z*.42,256);
                const c=hex(n<.45?0x738336:n<.68?0x99a148:0xb9a053);
                const h=(.07+rand()*.39)*(.28+n)*clamp((d-1.85)*1.34);
                for(let k=0;k<8;k++){
                    const a=rand()*6.28,dx=Math.sin(a),dz=Math.cos(a),l=h*(.5+rand()*.71);
                    const X=x+dx*.095,Z=z+dz*.095;
                    vertex(X-dz*.022,-.01,Z+dx*.022,c,.27);
                    vertex(X+dz*.022,-.01,Z-dx*.022,c,.39);
                    vertex(X+dx*l*.56+.045,l,Z+dz*l*.56,c,1.48);
                }
                if(n>.59 && rand()<.12){
                    const petal=hex(rand()<.55?0xffc943:0xf7eddd);
                    vertex(x-.048,h,z,petal);vertex(x+.048,h,z,petal);vertex(x,h+.084,z+.045,petal);
                }
            }
            flush(false);
        }
        // Draw a single translucent conifer branch for the needle silhouettes.
        const branch=document.createElement('canvas');
        branch.width=branch.height=256;
        const ctx=branch.getContext('2d');
        function twig(x,y,X,Y,width,depth){
            ctx.strokeStyle=depth?'#918574':rand()>.45?'#bad2a4':'#8eaa75';
            ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(X,Y);ctx.stroke();
            if(!depth)return;
            const dx=X-x,dy=Y-y;
            for(let k=0;k<16;k++){
                const t=.04+.057*k;
                const f=(.19+.17*rand())*(1-t*.72);
                for(const side of [-1,1]) twig(x+dx*t,y+dy*t,x+dx*(t+f*.6)-dy*f*side,y+dy*(t+f*.6)+dx*f*side,
                    width*.53,depth-1);
            }
        }
        twig(128,251,128,20,6,2);
        const needles=new T.CanvasTexture(branch);
        const canopy=new T.MeshLambertMaterial({map:needles,alphaTest:.37,side:T.DoubleSide,vertexColors:true});
        const trunk=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
        let boughs=[],uv=[],pigments=[];
        function fan(x,y,z,u,v,c,l){
            boughs.push(x,y,z);uv.push(u,v);pigments.push(c.r*l,c.g*l,c.b*l);
        }
        function woodland(){
            flush(true,trunk);
            const g=new T.BufferGeometry();
            g.setAttribute('position',new T.Float32BufferAttribute(boughs,3));
            g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
            g.setAttribute('color',new T.Float32BufferAttribute(pigments,3));
            g.computeVertexNormals();
            mesh(g,canopy,true);
            boughs=[];uv=[];pigments=[];
        }
        // Branches are batched in groups along the ridge, leaving a vista
        // across the harbour.
        function fir(x,z,h,far){
            const bark=hex(0x503421), needles=hex(rand()<.65?0x315346:0x506841);
            for(let j=0;j<6;j++){
                vertex(x+Math.sin(j*1.047)*h*.022,-1,z+Math.cos(j*1.047)*h*.022,bark);
                vertex(x+Math.sin((j+1)*1.047)*h*.022,-1,z+Math.cos((j+1)*1.047)*h*.022,bark);
                vertex(x,h,z,bark);
            }
            const branches=far?79:146;
            for(let j=0;j<branches;j++){
                const t=j/branches,a=j*2.399+rand()*.55;
                const y=h*(.17+.83*t), dx=Math.cos(a),dz=Math.sin(a),w=h*(.024+(1-t)*.205)*(.79+.56*rand());
                const ox=x+dx*w,oz=z+dz*w,low=y-w*(.25+rand()*.48);
                for(let k=-1;k<=1;k+=2){
                    const A=x-dz*k*w*.52, B=z+dx*k*w*.52;
                    fan(x,y,z,.5,0,needles,.51);
                    fan(ox,low,oz,.5,1,needles,1.64);
                    fan(A,y-w*.4,B,(k+1)*.5,0,needles,.85);
                    fan(ox,low,oz,.5,1,needles,1.64);
                    fan(A+dx*w,low-w*.38,B+dz*w,(k+1)*.5,1,needles,1.13);
                    fan(A,y-w*.4,B,(k+1)*.5,0,needles,.85);
                }
            }
        }
        for(let i=0;i<197;i++){
            const a=i*2.3999,x=Math.sin(a),z=Math.cos(a),r=1+rand()*.52;
            if(x<-.76 && z>.12 && z<.69)continue;
            fir(x*r*39,z*r*66-23,5+rand()*16,true);
            if(i%36===0)woodland();
        }
        for(const [x,z] of [[-32,15],[-27,15],[-15,0],[25,16],[28,4],[-25,-26],[23,-29],[-25,-51],[-30,33],[32,27],[-19,-62]])
            fir(x,z,7+rand()*7,false);
        woodland();
        return {update(camera,t){
            sky.position.copy(camera.position);
            wind.value=t;
        }};
    }
    return {build};
})();

