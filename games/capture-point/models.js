/* Capture Point — parked car models (presentation only).
 *
 * CC0 low-poly cars by Rgsdev (assets/capture-point/CREDITS.md), converted from
 * FBX to GLB, loaded once per page with the vendored three.js r128 GLTFLoader.
 * world.js asks for a car only when the models are ready; until then (or if
 * loading fails) it draws its procedural cart. The templates are shared by
 * every world and never disposed: clones share their geometry, and each world
 * owns only the repainted body materials it creates. */
(function (root) {
    'use strict';

    const dir = 'assets/capture-point/models/cars/';
    const FILES = {sedan:'sedan.glb', hatchback:'hatchback.glb', suv:'suv.glb', pickup:'pickup.glb', van:'van.glb'};
    const templates = {}, waiting = new Set();
    let state = '';   // '' | 'loading' | 'ready' | 'failed'

    function prepare(scene) {
        scene.updateMatrixWorld(true);
        scene.traverse(o => {
            if (!o.isMesh) return;
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            for (const m of mats) {
                if (!m) continue;
                // The kit's paint is glossy and saturated; the game's world is matte.
                if ('roughness' in m) { m.roughness = Math.max(m.roughness, .55); m.metalness = Math.min(m.metalness, .2); }
                // The one body colour (not the black/white trim) takes the block's paint.
                m.userData.cpBody = /^body /.test(m.name) && !/black|white/.test(m.name);
                if (/^windows/.test(m.name) && 'roughness' in m) m.roughness = .2;
            }
        });
        const T = root.THREE, box = new T.Box3().setFromObject(scene);
        return {scene, box, size:box.getSize(new T.Vector3())};
    }

    function load() {
        const T = root.THREE;
        if (state || !T || !T.GLTFLoader || typeof document === 'undefined') return;
        state = 'loading';
        const loader = new T.GLTFLoader(), names = Object.keys(FILES);
        let left = names.length, failed = false;
        for (const name of names) loader.load(dir + FILES[name], gltf => {
            templates[name] = prepare(gltf.scene);
            if (--left === 0) done(failed);
        }, undefined, () => { failed = true; if (--left === 0) done(true); });
    }
    function done(failed) {
        state = failed && !Object.keys(templates).length ? 'failed' : 'ready';
        if (state !== 'ready') return;
        for (const fn of [...waiting]) { try { fn(); } catch (e) { /* a listener's own problem */ } }
        waiting.clear();
    }

    /** A car fitted inside the footprint w (across) × d (along), uniform scale,
     *  standing on y, facing +z rotated by ry. paint repaints the body; own(x)
     *  receives each material created for this world so it can be disposed. */
    function make(name, o) {
        const t = templates[name];
        if (!t) return null;
        const T = root.THREE, s = t.size;
        // The GLB export is +Y up with each car's length along z.
        const k = Math.min(o.d / s.z, (o.w + .25) / s.x, o.h ? o.h / s.y : Infinity);
        const inner = t.scene.clone(true);
        inner.position.set(-(t.box.min.x + t.box.max.x)/2, -t.box.min.y, -(t.box.min.z + t.box.max.z)/2);
        const paint = o.paint != null ? new T.Color(o.paint).convertSRGBToLinear() : null, made = new Map();
        inner.traverse(m => {
            if (!m.isMesh) return;
            m.castShadow = !!o.shadows; m.receiveShadow = !!o.shadows;
            if (!paint) return;
            const swap = x => {
                if (!x || !x.userData.cpBody) return x;
                if (!made.has(x)) { const c = x.clone(); c.color.copy(paint); made.set(x, c); if (o.own) o.own(c); }
                return made.get(x);
            };
            m.material = Array.isArray(m.material) ? m.material.map(swap) : swap(m.material);
        });
        const scaled = new T.Group(); scaled.scale.setScalar(k); scaled.add(inner);
        const outer = new T.Group(); outer.add(scaled);
        outer.position.set(o.x, o.y || 0, o.z); outer.rotation.y = o.ry || 0;
        outer.updateMatrixWorld(true);
        outer.traverse(x => { x.matrixAutoUpdate = false; });
        return outer;
    }

    function onReady(fn) {
        if (state === 'ready') return () => {};
        waiting.add(fn);
        return () => waiting.delete(fn);
    }

    // Static quay assets share geometry and textures across scene rebuilds.
    const quay = {};
    let loading;
    function loadQuay() {
        if (!loading) {
            const loader = new root.THREE.GLTFLoader();
            loading = Promise.all(['pickup','van','sedan','container','crane'].map(name =>
                new Promise(resolve => loader.load('assets/capture-point/models/quay/'+name+'.glb', g => {
                    const scene = g.scene;
                    scene.updateMatrixWorld(true);
                    const box = new root.THREE.Box3().setFromObject(scene);
                    quay[name] = {scene, box, size:box.getSize(new root.THREE.Vector3())};
                    resolve();
                }, undefined, () => resolve()))));
        }
        return loading;
    }
    function dockModel(name, x, y, z, angle, w, h, d, tint, own) {
        const t = quay[name];
        if (!t) return null;
        const T = root.THREE, mesh = t.scene.clone(true), pivot = new T.Group();
        const center = t.box.getCenter(new T.Vector3());
        mesh.position.set(-center.x, -t.box.min.y, -center.z);
        if (name === 'crane') {
            // The upper assembly retains its Blender origin above the four game pillars.
            mesh.position.set(0,-26,0);
            pivot.scale.set(.27,.38,8/30);
        } else if (name === 'container') pivot.scale.set(w/t.size.x,h/t.size.y,d/t.size.z);
        else pivot.scale.setScalar(Math.min(w/t.size.x,h/t.size.y,d/t.size.z));
        mesh.traverse(o => {
            if (!o.isMesh) return;
            o.castShadow = !o.material.transparent;
            o.receiveShadow = true;
            if (name === 'container' && o.material.map) {
                o.material = own(o.material.clone());
                o.material.userData.cargoTint = tint;
            }
            if (tint && /^paint($|_)/.test(o.material.name)) {
                o.material = own(o.material.clone());
                o.material.color.setHex(tint).convertSRGBToLinear();
            }
        });
        pivot.userData.quay = true;
        pivot.add(mesh);
        pivot.rotation.y = angle;
        pivot.position.set(x,y,z);
        return pivot;
    }

    root.CaptureModels = {
        loadQuay, dockModel,
        load, make, onReady,
        ready: () => state === 'ready',
        has: name => !!templates[name],
        cars: Object.keys(FILES),
        files: Object.values(FILES).map(f => dir + f)
    };
})(typeof window !== 'undefined' ? window : globalThis);
