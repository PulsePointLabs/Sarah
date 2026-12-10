import test from 'node:test';
import assert from 'node:assert/strict';
import {formatReviewDictation, smoothReviewDictation, reviewAudioHasSignal} from './reviewDictation.js';
test('spoken notes start capitalized, retain clinical wording and punctuation, and finish cleanly',()=>{
 assert.equal(smoothReviewDictation('cleaning feet. And footrests.'),'Cleaning feet and footrests.');
 assert.equal(formatReviewDictation('the glans is unchanged. i see a slight color shift',{final:true}),'The glans is unchanged. I see a slight color shift.');
 assert.equal(formatReviewDictation('why is the foot moving?',{final:true}),'Why is the foot moving?');
 assert.equal(formatReviewDictation('left toes are more',{final:false}),'Left toes are more');
 assert.equal(formatReviewDictation('',{final:true}),'');
});
test('decoded silence and tiny impulses cannot seed notes; quiet sustained speech is retained',()=>{
 const rate=16000,silent=new Float32Array(rate);
 assert.equal(reviewAudioHasSignal([silent],rate),false);
 const click=silent.slice();click[0]=.9;assert.equal(reviewAudioHasSignal([click],rate),false);
 const room=silent.map((_,i)=>.003*Math.sin(i/5));assert.equal(reviewAudioHasSignal([room],rate),false);
 const quiet=silent.map((_,i)=>i>2000&&i<8000?.003*Math.sin(i/5):0);
 assert.equal(reviewAudioHasSignal([quiet],rate),true);
 assert.equal(reviewAudioHasSignal([silent,quiet],rate),true);
});

test('review vocabulary preserves direction and literal engulfment',()=>{
  assert.equal(smoothReviewDictation('glans appears to be less engulfed.'),'Glans appears to be less engorged.');
  assert.equal(smoothReviewDictation('shaft was engulfed by the sleeve.'),'Shaft was engulfed by the sleeve.');
});
