const assert=require('node:assert/strict'),path=require('node:path'),os=require('node:os');
const {chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});try{
 const p=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>localStorage.setItem('sarah.videoSync.overlays.v1',JSON.stringify({phase:{x:.02,y:.57,w:.31,h:.35,opacity:1},cardiac:{x:.02,y:.02,w:.31,h:.3,opacity:1}})));
 await p.route('**/api/**',r=>r.request().url().includes('/src/')?r.continue():r.fulfill({json:[]}));
 await p.goto('http://127.0.0.1:5175/scripts/tests/fixtures/video-sidebar-resize.html');await p.locator('input[type=file][accept*="video"]').first().setInputFiles('logs/two-angle-test.mp4');await p.getByRole('button',{name:'Full Telemetry',exact:true}).click();
 const phase=p.locator('[data-video-overlay=phase]'),hr=p.locator('[data-video-overlay=cardiac]'),v=p.locator('video:visible').first();await phase.locator('.phase-overlay-summary strong').waitFor();
 assert.equal(await hr.getByText(/Drag boundary|Near climax.*Climax/).count(),0);assert.equal(await phase.locator('.video-phase-legend,input[type=range]').count(),0);
 await phase.getByRole('button',{name:'Phase details',exact:true}).click();await p.getByRole('dialog',{name:'Phase evidence details',exact:true}).waitFor();for(const key of ['approach','plateau','recovery'])assert.ok(await p.getByRole('dialog',{name:'Phase evidence details',exact:true}).locator(`[data-monitor-series=${key}]`).count());await p.getByRole('button',{name:'Close evidence',exact:true}).click();
 await hr.getByRole('button',{name:'HR trend details',exact:true}).click();await hr.getByRole('group',{name:'HR trend options',exact:true}).waitFor();assert.match(await hr.innerText(),/Smoothed HR/);await hr.getByRole('button',{name:'Close',exact:true}).click();
 await p.keyboard.press('h');await v.evaluate(video=>{video.pause();video.currentTime=10;video.dispatchEvent(new Event('timeupdate'));});await p.screenshot({path:'logs/review-monitor-328-wide.png'});
 const handle=await phase.getByRole('button',{name:/Resize .* overlay/}).boundingBox();await p.mouse.move(handle.x+10,handle.y+10);await p.mouse.down();await p.mouse.move(handle.x-70,handle.y-45,{steps:10});await p.mouse.up();await p.waitForTimeout(150);
 assert.equal(await phase.locator('.phase-overlay-scores meter').count(),3);assert.equal(await phase.locator('.phase-overlay-summary').evaluate(el=>el.scrollWidth>el.clientWidth+2),false);assert.equal(await hr.locator('.monitor-native-toolbar').evaluate(el=>el.scrollWidth>el.clientWidth+2),false);
 const body=await phase.locator('.phase-overlay-summary strong').boundingBox(),before=await phase.boundingBox();
 await p.mouse.move(body.x+8,body.y+5);await p.mouse.down();await p.waitForTimeout(400);await p.mouse.move(body.x+90,body.y+5,{steps:8});await p.mouse.up();
 assert.ok((await phase.boundingBox()).x>before.x+20,'hold on reading moves card');assert.equal(await p.evaluate(()=>String(getSelection())), '');
 await p.mouse.move(800,350);await p.waitForTimeout(2300);assert.equal(await p.locator('[data-review-cursor-idle=true]').count(),0,'paused playback never hides cursor');
 await v.evaluate(video=>video.play());await v.click({position:{x:850,y:300}});await p.waitForTimeout(2200);assert.equal(await p.locator('[data-review-cursor-idle=true]').count(),1,'playing media hides cursor only after viewport click');
 // A descendant can stop bubbling; document capture still wakes the pointer.
 await v.evaluate(video=>video.addEventListener('pointermove',e=>e.stopPropagation()));await p.mouse.move(850,351);assert.equal(await p.locator('[data-review-cursor-idle=true]').count(),0,'moving pointer restores without clicking');
 const moved=await phase.boundingBox();await p.mouse.move(moved.x+12,moved.y+10);await p.waitForTimeout(2300);assert.equal(await p.locator('[data-review-cursor-idle=true]').count(),0,'navigating a card keeps the pointer visible');
 await v.click({position:{x:850,y:300}});await p.waitForTimeout(2200);assert.equal(await p.locator('[data-review-cursor-idle=true]').count(),1);await v.evaluate(video=>video.pause());assert.equal(await p.locator('[data-review-cursor-idle=true]').count(),0,'pause restores immediately');
 await p.screenshot({path:'logs/review-monitor-328-compact.png'});assert.deepEqual(errors,[]);console.log('PASS native phase/HR renderers, uncluttered compact cards, details retained; cursor wakes on movement, stays visible for controls/paused video, hides only after clicking playing video');
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
