/* Local CC0 models, see assets/kingdom/CREDITS.md. Keep the built-in
 * geometry visible until a complete model, including its textures, is ready. */
var KingdomModels = (function(){
    'use strict';
    function modelFor(b){
        if(b.kind==='house') return b.x===-14||b.x===21||b.x===-29 ? 'medieval-house' : 'english-stone-cottage';
        if(b.kind==='vehicle') return 'medieval-wooden-cart';
        if(b.kind==='well') return 'medieval-stone-well';
        if(b.kind==='crate') return 'oak-storage-barrel';
        return '';
    }
    function attach(T,scene,map,renderer,refresh){
        let closed=false,plate=null;
        const controller=new AbortController(),loader=new T.GLTFLoader();
        const manifest=JSON.parse(document.getElementById('kingdom-assets').textContent);
        const base='./assets/kingdom/';
        const extras={
            'castle-ruins':[[52,-48,22,-.72],[-54,-30,18,.69]],
            'medieval-trebuchet':[[39,5,10,-1.18],[-40,-14,9,1.3]]
        };
        // Reflection probe with a long warm sun break over cool hills.
        const c=document.createElement('canvas');
        c.width=256;c.height=128;
        const ctx=c.getContext('2d'),ramp=ctx.createLinearGradient(0,0,0,128);
        for(const [p,tone] of [[0,'#527d9d'],[.4,'#c1d2dc'],[.48,'#fff4ce'],[.51,'#44362b'],[.78,'#60553c'],[1,'#35342a']])
            ramp.addColorStop(p,tone);
        ctx.fillStyle=ramp;ctx.fillRect(0,0,256,128);
        for(let i=0;i<32;i++){
            ctx.fillStyle=i%2?'#575146':'#312e29';
            ctx.fillRect(i*8,64,8,-(4+Math.sin(i*4)*3));
        }
        const src=new T.CanvasTexture(c),gen=new T.PMREMGenerator(renderer);
        src.encoding=T.sRGBEncoding;
        const env=gen.fromEquirectangular(src);
        gen.dispose();src.dispose();
        const sources=new T.Group();
        sources.visible=false;
        scene.add(sources);

        function install(name,source){
            if(closed){
                source.geometry.dispose();
                for(const v of Object.values(source.material)) if(v?.isTexture) v.dispose();
                source.material.dispose();
                return;
            }
            sources.add(source);
            if(name==='english-stone-cottage')source.material.color.setRGB(.56,.51,.52);
            source.material.envMap=env.texture;
            source.material.envMapIntensity=name==='medieval-knight-armor'?1.12:.34;
            if(name==='medieval-knight-armor'){
                plate=rig(T,source);
                return;
            }
            const box=new T.Box3().setFromObject(source);
            const size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3());
            function place(x,z,w,d,yaw=0){
                const m=source.clone();
                const sx=w/size.x,sz=d/size.z,sy=Math.sqrt(sx*sz);
                m.scale.set(sx,sy,sz);
                m.rotation.y=yaw;
                m.position.set(-center.x*sx,-box.min.y*sy-.024,-center.z*sz).applyEuler(m.rotation);
                m.position.x+=x; m.position.z+=z;
                m.castShadow=m.receiveShadow=true;
                m.name=name;
                scene.add(m);
            }
            for(const b of map.blocks){
                if(modelFor(b)!==name)continue;
                const {x,z,w,d}=b;
                if(b.kind==='house'){
                    // The half-timbered house includes a narrow stone apron.
                    const s=name==='medieval-house'?1.18:1;
                    place(x,z,w*s,d*s,z>12?Math.PI:0);
                }else if(b.kind==='well')place(x,z,3.05,3.05);
                else if(b.kind==='vehicle')place(x,z,w,d);
                else place(x,z,1.09,1.09);
            }
            if(name==='oak-storage-barrel'){
                for(const b of map.blocks.filter(b=>b.kind==='stall')){
                    place(b.x-1.41,b.z+.86,.65,.65);
                }
                for(const [x,z] of [[-35.5,2],[-35.5,3.1],[24.2,1.1],[-13.7,3.95]])place(x,z,.9,.9);
            }
            for(const [x,z,w,yaw] of extras[name]||[]){
                place(x,z,w,w*size.z/size.x,yaw);
                const outcrop=new T.Mesh(new T.DodecahedronGeometry(1,1),
                    new T.MeshStandardMaterial({color:0x413f31,roughness:1,flatShading:true}));
                outcrop.scale.set(w*.99,2.4,w*.99);
                outcrop.position.set(x,-1.9,z);
                outcrop.receiveShadow=true;
                scene.add(outcrop);
            }
            for(const obj of scene.children) if(obj.userData.fallback===name)obj.visible=false;
        }
        let dirty=false;
        async function load(name){
            try{
                const response=await fetch(manifest[name],{signal:controller.signal});
                if(!response.ok)throw Error(response.status);
                const bytes=await response.arrayBuffer();
                if(closed)return;
                const gltf=await new Promise((resolve,reject)=>loader.parse(bytes,base,resolve,reject));
                install(name,gltf.scene.children[0]);
                if(!closed){dirty=true;refresh();}
            }catch(error){
                if(!closed) console.warn('Kingdom Siege model unavailable',name,error);
            }
        }
        const queue=Object.keys(manifest);
        async function next(){while(!closed&&queue.length)await load(queue.shift());}
        next();next();
        return {
            update(){
                if(dirty && !queue.length){ renderer.shadowMap.needsUpdate=true;dirty=false; }
            },
            dress(actor){if(plate&&!actor.armored)plate(actor);},
            dispose(){closed=true;controller.abort();env.dispose();}
        };
    }
    // The original armour is a standing display. Bind its plate sections to
    // the existing animated pivots, blending only where adjacent plates meet.
    function rig(T,source){
        const g=source.geometry;
        g.rotateY(Math.PI);g.translate(0,.958,0);g.scale(.92,.847,.88);
        const p=g.attributes.position,ids=[],weights=[];
        const smooth=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x);};
        for(let i=0;i<p.count;i++){
            const x=p.getX(i),y=p.getY(i),side=x>0?1:0;
            let a=0,b=0,t=0;
            if(y>.665 && Math.abs(x)>.223+Math.max(0,1.13-y)*.063){
                a=5+side;b=7+side;t=smooth((1.136-y)/.137);
                if(y>1.24){b=0;t=smooth((y-1.24)/.20);}
            }else if(y<.941){
                a=1+side;b=3+side;t=smooth((.54-y)/.099);
                if(y>.768){b=0;t=smooth((y-.768)/.173);}
            }
            ids.push(a,b,0,0);weights.push(1-t,t,0,0);
        }
        g.setAttribute('skinIndex',new T.Uint16BufferAttribute(ids,4));
        g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
        source.material.skinning=true;
        source.material.metalness=.83;
        source.material.color.multiplyScalar(.69);
        return actor=>{
            const {group}=actor;
            const pivots=['body','leg-1','leg1','shin-1','shin1','arm-1','arm1','forearm-1','forearm1']
                .map(n=>group.getObjectByName(n));
            const inverse=pivots.map(joint=>{
                const rest=new T.Vector3(),offset=new T.Vector3();
                for(let o=joint;o!==group;o=o.parent)rest.add(offset.fromArray(o.userData.bindOffset));
                return new T.Matrix4().makeTranslation(-rest.x,-rest.y,-rest.z);
            });
            const skin=new T.SkinnedMesh(g,source.material);
            skin.bind(new T.Skeleton(pivots,inverse),new T.Matrix4());
            skin.receiveShadow=true;
            skin.frustumCulled=false;
            // Keep the overlapping articulated pauldrons, which carry the team trim.
            pivots.forEach((pivot,i)=>{ if(i!==5&&i!==6) pivot.geometry.setDrawRange(0,0); });
            group.add(skin);
            actor.armored=true;
        };
    }
    return {modelFor,attach};
})();
