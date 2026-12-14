// node tests/replay_finger_log.cjs <Studio JSON file>
'use strict';
const {readFileSync} = require('node:fs');
const {interpret,motion,elevation} = require('../games/hand-landmarks');
const {frames,videoSize:[width,height]} = JSON.parse(readFileSync(process.argv[2],'utf8'));
const move=motion();
const stats={frames:frames.length, originalPoses:0, poses:0, originalShots:[], shots:[]};
for (const {ms,debug,shot} of frames) {
    const {landmarks,straight,pose,world} = debug;
    if (pose) stats.originalPoses++;
    if (shot) stats.originalShots.push(ms);
    const d={landmarks};
    // Logs from the reference re-run carry world landmarks; Studio logs carry
    // the measured pitch. Older logs fall back to the screen estimate.
    const pitch=world ? elevation(world[5],world[8]) : debug.pitch;
    const point=landmarks && interpret(landmarks,straight,width/height,d,pitch);
    if (point) stats.poses++;
    if (move(point,ms,d)?.shot) stats.shots.push(ms);
}
console.log(JSON.stringify(stats));
