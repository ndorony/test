/* Original character meshes for Kingdom Siege. Units are metres, front is -Z.
 * Each joint is a single indexed mesh. Actors in a scene share their geometry
 * and shader. The world view owns disposal and supplies the animation clock. */
var KingdomKnights = (function () {
    'use strict';
    const scenes = new WeakMap();
    const PI = Math.PI;
    const steel = 0x81909f, silver = 0xd1dce3, iron = 0x363f4c, mail = 0x444653;
    const black = 0x0f1016, hide = 0x42251d, seam = 0x9d6540, gold = 0xcd994c;

    function material(T) {
        const m = new T.MeshStandardMaterial({vertexColors:true, side:T.DoubleSide, roughness:.53});
        // Analytic sky and ground reflections avoid a separate environment map.
        // Negative surface values distinguish mail links from woven linen.
        m.onBeforeCompile = shader => {
            const header = 'varying vec3 vLocal; varying float vSurface;\n';
            shader.vertexShader = header + 'attribute float surface;\n' + shader.vertexShader.replace(
                '#include <begin_vertex>', '#include <begin_vertex>\n vLocal = position; vSurface = surface;');
            shader.fragmentShader = header + shader.fragmentShader.replace('gl_FragColor = vec4( outgoingLight, diffuseColor.a );', `
                vec3 ray = normalize(vViewPosition);
                vec3 env = inverseTransformDirection(reflect(-ray, normal), viewMatrix);
                float facing = clamp(dot(normal,ray),0.,1.);
                float glint = pow(1.-facing,3.);
                float grain = fract(sin(dot(floor(vLocal*420.),vec3(23.55,81.66,35.44)))*1245.);
                if(vSurface > .1) {
                    float horizon = smoothstep(-.08,.25,env.y);
                    vec3 sky = mix(vec3(.12,.08,.055),vec3(.48,.53,.58),horizon);
                    sky += vec3(1.,.87,.62)*pow(max(dot(env,normalize(vec3(-.6,.75,.29))),0.),18.)*1.8;
                    sky += .36*exp(-abs(env.y-.18)*19.);
                    outgoingLight *= .54 + grain*.045;
                    outgoingLight += vSurface*(diffuseColor.rgb*.86+.08)*sky*(.53+.73*glint);
                } else {
                    float thread = sin((vLocal.y+vLocal.x*.47)*1450.);
                    if(vSurface < -.5) {
                        vec2 link = vec2((vLocal.x+vLocal.z)*79.,vLocal.y*115.);
                        link.x += .5*mod(floor(link.y),2.);
                        thread = 1.5 - 4.*smoothstep(.11,.25,abs(length(fract(link)-.5)-.33));
                    }
                    float dye = .92+.11*sin(vLocal.x*65.+sin(vLocal.y*17.))+.06*sin(vLocal.y*46.);
                    outgoingLight *= (.86 + .15*grain + thread*.09)*dye;
                    outgoingLight += diffuseColor.rgb*glint*.24;
                }
                gl_FragColor = vec4( outgoingLight, diffuseColor.a );
            `);
        };
        return m;
    }

    function model(T, team, hero, mat) {
        const trim = hero ? gold : silver;
        const cloth = team === 0xc72536 ? 0x912535 : 0x1a405f;
        const dark = team === 0xc72536 ? 0x621527 : 0x16253a;
        const root = new T.Group();
        const color = new T.Color();
        let verts=[], colors=[], surfaces=[], indices=[], seams=[];
        function point(x,y,z,c,value=1) {
            color.setHex(c).convertSRGBToLinear().multiplyScalar(value);
            colors.push(color.r,color.g,color.b);
            surfaces.push(c===mail ? -1 : [steel,silver,iron,gold].includes(c) ? 1 : 0);
            verts.push(x,y,z);
            return surfaces.length-1;
        }
        function quad(a,b,c,d) { indices.push(a,b,d,b,c,d); }
        function mesh(name,parent,x=0,y=0,z=0) {
            const g = new T.BufferGeometry();
            g.setAttribute('position',new T.Float32BufferAttribute(verts,3));
            g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
            g.setAttribute('surface',new T.Float32BufferAttribute(surfaces,1));
            g.setIndex(indices);
            g.computeVertexNormals();
            const normals=g.attributes.normal, v=new T.Vector3(), w=new T.Vector3();
            for(const [a,b] of seams){
                v.fromBufferAttribute(normals,a).add(w.fromBufferAttribute(normals,b)).normalize();
                normals.setXYZ(a,v.x,v.y,v.z);
                normals.setXYZ(b,v.x,v.y,v.z);
            }
            seams=[];
            const o = new T.Mesh(g,mat);
            o.name=name;
            o.position.set(x,y,z);
            o.userData.bindOffset=[x,y,z];
            o.receiveShadow=true;
            parent.add(o);
            verts=[]; colors=[]; surfaces=[]; indices=[];
            return o;
        }
        // Loft cross sections [height, radius X, radius Z, centre Z, centre X].
        function loft(c,rows,n=12,arc=PI) {
            const first = surfaces.length;
            for(let k=0;k<rows.length;k++){
                const [y,w,d,z=0,x=0]=rows[k];
                if(arc===PI) seams.push([surfaces.length,surfaces.length+n]);
                for(let j=0;j<=n;j++){
                    const a=(j*2/n-1)*arc;
                    const i=point(x+w*Math.sin(a),y,z-d*Math.cos(a),c);
                    if(k && j) quad(i-n-2,i-1,i,i-n-1);
                }
            }
            if(arc===PI) for(let j=1;j<n-1;j++){
                const top=first+(rows.length-1)*(n+1);
                indices.push(first,first+j,first+j+1,top,top+j+1,top+j);
            }
        }
        function band(c,y,w,d,h=.014,z=0,x=0) {
            loft(c,[[y,w,d,z,x],[y+h,w,d,z,x]]);
        }
        function bead(c,x,y,z,r) {
            loft(c,[[y-r,r*.3,r*.3,z,x],[y,r,r,z,x],[y+r,r*.3,r*.3,z,x]],6);
        }
        function cord(c,a,b,r,segments=6){
            const origin=new T.Vector3(...a), end=new T.Vector3(...b);
            const v=end.clone().sub(origin).normalize();
            const i=new T.Vector3(0,1,0);
            if(Math.abs(v.y)>.95)i.set(1,0,0);
            i.cross(v).normalize();
            const j=v.clone().cross(i);
            const first=surfaces.length;
            seams.push([first,first+2*segments],[first+1,first+2*segments+1]);
            for(let k=0;k<=segments;k++){
                const angle=2*PI*k/segments;
                for(const o of [origin,end]){
                    const p=o.clone().addScaledVector(i,r*Math.cos(angle)).addScaledVector(j,r*Math.sin(angle));
                    point(p.x,p.y,p.z,c);
                }
                const l=surfaces.length;
                if(k)quad(l-4,l-3,l-1,l-2);
            }
        }

        // The chest pivots at the hip. Fauld, gorget and breastplate overlap.
        loft(mail,[[-.23,.234,.18],[.1,.18,.134],[.42,.22,.145],[.58,.1,.1]]);
        loft(cloth,[[-.187,.243,.19],[.01,.197,.15],[.32,.21,.155],[.49,.245,.14]]);
        band(trim,-.185,.244,.191);
        loft(steel,[[.09,.186,.155],[.2,.19,.158,-.01],[.35,.251,.188,-.016],[.43,.252,.171],[.5,.189,.132]],18);
        // Linen surcoat and arched trim across the chest.
        loft(cloth,[[.214,.201,.175,-.016],[.35,.258,.197,-.016],[.43,.259,.179],[.498,.196,.147]],12,.57);
        for(const s of [-1,1]){
            cord(trim,[s*.108,.215,-.164],[s*.139,.35,-.184],.005);
            cord(trim,[s*.139,.35,-.184],[s*.138,.433,-.15],.005);
            cord(trim,[s*.138,.433,-.15],[s*.106,.496,-.123],.005);
            cord(cloth,[s*.173,.487,-.102],[s*.18,.513,.14],.044);
        }
        for(let j=0;j<3;j++){
            const y=.09+.05*j;
            loft(iron,[[y,.209-j*.006,.18,-.013],[y+.05,.197-j*.006,.16,-.012]]);
            band(steel,y,.21-j*.006,.181,.009,-.013);
        }
        loft(mail,[[.43,.155,.115],[.69,.094,.102]]);
        loft(iron,[[.474,.208,.16],[.51,.147,.141],[.55,.126,.119]]);
        band(trim,.508,.151,.145);
        band(hide,.02,.213,.166,.071);
        for(const y of [.022,.084])band(seam,y,.215,.167,.005);
        for(let i=-5;i<=5;i++)bead(trim,.214*Math.sin(i*.3),.053,-.166*Math.cos(i*.3),.009);
        for(const s of [-1,1]){
            const x=s*.177;
            loft(hide,[[-.102,.05,.048,-.094,x],[.034,.055,.05,-.094,x]],8);
            band(seam,-.015,.056,.051,.033,-.094,x);
            bead(gold,x,-.012,-.15,.009);
            cord(trim,[0,.29,-.212],[s*.055,.35,-.219],.009);
            cord(trim,[s*.055,.35,-.219],[s*.093,.397,-.185],.009);
            cord(trim,[0,.422,-.19],[s*.055,.35,-.219],.009);
            cord(trim,[0,.29,-.212],[0,.35,-.226],.007);
            cord(trim,[0,.35,-.226],[0,.422,-.19],.007);
            bead(trim,s*.145,.451,-.143,.025);
        }
        const body=mesh('body',root,0,.958,0);
        // Visored bascinet. The eye slit and perforations sit on the front only.
        loft(iron,[[-.093,.126,.143],[.082,.14,.142],[.165,.074,.082]],18);
        loft(steel,[[.034,.145,.151],[.107,.137,.145],[.164,.1,.112],[.217,.025,.038,.023]],20);
        loft(steel,[[-.107,.096,.125,-.026],[-.04,.139,.177,-.012],[.011,.143,.168]],18,1.78);
        loft(black,[[.01,.145,.165],[.042,.145,.159]],18,1.58);
        band(trim,.042,.15,.166,.016);
        cord(silver,[0,.055,-.165],[0,.212,-.024],.01);
        for(const s of [-1,1]){
            bead(trim,s*.145,.021,0,.024);
            for(let j=1;j<5;j++)for(let k=0;k<2;k++){
                const a=j*.237;
                bead(black,s*.139*Math.sin(a),-.018-k*.024,-.012-.175*Math.cos(a),.007);
            }
            for(let j=0;j<3;j++)bead(trim,s*.149*Math.cos(j*.52),.049,.165*Math.sin(j*.52),.008);
        }
        if(hero){
            for(let i=-4;i<=4;i++){
                const a=i*.695,x=.14*Math.sin(a),z=.159*Math.cos(a);
                loft(gold,[[.057,.025,.017,z,x],[.082,.012,.012,z,x],[.118,.005,.004,z,x]],6);
                bead(gold,x,.119,z,.009);
            }
        }
        // Curved horsehair crest.
        for(let i=-2;i<=2;i++){
            const x=i*.013;
            loft(i%2?dark:cloth,[[.18,.018,.03,.028,x],[.25,.019,.051,.043,x],
                [.285,.016,.078,.089,x],[.298,.009,.055,.117,x]],7);
            loft(i%2?dark:cloth,[[.293,.014,.05,.125,x],[.27,.021,.052,.189,x],
                [.215,.019,.036,.25,x],[.118,.009,.009,.305,x]],7);
        }
        mesh('helm',body,0,.666,-.008);


        // Embroidery follows the actual folds rather than floating over the cloak.
        function clothPoint(u,v,c,bias=0){
            const x=u*(.219+.059*v);
            const fold=Math.cos(4*PI*u+v*.53);
            const z=.196+.16*v+.041*Math.sin(v*PI)-.068*u*u+.021*fold;
            return point(x,-v*(1.025-.112*u*u),z+bias,c,.84+.16*fold);
        }
        function patch(x0,x1,y0,y1,c,offset=0,n=28){
            for(let j=0;j<=n;j++){
                const u=x0+(x1-x0)*j/n;
                clothPoint(u,y0,c,offset);
                const i=clothPoint(u,y1,c,offset);
                if(j)quad(i-3,i-2,i,i-1);
            }
        }
        const strips=hero?20:10;
        for(let j=0;j<strips;j++)patch(-1,1,j/strips,(j+1)/strips,cloth,0,hero?32:16);
        for(let j=0;j<10;j++)for(const s of [-1,1])patch(.87*s,.92*s,j*.1,(j+1)*.1,trim,.007,2);
        patch(-1,1,.908,.924,trim,.006);
        patch(-1,1,.94,.946,trim,.006);
        function motif(points){
            const ids=points.map(([x,y])=>clothPoint(x,y,trim,.028));
            for(let k=2;k<ids.length;k++)indices.push(ids[0],ids[k-1],ids[k]);
        }
        // Heraldic falcon with outstretched wings.
        for(const s of [-1,1]){
            motif([[-s*.018,.265],[s*.167,.34],[-s*.018,.496]]);
            for(let j=0;j<4;j++){
                const y=.308+j*.037, x=.72-.075*j;
                motif([[s*.1,y],[s*x,y-.104+j*.021],[s*(x-.092),y-.04+j*.021],[s*.105,y+.041]]);
            }
            motif([[-s*.018,.411],[s*.249,.534],[-s*.018,.503]]);
        }
        motif([[-.09,.316],[-.126,.241],[.046,.223],[.071,.264],[.049,.32]]);
        motif([[.046,.223],[.203,.267],[.043,.265]]);
        mesh('mantle',body,0,.502,0);

        for(const s of [-1,1]){
            loft(mail,[[0,.088,.1],[-.44,.068,.073]]);
            loft(steel,[[-.07,.09,.105],[-.348,.078,.092],[-.426,.069,.081]]);
            band(iron,-.321,.085,.096,.033);
            band(trim,-.34,.084,.095,.012);
            loft(steel,[[-.357,.06,.062,-.047],[-.428,.095,.087,-.049],[-.493,.058,.066,-.042]],10,1.7);
            const leg=mesh('leg'+s,root,s*.112,.937,0);
            loft(hide,[[0,.063,.077],[-.314,.058,.063],[-.41,.072,.078]]);
            loft(steel,[[-.05,.085,.094],[-.135,.083,.095,.013],[-.33,.063,.075]]);
            band(iron,-.093,.087,.10,.032);
            band(trim,-.067,.087,.101);
            band(iron,-.345,.068,.08,.024);
            loft(hide,[[-.506,.077,.158,-.064],[-.451,.08,.151,-.063],[-.375,.071,.095,-.021]]);
            band(black,-.509,.081,.159,.025,-.063);
            for(let k=0;k<3;k++)band(iron,-.456+k*.026,.077,.056,.024,-.171+k*.043);
            mesh('shin'+s,leg,0,-.426,0);

            loft(mail,[[-.325,.064,.074],[.01,.096,.105]]);
            for(let j=0;j<3;j++){
                const y=-.229+j*.061, r=.098+j*.012;
                loft(j===2?steel:iron,[[y,r,r+.023],[y+.078,r*.94,r+.019],[y+.135,r*.83,r*.88]]);
                band(trim,y,r+.003,r+.025,.011);
                for(let k=-1;k<=1;k++)bead(silver,s*r*.92*Math.cos(k*.66),y+.023,(r+.019)*Math.sin(k*.66),.008);
            }
            loft(steel,[[-.03,.119,.14],[.046,.112,.123],[.096,.053,.072]]);
            const arm=mesh('arm'+s,body,s*.288,.418,0);
            loft(hide,[[0,.061,.064],[-.225,.048,.054],[-.34,.047,.055]]);
            loft(steel,[[-.039,.079,.088],[-.237,.052,.061]]);
            band(iron,-.097,.075,.082,.028);
            band(trim,-.239,.056,.063,.013);
            loft(iron,[[-.262,.052,.061],[-.342,.059,.067],[-.394,.044,.048]]);
            for(let j=0;j<4;j++)band(steel,-.386+j*.024,.051,.066,.018);
            mesh('forearm'+s,arm,0,-.317,0);
        }

        const hand=body.getObjectByName('forearm1');
        for(let i=-9;i<9;i++){
            const arc=j=>[0,.82*Math.sin(j*.13),.61*(1-Math.cos(j*.13))];
            cord(i%4===0?trim:seam,arc(i),arc(i+1),.022);
        }
        cord(silver,[0,-.755,.374],[0,.755,.374],.002);
        mesh('gear0',hand,0,-.346,0);
        band(hide,-.168,.023,.023,.283);
        bead(gold,0,-.158,0,.043);
        cord(trim,[-.166,.086,.01],[.166,.086,.01],.025);
        loft(silver,[[.1,.061,.023],[.746,.033,.012],[.88,.001,.001]],4);
        mesh('gear1',hand,0,-.346,0);
        band(seam,-.94,.021,.021,1.99);
        band(trim,1.014,.034,.034,.066);
        loft(silver,[[1.066,.032,.023],[1.134,.072,.032],[1.423,.001,.001]],4);
        mesh('gear2',hand,0,-.346,0);

        const contact=new T.Mesh(new T.CircleGeometry(.34,18),new T.MeshBasicMaterial({
            color:0x16101d,depthWrite:false,transparent:true,opacity:.36
        }));
        contact.rotation.x=-PI/2;
        contact.scale.y=.74;
        contact.position.y=.071;
        root.add(contact);
        return root;
    }

    function create(T,scene,team,hero) {
        if(!scenes.has(scene))scenes.set(scene,{mat:material(T),models:new Map()});
        const {mat,models}=scenes.get(scene);
        const key=team+'/'+hero;
        if(!models.has(key))models.set(key,model(T,team,hero,mat));
        const group=models.get(key).clone();
        scene.add(group);
        const get=name=>group.getObjectByName(name);
        const pair=name=>[-1,1].map(s=>get(name+s));
        const body=get('body'), mantle=get('mantle'), helm=get('helm');
        const legs=pair('leg'), shins=pair('shin'), arms=pair('arm'), forearms=pair('forearm');
        const gear=[0,1,2].map(i=>get('gear'+i));
        function animate(t,walking,down,slot,swing){
            const phase=t*12, stride=walking&&!down?Math.sin(phase):0;
            const breath=Math.sin(t*2.8);
            const hip=down?.514:.937+.026*Math.abs(stride);
            body.position.y=hip+.021+.004*breath;
            body.rotation.x=down?-.38:walking?-.125:-.028;
            body.rotation.y=.11*stride-.28*swing;
            helm.rotation.x=-body.rotation.x*.73;
            helm.rotation.y=-body.rotation.y*.52;
            mantle.rotation.x=down?.25:walking?-.195-.05*Math.abs(stride):-.042-.019*breath;
            for(let i=0;i<2;i++){
                const sign=i?1:-1;
                legs[i].position.y=hip;
                legs[i].rotation.x=down?PI*.5:sign*.53*stride+.096;
                shins[i].rotation.x=down?-PI*.5:-.118-(walking?.63*Math.max(0,-sign*Math.cos(phase)):0);
                arms[i].rotation.z=sign*(down?.43:.148);
                arms[i].rotation.x=down?.53:i?(slot===0?.52:.135)+swing*.71-.12*stride:.38*stride;
                forearms[i].rotation.x=down?.45:i?.833-swing*.21:.35+.09*stride;
            }
            for(let i=0;i<3;i++){
                gear[i].visible=i===slot&&!down;
                gear[i].rotation.x=-forearms[1].rotation.x-arms[1].rotation.x-.42-swing*(slot===1?1.26:.21);
                gear[i].rotation.z=slot===0?-.38:.05;
            }
        }
        animate(0,false,false,0,0);
        return {group,legs,gear,animate};
    }
    return {create};
})();

