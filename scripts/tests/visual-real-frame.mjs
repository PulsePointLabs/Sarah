import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import express from 'express';
import {createServer} from 'vite';
import {refineVisualRegion} from '../../server/services/cloudAnalysis/refineVisualRegion.js';

const require=createRequire(import.meta.url);
const {chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const input=JSON.parse(await fs.readFile(process.argv[2],'utf8'));
const app=express();

app.post('/api/visual-analysis/refine-region',express.json({limit:'5mb'}),refineVisualRegion);
const vite=await createServer({server:{middlewareMode:true,hmr:false}});
app.use(vite.middlewares);
const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
const browser=await chromium.launch({channel:'chrome'});
try {
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  await page.goto('http://127.0.0.1:'+server.address().port+'/scripts/tests/fixtures/visual-real-frame.html');
  await page.waitForFunction(()=>typeof window.openRealFrame==='function');
  input.liveReview=process.argv.includes('--live-review');
  await page.evaluate(input=>window.openRealFrame(input),input);
  const prior=input.events.at(-1).visual_annotation.shapes.filter(s=>s.role==='region');
  const list=page.getByLabel('Visual marks',{exact:true});
  assert.equal(await list.getByText('Prior position · check this frame',{exact:true}).count(),prior.length);
  await list.getByText('Scrotum',{exact:true}).click();
  await page.getByText('Refine selected outline',{exact:true}).click();
  const response=page.waitForResponse(r=>r.url().endsWith('/api/visual-analysis/refine-region'),{timeout:310000});
  await page.getByRole('button',{name:'Preview cloud outline'}).click();
  const liveResponse=await response;
  assert.equal(liveResponse.status(),200);
  const proposal=await liveResponse.json();
  await page.getByRole('img',{name:'Cloud outline preview'}).waitFor();
  await page.getByRole('button',{name:'Keep my outline'}).click();
  if(input.liveReview){
    await page.getByRole('button',{name:'Ask Sarah about these marks'}).click();
    await page.getByRole('region',{name:'Sarah marked-frame review'}).waitFor({timeout:200000});
  }
  await page.getByRole('button',{name:'Use these marks'}).click();
  await page.waitForFunction(()=>!!window.appliedFrame);
  const saved=await page.evaluate(()=>window.appliedFrame);
  for(const shape of prior){
    const next=saved.shapes.find(s=>s.area_key===shape.area_key);
    assert.deepEqual(next.points,shape.points);
    assert.notEqual(next.id,shape.id);
    assert.ok(next.metrics.width_px>0&&next.metrics.height_px>0);
  }
  if(input.liveReview){
    assert.ok(saved.ai_review?.findings?.length);
    console.log('Live findings for:', saved.ai_review.findings.map(f=>f.area_key).join(', '),
      'comparison timestamps:',saved.ai_review.comparison_times,'partial:',saved.ai_review.comparison_incomplete);
  }
  assert.equal(saved.frame.capture_id,input.initial.frame.capture_id);
  // Reuse the same real inference to check acceptance and reopening without another billed request.
  await page.route('**/api/visual-analysis/refine-region',route=>route.fulfill({json:proposal}));
  await page.evaluate(input=>{window.appliedFrame=null;window.openRealFrame(input);},{...input,initial:saved});
  await list.getByText('Scrotum',{exact:true}).click();
  await page.getByText('Refine selected outline',{exact:true}).click();
  await page.getByRole('button',{name:'Preview cloud outline'}).click();
  await page.getByRole('button',{name:'Use this boundary'}).click();
  await page.getByRole('button',{name:'Use these marks'}).click();
  await page.waitForFunction(()=>!!window.appliedFrame);
  const updated=await page.evaluate(()=>window.appliedFrame);
  const refined=updated.shapes.find(s=>s.area_key==='scrotum');
  assert.deepEqual(refined.points,proposal.points);
  assert.ok(refined.metrics.area_px2>0);
  for(const other of saved.shapes.filter(s=>s.area_key!=='scrotum')){
    assert.deepEqual(updated.shapes.find(s=>s.id===other.id)?.points,other.points);
  }
  console.log('PASS real frame: copied',prior.length,'regions exactly; inspected cloud result; rejected it; applied fresh measurements with the original coordinates intact.');
} finally {
  await browser.close();await vite.close();server.closeAllConnections();server.close();
}
