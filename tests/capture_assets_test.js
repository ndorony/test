'use strict';
// Keep the optional close-up assets compatible with the vendored GLTFLoader.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {test} = require('node:test');
const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name));
const dir = 'assets/capture-point/models/quay/';
for (const id of ['pickup','van','sedan','container','crane','finish-assaultRifle','finish-bullpup','finish-sniperRifle']) {
    test('quay model '+id, () => {
        const file = dir+id+'.glb', data = read(file);
        for (const registry of ['index.html','service-worker.js']) assert(read(registry).includes(file));
        assert.equal(data.toString('ascii',0,4),'glTF');
        assert.equal(data.readUInt32LE(4),2);
        assert.equal(data.readUInt32LE(8),data.length);
        const meta = JSON.parse(data.subarray(20,20+data.readUInt32LE(12)));
        assert(!meta.extensionsRequired?.length);
        assert(meta.meshes.length && meta.meshes.every(m => m.primitives.length));
        if (!id.startsWith('finish-')) assert(meta.images?.length);
        for (const img of meta.images || []) {
            assert(['image/png','image/jpeg'].includes(img.mimeType));
            assert(meta.bufferViews[img.bufferView].byteLength > 0);
        }
        for (const buffer of meta.buffers) assert(!buffer.uri);
    });
}
