/* Static scenery for the four selectable districts. All coordinates use the
 * collision layout's metres. Reuse World batches and its disposal owner. */
var CaptureScenery = (function () {
    'use strict';
    const pi = Math.PI, tau = 2*pi;
    // hemi: sky fill strength; exposure: tone-mapping exposure (renderer). A
    // fill well under the sun keeps shadows readable on pale ground.
    const light = {
        harbor:  {fog:0xb5bec5, sky:0xd4e4ff, earth:0x9a8073, sun:0xffdfaf, dir:[-.68,.49,.55], power:2.45, hemi:.85, exposure:.85},
        port:    {fog:0xe8a986, sky:0xffdfce, earth:0x846079, sun:0xffbf80, dir:[-.8,.36,.44], power:2.6, hemi:.78, exposure:.86},
        rail:    {fog:0x92a8ae, sky:0xe2eeff, earth:0x947456, sun:0xffe3ac, dir:[.6,.65,.38], power:2.1, hemi:.7, exposure:.8},
        village: {fog:0xb2cbd8, sky:0xfff2db, earth:0x977362, sun:0xffebbf, dir:[-.48,.8,.54], power:2.2, hemi:.82, exposure:.9},
        arctic:  {fog:0x658ab6, sky:0x8ccaf4, earth:0x596799, sun:0xffc7a3, dir:[-.8,.27,.5], power:1.75, hemi:.85, exposure:.85}
    };
    function dress({T,map,group,low,own,geo,at,unit,cube,beam,sign,R}) {
        const B = map.bounds, bare = {ao:false};
        const dark = 0x203645, ivory = 0xffedd1, gold = 0xffae2f;
        // Square beams avoid spending twelve triangles per side on thin outlines.
        const bar = (a,b,w,c,mat='paint') => beam(mat,a,b,w,c,unit.box);
        const ring = (x,y,z,r,c,flat=false) => geo('paint',unit.torus,at(x,y,z,r,r,r,flat?pi/2:0),c,bare);
        function lamp(x,y,z,size=.35) {
            cube('steel',x,y,z,size,.65*size,size,dark);
            cube('glow',x,y+.6*size,z,.78*size,1.15*size,.78*size,0xffdb83);
            geo('steel',unit.cone,at(x,y+2*size,z,size,.6*size,size),dark);
        }
        function line(x,z,w,d,col=gold,y=.036) {
            cube('paint',x,y,z,w,.009,d,col,bare);
        }
        // Corner posts, eaves, approach markers and wall lamps unify the shelters.
        const accent = {rail:0x2a807f,arctic:0xf25525,village:0x467b70,port:gold}[map.id];
        for (const b of map.buildings) {
            const {x0,x1,z0,z1,h} = b, x = (x0+x1)/2, z = (z0+z1)/2;
            const timber = map.id === 'village', trim = timber ? 0x643f30 : dark;
            for (const px of [x0,x1]) for (const pz of [z0,z1])
                cube('paint',px,0,pz,.2,h,.2,trim);
            for (const pz of [z0,z1]) cube('paint',x,h-.26,pz,x1-x0+.28,.22,.25,trim);
            for (const px of [x0,x1]) cube('paint',px,h-.26,z,.25,.22,z1-z0+.28,trim);
            if (b.kind === 'hut') {
                const side = b.openings[0].side === 'e' ? 1 : -1;
                const doorX = side>0 ? x1 : x0;
                cube('paint',doorX+.48*side,2.54,z,1.3,.11,3.8,accent);
                for (const dir of [-1,1]) {
                    lamp(doorX+side*.16,1.92,z+dir*1.8,.24);
                    const pz = z+dir*2.63;
                    cube('paint',x,1,pz,3.1,1.15,.08,trim);
                    for (let k=-1;k<=1;k++)
                        cube('paint',x+k*.97,1.1,pz+.05*dir,.86,.94,.06,timber?accent:0x547983);
                    cube('paint',x,2.35,pz,5.1,.17,.14,accent);
                }
            }
            if (map.id === 'arctic') {
                cube('paint',x,h+.25,z,x1-x0+.48,.19,z1-z0+.48,0xe4f8ff);
                for (const pz of [z0,z1]) {
                    cube('paint',x,h-.55,pz,x1-x0+.16,.26,.13,accent);
                    for (let k=0;k<(low?3:11);k++)
                        geo('paint',unit.cone,at(R(x0,x1),h+.15,pz+(pz===z0?-.2:.2),.075,R(.25,.75),.075,pi),0xb6dff8);
                }
            }
        }

        // Continuous ridges. Shared vertices keep the snowline attached to the
        // rock faces even when the camera flies over the edge of the field.
        if (map.id === 'arctic' || map.id === 'village') {
            const ice = map.id === 'arctic';
            for (let layer=0;layer<2;layer++) {
                const n=low?60:112, points=[], faces=[[],[],[]];
                for (let i=0;i<n;i++) {
                    const a=i*tau/n, r=82+layer*27+R(-4,4);
                    const h=(ice?22:16)+layer*15+7*Math.sin(7*a)+4*Math.cos(13*a)+R(-5,8);
                    const row=[];
                    for (const [y,dist] of [[-4,r-14],[h*.42,r-7],[h*R(.62,.9),r-3],[h,r]]) {
                        const t=a+R(-.009,.009);
                        row.push([dist*Math.cos(t),y,-23+dist*Math.sin(t)]);
                    }
                    points.push(row);
                }
                for (let i=0;i<n;i++) {
                    const a=points[i], b=points[(i+1)%n];
                    for (let j=0;j<3;j++)
                        faces[j].push(...a[j],...b[j],...a[j+1],...b[j],...b[j+1],...a[j+1]);
                }
                const palette=ice?[0x557899,0x95b4cf,0xd6eeff]:[0x507066,0x72828a,layer?0xe2edee:0x92a6aa];
                faces.forEach((pos,j)=>{
                    const g=own(new T.BufferGeometry());
                    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
                    g.computeVertexNormals();
                    geo('paint',g,at(0,0,0,1,1,1),palette[j]);
                });
            }
        }
        if (map.id === 'port') port();
        if (map.id === 'rail') rail();
        if (map.id === 'village') village();
        if (map.id === 'arctic') arctic();

        function port() {
            const hull = 0x23536b, rust = 0xcf4b31;
            // The seaward skin descends below the waterline beyond the playable deck.
            cube('paint',-27,-3,-23,2.04,5.96,26,hull);
            cube('paint',-27,-1.9,-23,2.1,1.32,26.1,rust);
            for (let i=0;i<14;i++) cube('steel',-26,3,-36+i*2,.09,.88,.09,ivory);
            cube('paint',-26,3.84,-23,.09,.08,26,ivory);
            for(const z of [-38,-8]) bar([-27,2.7,z<-23?-35:-11],[-25,.25,z],.085,dark);
            // Bow, belt, wheelhouse, raised bridge windows and radar mast.
            for (const s of [-1,1]) {
                const end=-23+13*s;
                cube('paint',-20,.1,end,11.96,2.89,.16,hull);
                cube('paint',-20,.15,end,11.98,.52,.21,rust);
                cube('paint',-20,2.73,end,12,.28,.26,ivory);
                for (const x of [-24,-16]) {
                    geo('rubber',unit.torus,at(x,1.63,end+s*.16,.69,.69,.69),dark);
                    bar([x,2.27,end+s*.16],[x,3,end+s*.16],.07,ivory);
                }
                for (const x of [-25.94,-14.06]) {
                    cube('paint',x,2.7,-23,.23,.27,26.05,ivory);
                    cube('paint',x,.07,-23,.23,.5,26.05,rust);
                }
                for (const x of [-24,-22,-20,-18,-16]) {
                    cube('paint',x,3,-23+s*12.95,.09,.82,.09,ivory);
                }
                cube('paint',-20,3.76,-23+s*12.95,8.1,.08,.08,ivory);
            }
            for (const z of [-29,-27,-25,-23,-21,-19,-17]) {
                geo('paint',unit.torus,at(-13.89,2.23,z,.3,.3,.3,0,pi/2),ivory);
                geo('rubber',unit.cyl,at(-13.9,2.23,z,.27,.08,.27,0,0,pi/2),dark);
            }
            cube('panel',-22,4.4,-34,5.9,2.85,2,ivory);
            cube('paint',-22,6.2,-34,6.15,.88,2.15,0x1e485d);
            for (let i=-3;i<=3;i++) cube('paint',-22+i,6.18,-32.9,.09,1,.1,ivory);
            cube('paint',-22,7.15,-34,6.7,.22,2.7,rust);
            for (const h of [8,9.45,10.4]) cube('steel',-22,h,-34,12-h,.09,.08,ivory);
            cube('steel',-22,7.25,-34,.16,4.4,.16,ivory);
            lamp(-22,11.58,-34);
            for (const x of [-24,-22]) {
                geo('tin',unit.cyl,at(x,5.1,-12,.63,1.5,.63),rust);
                geo('rubber',unit.cyl,at(x,5.92,-12,.68,.3,.68),dark);
            }
            sign('NORTH STAR',-20,1.89,-9.89,0,4.2,.74,'#16374d');
            // Ribbed pier apron and high-contrast edges on the gangways.
            for (const z of [-36.8,-9.2]) {
                line(-20,z,12,1.52,0x384f59);
                for(let j=0;j<22;j++) line(-25.75+j*.55,z,.29,1.4,0x977253,.05);
            }
            for (const z of [-14,-32]) for (const side of [-1,1]) {
                const p=z+side*1.99;
                bar([-14,3,p],[-5,.03,p],.16,gold);
                for(let k=0;k<5;k++) bar([-14+k*1.8,2.88-k*.6,p],[-12.2+k*1.8,.15,p],.09,dark);
            }
            for (const z of [-42,14]) {
                // Lattice boom, crane trolley, cables, striped load block.
                for (const side of [-1,1]) {
                    const p=z+side*.86;
                    for (let i=0;i<16;i++) bar([-34+i*1.5,14+i%2*1.42,p],[-32.5+i*1.5,14+(i+1)%2*1.42,p],.13,gold);
                    cube('paint',-22,15.4,p,24,.13,.14,gold);
                    for (let i=0;i<6;i++) bar([-24+2*(i%2),i*2.1,z+side*1.04],[-24+2*((i+1)%2),i*2.1+2.1,z+side*1.04],.18,dark);
                    cube('paint',-20,11,z+side*1.02,2.78,1.35,.09,dark);
                }
                for (const x of [-14.7,-13.3]) bar([x,13,z],[x,8,z],.045,dark);
                cube('hazard',-14,7.65,z,2,.64,.8,0xffffff);
                ring(-14,7.3,z,.42,dark);
            }
            for (const x of [-13.5,-3,3.5,10.5,17.5,24.5]) {
                for (let z=-62;z<18;z+=4) line(x,z,.12,2.7,0xf0b232);
            }
            for (const b of map.blocks.filter(b=>b.kind==='container')) {
                const {x,z,w,d,h}=b;
                for (const s of [-1,1]) {
                    for (let y=.05;y<h;y+=2.6) {
                        cube('paint',x,y,z+s*d/2,w,.11,.09,dark);
                        cube('paint',x+s*w/2,y,z,.09,.11,d,dark);
                        if (w>d) continue;
                        cube('paint',x,y+1.82,z+s*(d/2+.018),1.95,.36,.06,ivory);
                        for (const off of [-.8,-.28,.28,.8])
                            cube('steel',x+off,y+.13,z+s*(d/2+.07),.056,2.18,.06,0xd7c7ad);
                        for (const side of [-1,1])
                            cube('paint',x+s*(w/2+.02),y+1.34,z+side*2.88,.05,.8,.85,side>0?ivory:gold);
                    }
                }
            }
            for (const b of map.buildings.filter(o=>['control','warehouse'].includes(o.name))) {
                const x=(b.x0+b.x1)/2,z=b.z1;
                for(let i=-3;i<=3;i++) cube('paint',x+i*1.8,3.2,z,1.55,.72,.12,0x34596b);
                cube('paint',x,2.75,z+.55,8,.14,1.4,gold);
                for(const s of [-1,1]) cube('hazard',x+2.74*s,0,z,.35,2.75,.12,0xffffff);
            }
            // Distant freighters break up the sea horizon.
            for (const [x,z] of [[-69,-58],[-84,12],[-52,-115]]) {
                cube('paint',x,-2,z,9,4,39,hull);
                cube('panel',x,2,z+14,8,7,5,ivory);
                for (let j=0;j<4;j++) cube('tin',x,2,z-13+j*6,8,3+2*(j%2),5.9,j%2?rust:gold);
            }
        }

        function rail() {
            const green=0x286060, red=0xc2462f;
            // Riveted train shed, fan-shaped roof ribs and suspended lights.
            for (const z of [-7,-17,-29,-39]) {
                for (const s of [-1,1]) {
                    const x=12*s;
                    cube('steel',x,0,z,.32,10,.32,green);
                    cube('hazard',x,0,z,.39,1.4,.4,0xffffff);
                    bar([x,7,z],[s*8,10,z],.23,green);
                    bar([x,10,z],[0,14,z],.32,green);
                    bar([x,10,z],[0,10,z],.21,green);
                    for (let i=1;i<=5;i++) {
                        const px=s*(12-i*2);
                        bar([px,10,z],[px,10+i*2/3,z],.09,green);
                        bar([px,10+i*2/3,z],[px-2*s,10,z],.11,green);
                    }
                    cube('steel',s*6,9.72,z,3,.28,.55,dark);
                    cube('glow',s*6,9.68,z,2.86,.06,.46,0xffedbc);
                }
            }
            for (let i=-6;i<=6;i++) {
                const y=14-Math.abs(i)*2/3;
                cube('paint',i*2,y,-23,.15,.15,33,green);
                if (Math.abs(i)>2)
                    geo('tin',unit.box,at(i*2,y+.15,-23,2.13,.09,33,0,0,-Math.sign(i)*.322),0x557479);
            }
            for (const z of [-6.75,-39.25]) {
                for (const s of [-1,1]) {
                    if (s===1) geo('paint',unit.cyl,at(0,10,z,1.37,.32,1.37,pi/2),dark);
                    geo('glow',unit.cyl,at(0,10,z+s*.17,1.16,.04,1.16,pi/2),0xffe4ab);
                    for (let i=0;i<12;i++) {
                        const a=i*pi/6;
                        geo('paint',unit.box,at(Math.sin(a),10+Math.cos(a),z+.21*s,.08,.18,.06,0,0,-a),dark);
                    }
                    for (const [x,y] of [[.73,10.58],[-.51,10.18]]) bar([0,10,z+s*.23],[x,y,z+s*.23],.092,dark);
                    for (const x of [-7,7]) {
                        if (s === (z>-20?1:-1)) {
                            cube('paint',x,7.38,z,5.3,1.36,.16,dark);
                            for (const k of [-1,1]) cube('steel',x+k*2,8.7,z,.06,1.3,.06,dark);
                        }
                        sign(x<0?'01   WEST':'02   EAST',x,8.08,z+s*.1,s>0?0:pi,5,1.12,'#143138','#ffde85');
                    }
                }
            }
            for (const b of map.blocks.filter(o=>o.kind==='train')) {
                const {x,y0:y,z,w,d}=b, col=x>0?green:red;
                for(const s of [-1,1]) {
                    const side=x+s*w/2, end=z+s*d/2;
                    cube('paint',side,y+1.1,z,.15,1.73,d,col);
                    cube('paint',side,y+1.35,z,.18,.13,d,ivory);
                    for(let i=-2;i<=2;i++){
                        cube('paint',side+s*.08,y+1.69,z+i*2.08,.08,.98,1.76,ivory);
                        cube('paint',side+s*.13,y+1.77,z+i*2.08,.06,.8,1.6,dark);
                        cube('glow',side+s*.17,y+2.4,z+i*2.08,.025,.09,1.5,0xfac478);
                    }
                    cube('paint',x,y+1.1,end,w,1.76,.13,col);
                    cube('paint',x,y+1.3,end,w,.22,.15,ivory);
                    for(const k of [-1,1]) {
                        cube('paint',x+k*w*.225,y+1.77,end,w*.4,.88,.16,dark);
                        geo('glow',unit.cyl,at(x+k*w*.39,y+1.24,end+s*.1,.16,.12,.16,pi/2),0xffd495);
                    }
                }
            }
            for(const s of [-1,1]) {
                for(const z of [-30,-16]) {
                    cube('brick',s*12,.05,z,.09,2.65,7.98,0xb17860);
                    cube('hazard',s*12,2.53,z,.13,.22,7.99,0xffffff);
                }
                for(const x of [-10.5,-5.6,5.6,10.5])
                    line(x,-23,.16,21,0xffcb56,2.82);
                for (const z of [-45,-1]) {
                    cube('steel',s*23,0,z,.18,6,.18,dark);
                    cube('paint',s*23,4.3,z,.84,2.1,.4,dark);
                    for (let j=0;j<3;j++) geo('glow',unit.cyl,at(s*23,4.7+j*.64,z+.26,.24,.17,.24,pi/2),j===2?0xff5138:0x364344);
                }
            }
            for (let i=0;i<10;i++) {
                const x=B.x1+6,z=-68+i*10;
                cube('brick',x,0,z,9,8,9.98,0xbd876d);
                for(let j=-1;j<=1;j++) cube('paint',x-4.51,4,z+j*3,.15,2,2,dark);
                if (i%3===1) geo('brick',unit.cyl,at(x,12,z,1,21,1),0xbe835b);
            }
        }

        function village() {
            const sand=0xffdfa6, teal=0x197374, roof=0xb84929;
            function cypress(x,y,z,h) {
                const w=h*.115;
                cube('wood',x,y,z,.24,h*.46,.24,0x604028);
                geo('foliage',unit.ico1,at(x,y+h*.53,z,w,h*.44,w),0x365935);
                geo('foliage',unit.ico1,at(x,y+h*.79,z,w*.71,h*.3,w*.71),0x60803a);
            }
            function windowArch(x,y,z,w,h) {
                cube('wood',x,y,z,w,h,.12,0x382728);
                geo('paint',unit.cyl,at(x,y+h,z,w/2,.13,w/2,pi/2),0x382728);
                for(let j=0;j<9;j++) {
                    const a=pi*j/8;
                    geo('paint',unit.box,at(x+w*.59*Math.cos(a),y+h+w*.59*Math.sin(a),z+.04,w*.21,w*.21,.18,0,0,a),sand);
                }
                for (const s of [-1,1]) cube('paint',x+s*.59*w,y,z,.19*w,h,.21,sand);
                cube('paint',x,y-.12,z,w*1.6,.18,.35,sand);
            }
            for(const s of [-1,1]) {
                const x=10*s;
                for (const y of [6.1,9,10.68]) cube('paint',x,y,-52,5.5,.23,5.5,sand);
                for(const k of [-1,1]) {
                    cube('brick',x+k*2.42,6,-49.48,.34,5,.27,sand);
                    windowArch(x+k*1.02,9.38,-49.4,.84,.76);
                }
                cube('paint',x,6.45,-49.29,1.35,2.52,.07,teal);
                for(const k of [-1,1]) {
                    const px=x+k*1.7;
                    cube('wood',px,6,-49.38,.16,3,.26,0x412c28);
                    lamp(px,7.6,-49.11,.32);
                }
                geo('paint',unit.box,at(x,7.63,-49.21,.58,.58,.08,0,0,pi/4),gold);
                cube('wood',x,14.72,-52,.095,1.98,.095,dark);
                cube('paint',x+.66,15.73,-52,1.32,.83,.07,teal);
                // Recessed doors in the retaining walls, clear of the stairs.
                for (const k of [5,14]) {
                    const z=k===5?-38.94:-12.94, px=k===5?s*5:s*9;
                    windowArch(px,k===5?3.18:.15,z,1.7,1.73);
                    cube('wood',px,k===5?3.18:.15,z+.11,1.62,1.65,.08,0xa85a2b);
                }
                for (const z of [-27,-43]) {
                    const y=z===-27?4.1:7;
                    cube('paint',x,y,z,5.18,.12,z===-27?5.18:4.18,sand);
                    for (let j=0;j<9;j++)
                        geo('foliage',unit.ico,at(x+R(-2,2),y+.21,z+R(-1,1),.42,.36,.37),j%3?0x5d8236:0xae3958);
                }
                for (const z of [-43,-52]) cypress(x+s*1.82,z===-43?7:6,z+1.35,z===-43?4:6);
                for (const z of [-12,-6,-1]) {
                    cube('brick',s*2.87,3,z,.56,1.24,.56,sand);
                    lamp(s*2.87,4.25,z,.4);
                }
                // Two shallow stone arches along the sides of the bridge.
                for (const z of [-9.75,-3.25]) for(let j=0;j<=14;j++) {
                    const a=pi*j/14;
                    geo('masonry',unit.box,at(s*2.95,2.13+.59*Math.sin(a),z+3.23*(j/7-1),.32,.91,.46),sand);
                }
                for (let i=0;i<15;i++) cypress(s*R(34.7,39),0,-70+i*6,R(6,13));
            }
            // Plaster hillside houses and terracotta pitched roofs behind the village.
            for(let i=0;i<18;i++){
                const x=i%2?39:-40,z=-68+Math.floor(i/2)*11,h=R(6,14);
                cube('panel',x,0,z,8,h,10,[sand,0xf4b378,0xffdfbf][i%3]);
                for(const s of [-1,1]) geo('brick',unit.box,at(x+2.14*s,h+.94,z,4.86,.28,10.65,0,0,-s*.43),roof);
                for(const off of [-3,0,3]) cube('paint',x-Math.sign(x)*4,h-3,z+off,.16,1.7,1.16,teal);
            }
            // Overhead festival strings ride above the walking surfaces.
            for(const [z,h,span] of [[-7,6.5,19],[-24,8,14],[-42,11,10]]) {
                const pt=i=>[span*i/10,h+1.7*(i/10)**2,z];
                for(let i=-10;i<10;i++){
                    const a=pt(i),b=pt(i+1);
                    bar(a,b,.036,dark);
                    const [x,y]=pt(i+.5);
                    geo('paint',unit.box,at(x,y-.38,z,.66,.82,.035,0,0,pi/4),[teal,roof,gold,ivory][(i+10)%4]);
                }
            }
        }

        function arctic() {
            const orange=0xff5925, frost=0xd6f4ff;
            // Triangular panel seams on the radome, merged into one wire mesh.
            const edges = own(new T.EdgesGeometry(unit.ico1,1));
            const shell = new T.LineSegments(edges,own(new T.LineBasicMaterial({color:0x4f7a92})));
            shell.position.set(0,10,-30); shell.scale.setScalar(4.025);
            group.add(shell);
            for (const h of [1,3.5,5.7]) {
                cube('paint',0,h,-30,3.26,.28,3.26,orange);
                for (const s of [-1,1]) {
                    bar([-1.41,h,-30+1.55*s],[1.41,h+2.3,-30+1.55*s],.13,frost);
                    bar([1.41,h,-30+1.55*s],[-1.41,h+2.3,-30+1.55*s],.13,frost);
                }
            }
            geo('steel',unit.cyl,at(0,6,-30,3.3,.4,3.3),dark);
            for(let j=0;j<18;j++) {
                const p=i=>[3.12*Math.cos(i*tau/18),6.98,-30+3.12*Math.sin(i*tau/18)];
                const a=p(j);
                bar(a,p(j+1),.072,orange);
                bar(a,[a[0],6.15,a[2]],.08,orange);
            }
            cube('steel',0,13.8,-30,.12,1.6,.12,dark);
            geo('glow',unit.sphere,at(0,15.4,-30,.24,.25,.24),0xff3333);
            for(const x of [-23,23]) {
                const z=x<0?-43:-5;
                for(const s of [-1,1]) {
                    cube('paint',x+4*s,0,z+6,1.8,3.45,.2,orange);
                    cube('glow',x+4*s,2.35,z+6.14,1.33,.31,.09,0xffdf8c);
                    for (const j of [-4,4]) {
                        cube('paint',x+s*5,0,z+j,.18,3.46,3.6,orange);
                        cube('paint',x+s*5.1,1.36,z+j,.14,1.38,2.58,dark);
                        cube('glow',x+s*5.2,1.57,z+j,.07,.96,2.21,0xffc25e);
                    }
                }
                for (let j=-2;j<=2;j++) cube('steel',x+3.5,4.4,z+j*1.3,.44,1.26,.44,dark);
            }
            for (const b of map.blocks.filter(b=>b.kind==='tank')) {
                geo('paint',unit.cyl,at(b.x,2.4,b.z,2.05,.64,2.05),orange);
                geo('paint',unit.cyl,at(b.x,4.12,b.z,2.05,.2,2.05),frost);
            }
            for (let i=0;i<24;i++) {
                const a=i*tau/24;
                geo('paint',unit.box,at(-15+7*Math.sin(a),.057,3+7*Math.cos(a),1.63,.022,.38,0,a,0),ivory,bare);
                if(i%3===0) geo('glow',unit.cyl,at(-15+8*Math.sin(a),.11,3+8*Math.cos(a),.24,.16,.24),0x45faff);
            }
            // Windblown drifts, navigation poles and remote communications masts.
            for(let i=0;i<28;i++) {
                const x=i%2?B.x1+1:B.x0-1,z=-75+Math.floor(i/2)*8;
                geo('paint',unit.ico1,at(x,0,z,2,R(2,5),7),frost);
                if (i%4<2) {
                    for(let j=0;j<8;j++) cube('paint',x,j*1.05,z,.22,1.06,.22,j%2?orange:frost);
                    lamp(x,8.4,z);
                }
            }
            for(const x of [-47,47]) {
                for (let i=0;i<9;i++) {
                    const y=i*3;
                    for(const s of [-1,1]) {
                        bar([x+1.1*s,y,-42],[x+1.1*s,y+3,-42],.19,i%2?orange:frost);
                        bar([x+1.1*s,y,-42],[x-1.1*s,y+3,-42],.12,dark);
                    }
                }
                lamp(x,27,-42,.58);
                for(const y of [17,23]) geo('panel',unit.sphere,at(x,y,-41,2,2,.4,-.32,.3,0),frost);
            }
        }
    }
    return {light,dress};
})();
