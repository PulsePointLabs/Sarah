const assert=require('node:assert/strict'),path=require('node:path'),os=require('node:os'),http=require('node:http'),fs=require('node:fs');
const {chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
(async()=>{
 const file=path.resolve('logs/two-angle-test.mp4'),size=fs.statSync(file).size;let requests=0,closed=0;
 const server=http.createServer((req,res)=>{
  requests++;const match=/bytes=(\d+)-(\d*)/.exec(req.headers.range||''),start=match?+match[1]:0,end=match&&match[2]?Math.min(size-1,+match[2]):size-1;
  res.writeHead(match?206:200,{'Content-Type':'video/mp4','Accept-Ranges':'bytes','Content-Length':end-start+1,'Access-Control-Allow-Origin':'*','Cache-Control':'no-store',...(match?{'Content-Range':`bytes ${start}-${end}/${size}`}:{})});
  const stream=fs.createReadStream(file,{start,end,highWaterMark:64*1024});let timer, chunks=0;stream.on('data',chunk=>{stream.pause();res.write(chunk);timer=setTimeout(()=>stream.resume(),24+(++chunks%16===0?250:0));});stream.on('end',()=>res.end());res.on('close',()=>{clearTimeout(timer);stream.destroy();closed++;});
 });await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']});
 try{const page=await browser.newPage();await page.goto('http://127.0.0.1:5175/scripts/tests/fixtures/video-sidebar-resize.html');
 await page.route('**/api/**',r=>r.request().url().includes('/src/')?r.continue():r.fulfill({json:[]}));
 await page.locator('input[type=file][accept*="video"]').first().setInputFiles('logs/two-angle-test.mp4');await page.getByRole('button',{name:'Full Telemetry',exact:true}).click();
 const actual=page.locator('video:visible').first();await actual.evaluate(async(v,url)=>{v.src=url;v.muted=true;v.load();await new Promise(r=>v.addEventListener('loadedmetadata',r,{once:true}));},`http://127.0.0.1:${server.address().port}/video.mp4?app`);
 await actual.click();await page.keyboard.press('Digit6');await page.keyboard.press('Space');await page.getByRole('status',{name:'Playback buffering',exact:true}).waitFor();assert.equal(await page.getByRole('status',{name:'Playback buffering',exact:true}).evaluate(e=>{const b=e.querySelector('button'),r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),true,'buffer status Pause remains above the full-telemetry viewport');
 await page.keyboard.press('m');await page.locator('.video-event-editor').waitFor();await page.getByRole('status',{name:'Playback buffering',exact:true}).waitFor({state:'detached'});await page.waitForTimeout(2500);assert.equal(await actual.evaluate(v=>v.paused),true,'opening annotation must cancel pending buffer resume');await page.locator('.video-event-editor').getByRole('button',{name:'Cancel',exact:true}).click();
 const result=await page.evaluate(async url=>{
  const {createVideoPlaybackBuffer}=await import('/src/lib/videoPlaybackBuffer.js');
  const video=document.createElement('video');video.muted=true;video.style.cssText='position:fixed;inset:0;width:640px;height:360px;z-index:99999';document.body.append(video);
  const states=[],results=[];let controller;
  for(const speed of [3,4,5,6]){
   video.pause();video.src=url+'?speed='+speed;video.load();
   await new Promise((resolve,reject)=>{video.addEventListener('loadedmetadata',resolve,{once:true});video.addEventListener('error',reject,{once:true});});
   video.currentTime=0;video.playbackRate=speed;
   controller=createVideoPlaybackBuffer(video,{onState:s=>states.push({...s,speed})});
   const start=performance.now();await video.play().catch(e=>{if(e.name!=='AbortError')throw e;});
   await new Promise((resolve,reject)=>{const timer=setInterval(()=>{if(video.currentTime>=20){clearInterval(timer);resolve();}else if(performance.now()-start>18000){clearInterval(timer);reject(Error(`Playback stuck at ${video.currentTime} with ${speed}x`));}},100);});
   results.push({speed,at:video.currentTime,elapsedMs:Math.round(performance.now()-start),dropped:video.getVideoPlaybackQuality().droppedVideoFrames});controller.pause();controller.dispose();
  }
  video.remove();return{results,holds:states.filter(s=>s.waiting).length};
 },`http://127.0.0.1:${server.address().port}/video.mp4`);
 assert.deepEqual(result.results.map(r=>r.speed),[3,4,5,6]);assert.ok(result.results.every(r=>r.at>=20));console.log('PASS real ranged MP4 over throttled ~13 Mbps stream with 250ms transfer gaps at 3/4/5/6x; no stuck buffering; '+JSON.stringify({...result,requests}));
 }finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
