const assert=require('node:assert/strict'),path=require('node:path'),os=require('node:os');
const {chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']});try{
 const context=await browser.newContext({viewport:{width:1600,height:1000}}),p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await context.route('**/api/**',r=>r.request().url().includes('/src/')?r.continue():r.fulfill({json:r.request().url().includes('whisperSTT')?{text:'You.'}:[]}));
 await p.goto('http://127.0.0.1:5175/scripts/tests/fixtures/video-sidebar-resize.html');await p.locator('input[type=file][accept*="video"]').first().setInputFiles('logs/two-angle-test.mp4');
 const open=()=>p.getByRole('button',{name:'Full Telemetry',exact:true}).click(),header=p.locator('.video-full-header');
 await open();await p.locator('video:visible').first().click();await p.keyboard.press('h');await p.waitForTimeout(100);assert.equal(await header.isVisible(),false);
 await p.keyboard.press('Backspace');await header.waitFor({state:'visible'});assert.equal(await p.locator('.video-full-header').count(),1);
 await p.keyboard.press('Backspace');await header.waitFor({state:'detached'});await p.waitForTimeout(150);assert.ok(p.url().includes('video-sidebar-resize'));
 await open();await p.locator('video:visible').first().click();await p.keyboard.press('h');await p.goBack();await header.waitFor({state:'visible'});await p.goBack();await header.waitFor({state:'detached'});assert.ok(p.url().includes('video-sidebar-resize'));
 await open();await p.locator('video:visible').first().click();await p.keyboard.press('h');assert.equal(await p.evaluate(()=>window.dispatchEvent(new Event('sarah:display-back',{cancelable:true}))),false);await header.waitFor({state:'visible'});
 await p.locator('video:visible').first().click();await p.keyboard.press('h');await p.evaluate(()=>{window.dispatchEvent(new MouseEvent('mousedown',{button:3,bubbles:true,cancelable:true}));window.dispatchEvent(new MouseEvent('mouseup',{button:3,bubbles:true,cancelable:true}));});await header.waitFor({state:'visible'});
 await p.locator('video:visible').first().click();await p.keyboard.press('m');const editor=p.locator('.video-event-editor'),note=editor.locator('textarea');await editor.waitFor();await note.fill('Typed note');await note.press('Backspace');assert.equal(await note.inputValue(),'Typed not');assert.equal(await header.count(),1);await editor.getByRole('button',{name:'Cancel',exact:true}).click();
 const evidence=await p.evaluate(async()=>{
  const {reviewAudioHasSignal,inspectReviewAudio}=await import('/src/lib/reviewDictation.js');
  const {createReviewMicrophone}=await import('/src/lib/reviewMicrophone.js');
  const context=new AudioContext(),destination=context.createMediaStreamDestination(),gain=context.createGain(),osc=context.createOscillator();osc.connect(gain);gain.gain.value=0;gain.connect(destination);osc.start();
  let calls=0;const texts=[],states=[];const mic=createReviewMicrophone({getUserMedia:async()=>destination.stream,createRecorder:s=>new MediaRecorder(s,{mimeType:'audio/webm;codecs=opus'}),transcribe:async()=>{calls++;return 'You.';},onText:t=>texts.push(t),onState:s=>states.push(s)});
  await mic.start();await new Promise(r=>setTimeout(r,1800));await mic.stop();osc.stop();await context.close();return{calls,texts,states,zero:reviewAudioHasSignal([new Float32Array(16000)],16000)};
 });assert.equal(evidence.calls,0,JSON.stringify(evidence));assert.deepEqual(evidence.texts,[]);assert.equal(evidence.zero,false);
 const latency=await p.evaluate(async()=>{
  const {createReviewMicrophone}=await import('/src/lib/reviewMicrophone.js');const c=new AudioContext(),d=c.createMediaStreamDestination(),o=c.createOscillator();o.connect(d);o.start();let first=null,started=performance.now();const mic=createReviewMicrophone({getUserMedia:async()=>d.stream,createRecorder:s=>new MediaRecorder(s,{mimeType:'audio/webm;codecs=opus'}),transcribe:async()=> 'left toes flexed',onText:t=>{if(first===null)first=performance.now()-started;},onState:()=>{}});await mic.start();await new Promise(r=>setTimeout(r,1400));await mic.stop();o.stop();await c.close();return first;
 });assert.ok(latency>0&&latency<1400,`first preview ${latency}ms`);
 assert.deepEqual(errors,[]);console.log('PASS Backspace/browser Back/mouse Back/native Back restore one display level; typing protected; real silent MediaRecorder audio never transcribes You; first live preview '+Math.round(latency)+'ms');
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
