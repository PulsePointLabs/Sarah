import test from 'node:test';
import assert from 'node:assert/strict';
import {visibleFindingText,visualRegion,visualNeighbors,visualToolGuide,readableVisualMetric,retainLegacyVisualReview,formatVisualProse,moveVisualShape,hitVisualShape,VISUAL_ASPECTS} from './visualMarkupPresentation.js';
import {measureVisualShapes,compareVisualAnnotations} from './visualEventAnnotation.js';
test('body groups distinguish glans, scrotum, soles and toes',()=>{
  assert.equal(visualRegion({label:'Glans color'}),'Penis / glans');assert.equal(visualRegion({label:'Scrotal lift'}),'Scrotum');assert.equal(visualRegion({aspect:'Skin tone',label:'Left sole'}),'Feet');assert.equal(visualRegion({label:'Toe angle'}),'Toes');
});
test('scale and color tools explain the operation rather than just naming it',()=>{
  assert.match(visualToolGuide('scale')[1],/known length/);assert.match(visualToolGuide('color')[2],/Outline color/);assert.match(visualToolGuide('angle',1)[1],/joint/);
});
test('nearest marked neighbors use their own camera and time without modifying events',()=>{
  const events=[{event_id:'a',time_s:1,visual_annotation:{shapes:[{}],camera:{key:'main'}}},{event_id:'b',time_s:9,visual_annotation:{shapes:[{}],camera:{key:'main'}}},{event_id:'x',time_s:4,visual_annotation:{shapes:[{}],camera:{key:'feet'}}}];
  assert.deepEqual(visualNeighbors(events,null,5,c=>c.key==='main'),{previous:events[0],next:events[1]});
});
test('marked width/height changes are explicit image-plane comparisons',()=>{
  const base={version:1,camera:{key:'main',path:'same'},frame:{width:100,height:100},shapes:[{id:'r',type:'ellipse',label:'Scrotal width',points:[{x:.1,y:.1},{x:.3,y:.4}]}]};
  const current={...base,shapes:[{...base.shapes[0],points:[{x:.1,y:.1},{x:.4,y:.5}]}]};base.shapes=measureVisualShapes(base);current.shapes=measureVisualShapes(current);
  const delta=compareVisualAnnotations(current,base)[0];assert.ok(Math.abs(delta.delta.width_percent-50)<1e-7);assert.match(readableVisualMetric(current.shapes[0],delta),/\+50.0% width/);
});


test('legacy saved reviews survive unchanged marks but not revised references',()=>{
 const review={signature:'{"camera":"main"}'},initial={ai_review:review,shapes:[],calibration:null,reference:{event_id:'prior',updated_at:'one'}};
 assert.equal(retainLegacyVisualReview(review,initial,initial,'prior',{updated_at:'one'}),true);
 assert.equal(retainLegacyVisualReview(review,initial,initial,'prior',{updated_at:'two'}),false);
 const modern={signature:'["next","one"]{}'};assert.equal(retainLegacyVisualReview(modern,{...initial,ai_review:modern},initial,'prior',{updated_at:'one'}),false);
});

test('review prose timestamps use minutes and seconds without changing measurements',()=>{
 assert.equal(formatVisualProse('At 507 seconds, compare 65 s. Width 188 px; angle 30 degrees.'),'At 8:27, compare 1:05. Width 188 px; angle 30 degrees.');
});
test('drag translates the entire mark and clamps at the image edge',()=>{
 const shape={id:'one',type:'ellipse',points:[{x:.2,y:.3},{x:.4,y:.6}]};const moved=moveVisualShape(shape,.8,-.8);
 assert.deepEqual(moved.points,[{x:.8,y:0},{x:1,y:.3}]);assert.equal(hitVisualShape([moved],{x:.9,y:.2},1000,500),moved);
 assert.ok(VISUAL_ASPECTS.Feet.every(label=>!/penile|scrotal/i.test(label)));
});

test('nested anatomy is selectable regardless of stacking order',()=>{
  const pelvis={type:'rectangle',points:[{x:.1,y:.1},{x:.9,y:.9}]};
  const scrotum={type:'ellipse',points:[{x:.3,y:.3},{x:.5,y:.5}]};
  for(const stack of [[pelvis,scrotum],[scrotum,pelvis]]){
    assert.equal(hitVisualShape(stack,{x:.4,y:.4},900,600),scrotum);
    assert.equal(hitVisualShape(stack,{x:.303,y:.303},900,600),pelvis);
  }
  assert.equal(visibleFindingText('The subject is lying down.'),'Ben is lying down.');
});

test('retain contextual findings and readable uncalibrated geometry',()=>{
  assert.equal(visibleFindingText('The hand obscures the edge. Global exposure also changed.'),'The hand obscures the edge. Global exposure also changed.');
  assert.doesNotMatch(visibleFindingText('The sampled patch (#abc123) looks darker.'),/#abc123/);
  assert.match(readableVisualMetric({metrics:{width_px:42,height_px:17}}),/42 × 17 px/);
});
