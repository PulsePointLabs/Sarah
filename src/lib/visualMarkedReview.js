import {visualShapeBounds,visualCameraAreas,visualCameraScope,visualArea,visualAreaGroups,isVisualRegion} from './visualAnatomy.js';
import {loadVisualImage,visualClock,sameVisualCamera,visualAnnotationAIContext} from './visualEventAnnotation.js';
import {VISUAL_REGIONS,visualCropBox,visibleFindingText} from './visualMarkupPresentation.js';
import {buildSarahPersonalityPrompt,readSarahPersonalitySettings} from '../utils/sarahPersonality.js';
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
 const comparisonTimes=frames.slice(1).map(item=>item.annotation.frame.session_time_s);
 const prompt=frames.map(({role,annotation:entry},i)=>{
   const regions=entry.shapes.filter(s=>s.type!=='scale').map(s=>({area_key:visualArea(s).key,label:s.label,placement:s.source||'manual',type:s.type,outline_width_px:s.metrics?.width_px,outline_height_px:s.metrics?.height_px,distance_px:s.metrics?.distance_px,calibrated_distance:s.metrics?.distance,unit:s.metrics?.unit,angle_deg:s.metrics?.angle_deg}));
   return `IMAGE ${i+1}: ${role} · ${entry.camera.label} · ${visualClock(entry.frame.session_time_s)}. Marked areas: ${JSON.stringify(regions)}`;
 }).join('\n');
 return {images,colorEvidence,comparisonTimes,prompt};
}
export const MARKED_REVIEW_SCHEMA={type:'object',properties:{summary:{type:'string'},findings:{type:'array',items:{type:'object',properties:{region:{type:'string',enum:VISUAL_REGIONS},area_key:{type:'string'},label:{type:'string'},status:{type:'string',enum:['changed','unchanged','unclear']},observation:{type:'string'},comparison:{type:'string'},uncertainty:{type:'string'}},required:['region','area_key','label','status','observation','comparison','uncertainty']}}},required:['summary','findings']};
export function markedReviewPrompt(camera){
 return `Read this frozen frame. ${visualCameraScope(camera)}
The first unmarked image establishes posture and which structures are touching. Use the close-ups for surface detail and the labeled image only to locate each region. There is one outline per body area. A prior_position is copied geometry: verify the tissue inside it before describing the area. Identical outline dimensions across frames cannot establish unchanged anatomy. Use manual distances and angles with their supplied units only when relevant.
Report the specific visible findings for each supplied area_key. Include distinct features and relevant limits such as occlusion. Follow the visible edges. Distinguish a hand enclosing, lifting or touching a structure from contact with adjacent skin. If contact is hidden, omit that detail. ${camera?.key==='lower_body'||camera?.role==='feet'?'Distinguish toe posture from ankle position. Stay within the areas marked in this lower-body view.':'For genital marks describe visible shaft direction, projection, support and foreskin coverage. Leave firmness and stimulation state to the person’s own note.'} Describe movement only in a comparison.
Use plain English. Keep raw color codes out of the prose. Explain when exposure or an obscured boundary prevents a reliable comparison. Give one brief overview, keeping the details in their region. Return the requested JSON.`;
}

async function invokeReview(invoke,payload){
  try{return await invoke(payload);}
  catch(error){
    if(!/cut off|max_tokens|truncat/i.test(error.message))throw error;
    return invoke({...payload,max_tokens:payload.max_tokens*2,prompt:payload.prompt+' Keep each finding to one short sentence per requested field. Return only the required JSON.'});
  }
}

