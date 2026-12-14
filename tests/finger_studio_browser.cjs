// Run with the same Playwright and installed Chrome as shooting_modes_browser.cjs.
const {chromium} = require('playwright');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');

(async () => {
    const browser = await chromium.launch({channel:'chrome'});
    try {
        const page = await browser.newPage();
        page.setDefaultTimeout(8000);
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        // Exercise the explicit offline fallback without depending on the WAN.
        await page.route('https://cdn.jsdelivr.net/**', route=>route.abort());
        await page.goto(pathToFileURL(path.resolve(__dirname,'../finger-studio.html')).href);
        await page.evaluate(() => {
            const c=document.createElement('canvas');
            c.width=128; c.height=96;
            const ctx=c.getContext('2d');
            let pose=null;
            window.draw=two=>{ pose=two; };
            function render(two) {
                ctx.fillStyle='black'; ctx.fillRect(0,0,128,96);
                if (two===null) return;
                ctx.fillStyle='white';
                ctx.fillRect(60,35,25,28);
                ctx.fillRect(68,21,6,22);
                ctx.fillRect(35,38,28,5);
                if (two) ctx.fillRect(35,45,28,5);
            };
            navigator.mediaDevices.getUserMedia=async()=>{
                const stream=window.stream=c.captureStream(25);
                pose=null;
                const timer=setInterval(()=>{
                    if (stream.getVideoTracks()[0].readyState==='ended') clearInterval(timer);
                    else render(pose);
                },40);
                return stream;
            };
        });
        await page.locator('main > section button').click();
        const click = label=>page.getByRole('button',{name:label}).click();
        await click('כיול וסטודיו');
        await click('התחלה עם לוג ווידאו');
        await page.evaluate(()=>draw(false));
        await page.waitForFunction(()=>document.querySelector('.fs-panel').__vue__._report.frames.some(f=>f.debug.pose==='right'));
        await page.evaluate(()=>draw(true));
        await page.waitForFunction(()=>document.querySelector('.fs-panel').__vue__._report.frames.some(f=>f.debug.separated));
        await click('עצירה וסיכום');
        assert.equal(await page.evaluate(()=>stream.getVideoTracks()[0].readyState),'ended');
        for (const label of ['הורדת לוג','הורדת וידאו']) {
            const [download]=await Promise.all([page.waitForEvent('download'),click(label)]);
            const data=fs.readFileSync(await download.path());
            assert.ok(data.length>100);
            if (label.includes('לוג')) assert.ok(JSON.parse(data).frames.some(f=>f.debug.thumb));
        }
        await page.setViewportSize({width:360,height:640});
        await click('בדיקה חדשה');
        await click('כיול וסטודיו');
        await click('התחלה עם לוג בלבד');
        await page.evaluate(()=>draw(true));
        await page.waitForFunction(()=>document.querySelector('.fs-panel').__vue__._report.frames.length>2);
        // Check the last guided step and automatic end without a 30 s sleep.
        await page.evaluate(()=>{document.querySelector('.fs-panel').__vue__._start-=25000;});
        await page.waitForFunction(()=>document.querySelector('.fs-panel').__vue__.step===5);
        await page.evaluate(()=>{document.querySelector('.fs-panel').__vue__._start-=5000;});
        await page.getByRole('button',{name:'הורדת לוג JSON'}).waitFor();
        assert.equal(await page.evaluate(()=>stream.getVideoTracks()[0].readyState),'ended');
        assert.equal(await page.getByText('הורדת וידאו').count(),0);
        // Model interface fixture, not a test of the downloaded weights.
        await page.unroute('https://cdn.jsdelivr.net/**');
        const headers={'Access-Control-Allow-Origin':'*'};
        await page.route('https://cdn.jsdelivr.net/**', route=>route.fulfill({
            headers,contentType:'text/javascript',body:`
                export const FilesetResolver={forVisionTasks:async base=>({base})};
                export const HandLandmarker={createFromOptions:async (files,options)=>{
                    if(options.runningMode!=='VIDEO' || options.numHands!==1 ||
                       options.baseOptions.modelAssetBuffer.length!==3) throw Error('bad options');
                    return {
                        detectForVideo(video,time) {
                            const coords=[[70,80],[68,69],[65,59],[64,49],[63,38]];
                            for(let i=0;i<4;i++) {
                                const y=50+i*7;
                                coords.push([54,y],[44,y],i?[43,y+5]:[34,y],i?[53,y+4]:[25,y]);
                            }
                            return {landmarks:[coords.map(([x,y])=>({x:x/128,y:y/96,z:0}))]};
                        },
                        close(){window.closedModel=true}
                    };
                }};
            `
        }));
        await page.route('https://storage.googleapis.com/**', route=>route.fulfill({headers,body:'abc'}));
        await click('בדיקה חדשה');
        await page.getByRole('button',{name:'סטודיו מעקב',exact:true}).click();
        await click('התחלה עם לוג בלבד');
        await page.waitForFunction(()=>document.querySelector('.fs-panel').__vue__._report.frames.some(f=>
            f.debug.pose==='one' && f.debug.landmarks.length===21 && f.aim.x>.8));
        await click('עצירה וסיכום');
        assert.ok(await page.evaluate(()=>window.closedModel));
        assert.deepEqual(errors,[]);
        console.log('Standalone studio: one/two fingers, camera stop, video, JSON, retry and log-only passed');
    } finally { await browser.close(); }
})().catch(e=>{console.error(e); process.exitCode=1;});
