import test from 'node:test';
import assert from 'node:assert/strict';
import {createReviewMicrophone} from './reviewMicrophone.js';
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
function fixture(options={}){
  const track={readyState:'live',stop(){this.readyState='ended';}},stream={getTracks:()=>[track]},states=[],texts=[];
  class Recorder{state='inactive';mimeType='audio/webm';start(){this.state='recording';this.ondataavailable({data:new Blob(['audio'])});}stop(){this.state='inactive';queueMicrotask(()=>this.onstop());}}
  const mic=createReviewMicrophone({getUserMedia:async()=>stream,createRecorder:()=>new Recorder(),transcribe:async()=> 'Left toes more flexed.',onState:(phase,message)=>states.push({phase,message}),onText:text=>texts.push(text),previewMs:5,...options});
  return {mic,track,states,texts,stream};
}
test('flat or unavailable metering does not block speech; stop releases input immediately',async()=>{
  const f=fixture({createMeter:(_,level)=>{level(0);return ()=>{};}});await f.mic.start();
  await new Promise(resolve=>setTimeout(resolve,12));assert.deepEqual(f.texts,[]);
  const done=f.mic.stop();assert.equal(f.track.readyState,'ended');await done;
  assert.equal(f.mic.phase,'idle');assert.deepEqual(f.texts,['Left toes more flexed.']);
});
test('cancel during permission prevents late stream ownership',async()=>{
  let resolvePermission;const f=fixture({getUserMedia:()=>new Promise(resolve=>{resolvePermission=resolve;})});
  const pending=f.mic.start();assert.equal(f.mic.phase,'requesting');f.mic.cancel();resolvePermission(f.stream);await pending;
  assert.equal(f.track.readyState,'ended');assert.equal(f.mic.phase,'idle');assert.deepEqual(f.texts,[]);
});
test('cancel during final transcription ignores a late result and settles stop',async()=>{
  let complete;const f=fixture({previewMs:10000,transcribe:()=>new Promise(resolve=>{complete=resolve;})});await f.mic.start();
  const done=f.mic.stop();await tick();assert.equal(f.track.readyState,'ended');f.mic.cancel();await done;complete('Old canceled speech.');await tick();
  assert.deepEqual(f.texts,[]);assert.equal(f.mic.phase,'idle');
});
test('meter exceptions are optional and cannot strand the mic',async()=>{
  const f=fixture({createMeter:()=>{throw Error('meter unavailable');}});await f.mic.start();assert.equal(f.mic.phase,'listening');await f.mic.stop();assert.equal(f.track.readyState,'ended');
});

test('silence is checked from the recording and never transcribes or inserts You',async()=>{
 let requests=0;const f=fixture({inspectAudio:async()=>false,transcribe:async()=>{requests++;return 'You.';}});
 await f.mic.start();await new Promise(resolve=>setTimeout(resolve,12));await f.mic.stop();
 assert.equal(requests,0);assert.deepEqual(f.texts,[]);assert.equal(f.mic.phase,'idle');
});
test('unsupported decoding falls through and final notes are capitalized and punctuated',async()=>{
 const f=fixture({inspectAudio:async()=>null,transcribe:async()=> 'left toes flexed'});await f.mic.start();await f.mic.stop();
 assert.equal(f.texts.at(-1),'Left toes flexed.');
});

test('busy speech service retries the same final audio without changing providers or duplicating text',async()=>{
  const requests=[];
  const f=fixture({previewMs:10000,inspectAudio:async()=>true,transcribe:async blob=>{
    requests.push(blob);if(requests.length===1)throw Error('Rate limit. Please try again in 0s.');
    return 'left toes flexed';
  }});
  await f.mic.start();await f.mic.stop();
  assert.equal(requests.length,2);assert.equal(requests[0],requests[1]);
  assert.deepEqual(f.texts,['Left toes flexed.']);
});
test('failed final recording can be retried without reopening the microphone',async()=>{
  let calls=0;
  const f=fixture({previewMs:10000,transcribe:async()=>{if(!calls++)throw Error('Rate limit. Please try again in 60s.');return 'Still recording';}});
  await f.mic.start();await f.mic.stop();assert.ok(f.mic.canRetry);await f.mic.retry();
  assert.deepEqual(f.texts,['Still recording.']);assert.equal(f.track.readyState,'ended');assert.equal(f.mic.canRetry,false);
});
