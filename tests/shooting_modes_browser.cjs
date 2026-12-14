// Run with Node and Playwright plus installed Chrome. Requests are served
// from the working tree, including the real engine, router, and 3D assets.
// No webcam permission, network access, or live student profile is needed.
'use strict';
const {chromium} = require('playwright'), fs = require('fs'), path = require('path'), assert = require('node:assert/strict');
(async() => {
    const b = await chromium.launch({channel:'chrome', args:['--enable-unsafe-swiftshader']});
    try {
        const context = await b.newContext({serviceWorkers:'block', viewport:{width:1100, height:740}, hasTouch:true});
        const REPO = path.resolve(__dirname, '..');
        const page = await context.newPage();
        await context.route('**/*', route => {
            const f = path.join(REPO, decodeURIComponent(new URL(route.request().url()).pathname));
            const file = f===REPO+path.sep?path.join(REPO, 'index.html'):f;
            if (file.startsWith(REPO+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
            return route.fulfill({status:404, body:''});
        });
        page.setDefaultTimeout(25000);
        await page.addInitScript(() => {delete Navigator.prototype.serviceWorker});
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));

        await page.goto('http://127.0.0.1:8767/');
        await page.evaluate(() => {
            const id = 'grp-ch51-1';
            const app = getItemById(apps, id);
            setLocalStorage(getActivityMode()+'_'+id+'_Weights', getDataList(app.listName).map(() => 10));
            setLocalStorage(id+'_CurrentLevelProgress', {progress:0, total:9999});
            setLocalStorage(id+'_new_items', []);
            location.hash = '/play/balloon_shooter/'+id;
        });
        const sel = page.locator('.range-tools select');
        await sel.waitFor();
        await page.evaluate(() => {window.g = document.querySelector('.shooter-area').parentElement.parentElement.__vue__});

        const level  =  v => sel.selectOption(v);
        const read  =  fn => page.evaluate(fn);
        assert.equal(await read(() => g.graphics), 'standard');
        // A denied pointer lock must leave the 3D range playable.
        await read(() => {
            g.isTouch = false;
            window.order = [];
            g._g.renderer.domElement.requestPointerLock = () => {
                order.push('lock');
                return Promise.reject(new DOMException('Denied', 'NotAllowedError'));
            };
            g.$refs.shooterArea.requestFullscreen = () => {
                order.push('full');
                return Promise.reject(new DOMException('Denied', 'NotAllowedError'));
            };
        });
        await page.locator('.shooter-overlay').click();
        assert.deepEqual(await read(() => order), ['lock', 'full']);
        assert.ok(await sel.isVisible());
        assert.ok(!await page.locator('.shooter-overlay').isVisible());
        await page.locator('.shooter-area > canvas').click({position:{x:80, y:80}});
        assert.equal(await read(() => g.ammoInMag), 7);
        await page.keyboard.press('Escape');
        await page.locator('.shooter-overlay').waitFor();
        await read(() => { g.isTouch = true; g.ammoInMag = g.magazineSize; });
        await level('basic');
        await page.setViewportSize({width:375, height:660});
        assert.equal(await read(() => getComputedStyle(g._g.renderer.domElement).display), 'none');
        await read(() => {window.requests = 0});
        // Close a pending request before the stream resolves.
        await read(() => {navigator.mediaDevices.getUserMedia = () => new Promise(resolve => window.grant = resolve)});
        await page.locator('.range-tools button').tap();
        await page.waitForFunction(() => !!window.grant);
        await page.locator('.finger-setup button').click();
        await read(() => {
            window.late = document.createElement('canvas').captureStream(30);
            grant(late);
            navigator.mediaDevices.getUserMedia = async() => {requests++;throw new DOMException('denied', 'NotAllowedError')};
        });
        await page.waitForFunction(() => late.getTracks()[0].readyState==='ended');
        await page.locator('.range-tools button').tap();
        await page.waitForFunction(() => requests===1 && document.querySelector('.finger-setup p').textContent.includes('נדחתה'));
        await page.locator('.finger-setup button').click();
        await read(() => {
            window.c = document.createElement('canvas'); c.width = 128;c.height = 96;
            window.ctx = c.getContext('2d');ctx.fillRect(0, 0, 128, 96);
            navigator.mediaDevices.getUserMedia = async() => {
                window.stream = c.captureStream(30);
                setTimeout(() => ctx.fillRect(0, 0, 128, 96), 120);
                return stream;
            };
            // Mirror of a finger pointing at the top left button.
            window.draw = y => {
                ctx.fillStyle = 'black';
                ctx.fillRect(0, 0, 128, 96);
                ctx.fillStyle = 'white';
                ctx.fillRect(82, y, 5, 17);
                ctx.fillRect(74, y+17, 24, 40);
            };
        });
        await page.locator('.range-tools button').click();
        await page.locator('.finger-setup video').waitFor();
        await page.locator('.finger-setup button').first().click();
        await read(() => draw(31));
        await page.locator('.finger-dot').waitFor();
        await page.waitForTimeout(350);
        await read(() => draw(21));
        await page.waitForFunction(() => g.targets[0].popped);
        assert.equal(await read(() => g.ammoInMag), 7);
        await page.locator('.finger-tools button').first().click();
        assert.equal(await read(() => stream.getTracks()[0].readyState), 'ended');
        console.log('Camera permission, synthetic video and cleanup passed');
        await page.waitForFunction(() => !g.ended);
        const wrong = await read(() => g._g.balloons.findIndex(b => !b.isCorrect&&b.state==='idle'));
        const idx = await read(() => g.questionIndex);
        await page.locator('[data-slot="'+wrong+'"]').tap();
        await page.keyboard.press(String(wrong+1));
        assert.equal(await read(() => g.ammoInMag), 6);
        for (const [i, key] of (await read(() => Object.keys(themeOptions))).entries()) {
            await page.setViewportSize([{width:390, height:844}, {width:840, height:390}, {width:1024, height:768}][i%3]);
            await page.emulateMedia({reducedMotion:i%2?'reduce':'no-preference'});
            await page.evaluate(k => setTheme(k), key);
            for (const l of ['high', 'standard', 'basic']) {
                await level(l);
                assert.equal(await read(() => g.questionIndex), idx);
                assert.equal(await read(() => g.graphics), l);
                assert.ok(await read(() => g.targets.some(t => t.popped)));
            }
            console.log('quality, resize and retry', key);
        }
        await page.keyboard.press(String(1+await read(() => g._g.balloons.findIndex(b => b.isCorrect))));
        await page.waitForFunction(() => !g.ended&&g.targets.every(t => !t.popped));
        const score = await read(() => g.score);
        await level('high');
        await page.waitForFunction(() => g._g.balloons.every(b => b.rise===1));
        await read(() => {
            g.enableFinger();
            const a = g._g;
            const rec = a.balloons.find(b => b.isCorrect);
            const pos = rec.group.position.clone().project(a.camera);
            g.fingerShot({x:(pos.x+1)/2, y:(1-pos.y)/2, shot:true});
        });
        assert.equal(await read(() => g.score), score+1);
        await page.reload();
        await sel.waitFor();
        await read(() => {window.g = document.querySelector('.shooter-area').parentElement.parentElement.__vue__});
        assert.equal(await read(() => g.score), score+1);
        await level('basic');
        await read(() => {
            const id = g.currentAppId;
            const w = getDataList(g.currentApp.listName).map(() => 0);w[g.questionIndex] = 1;
            setLocalStorage(getActivityMode()+'_'+id+'_Weights', w);
            setLocalStorage(id+'_CurrentLevelProgress', {progress:0, total:1});
            g.flatShot(g._g.balloons.findIndex(b => b.isCorrect))
        });
        await page.waitForFunction(() => location.hash==='#/app/grp-ch51-1');
        console.log('score, 3D ray, reload and completion passed');

        await page.evaluate(() => {
            const id = '0_4_8', app = getItemById(apps, id);
            setLocalStorage(getActivityMode()+'_'+id+'_Weights', getDataList(app.listName).map(() => 10));
            setLocalStorage(id+'_CurrentLevelProgress', {progress:0, total:9999});
            setLocalStorage(id+'_new_items', []);
            window.camera = document.createElement('canvas');
            camera.width = 128;camera.height = 96;
            navigator.mediaDevices.getUserMedia = async() => {
                    const stream = window.videoStream = camera.captureStream(30);
                    setTimeout(() => camera.getContext('2d').fillRect(0, 0, 128, 96), 120);
                    return stream;
            };
            location.hash = '/play/strike_ops/'+id;
        });
        await page.locator('.so-start').waitFor();
        await page.locator('.finger-toggle').click();
        await page.locator('.finger-setup video').waitFor();
        await page.locator('.finger-setup button').first().click();
        await page.locator('.so-start').click();
        await page.waitForSelector('.so-game[data-phase="engaging"]');
        assert.equal(await read(() => {
            const game = document.querySelector('.so-game').__vue__;
            const so = game._so;
            const i = game.options.indexOf(game.question.result);
            game.forceExpose(i);
            game.updateCamera(0);
            so.round.enemies.forEach(e => e.info = game.enemyInfo(e));
            const enemy = so.round.enemies[i];
            const point = game.project(game.torsoWorld(enemy, game.enemyInfo(enemy).pose));
            const event = {x:point.x/so.view.w, y:point.y/so.view.h, shot:true};
            const component = game.$children.find(vm => vm.$options._componentTag==='finger-aim');
            const score = game.score;
            component.$emit('shot', event);
            component.$emit('shot', event);
            return game.score-score;
        }), 1);
        await read(() => {location.hash = '/'});
        await page.waitForFunction(() => videoStream.getTracks()[0].readyState==='ended');
        console.log('Strike Ops projected shot, duplicate guard and cleanup passed');
        await read(() => {
            THREE.WebGLRenderer = class {constructor() {throw Error('test without WebGL')}};
            const id = '0_4_1', app = getItemById(apps, id);
            setLocalStorage(getActivityMode()+'_'+id+'_Weights', getDataList(app.listName).map(() => 10));
            setLocalStorage(id+'_CurrentLevelProgress', {progress:0, total:9999});
            setLocalStorage(id+'_new_items', []);
            location.hash = '/play/balloon_shooter/'+id;
        });
        await page.waitForSelector('.range-flat');
        assert.equal(await read(() => document.querySelectorAll('.range-board button').length), 4);
        await read(() => {
            const game = document.querySelector('.shooter-area').parentElement.parentElement.__vue__;
            game.ammoInMag = 1;
            game.flatShot(game._g.balloons.findIndex(b => !b.isCorrect));
        });
        await page.waitForSelector('.range-load');
        await page.waitForSelector('.range-load', {state:'detached'});
        console.log('Basic fallback and reload without WebGL passed');
        assert.deepEqual(errors, []);
    } finally {
        await b.close();
    }
})().catch(e => {console.error(e);process.exitCode = 1})
