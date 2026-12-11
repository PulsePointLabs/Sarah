import {loadVisualImage,sameVisualCamera} from './visualEventAnnotation.js';
import {VISUAL_AREAS,visualCameraAreas,visualCameraScope,visualShapeBounds,isVisualRegion} from './visualAnatomy.js';

// Ask for pixel coordinates on exactly the JPEG supplied to the model.
function grid(ctx,w,h,step){
  ctx.save();ctx.font='11px monospace';ctx.strokeStyle='rgba(255,255,255,.34)';ctx.fillStyle='white';
  for(let x=step;x<w;x+=step){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke();ctx.fillText(String(x),x+2,12);}
  for(let y=step;y<h;y+=step){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();ctx.fillText(String(y),2,y-2);}
  ctx.restore();
}
export async function requestVisualLandmarks(draft,invoke,baseline=null){
  const areas=visualCameraAreas(draft.camera).filter(a=>!['skin','other'].includes(a.key));
  const hands=areas.filter(a=>a.key.endsWith('-hand'));
  const candidates=areas.filter(a=>!hands.includes(a));
  if(hands.length)candidates.push(...VISUAL_AREAS.filter(a=>a.key.startsWith('hand-')));
  if(!candidates.length)return [];
  const image=await loadVisualImage(draft.frame);
  const scale=Math.min(1,1280/Math.max(image.width,image.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
  canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
  grid(canvas.getContext('2d'),canvas.width,canvas.height,100);
  const hints=baseline&&sameVisualCamera(draft.camera,baseline.camera)?baseline.shapes.filter(isVisualRegion).map(s=>({area:s.area_key,bounds:visualShapeBounds(s)})):[];
  const result=await invoke({foreground:true,model:'claude_sonnet_4_6',temperature:0,max_tokens:1400,max_images:1,
    images:[{filename:'event-frame.jpg',media_type:'image/jpeg',data:canvas.toDataURL('image/jpeg',.85).split(',')[1]}],
    prompt:[visualCameraScope(draft.camera),hints.length?'Prior human-approved regions in normalized coordinates, search hints only. Re-identify on current pixels: '+JSON.stringify(hints):'','Locate clearly identifiable visible anatomical landmarks for a human to check. For hands use hand-1 then hand-2 in image order. Never infer anatomical hand side. For other paired limbs require visible continuity to establish anatomical side; skip if uncertain. Omit hidden or ambiguous structures. Empty results are valid. Do not infer anatomy from camera names. Draw tight bounds around visible pixels only. Do not guess behind hands or devices.',
      'Return one box per identifiable area. Use absolute pixel edges x1,y1,x2,y2 from top left on this '+canvas.width+' by '+canvas.height+' image. Allowed area keys: '+candidates.map(a=>a.key).join(', ')].join('\n'),
    response_json_schema:{type:'object',properties:{landmarks:{type:'array',items:{type:'object',properties:{
      area_key:{type:'string',enum:candidates.map(a=>a.key)},x1:{type:'number'},y1:{type:'number'},x2:{type:'number'},y2:{type:'number'}},required:['area_key','x1','y1','x2','y2']}}},required:['landmarks']}});
  if(!Array.isArray(result?.landmarks))throw Error('Sarah returned an unreadable landmark response. Your marks are intact.');
  const proposals=landmarkShapes(result.landmarks,candidates,canvas.width,canvas.height);
  // A marked baseline can seed a missed region, but must still pass current-image verification.
  for(const {area,bounds} of hints){
    if(!candidates.some(a=>a.key===area)||proposals.some(s=>s.area_key===area))continue;
    proposals.push(...landmarkShapes([{area_key:area,x1:bounds.left*canvas.width,y1:bounds.top*canvas.height,x2:bounds.right*canvas.width,y2:bounds.bottom*canvas.height}],candidates,canvas.width,canvas.height));
  }
  if(!proposals.length)return [];
  // Review batches of four enlarged, locally gridded crops. Each tile has its own origin.
  const verified=[];
  const tile=384;
  for(let start=0;start<proposals.length;start+=4){
    const batch=proposals.slice(start,start+4);
    const sheet=document.createElement('canvas');sheet.width=tile*Math.min(2,batch.length);sheet.height=(tile+26)*Math.ceil(batch.length/2);
    const ctx=sheet.getContext('2d');
    const boxes=batch.map((s,i)=>{
      const [a,b]=s.points;
      const dx=(b.x-a.x)*.5,dy=(b.y-a.y)*.5;
      const x=Math.max(0,a.x-dx),y=Math.max(0,a.y-dy);
      const w=Math.min(1,b.x+dx)-x,h=Math.min(1,b.y+dy)-y;
      const scale=Math.min(tile/(w*image.width),tile/(h*image.height)),dw=w*image.width*scale,dh=h*image.height*scale;
      const ox=(tile-dw)/2,oy=(tile-dh)/2;
      ctx.save();ctx.translate((i%2)*tile,Math.floor(i/2)*(tile+26));ctx.fillStyle='#13202a';ctx.fillRect(0,0,tile,tile+26);
      ctx.fillStyle='white';ctx.font='16px sans-serif';ctx.fillText(s.area_key,8,19);ctx.translate(0,26);
      ctx.drawImage(image,x*image.width,y*image.height,w*image.width,h*image.height,ox,oy,dw,dh);
      grid(ctx,tile,tile,64);ctx.restore();return {x,y,w,h,ox,oy,dw,dh};
    });
    const checked=await invoke({foreground:true,model:'claude_sonnet_4_6',temperature:0,max_tokens:700,
      images:[{filename:'verify-regions.jpg',media_type:'image/jpeg',data:sheet.toDataURL('image/jpeg',.92).split(',')[1]}],
      response_json_schema:{type:'object',properties:{landmarks:{type:'array',items:{type:'object',properties:{area_key:{type:'string'},x1:{type:'number'},y1:{type:'number'},x2:{type:'number'},y2:{type:'number'}},required:['area_key','x1','y1','x2','y2']}}},required:['landmarks']},
      prompt:visualCameraScope(draft.camera)+' Independently inspect each labeled crop. Only return a box if the named structure is clearly present, including enough of it to outline. Drop misses, furniture, ambiguous anatomy and unusably clipped regions. Tighten to its visible edges. Each tile uses LOCAL pixel coordinates 0..384 from its own top left BELOW the label. Black padding is not anatomy. Do not return whole-sheet coordinates.'});
    if(!Array.isArray(checked?.landmarks))throw Error('Could not verify the proposed landmarks.');
    for(const shape of landmarkShapes(checked.landmarks,batch.map(s=>candidates.find(a=>a.key===s.area_key)),tile,tile)){
      const box=boxes[batch.findIndex(s=>s.area_key===shape.area_key)];
      const pixels=shape.points.map(p=>({x:p.x*tile,y:p.y*tile}));
      // A small overrun into letterboxing is harmless. Reject boxes in padding.
      const [lo,hi]=pixels;
      const coveredWidth=Math.max(0,Math.min(hi.x,box.ox+box.dw)-Math.max(lo.x,box.ox));
      const coveredHeight=Math.max(0,Math.min(hi.y,box.oy+box.dh)-Math.max(lo.y,box.oy));
      if(coveredWidth*coveredHeight<.9*(hi.x-lo.x)*(hi.y-lo.y))continue;
      const fraction=v=>Math.min(1,Math.max(0,v));
      const points=pixels.map(p=>({x:box.x+box.w*fraction((p.x-box.ox)/box.dw),y:box.y+box.h*fraction((p.y-box.oy)/box.dh)}));
      if(points[1].x>points[0].x&&points[1].y>points[0].y)verified.push({...shape,points});
    }
  }
  return verified;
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
