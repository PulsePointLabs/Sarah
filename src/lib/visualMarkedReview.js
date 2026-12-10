import {visualCameraScope,visualArea,visualAreaGroups,isVisualRegion} from './visualAnatomy.js';
import {loadVisualImage,visualClock,sameVisualCamera,visualAnnotationAIContext} from './visualEventAnnotation.js';
import {VISUAL_REGIONS,visualCropBox} from './visualMarkupPresentation.js';
export const VISUAL_REVIEW_VERSION=2;
const imagePayload=(canvas,filename)=>({filename,media_type:'image/jpeg',data:canvas.toDataURL('image/jpeg',.9).split(',')[1]});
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
 return {images,prompt:frames.map((item,i)=>`IMAGE ${i+1}: ${item.role} at ${visualClock(item.annotation.frame.session_time_s)}. ${visualAnnotationAIContext(item.annotation).prompt}`).join('\n')};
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
