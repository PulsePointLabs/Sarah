import test from 'node:test';
import assert from 'node:assert/strict';
import {createVideoPlaybackBuffer,bufferedVideoSeconds,videoBufferTarget} from './videoPlaybackBuffer.js';
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
function fixture({src='https://private.example/video.mp4', rate=6}={}) {
  const v=new EventTarget();
  Object.assign(v,{src,currentTime:10,duration:100,playbackRate:rate,paused:true,readyState:4,seeking:false,ended:false,ahead:1,plays:0});
  v.buffered={length:1,start:()=>0,end:()=>v.currentTime+v.ahead};
  v.play=()=>{if(v.paused){v.paused=false;v.plays++;queueMicrotask(()=>v.dispatchEvent(new Event('play')));}return Promise.resolve();};
  v.pause=()=>{if(!v.paused){v.paused=true;queueMicrotask(()=>v.dispatchEvent(new Event('pause')));}};
  let now=0;const states=[];
  const c=createVideoPlaybackBuffer(v,{onState:s=>states.push(s),now:()=>now,pollMs:10000});
  return {v,c,states,advance:n=>{now+=n;v.dispatchEvent(new Event('progress'));}};
}
test('high-speed remote playback waits for its reserve and resumes only once',async()=>{
 const f=fixture();try{await f.v.play();await tick();assert.equal(f.v.paused,true);assert.equal(f.c.intendedPlaying,true);assert.equal(f.states.at(-1).target,12);
 f.v.ahead=5;f.advance(500);await tick();assert.equal(f.v.paused,true);
 f.v.ahead=13;f.advance(500);await tick();assert.equal(f.v.paused,false);assert.equal(f.v.plays,2);
 f.v.ahead=.1;f.v.dispatchEvent(new Event('waiting'));await tick();assert.equal(f.states.at(-1).target,36);assert.equal(f.v.paused,true);
 f.v.ahead=3;f.v.dispatchEvent(new Event('canplay'));await tick();assert.equal(f.v.paused,true,'canplay must not bypass hysteresis');
 f.v.ahead=37;f.advance(1000);await tick();assert.equal(f.v.paused,false);
 }finally{f.c.dispose();}
});
test('Pause or annotation cancels a pending automatic resume',async()=>{
 const f=fixture();try{await f.v.play();await tick();f.c.pause();f.v.ahead=40;f.advance(30000);await tick();assert.equal(f.v.paused,true);assert.equal(f.c.intendedPlaying,false);assert.equal(f.states.at(-1).waiting,false);}finally{f.c.dispose();}
});
test('native memory caps and the end of the video do not leave playback stuck',async()=>{
 const f=fixture();try{await f.v.play();await tick();f.v.ahead=7;f.advance(13000);await tick();assert.equal(f.v.paused,false);
 f.c.pause();await tick();f.v.currentTime=98;f.v.ahead=2;await f.v.play();await tick();assert.equal(f.v.paused,false);
 }finally{f.c.dispose();}
});
test('local blob files and normal-speed playback keep native immediate behavior',async()=>{
 for(const options of [{src:'blob:local'},{rate:1}]){const f=fixture(options);try{await f.v.play();await tick();assert.equal(f.v.paused,false);}finally{f.c.dispose();}}
});
test('buffer windows containing the playhead and speed-scaled targets',()=>{
 assert.equal(bufferedVideoSeconds({currentTime:8,buffered:{length:2,start:i=>i?20:0,end:i=>i?30:10}}),2);
 assert.equal(videoBufferTarget(3),6);assert.equal(videoBufferTarget(6,true),36);
});
