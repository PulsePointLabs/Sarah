import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const worker = fileURLToPath(new URL('../../../tools/cloud/refine_visual_region.py', import.meta.url));
let active = false;

// Stream one JPEG over stdin. Never place frame data in job history, logs or argv.
export async function refineVisualRegion(req,res) {
  const { jpeg, bounds } = req.body || {};
  if (typeof jpeg !== 'string' || jpeg.length > 5_000_000 || !jpeg.startsWith('/9j/') ||
      !Array.isArray(bounds) || bounds.length !== 4 ||
      !bounds.every(n=>Number.isFinite(n)&&n>=0&&n<=1) || bounds[0]>=bounds[2] || bounds[1]>=bounds[3]) {
    return res.status(400).json({error:'Select a region on a decoded frame.'});
  }
  if (active) return res.status(409).json({error:'Another cloud outline is running. Try again after it finishes.'});
  active=true;
  const python=process.env.SARAH_CLOUD_PYTHON || (process.platform==='win32'?'py':'python3');
  const child=spawn(python,['-X','utf8',worker],{windowsHide:true,stdio:['pipe','pipe','ignore']});
  const cancel=()=>child.kill();
  const timer=setTimeout(cancel,300_000);
  res.on('close',cancel);
  try {
    const output=await new Promise((resolve,reject)=>{
      let tail='';
      child.stdout.on('data',chunk=>{tail=(tail+chunk).slice(-64000);});
      child.once('error',reject);child.stdin.on('error',reject);
      child.once('close',code=>code===0?resolve(tail):reject(Error('worker failed')));
      child.stdin.end(JSON.stringify({jpeg,bounds}));
    });
    const line=output.split(/\r?\n/).find(s=>s.startsWith('SARAH_REGION='));
    const result=JSON.parse(line.slice(13));
    if(!res.destroyed)res.json(result);
  } catch {
    if(!res.destroyed)res.status(503).json({error:'Cloud outline unavailable. Your saved position is intact.'});
  } finally {
    clearTimeout(timer);res.off('close',cancel);active=false;
  }
}
