'use strict';
// Capture Point HUD: the theme adapter gives readable contrast in every theme
// in themes.js, the template carries bilingual study and out-of-ammo prompts
// and none of the retired reward keys, and the computed readouts (study bench,
// station banner, clock, compass, chips, kits, ammo state) behave.
const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
global.CaptureSim = require('../games/capture-point/simulation');
const hud = require('../games/capture-point/hud');
const C = hud.computed;

const context = {module:{exports:{}}};
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../themes.js'), 'utf8')+'\nthis.themeOptions=themeOptions;', context);
const tr = en => (he, e) => en ? e : he;
// A computed-property context: plain fields plus lazily evaluated computeds.
function ctx(fields, en = true) {
    const o = {en, tr:tr(en), ...fields};
    for (const k of ['clockLeft', 'zoneHere', 'ammoState']) if (!(k in fields))
        Object.defineProperty(o, k, {get:() => C[k].call(o)});
    return o;
}
const zones = (patch = {}) => CaptureSim.create().zones.map((z, i) => ({...z, ...(patch[i] || {})}));

test('palette contrast holds in every theme', () => {
    const keys = Object.keys(context.themeOptions);
    assert(keys.length >= 6);
    for (const key of keys) {
        const p = hud.palette(context.themeOptions[key].colors);
        assert(hud.contrast(p.text, p.tint) >= 12, key+' text on panel');
        assert(hud.contrast(p.hi, p.tint) >= 7, key+' highlight on panel '+p.hi+' '+p.tint);
        assert(hud.contrast(p.ink, p.hi) >= 7, key+' ink on highlight');
        assert.match(p.glass, /^rgba\(\d+,\d+,\d+,\.84\)$/);
    }
    // Malformed or missing colours fall back safely.
    for (const colors of [{primary:'nope'}, {}, undefined, {accent:'#fff', primary:'#000'}]) {
        const p = hud.palette(colors);
        assert(hud.contrast(p.hi, p.tint) >= 7 && hud.contrast(p.text, p.tint) >= 12);
    }
    // Team colours read on the dark panel.
    for (const side of ['blue', 'red']) assert(hud.contrast(hud.sides[side], '#101418') >= 4.5, side);
    console.log('Capture Point HUD palette passes contrast in '+keys.length+' themes');
});

