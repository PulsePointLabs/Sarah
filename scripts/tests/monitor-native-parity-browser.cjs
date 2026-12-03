const assert=require('node:assert/strict'),path=require('node:path'),os=require('node:os');
const {chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});try{
 const p=await browser.newPage({viewport:{width:1440,height:980}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 const ids=['metric-heart-rate','metric-rmssd','hrv','phase','cardiac','autonomic','civet','howl'];
 await p.addInitScript(ids=>{localStorage.clear();localStorage.setItem('sarah.videoSync.overlays.v1',JSON.stringify(Object.fromEntries(ids.map((id,i)=>[id,{x:i%4*.25,y:Math.floor(i/4)*.5,w:.245,h:.49,opacity:1}]))));},ids);
 await p.goto('http://127.0.0.1:5175/scripts/tests/fixtures/monitor-native-parity.html');await p.locator('[data-video-overlay=hrv]').waitFor();await p.evaluate(()=>document.fonts.ready);
 assert.ok(await p.evaluate(()=>document.fonts.check('14px MonitorRoboto')&&document.fonts.check('14px MonitorMono')));
 assert.equal(await p.locator('[data-video-overlay=metric-heart-rate]').evaluate(e=>getComputedStyle(e).opacity),'1');
 assert.match(await p.locator('[data-video-overlay=phase]').innerText(),/Approach/);
 await p.screenshot({path:'logs/monitor-native-329-gallery.png'});
 for(const [w,h] of [[76,44],[150,60],[160,100],[200,130],[320,220],[620,220]]){
  for(const id of ids){
   await p.evaluate(({id,w,h})=>window.nativeParity.controller.update(id,{x:0,y:0,w:w/innerWidth,h:h/innerHeight},{snap:false,mode:'resize'}),{id,w,h});
   await p.waitForTimeout(75);const card=p.locator(`[data-video-overlay="${id}"]`);
   const issues=await card.evaluate(e=>{const b=e.getBoundingClientRect();return [...e.querySelectorAll('.monitor-metric-value,.monitor-native-hrv-value>label,.monitor-native-window-picker button,.monitor-native-window-picker select,.monitor-native-stat-chip')].filter(n=>{const s=getComputedStyle(n);return n.getClientRects().length&&s.display!=='none'}).map(n=>{const r=n.getBoundingClientRect();return {text:n.innerText,w:r.width,h:r.height,x:r.x,y:r.y,clip:r.x<b.x-1||r.y<b.y-1||r.right>b.right+2||r.bottom>b.bottom+2,font:getComputedStyle(n).fontSize};}).filter(n=>n.clip);});
   assert.deepEqual(issues,[],`${id} at ${w}x${h} must fit visible readings`);
   if(id==='hrv'){assert.ok(await card.getByText('RMSSD',{exact:true}).isVisible());assert.ok(await card.getByText('SDNN',{exact:true}).isVisible());}
  }
 }
 assert.equal(await p.evaluate(()=>window.nativeParity.raw()),await p.evaluate(()=>window.nativeParityRaw),'display units/layout cannot change raw pressure');
 const raw=await p.evaluate(()=>window.nativeParityRaw);
 await p.evaluate(()=>{localStorage.setItem('sarah.videoSync.overlayCardSettings.v1.civet.displayUnit',JSON.stringify('kPa'));window.dispatchEvent(new StorageEvent('storage',{key:'sarah.videoSync.overlayCardSettings.v1.civet.displayUnit'}));});
 await p.waitForTimeout(100);assert.equal(await p.locator('[data-video-overlay=civet] .monitor-native-unit').innerText(),'kPa');assert.equal(await p.evaluate(()=>window.nativeParity.raw()),raw);
 assert.deepEqual(errors,[]);console.log('PASS native fonts, panel-only alpha, all card sizes including 76x44; both HRV readings; no clipped metrics; source samples preserved through unit changes');
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
