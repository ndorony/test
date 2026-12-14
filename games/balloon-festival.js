// Optional scenery only. Keep the range geometry, ray targets and adaptive
// resolution unchanged. Paint the distant fair once, even on mobile.
const BalloonFestival = (() => {
    function backdrop(colors) {
        const canvas = document.createElement('canvas');
        canvas.width = 2048;
        canvas.height = 512;
        const c = canvas.getContext('2d');
        const sky = c.createLinearGradient(0,0,0,512);
        sky.addColorStop(0,'#141537');
        sky.addColorStop(.58,'#643d88');
        sky.addColorStop(1,'#ff9966');
        c.fillStyle = sky;
        c.fillRect(0,0,2048,512);
        function disc(x,y,r,color) {
            c.fillStyle = color;
            c.beginPath();
            c.arc(x,y,r,0,Math.PI*2);
            c.fill();
        }
        for (let i=1;i<260;i++) disc(i*167%2048,i*i*11%340,1+i%3*.5,'#fff9');
        for (let k=0;k<3;k++) {
            for (let x=0;x<2100;x+=20) {
                disc(x,375+k*68+36*Math.sin(x*.012+k),86,['#552f62','#392752','#211d40'][k]);
            }
        }
        // Illuminated wheels and gondolas behind the striped tent silhouettes.
        for (const x of [435,1613]) {
            c.save();
            c.translate(x,230);
            c.strokeStyle='#ffb96d';
            c.lineWidth=4;
            c.beginPath();
            c.arc(0,0,144,0,Math.PI*2);
            c.stroke();
            for (let i=0;i<20;i++) {
                c.rotate(Math.PI/10);
                c.fillStyle='#ffc28780';
                c.fillRect(-1,0,2,144);
                disc(0,144,10,i%2 ? '#ff637d' : '#63e6ef');
                disc(0,144,5,'#fff6bf');
            }
            disc(0,0,18,'#ffdc86');
            c.restore();
        }
        for (let i=0;i<14;i++) {
            const x=i*154, h=290+70*Math.sin(i*2);
            c.fillStyle='#151632';
            c.fillRect(x,400,154,112);
            for (let j=0;j<7;j++) {
                c.fillStyle=j%2 ? '#f9c38a' : i%2 ? colors.primary : '#be395c';
                c.beginPath();
                c.moveTo(x+77,h);
                c.lineTo(x+j*22,400);
                c.lineTo(x+j*22+22,400);
                c.fill();
                disc(x+j*22+11,407,4,'#fff6be');
            }
        }
        const map = new THREE.CanvasTexture(canvas);
        map.encoding = THREE.sRGBEncoding;
        return map;
    }

    function build(g) {
        const colors = (getTheme() || themeOptions.base).colors;
        const group = new THREE.Group();
        // Pear-shaped latex, pinched towards the knot. All colours share
        // this geometry and restore the original sphere on leaving High.
        const latex = new THREE.SphereGeometry(.85,36,24);
        const vertices = latex.attributes.position;
        for (let i=0; i<vertices.count; i++) {
            const y = vertices.getY(i);
            const taper = 1 + .18*y - .22*Math.min(0,y)**2;
            vertices.setXYZ(i,vertices.getX(i)*taper,y,vertices.getZ(i)*taper);
        }
        latex.computeVertexNormals();
        const rim = new THREE.DirectionalLight(0xffad61,1.65);
        rim.position.set(-5,6,-10);
        group.add(rim);
        const map = backdrop(colors);
        const mural = new THREE.MeshBasicMaterial({map, toneMapped:false});
        const positions = [];
        for (let i=0;i<120;i++) positions.push(Math.sin(i*23)*12,.3+i%17*.51,-5-i%9);
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
        const lights = new THREE.Points(geo,new THREE.PointsMaterial({
            color:0xffdd86, size:.055, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending
        }));
        group.add(lights);
        g.scene.add(group);
        const uniforms = g.sky.material.uniforms;
        return {group, lights, mural, map, latex, ring:new THREE.RingGeometry(.65,.7,40), wall:g.wall.material, materials:new Map(),
            top:uniforms.top.value.clone(), bottom:uniforms.bottom.value.clone(), sun:g.sun.color.clone()};
    }

    function apply(g, high) {
        if (!high && !g.festival) return;
        const f = g.festival || (g.festival = build(g));
        f.group.visible = high;
        g.wall.material = high ? f.mural : f.wall;
        const u = g.sky.material.uniforms;
        u.top.value.set(high ? 0x080926 : f.top);
        u.bottom.value.set(high ? 0x914673 : f.bottom);
        g.sun.color.set(high ? 0xffcca5 : f.sun);
        for (const b of g.balloons) {
            if (!b.group || b.disposed) continue;
            const base = g.balloonMats[b.color];
            if (high && !f.materials.has(b.color)) {
                f.materials.set(b.color,new THREE.MeshPhysicalMaterial({
                    color:b.color, map:base.map, roughness:.19, clearcoat:1, clearcoatRoughness:.06,
                    sheen:new THREE.Color(0x67342a), emissive:b.color, emissiveIntensity:.12
                }));
            }
            b.sphere.geometry = high ? f.latex : g.balloonGeo;
            b.sphere.material = b.knot.material = high ? f.materials.get(b.color) : base;
            b.sphere.rotation.y = 0;
        }
    }

    function animate(g,t) {
        const lights = g.festival.lights;
        lights.position.y = Math.sin(t*.7)*.38;
        lights.rotation.y = Math.sin(t*.3)*.12;
        lights.material.opacity = .65+.25*Math.sin(t*2);
        for (const b of g.balloons) {
            if (b.group && !b.disposed) b.sphere.rotation.y = .26*Math.sin(t*1.3+b.phase);
        }
    }

    function burst(g, position) {
        const mesh = new THREE.Mesh(g.festival.ring, new THREE.MeshBasicMaterial({
            color:0xffdc8c, blending:THREE.AdditiveBlending, transparent:true, depthWrite:false
        }));
        mesh.position.copy(position);
        mesh.quaternion.copy(g.camera.quaternion);
        g.scene.add(mesh);
        g.particles.push({mesh, vel:new THREE.Vector3(), gravity:0, grow:4, life:.35, maxLife:.35});
    }

    function dispose(g) {
        const f = g.festival;
        if (!f) return;
        f.materials.forEach(m => m.dispose());
        f.lights.geometry.dispose();
        f.lights.material.dispose();
        f.latex.dispose();
        f.ring.dispose();
        f.mural.dispose();
        f.map.dispose();
    }
    return {apply, animate, burst, dispose};
})();
