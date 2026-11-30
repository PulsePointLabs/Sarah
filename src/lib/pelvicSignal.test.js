import test from 'node:test';
import assert from 'node:assert/strict';
import {pelvicSignal,pressureRise,pressureBurstAt} from './pelvicSignal.js';
const trace=(n,fn)=>Array.from({length:n},(_,i)=>({t:i/10,pressure_kpa:20+fn(i/10),delta_kpa:fn(i/10),usable:true,calibration:{id:'rest',reference:2}}));
test('separates repeated pulses riding on raised tone, with sample-aligned causal confirmation',()=>{
  const rows=trace(500,t=>2+Math.max(0,1-Math.abs((t%1.2)-.6)/.2));
  const result=pelvicSignal(rows);
  assert.ok(result.events.length>25,`found ${result.events.length}`);
  for(const e of result.events){assert.ok(e.amplitude_kpa>=.25);assert.ok(e.confirmed_at>=e.peak+.4-1e-6);assert.ok(rows.some(r=>r.t===e.peak));}
  const at=23.4;
  assert.deepEqual(result.events.filter(e=>e.confirmed_at<=at),pelvicSignal(rows.filter(r=>r.t<=at)).events,'no future samples change already confirmed evidence');
});
test('steady elevated tone and a sustained pressure step are not repeated pulses',()=>{
  assert.equal(pelvicSignal(trace(900,()=>2)).events.length,0);
  assert.equal(pelvicSignal(trace(900,t=>t<5?0:3)).events.length,0);
  assert.deepEqual(pressureRise({usable:true,duration_s:400}),{held:false,sustained:true,duration:400});
  assert.equal(pressureRise({usable:false,duration_s:400}).sustained,false);
});
test('gaps and changed calibration never join pulses across boundaries',()=>{
  const rows=trace(200,t=>Math.max(0,1-Math.abs((t%1.2)-.6)/.2));
  rows[80]={...rows[80],gap:true};
  rows[120]={...rows[120],calibration:{id:'other'}};
  const result=pelvicSignal(rows);
  assert.ok(result.events.every(e=>!(e.onset<8&&e.end>=8)));
  assert.ok(result.events.every(e=>!(e.onset<12&&e.end>=12)));
});
test('burst details persist after activity and rewind excludes future evidence',()=>{
  const result=pelvicSignal(trace(300,t=>t<15?2+Math.max(0,1-Math.abs((t%1.2)-.6)/.2):2));
  const a=pressureBurstAt(result.events,20),b=pressureBurstAt(result.events,29);
  assert.ok(a.length>=3);assert.deepEqual(a,b);
  assert.deepEqual(pressureBurstAt(result.events,0),[]);
});

test('a long pressure elevation contributes no sustained-contraction evidence',async()=>{
  const {civetEvidence}=await import('./civet.js');
  const evidence=civetEvidence({usable:true,duration_s:400});
  assert.equal(evidence.contribution,0);assert.match(evidence.label,/pressure elevation/);
});