export async function reviewMarkedFrame(annotation,reference,nextReference,observation,invoke,recordType='session'){
    const voice=buildSarahPersonalityPrompt(readSarahPersonalitySettings());
    const purpose=recordType==='body_exploration'?'Track visible physical responses before, during and after the recorded procedure. Separate device placement or traction from a change in tissue appearance.':'Track visible sexual response during masturbation: changes in shaft fullness or projection, glans exposure, scrotal position, and lower-body posture when supported by the images.';
    const direction=voice+'\nSpeak directly to Ben in plain English using you and your. Never call Ben the subject, patient or participant. '+purpose+' Report what the images show. Avoid guessing sensation, stimulation, rigidity or cause. Distinguish device outline and reflections from anatomy.';
    const evidence=await buildMarkedReviewEvidence(annotation,null,null);
    const allowed=visualCameraAreas(annotation.camera);
    const permitted=[...new Set(annotation.shapes.filter(s=>s.type!=='scale').map(visualArea))].filter(a=>
      allowed.some(candidate=>candidate.key===a.key)||(allowed.some(candidate=>candidate.key==='left-hand')&&/^hand-[12]$/.test(a.key)));
    if(!permitted.length)throw Error('Mark a body area before asking for a visual review.');
    const reviewSchema={...MARKED_REVIEW_SCHEMA,properties:{...MARKED_REVIEW_SCHEMA.properties,findings:{type:'array',items:{...MARKED_REVIEW_SCHEMA.properties.findings.items,properties:{...MARKED_REVIEW_SCHEMA.properties.findings.items.properties,area_key:{type:'string',enum:permitted.map(a=>a.key)},region:{type:'string',enum:[...new Set(permitted.map(a=>a.region))]}}}}}};
    const result=await invokeReview(invoke,{foreground:true,model:'claude_sonnet_4_6',temperature:0,max_tokens:Math.max(2400,permitted.length*400),images:evidence.images,response_json_schema:reviewSchema,
      prompt:`${direction}
${markedReviewPrompt(annotation.camera)}
${evidence.prompt}
CURRENT FRAME ONLY. Leave comparison empty. Use uncertainty for specific visibility limits. Describe relevant visible appearance and contact within the marked areas. In the overview lead with the most informative finding.`});
    const findings=(Array.isArray(result?.findings)?result.findings:[]).filter(f=>permitted.some(a=>f.area_key?a.key===f.area_key:a.region===f.region)).map(f=>({...f,comparison:'',status:'observed'}));
    let comparisonIncomplete=false,comparisonTimes=[],summary=result?.summary;
    if(!findings.length)throw Error('Sarah could not identify the marked anatomy in this frame. Your marks are still available to adjust.');
    if(reference||nextReference){
      const paired=await buildMarkedReviewEvidence(annotation,reference,nextReference);
      comparisonTimes=paired.comparisonTimes;
      let comparison;
      try{comparison=await invokeReview(invoke,{foreground:true,model:'claude_sonnet_4_6',temperature:0,max_tokens:Math.max(2400,permitted.length*400),images:paired.images,response_json_schema:reviewSchema,
        prompt:`${direction}
${visualCameraScope(annotation.camera)}
${paired.prompt}
Current-frame observations: ${JSON.stringify(findings.map(({area_key,observation})=>({area_key,observation})))}. Local color checks: ${JSON.stringify(paired.colorEvidence)}. Make a color comparison only where distinct is true AND the same patch is visually identifiable. Compare only the same identifiable visible structure across labeled frames. For color, first check surrounding surfaces for a global lighting or exposure shift, then compare the same local patch. Omit unsupported differences, physiology, generic caveats and repetitions. Do not identify Hand 1 or Hand 2 across frames. For each changed area describe the earlier and current appearance with timestamps. In summary give the most important supported change in one plain sentence. Exclude color values, geometry of drawn outlines, and statements about missing frames. Leave comparison empty when lighting or coverage prevents a comparison. Never claim a new device appeared just because its region was unmarked earlier. Use exact area_key. User context is not visual evidence: ${observation||''}`});}
      catch(error){if(!/cut off|max_tokens|truncat/i.test(error.message))throw error;comparisonTimes=[];comparisonIncomplete=true;}
      for(const f of findings){const match=comparison?.findings?.find(c=>c.area_key&&c.area_key===f.area_key);
        const matchedArea=[reference,nextReference].some(other=>other?.shapes?.some(s=>visualArea(s).key===f.area_key));
        if(matchedArea&&match?.status==='changed'&&match.comparison){f.comparison=String(match.comparison);f.status='changed';}
        else if(matchedArea&&match?.status==='unchanged')f.status='unchanged';
        if(matchedArea&&match?.uncertainty)f.uncertainty=[f.uncertainty,match.uncertainty].filter(Boolean).join(' ');
      }
      if(findings.some(f=>f.status==='changed')&&visibleFindingText(comparison?.summary))summary=comparison.summary;
    }
    return {comparison_incomplete:comparisonIncomplete,comparison_times:comparisonTimes,summary,findings,frame_capture_id:annotation.frame.capture_id,frame_session_time_s:annotation.frame.session_time_s};

  }
