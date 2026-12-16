/*
 * Capture Point browser QA (Harbor Lab 7 Domination, solo).
 * Requires Playwright on NODE_PATH, a Chrome channel and Python for the static
 * server. Run from the repo root:  node tests/capture_browser.cjs [suites...]
 * Suites: study, field, results, completion, layout, routes (default: all). Screenshots and a
 * JSON log go to artifacts/capture-point.
 * --pipe serves the files through Playwright routing instead of Python, for
 * systems without TCP loopback.
 * Only real UI input is used, except where marked TEST SHORTCUT (running the
 * match clock forward to reach the results screen without waiting 8 minutes).
 */
'use strict';
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {spawn} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const origin = 'http://127.0.0.1:8898';
const out = path.resolve('artifacts/capture-point');
fs.mkdirSync(out, {recursive:true});
const wait = ms => new Promise(r => setTimeout(r, ms));
const pipeMode = process.argv.includes('--pipe');
const args = process.argv.slice(2).filter(a => a !== '--pipe'), enabled = k => !args.length || args.includes(k);
const PRIVATE = /"(question|answer|options|correct|result|listName)"/;
const log = [], errors = [], review = new Set();
const pass = msg => { console.log('PASS', msg); log.push(msg); };
let browser;

async function localRoutes(context) {
    await context.route('**/*', route => {
        const u = new URL(route.request().url());
        const file = path.resolve('.'+(u.pathname === '/' ? '/index.html' : decodeURIComponent(u.pathname)));
        if (u.origin !== origin || !file.startsWith(process.cwd()+path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile())
            return route.fulfill({status:404, body:''});
        return route.fulfill({path:file});
    });
}

async function open(name, {touch = false, short = false, reduced = false, viewport = {width:900, height:600}} = {}) {
    const context = await browser.newContext({viewport, hasTouch:touch, isMobile:touch,
        reducedMotion:reduced ? 'reduce' : 'no-preference', serviceWorkers:'block'});
    if (pipeMode) await localRoutes(context);
    await context.addInitScript(() => {
        delete Navigator.prototype.serviceWorker;
        window.speechSynthesis.speak = () => {};
        // Solo play never joins a team room. The entry screen may ask the team
        // server whether it is there (a lobby probe, to decide whether TEAM is
        // shown); record any socket that sends anything else.
        window.sockets = [];
        window.WebSocket = class extends WebSocket {
            send(data) { if (!/^\{"version":\d+,"lobby":true\}$/.test(String(data))) window.sockets.push(this); return super.send(data); }
        };
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    let booting = true;
    const bootErrors = [];
    const fail = text => (booting ? bootErrors : errors).push(text);
    page.on('pageerror', e => { fail(e.stack); console.log(e.message); });
    page.on('console', m => {
        if (!['error', 'warning'].includes(m.type())) return;
        const text = m.text()+' '+m.location().url;
        // No team server in this run: the entry screen's quiet probe fails to connect.
        if (/GPU stall due to ReadPixels|glBlitFramebuffer|WebGL|WebSocket connection to .* failed/.test(text)) review.add(text.slice(0, 300));
        else if (/capture-point|capture_point|\[Vue warn\]/i.test(text)) { if (!errors.includes(text)) { fail(text); console.log(text.slice(0, 300)); } }
        else review.add(text.slice(0, 300));
    });
    page.on('websocket', ws => ws.on('framesent', ({payload}) => { if (PRIVATE.test(payload)) errors.push('private data on wire'); }));
    for (let attempt = 1; ; attempt++) {
        try {
            await page.goto(origin, {waitUntil:'domcontentloaded', timeout:60000});
            await page.waitForFunction(() => typeof BaseGameComponent !== 'undefined' && typeof Vue !== 'undefined' &&
                typeof CaptureSim !== 'undefined' && typeof CaptureHud !== 'undefined' && typeof createCapturePointComponent !== 'undefined',
                null, {timeout:60000, polling:100});
            if (bootErrors.length) throw Error('shell load errors: '+bootErrors[0].split('\n')[0]);
            break;
        } catch (e) {
            if (attempt >= 3) { errors.push(...bootErrors); throw e; }
            console.log('Retrying boot of', name, '-', e.message.split('\n')[0]);
            bootErrors.length = 0;
        }
    }
    const id = await page.evaluate(short => {
        const find = (node, id = '') => node.appType === 'capture_point' ? id :
            node.items?.map((child, i) => find(child, id ? id+'_'+i : String(i))).find(Boolean);
        const id = find(apps);
        if (!id) throw Error('Missing capture_point registration');
        const app = getItemById(apps, id);
        const weights = getDataList(app.listName).map((_, i) => short ? (i === 0 ? 1 : 0) : 8);
        setLocalStorage(getActivityMode()+'_'+id+'_Weights', weights);
        setCurrentLevelProgress(id, weights);
        setLocalStorage(id+'_new_items', []);
        const record = window.recordAttemptResult;
        window.attempts = [];
        window.recordAttemptResult = (...a) => { window.attempts.push(a); return record(...a); };
        location.hash = '/play/capture_point/'+id;
        return id;
    }, short);
    await page.waitForSelector('.cp-game', {timeout:30000});
    booting = false;
    if (bootErrors.length) errors.push(...bootErrors);
    await page.evaluate(() => { window.g = document.querySelector('.cp-game').__vue__; while (!g.mode && g.$children.length) window.g = g.$children[0]; });
    await page.evaluate(() => Object.assign(g, {quality:'low', en:true}));
    const until = (fn, arg, timeout) => page.waitForFunction(fn, arg, {polling:60, timeout});
    const snap = async label => { await page.screenshot({timeout:60000, path:path.join(out, name+'-'+label+'.png')}); };
    const away = async () => {
        await page.evaluate(() => { location.hash = '/app/'+g.currentAppId; });
        await until(() => g._isDestroyed);
        await wait(150);
        assert.equal(await page.locator('.cp-game').count(), 0);
        assert.equal(await page.evaluate(() => sockets.length), 0, 'solo play joins no team room');
        await context.close();
    };
    return {page, until, snap, away, id, name};
}

// Start a match from the entry screen: loadout card, Start, skip the flyover,
// wait out the 3-2-1 countdown.
async function deploy(h, kit = 0, {tap = false} = {}) {
    const {page, until} = h;
    const card = page.locator('.cp-class').nth(kit);
    await (tap ? card.tap() : card.click());
    assert.equal(await card.getAttribute('aria-checked'), 'true');
    await (tap ? page.locator('.cp-solo').tap() : page.locator('.cp-solo').click());
    await until(() => g.mode === 'intro');
    assert.equal(await page.locator('.cp-skip').count(), 1);
    if (tap) await page.locator('.cp-skip').tap();
    else await page.keyboard.press('Space');
    await until(() => g.mode === 'play');
    await until(() => g.countNum > 0 && document.querySelector('.cp-countdown'));
    await until(() => !g._countdown && g.countNum === 0, null, 20000);
    assert.deepEqual(await page.evaluate(() => [g.me.kit, g.me.mag, g.me.reserve, g.inShelter]), [kit, 0, 0, true]);
}

async function quiz(h, wrong = false) {
    const {page, until} = h;
    await until(() => g.mode === 'quiz' && !g.feedback);
    const before = await page.evaluate(() => attempts.length);
    await page.waitForTimeout(350);   // answers are armed 300 ms after the question appears
    await page.evaluate(wrong => {
        const i = g.quiz.options.findIndex(o => (o === g.quiz.result) !== wrong);
        const btn = document.querySelectorAll('.cp-answer')[i];
        btn.click(); btn.click();     // a double click counts once
    }, wrong);
    await until(() => g.feedback || g.mode !== 'quiz');
    assert.equal(await page.evaluate(() => attempts.length), before+1);
    assert.equal(await page.evaluate(() => attempts.at(-1)[2]), !wrong);
}

async function study() {
    const h = await open('study'), {page:p, until, snap} = h;
    assert.equal(await p.locator('.cp-levels button[aria-pressed=true]').getAttribute('value'), 'easy');
    await p.locator('.cp-levels button[value=normal]').click();
    await deploy(h, 1);
    assert.match(await p.locator('.cp-interact').innerText(), /Study in the shelter/i);
    await snap('shelter');
    await p.keyboard.press('e');
    await until(() => g.mode === 'quiz' && document.activeElement === g.$refs.questionHeading);
    assert.equal(await p.locator('.cp-bench').count(), 1);
    assert.equal(await p.locator('.cp-bench .cp-brass').count(), 0);
    assert.equal(await p.locator('.cp-clip i').count(), 15);
    // A wrong answer earns nothing and keeps the same question.
    const q = await p.evaluate(() => g.quiz.question);
    await quiz(h, true);
    await until(() => !g.feedback);
    assert.deepEqual(await p.evaluate(() => [g.me.mag, g.quiz.question]), [0, q]);
    for (let i = 1; i <= 3; i++) {
        await quiz(h);
        await until(n => g.me.mag === n, i*5);
        assert.equal(await p.locator('.cp-bench .cp-brass').count(), i*5);
        if (i === 2) await snap('bench');
    }
    await until(() => !g.feedback && g.me.mag === 15);
    await snap('magazine-full');
    await quiz(h);
    await until(() => g.me.reserve === 5);
    assert.equal(await p.evaluate(() => g.ammoTotal), 20);
    assert.equal(await p.locator('.cp-bench .cp-brass').count(), 15);
    assert.deepEqual(await p.locator('.cp-bench .cp-counts bdi').allTextContents(), ['5','20']);
    assert.equal(await p.evaluate(() => attempts.length), 5);
    // Digits answer too.
    await until(() => g.mode === 'quiz' && !g.feedback);
    await p.waitForTimeout(350);
    const right = await p.evaluate(() => g.quiz.options.indexOf(g.quiz.result));
    if (right < 4) {
        await p.keyboard.press('Digit'+(right+1));
        await until(() => g.me.reserve === 10);
    }
    await until(() => !g.feedback);
    await p.keyboard.press('Escape');
    await until(() => g.mode === 'play');
    assert.deepEqual(await p.locator('.cp-ammo .cp-counts bdi').allTextContents(), right < 4 ? ['10','25'] : ['5','20']);
    pass('Study: empty start, five rounds per correct answer, wrong answer retries, magazine then reserve');
    await h.away();
}

async function field() {
    const h = await open('field'), {page:p, until, snap} = h;
    await p.locator('.cp-levels button[value=normal]').click();
    await deploy(h, 0);
    // Load a few rounds first.
    await p.keyboard.press('e');
    await quiz(h); await until(() => g.me.mag === 5);
    await until(() => !g.feedback);
    await p.locator('.cp-cancel').click();
    await until(() => g.mode === 'play');
    // No firing from the shelter: J and clicks do nothing.
    await p.keyboard.down('j');
    await p.waitForTimeout(400);
    await p.keyboard.up('j');
    assert.deepEqual(await p.evaluate(() => [g.me.mag, g.me.shots, g.fireFx]), [5, 0, 0]);
    assert.match(await p.locator('.cp-prompts').innerText(), /Study in the shelter/i, 'the study prompt, not a fire prompt');
    // C toggles crouch, Space jumps, Tab shows the scoreboard.
    await p.keyboard.press('c');
    await until(() => g.me.crouch);
    await p.keyboard.press('c');
    await until(() => !g.me.crouch);
    await p.keyboard.down('Tab');
    await until(() => g.board && document.querySelector('.cp-scoreboard .cp-board'));
    await snap('scoreboard');
    await p.keyboard.up('Tab');
    await until(() => !g.board);
    // Out of the east door and into the yard, then fire.
    await p.evaluate(() => { g._controls.yaw = 0; g._controls.pitch = 0; });
    await p.keyboard.down('d');
    await until(() => g.me.x > 5.2);
    await p.keyboard.up('d');
    assert(await p.evaluate(() => !g.inShelter));
    await p.keyboard.press('Space');
    await until(() => g.me.y > .1);
    await until(() => g.me.y === 0);
    await p.keyboard.down('j');
    await until(() => g.me.shots > 0);
    await p.keyboard.up('j');
    assert(await p.evaluate(() => g.me.mag < 5));
    assert(await p.evaluate(() => document.querySelectorAll('.cp-compass .cp-strip b').length === 3));
    assert.equal(await p.locator('.cp-zones span').count(), 3);
    await snap('field');
    // Esc pauses (the pause panel has the board), resume returns.
    await p.keyboard.press('Escape');
    await until(() => g.mode === 'pause');
    await p.locator('.cp-resume').click();
    await until(() => g.mode === 'play');
    pass('Field: no fire in shelter, crouch, jump, scoreboard, exit, fire, compass and pause');
    await h.away();
}

async function completion() {
    const h = await open('completion', {reduced:true, short:true, viewport:{width:640,height:480}});
    const {page:p, until} = h;
    await p.locator('.cp-arena select').selectOption('rail');
    await deploy(h);
    await p.keyboard.press('e');
    await quiz(h);
    await until(() => g.done && g.mode === 'play');
    assert.deepEqual(await p.evaluate(() => [g.s.mapId, g._destination, attempts.length]),
        ['rail','/app/'+h.id,1]);
    await p.evaluate(() => g.exit());
    await until(() => g._isDestroyed);
    assert.equal(await p.evaluate(() => location.hash), '#/app/'+h.id);
    await h.away();
    pass('Rail Terminal: completed lesson once, returned to match, then exited to app');
}

async function results() {
    const h = await open('results', {reduced:true}), {page:p, until, snap} = h;
    await deploy(h, 2);
    // TEST SHORTCUT: run the match clock to its end instead of waiting 8 minutes.
    await p.evaluate(() => { g._world.clock = g._world.length-.2; });
    await until(() => g.mode === 'over' && document.querySelector('.cp-results'));
    assert.match(await p.locator('.cp-results h2').innerText(), /Victory|Defeat|Draw/i);
    assert(await p.locator('.cp-results .cp-tiles div').count() >= 4);
    await snap('results');
    await p.locator('.cp-again').click();
    await until(() => g.mode === 'intro' && !g.results);
    assert.deepEqual(await p.evaluate(() => [g.me.mag, g.s.clock < 1]), [0, true]);
    pass('Results screen and Play again redeploy empty');
    await h.away();
}

async function layout() {
    const h = await open('touch', {touch:true, reduced:true}), {page:p, until, snap} = h;
    const sizes = [[360, 640], [812, 375], [768, 1024], [1024, 768], [1366, 768], [1920, 1080]];
    const themes = await p.evaluate(() => Object.keys(themeOptions));
    for (const [i, key] of themes.entries()) {
        const [width, height] = sizes[i % sizes.length];
        await p.setViewportSize({width, height});
        await p.evaluate(({i, key}) => {
            setTheme(key); g.theme = getTheme(); g.en = !!(i % 2); g.quality = ['low', 'standard', 'high'][i % 3];
        }, {i, key});
        await p.waitForTimeout(300);
        assert.equal(await p.evaluate(() => document.querySelector('.cp-game').dir), i % 2 ? 'ltr' : 'rtl');
        assert.equal(await p.locator('.cp-class').count(), 3);
        const mapId = ['port','rail','village','arctic','harbor'][i%5];
        await p.locator('.cp-arena select').selectOption(mapId);
        await until(id => g.s.mapId === id && g._map.map.id === id, mapId);
        assert.equal(await p.evaluate(() => getLocalStorage('capturePreferences', {}).mapId), mapId);
        const level = ['beginner','easy','normal','hard'][i%4];
        await p.locator('.cp-levels button[value='+level+']').tap();
        assert.equal(await p.evaluate(() => getLocalStorage('capturePreferences', {}).difficulty), level);
        await snap(key+'-entry');
        await deploy(h, i % 3, {tap:true});
        assert.equal(await p.evaluate(() => g.s.difficulty), level);
        assert.equal(await p.evaluate(() => g._world.mapId), mapId);
        assert.equal(await p.locator('.cp-guide').count(), level==='beginner' ? 1 : 0);
        await snap(key+'-play');
        // Nothing of the HUD may spill out of the viewport.
        const spill = await p.evaluate(() => [...document.querySelectorAll('.cp-hud button, .cp-ammo, .cp-vitals, .cp-top')]
            .filter(el => { const r = el.getBoundingClientRect(); return r.width && (r.left < -1 || r.top < -1 || r.right > innerWidth+1 || r.bottom > innerHeight+1); })
            .map(el => el.className));
        assert.deepEqual(spill, [], key+' '+width+'x'+height);
        await p.locator('.cp-interact').tap();
        await until(() => g.mode === 'quiz');
        await snap(key+'-quiz');
        await quiz(h);
        await until(n => g.me.mag === n, [15,10,5,5][i%4]);
        await p.evaluate(() => g.leave());
        await until(() => g.mode === 'entry');
        pass(key+' '+width+'x'+height+' '+(i % 2 ? 'LTR' : 'RTL')+' entry, deploy, study prompt and quiz');
    }
    await h.away();
}

async function routes() {
    // Leaving during the flyover and during a question cleans up; the score persists.
    const a = await open('route-intro');
    await a.page.locator('.cp-solo').click();
    await a.until(() => g.mode === 'intro');
    await a.away();
    const b = await open('route-quiz');
    await deploy(b, 0);
    await b.page.keyboard.press('e');
    await quiz(b);
    await b.page.evaluate(() => { location.hash = '/app/'+g.currentAppId; });
    await b.until(() => g._isDestroyed);
    await wait(1000);
    assert.equal(await b.page.evaluate(() => attempts.length), 1);
    await b.page.reload({waitUntil:'domcontentloaded', timeout:60000});
    await b.page.waitForFunction(() => typeof createCapturePointComponent !== 'undefined', null, {timeout:60000});
    await b.page.evaluate(id => { location.hash = '/play/capture_point/'+id; }, b.id);
    await b.page.waitForSelector('.cp-game', {timeout:30000});
    await b.page.evaluate(() => { window.g = document.querySelector('.cp-game').__vue__; while (!g.mode && g.$children.length) window.g = g.$children[0]; });
    assert.equal(await b.page.evaluate(() => g.score), 1);
    await b.away();
    pass('Route away during intro and quiz; score persistence');
}

const pythonServer = `
import functools, http.server as h
class Server(h.ThreadingHTTPServer):
    request_queue_size=256
    daemon_threads=True
class Handler(h.SimpleHTTPRequestHandler):
    protocol_version='HTTP/1.1'
    def log_message(self,*a): pass
Server(('127.0.0.1',8898),functools.partial(Handler,directory='.')).serve_forever()
`;
const httpOk = () => new Promise(resolve => {
    require('node:http').get(origin+'/index.html', r => { r.resume(); resolve(r.statusCode === 200); }).on('error', () => resolve(false));
});
(async () => {
    const http = pipeMode ? null : spawn('python', ['-c', pythonServer], {stdio:'ignore', windowsHide:true});
    try {
        browser = await chromium.launch({channel:process.env.CP_CHANNEL || 'chrome',
            args:['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist']});
        if (!pipeMode) {
            let up = false;
            for (let i = 0; i < 150 && !up; i++) { up = await httpOk(); if (!up) await wait(100); }
            if (!up) throw Error('Static server did not start');
        }
        for (const [key, suite] of [['study', study], ['field', field], ['results', results], ['completion', completion], ['layout', layout], ['routes', routes]]) {
            if (!enabled(key)) continue;
            const started = Date.now();
            try { await suite(); }
            catch (e) { errors.push(String(e.stack)); console.log('FAIL', key, e.message.split('\n')[0]); }
            console.log('Suite', key, 'took', Math.round((Date.now()-started)/1000)+'s');
        }
    } finally {
        await browser?.close();
        http?.kill();
        fs.writeFileSync(path.join(out, (args.join('-') || 'all')+'.json'), JSON.stringify({log, errors, review:[...review]}, null, 2));
    }
    assert.deepEqual(errors, []);
})().catch(e => { console.error(e); process.exitCode = 1; });
