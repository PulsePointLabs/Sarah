import {loadVisualImage} from './visualEventAnnotation.js';
import {VISUAL_AREAS,visualCameraAreas,visualCameraScope} from './visualAnatomy.js';

// Ask for pixel coordinates on exactly the JPEG supplied to the model.
export async function requestVisualLandmarks(draft,invoke){
  const areas=visualCameraAreas(draft.camera).filter(a=>!['skin','other'].includes(a.key));
  const hands=areas.filter(a=>a.key.endsWith('-hand'));
  const candidates=areas.filter(a=>!hands.includes(a));
  if(hands.length)candidates.push(...VISUAL_AREAS.filter(a=>a.key.startsWith('hand-')));
  if(!candidates.length)return [];
  const image=await loadVisualImage(draft.frame);
  const scale=Math.min(1,960/Math.max(image.width,image.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
  canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
  const result=await invoke({foreground:true,model:'claude_sonnet_4_6',temperature:0,max_tokens:1400,max_images:1,
    images:[{filename:'event-frame.jpg',media_type:'image/jpeg',data:canvas.toDataURL('image/jpeg',.85).split(',')[1]}],
    prompt:[visualCameraScope(draft.camera),'Locate clearly identifiable visible anatomical landmarks for a human to check. For hands use hand-1 then hand-2 in image order. Never infer anatomical hand side. For other paired limbs require visible continuity to establish anatomical side; skip if uncertain. Omit hidden or ambiguous structures. Empty results are valid. Do not infer anatomy from camera names. Draw tight bounds around visible pixels only. Do not guess behind hands or devices.',
      'Return one box per identifiable area. Use absolute pixel edges x1,y1,x2,y2 from top left on this '+canvas.width+' by '+canvas.height+' image. Allowed area keys: '+candidates.map(a=>a.key).join(', ')].join('\n'),
    response_json_schema:{type:'object',properties:{landmarks:{type:'array',items:{type:'object',properties:{
      area_key:{type:'string',enum:candidates.map(a=>a.key)},x1:{type:'number'},y1:{type:'number'},x2:{type:'number'},y2:{type:'number'}},required:['area_key','x1','y1','x2','y2']}}},required:['landmarks']}});
  if(!Array.isArray(result?.landmarks))throw Error('Sarah returned an unreadable landmark response. Your marks are intact.');
  return landmarkShapes(result.landmarks,candidates,canvas.width,canvas.height);
}
export function landmarkShapes(rows,areas,width,height){
  const shapes=[];
  for(const {area_key,x1,y1,x2,y2} of rows.filter(Boolean)){
    const area=areas.find(a=>a.key===area_key);
    if(!area||shapes.some(s=>s.area_key===area_key)||![x1,y1,x2,y2].every(Number.isFinite))continue;
    if(x1<0||y1<0||x2>width||y2>height||x2-x1<4||y2-y1<4)continue;
    shapes.push({id:crypto.randomUUID(),role:'region',type:'ellipse',area_key,label:area.label,aspect:area.region,color:area.color,
      source:'ai_suggestion',points:[{x:x1/width,y:y1/height},{x:x2/width,y:y2/height}]});
  }
  return shapes;
}