test('template: bilingual study and out-of-ammo prompts; no infinite ammo or retired reward keys', () => {
    const t = hud.template;
    assert(/{{/.test(t));
    assert.match(t, /Study in the shelter/);
    assert.match(t, /לימוד במחסה/);
    assert.match(t, /Out of ammo/);
    assert.match(t, /אין תחמושת/);
    assert.match(t, /nearby==='study'/);
    assert.match(t, /ammoState==='out'/);
    assert.match(t, /ask\('study'\)/);
    assert(!/∞/.test(t), 'no infinite reserve');
    assert.match(t, /me\.reserve/);
    // Old design remnants: reward keys Q/X/C, upgrades, caches, decryption, skins.
    for (const old of [/ask\('(supply|shield|charge|cache|capture|intel|boss)'\)/, /cp-ask-/, /upgrade/i, /Decrypt/,
        /quiz\.steps/, /cp-ammo-call/, /hack a terminal/, /\bskin\b/, /Mega Bot|מגה/])
        assert(!old.test(t), 'remnant '+old);
    // The new screens the browser test drives exist.
    for (const cls of ['cp-solo', 'cp-class', 'cp-skip', 'cp-countdown', 'cp-interact', 'cp-answer', 'cp-bench',
        'cp-results', 'cp-again', 'cp-board', 'cp-compass', 'cp-zones', 'cp-map'])
        assert(t.includes(cls), cls);
});

test('ammo total counts current stock even after spending rounds or reloading', () => {
    for (const [mag, reserve, total] of [[0,0,0],[15,0,15],[15,5,20],[0,5,5],[5,0,5],[15,985,1000]])
        assert.equal(C.ammoTotal.call({me:{mag, reserve, studyRounds:210}}), total);
    assert.equal(C.ammoTotal.call({me:null}), 0);
});

test('ammo state: out with nothing left, low near the end, never while down', () => {
    const state = me => C.ammoState.call({me});
    assert.equal(state({mag:0, reserve:0}), 'out');
    assert.equal(state({mag:3, reserve:5}), 'low');
    assert.equal(state({mag:15, reserve:0}), '');
    assert.equal(state({mag:0, reserve:0, recovery:2}), '');
    assert.equal(state(null), '');
});

test('station banner: secured, contested, capturing and rival capturing', () => {
    const at = (z, patch, extra = {}, en = true) => C.zoneHere.call(ctx({me:{x:z.x, z:z.z, y:0, ...extra}, s:{zones:zones(patch)}}, en));
    const B = CaptureSim.zones[1];
    const secured = at(B, {1:{owner:'blue', progress:1}});
    assert.deepEqual([secured.label, secured.tone, secured.progress], ['Station B secured', 'blue', 1]);
    const contested = at(B, {1:{owner:'blue', progress:.6, contested:true}});
    assert.equal(contested.tone, 'contest');
    assert.match(contested.label, /contested/);
    const taking = at(B, {1:{progress:.3}});
    assert.deepEqual([taking.label, taking.tone], ['Capturing B', 'blue']);
    assert(Math.abs(taking.progress-.3) < 1e-9);
    const rival = at(B, {1:{progress:-.4}});
    assert.deepEqual([rival.label, rival.tone], ['Rival capturing B', 'red']);
    const he = at(B, {1:{owner:'blue', progress:1}}, {}, false);
    assert.match(he.label, /תחנה B/);
    assert.equal(at({x:0, z:30}, {}), null, 'not in a station');
    assert.equal(at(B, {}, {recovery:2}), null, 'not while down');
    assert.equal(at(B, {}, {y:3}), null, 'not from a roof above');
});

test('clock counts down the match in m:ss', () => {
    const clock = c => C.clock.call(ctx({s:{length:480, clock:c}}));
    assert.equal(clock(0), '8:00');
    assert.equal(clock(.4), '8:00');
    assert.equal(clock(420.5), '1:00');
    assert.equal(clock(470), '0:10');
    assert.equal(clock(479.2), '0:01');
    assert.equal(clock(500), '0:00');
});

test('compass marks the three stations by bearing; north is -z', () => {
    const me = {x:0, z:30};
    const c = C.compass.call(ctx({heading:0, me, s:{zones:zones()}}));
    assert.deepEqual(c.marks.map(m => m.letter), ['A', 'B', 'C']);
    assert.equal(c.heading, '000');
    const B = c.marks.find(m => m.letter === 'B');
    assert(Math.abs(B.pos-50) < .5, 'B is dead ahead');
    const A = c.marks.find(m => m.letter === 'A'), Cm = c.marks.find(m => m.letter === 'C');
    assert(A.pos < 50 && Cm.pos > 50, 'A to the left, C to the right');
    for (const m of c.marks) assert(m.pos >= 2 && m.pos <= 98);
    assert(c.ticks.some(t => t.label === 'N' && Math.abs(t.pos-50) < 1e-9));
    const east = C.compass.call(ctx({heading:Math.PI/2, me, s:{zones:zones({0:{owner:'blue'}})}}));
    assert.equal(east.heading, '090');
    assert.equal(east.marks[0].owner, 'blue');
    assert.equal(east.marks[1].owner, 'none');
    assert.deepEqual(C.compass.call(ctx({heading:0, me:null, s:{zones:zones()}})).marks, []);
    assert(C.compass.call(ctx({heading:0, me, s:{zones:zones()}}, false)).ticks.some(t => t.label === 'צ'));
});

test('zone chips, kit cards and rank', () => {
    const chips = C.zoneChips.call(ctx({me:{x:-24, z:2}, s:{zones:zones({0:{owner:'blue', progress:1}, 2:{progress:-.5, contested:true}})}}));
    assert.deepEqual(chips.map(c => [c.id, c.owner, c.taking]), [['A', 'blue', true], ['B', 'none', false], ['C', 'none', false]]);
    assert.equal(chips[0].capColor, hud.sides.blue);
    assert.equal(chips[2].capColor, hud.sides.red);
    assert.equal(chips[2].contested, true);
    const kits = C.kitInfo.call(ctx({}));
    assert.deepEqual(kits.map(k => k.key), CaptureSim.kits.map(k => k.key));
    for (const k of kits) {
        assert(k.name && k.role && k.perk);
        for (const [label, v] of k.stats) assert(label && v >= 0 && v <= 1.0001, k.key+' '+label+' '+v);
    }
    assert.notEqual(C.kitInfo.call(ctx({}, false))[0].name, kits[0].name, 'translated');
    assert.deepEqual(C.rank.call({profile:{xp:0}}), {level:1, progress:0});
    assert.equal(C.rank.call({profile:{xp:250}}).level, 2);
});

test('scoreboard roster lists players and robots by team', () => {
    const s = CaptureSim.create();
    CaptureSim.add(s, 'pilot', 'Me', 0);
    CaptureSim.add(s, 'mate', 'Mate', 1);
    const r = C.roster.call(ctx({s, pid:'pilot'}));
    assert.equal(r.blue.length, 4);
    assert.equal(r.red.length, s.bots.filter(b => b.team === 'red').length);
    assert(r.blue.find(u => u.id === 'pilot').you);
    assert(!r.blue.find(u => u.id === 'mate').you);
});
