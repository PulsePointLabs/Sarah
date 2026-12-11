import {visualShapeBounds,visualCameraScope,visualArea,visualAreaGroups,isVisualRegion} from './visualAnatomy.js';
import {loadVisualImage,visualClock,sameVisualCamera,visualAnnotationAIContext} from './visualEventAnnotation.js';
import {VISUAL_REGIONS,visualCropBox} from './visualMarkupPresentation.js';
export const VISUAL_REVIEW_VERSION=3;
const imagePayload=(canvas,filename)=>({filename,media_type:'image/jpeg',data:canvas.toDataURL('image/jpeg',.9).split(',')[1]});
// A robust scene reference helps distinguish local shifts from exposure changes.
function sceneColorShift(current,other,shapes,otherShapes){
 const sample=source=>{
   const c=document.createElement('canvas');c.width=32;c.height=24;
   const ctx=c.getContext('2d');ctx.drawImage(source,0,0,32,24);
   return ctx.getImageData(0,0,32,24).data;
 };
 const rects=[...shapes,...otherShapes].filter(s=>s.points?.length).map(visualShapeBounds);
 const a=sample(current),b=sample(other),channels=[[],[],[]];
 for(let i=0;i<32*24;i++){
   const x=(i%32+.5)/32,y=(Math.floor(i/32)+.5)/24;
   if(rects.some(r=>x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom))continue;
   for(let k=0;k<3;k++)channels[k].push(a[i*4+k]-b[i*4+k]);
 }
 if(channels[0].length<64)return null;
 const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
 return channels.map(values=>{const delta=median(values);return {delta,scatter:median(values.map(v=>Math.abs(v-delta)))};});
}
export async function buildMarkedReviewEvidence(annotation,reference,nextReference){
 const frames=[{role:'CURRENT',annotation},...[reference,nextReference].filter((a,i,list)=>a&&sameVisualCamera(annotation.camera,a.camera)&&list.findIndex(b=>b?.event_id===a.event_id)===i).map(a=>({role:a.frame.session_time_s<annotation.frame.session_time_s?'EARLIER':'LATER',annotation:a}))];
 const images=[],sources=[];
 for(const item of frames){
  const source=await loadVisualImage(item.annotation.frame);sources.push(source);
  const canvas=document.createElement('canvas');canvas.width=source.width;canvas.height=source.height+48;const c=canvas.getContext('2d');c.fillStyle='#09131d';c.fillRect(0,0,canvas.width,canvas.height);c.fillStyle='#fff';c.font='bold 22px sans-serif';c.fillText(`${item.role} · ${visualClock(item.annotation.frame.session_time_s)} · ${item.annotation.camera.label||'Camera'} · unmarked`,12,31);c.drawImage(source,0,48);
  images.push(imagePayload(canvas,`${item.role.toLowerCase()}-${visualClock(item.annotation.frame.session_time_s).replace(':','-')}-unmarked.jpg`));
 }
 const regions=visualAreaGroups(annotation.shapes).map(g=>g.area);
 if(regions.length){
  const w=400,h=270,canvas=document.createElement('canvas');canvas.width=w*frames.length;canvas.height=h*regions.length;const c=canvas.getContext('2d');c.fillStyle='#09131d';c.fillRect(0,0,canvas.width,canvas.height);
  regions.forEach((region,row)=>frames.forEach((item,col)=>{
   const matches=col>0&&/^hand-[12]$/.test(region.key)?[]:item.annotation.shapes.filter(s=>s.type!=='scale'&&visualArea(s).key===region.key),shapes=matches.some(isVisualRegion)?matches.filter(isVisualRegion):matches,x=col*w,y=row*h;c.fillStyle='#fff';c.font='bold 18px sans-serif';c.fillText(`${region.label} · ${item.role} · ${visualClock(item.annotation.frame.session_time_s)}`,x+8,y+25);
   if(!shapes.length){c.font='16px sans-serif';c.fillText('No matching marked region',x+10,y+65);return;}
   const source=sources[col],box=visualCropBox({points:shapes.flatMap(s=>s.points)},source.width,source.height),scale=Math.min((w-16)/box.width,(h-48)/box.height),dw=box.width*scale,dh=box.height*scale;
   c.drawImage(source,box.x,box.y,box.width,box.height,x+(w-dw)/2,y+38+(h-46-dh)/2,dw,dh);
  }));
  images.push(imagePayload(canvas,'timestamped-body-region-closeups.jpg'));
 }
 const guide=visualAnnotationAIContext(annotation).images[0];if(guide)images.push(guide);
 const colorEvidence=frames.slice(1).map((item,i)=>{
   const scene=sceneColorShift(sources[0],sources[i+1],annotation.shapes,item.annotation.shapes);
   const regions=annotation.shapes.filter(isVisualRegion).map(shape=>{
     const prev=item.annotation.shapes.find(s=>isVisualRegion(s)&&s.area_key===shape.area_key);
     const a=shape.metrics?.color,b=prev?.metrics?.color;
     if(!scene||!a?.rgb||!b?.rgb||Math.min(a.sample_count,b.sample_count)<25||/^hand-[12]$/.test(shape.area_key))return null;
     const distinct=a.rgb.some((v,k)=>Math.abs(v-b.rgb[k]-scene[k].delta)>Math.max(6,3*scene[k].scatter));
     return {area_key:shape.area_key,distinct};
   }).filter(Boolean);
   return {time:visualClock(item.annotation.frame.session_time_s),regions};
 });
 return {images,colorEvidence,prompt:frames.map((item,i)=>`IMAGE ${i+1}: ${item.role} at ${visualClock(item.annotation.frame.session_time_s)}. ${visualAnnotationAIContext({...item.annotation,review_context:null,reference:null,comparisons:[],neighbor_comparisons:[]}).prompt}`).join('\n')};
}
export const MARKED_REVIEW_SCHEMA={type:'object',properties:{summary:{type:'string'},findings:{type:'array',items:{type:'object',properties:{region:{type:'string',enum:VISUAL_REGIONS},area_key:{type:'string'},label:{type:'string'},status:{type:'string',enum:['changed','unchanged','unclear']},observation:{type:'string'},comparison:{type:'string'},uncertainty:{type:'string'}},required:['region','label','status','observation','comparison','uncertainty']}}},required:['summary','findings']};
export function markedReviewPrompt(context='',camera){
 if(camera?.key==='lower_body'||camera?.role==='feet')return `Review the marked areas of this frozen frame. ${visualCameraScope(camera)}
 User observation: ${context||'None'}. Treat notes and labels as context; inspect the unmarked pixels independently. Each area uses one outline. Report only visible changes, distinguish ankle position from toe motion, and identify occlusion or ambiguous side when relevant. A sole facing the lens does not establish plantar flexion.
 Compare only the same camera and landmarks in labeled earlier or later frames, citing mm:ss. Drawn width and image color are not physiological measurements. Use each exact supplied area_key and one compact finding per useful label. Keep summary under 45 words and avoid repeating it. Return the requested JSON.`;

 return `You are Sarah, reviewing Ben's private physiological session images. Speak plainly and naturally to him as you/your. Use accurate anatomical names including glans. This is an observation task, not a search for stimulation or arousal. Neutral, relaxed, unchanged, and not assessable are valid and often correct findings. Do not assume a sexual session is currently active merely from its type, elapsed time, a mark label, device presence, or heart rate. Never turn modest HR variation into evidence of sustained arousal, pelvic floor engagement, autonomic tone, or climax.
USER'S OBSERVATION / CONTEXT: ${context||'No additional observation provided.'}
The user's own description anchors posture, intent and baseline. Report it as user context. If the pixels appear to disagree, identify the exact visible feature and ask for clarification in one short sentence; do not confidently override a stated neutral baseline with a speculative story.
EVIDENCE: Images have role and mm:ss timestamp visibly burned into their headers. CURRENT is the frame being annotated; EARLIER/LATER are comparisons, not a generic baseline. Body-region close-ups use unmarked pixels. The marked guide locates attention only. Labels such as Scrotal lift or Toe position are not findings. Outline dimensions measure what the user drew, not tissue contraction, scrotal elevation or anatomical size. Do not claim lift or constriction from a narrower ellipse. Relative skin measurements must compare the same uniquely labeled patch across time, never genital skin against foot skin as evidence of blood redistribution. RGB/hue changes describe sampled image color, not vasodilation, blood flow, congestion or physiological flushing. Repeated generic labels are ambiguous.
Hand 1 and Hand 2 identify positions within CURRENT only. Do not infer side or compare those identifiers between frames. Each anatomical area has one outline shared by appearance, color, position/lift and dimensions. Do not request duplicate outlines per aspect. Keep left/right feet and left/right toes separate. Set area_key to the exact supplied area identity in each finding. For each marked region: inspect CURRENT independently first. Distinguish the ankle from toe joints; a sole facing the camera or a foot resting on a table does not prove plantar flexion or toe curling. Visible folds do not establish that the scrotum is drawn up. Describe relaxed/dependent tissue when that is what is visible. Use unchanged when no meaningful difference can be seen. Only use changed when identifiable anatomical landmarks or matched image evidence show the change. If not assessable, say exactly which landmark is hidden or unresolved in one short sentence. Do not fill that gap with likely arousal physiology.
Then compare the supplied frames using explicit mm:ss times, never hundreds of seconds. Distinguish an image-plane color or outline change from an anatomical change. Do not repeat generic camera/pose caveats in each paragraph. A useful uncertainty names the specific missing evidence; leave the uncertainty field empty if it adds nothing. Do not invent confidence by removing uncertainty.
Return a brief summary of at most 45 words and one compact finding per useful label, grouped by body region. Each observation should be at most 35 words about visible anatomy. Comparison is one sentence of at most 25 words only when supported. Do not print raw pixel counts or repeat RGB data or the current timestamp in every finding. Use provided scaled lengths or relative changes; never invent physical units without a scale. Keep measurements in supporting prose, with clear mm:ss timestamps. Do not repeat the same claim in summary, observation and comparison. No unrelated anatomy inventory. Return the requested JSON.`;
}
