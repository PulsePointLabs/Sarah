const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));

(async () => {
  const bytes = execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i',
    'color=c=red:size=320x180:rate=24:d=4','-vf',"drawbox=color=blue:t=fill:enable='gte(t,2)'",
    '-c:v','libx264','-pix_fmt','yuv420p','-movflags','frag_keyframe+empty_moov','-f','mp4','pipe:1']);
  const media = http.createServer((req, res) => {
    if(req.url.startsWith('/api/')){
      const route=new URL(req.url,'http://localhost').pathname;
      const record={id:'visual-fixture',date:'2026-12-21',duration_minutes:1,event_timeline:[],review_event_count:0,
        linked_local_videos:[{id:'camera',path:'E:/fixture.mp4',label:'Composite',cameraRole:'composite'}]};
      const result=route.endsWith('/health')?{ok:true,app:'Sarah Local API'}:
        route.endsWith('/auth/me')?{id:'fixture',full_name:'Test'}:
        route.endsWith('/Session/visual-fixture')?record:route.endsWith('/Session')?[record]:
        route.endsWith('/local-video/playback-preview')?{url:'/uploads/camera.mp4'}:
        route.endsWith('/review-summaries')?{snapshots:[]}: [];
      res.writeHead(200,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,PATCH,OPTIONS'});
      res.end(JSON.stringify(result));return;
    }
    const range = /bytes=(\d+)-(\d*)/.exec(req.headers.range || '');
    const start = range ? Number(range[1]) : 0;
    const end = range?.[2] ? Math.min(Number(range[2]), bytes.length-1) : bytes.length-1;
    res.writeHead(range ? 206 : 200, {
      'Content-Type':'video/mp4', 'Access-Control-Allow-Origin':'*', 'Accept-Ranges':'bytes',
      'Content-Length':end-start+1, ...(range ? {'Content-Range':`bytes ${start}-${end}/${bytes.length}`} : {})
    });
    res.end(bytes.subarray(start,end+1));
  });
  await new Promise(resolve=>media.listen(Number(process.env.FRAME_MEDIA_PORT)||0,'127.0.0.1',resolve));
  const browser = process.env.FRAME_CDP ? await chromium.connectOverCDP(process.env.FRAME_CDP) : await chromium.launch({channel:'chrome'});
  try {
    const p = process.env.FRAME_CDP ? browser.contexts()[0].pages()[0] : await browser.newPage({viewport:{width:1280,height:720}});
    const remote = `http://127.0.0.1:${media.address().port}/uploads/camera.mp4`;
    await p.addInitScript(url=>{
      // Simulate a device with no spare decoder while its playback video is mounted.
      const load=HTMLMediaElement.prototype.load;
      HTMLMediaElement.prototype.load=function(){
        if(this instanceof HTMLVideoElement && !this.isConnected && this.getAttribute('src')===url){
          window.detachedLoads=(window.detachedLoads||0)+1;
          this.removeAttribute('src');
          return;
        }
        return load.call(this);
      };
    },remote);
    p.setDefaultTimeout(18000);p.on('pageerror',e=>console.error(e.message));
    const app=process.env.FRAME_APP_ORIGIN||'http://127.0.0.1:5175';
    await p.goto(`${app}/video?id=visual-fixture&api_base=${new URL(remote).origin}/api`);
    await p.getByRole('button',{name:'Full Telemetry',exact:true}).click();
    const video=p.locator('[data-camera=composite] video');
    await video.evaluate(async v=>{
      if(v.readyState<2)await new Promise(r=>v.addEventListener('loadeddata',r,{once:true}));
      v.pause();v.currentTime=1.25;
      await new Promise(r=>v.addEventListener('seeked',r,{once:true}));
    });
    await video.click();await p.keyboard.press('s');
    const button=p.getByRole('button',{name:/^(Visual analysis|Highlight \/ measure this frame)$/i});
    await button.click();
    const editor=p.getByRole('dialog',{name:'Visual event annotation',exact:true});
    await Promise.race([editor.waitFor({timeout:19000}),p.getByText('Frame sampling timed out.',{exact:false}).first().waitFor({timeout:19000}).then(()=>{throw Error('Reproduced frame sampling timeout from the event editor button');})]);
    async function checkCapturedColor(channel){
      await p.waitForFunction(index=>{
        const c=document.querySelector('canvas[aria-label="Event frame drawing canvas"]');
        return c && c.getContext('2d').getImageData(160,90,1,1).data[index]>200;
      },channel,{timeout:5000});
    }
    await checkCapturedColor(0);
    assert.equal(await p.evaluate(()=>window.detachedLoads||0),0);
    await editor.getByRole('button',{name:'Cancel',exact:true}).click();
    const layout=await button.evaluate(b=>({width:b.offsetWidth,parent:b.parentElement.clientWidth,height:b.offsetHeight,icon:!!b.querySelector('svg')}));
    assert.ok(Math.abs(layout.width-layout.parent)<=2 && layout.height>=48 && layout.icon,JSON.stringify(layout));
    // Hold the seek-complete event to check feedback while a different frame is being decoded.
    await p.getByPlaceholder('sec',{exact:true}).fill('2.5');
    await video.evaluate(v=>{
      const hold=e=>e.stopImmediatePropagation();
      v.addEventListener('seeked',hold,true);
      window.finishTestSeek=()=>{v.removeEventListener('seeked',hold,true);v.dispatchEvent(new Event('seeked'));};
    });
    await button.click();
    const pending=p.getByRole('button',{name:/Opening visual analysis/});
    assert.equal(await pending.getAttribute('aria-busy'),'true');
    assert.equal(await pending.isDisabled(),true);
    assert.equal(await pending.locator('svg.animate-spin').count(),1);
    await p.evaluate(()=>window.finishTestSeek());
    await editor.getByLabel('Event frame drawing canvas').waitFor();
    await checkCapturedColor(2);
    console.log('PASS linked MP4: correct red pinned frame and blue edited-time frame, no spare decoder, full-width icon, busy spinner and double-click protection.');
  } finally { await browser.close();media.closeAllConnections();media.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
