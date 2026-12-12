import {loadVisualImage,sameVisualCamera} from './visualEventAnnotation.js';
import {VISUAL_AREAS,visualCameraAreas,visualCameraScope,visualShapeBounds,isVisualRegion} from './visualAnatomy.js';

// Ask for pixel coordinates on exactly the JPEG supplied to the model.
function grid(ctx,w,h,step){
  ctx.save();ctx.font='11px monospace';ctx.strokeStyle='rgba(255,255,255,.34)';ctx.fillStyle='white';
  for(let x=step;x<w;x+=step){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke();ctx.fillText(String(x),x+2,12);}
  for(let y=step;y<h;y+=step){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();ctx.fillText(String(y),2,y-2);}
  ctx.restore();
}
// Reuse a human outline only when several textured patches inside it agree on
// a unique translation. A changed pose or ambiguous match goes to the verifier.
async function trackBaseline(baseline,current,areas){
  if(!baseline?.frame?.data_url)return [];
  const prior=await loadVisualImage(baseline.frame);
  if(Math.abs(prior.width/prior.height-current.width/current.height)>.01)return [];
  const w=240,h=Math.max(1,Math.round(w*current.height/current.width));
  function luminance(source){
    const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext('2d');ctx.drawImage(source,0,0,w,h);
    const rgba=ctx.getImageData(0,0,w,h).data;
    return Float32Array.from({length:w*h},(_,i)=>rgba[4*i]*.3+rgba[4*i+1]*.59+rgba[4*i+2]*.11);
  }
  const before=luminance(prior),now=luminance(current),tracked=[];
  for(const shape of baseline.shapes.filter(isVisualRegion)){
    if(!areas.some(a=>a.key===shape.area_key)||/^hand-[12]$/.test(shape.area_key))continue;
    const box=visualShapeBounds(shape),votes=[];
    for(const [fx,fy] of [[.3,.3],[.7,.3],[.5,.5],[.3,.7],[.7,.7]]){
      const x=Math.round((box.left+fx*(box.right-box.left))*w),y=Math.round((box.top+fy*(box.bottom-box.top))*h);
      const r=Math.min(6,Math.floor((box.right-box.left)*w*.14),Math.floor((box.bottom-box.top)*h*.14));
      if(r<2||x-r<0||x+r>=w||y-r<0||y+r>=h)continue;
      const patch=[];
      for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++)patch.push(before[(y+j)*w+x+i]);
      const mean=patch.reduce((a,b)=>a+b,0)/patch.length;
      const energy=patch.reduce((sum,v)=>sum+(v-mean)**2,0);
      if(energy<patch.length*36)continue;
      const scores=[];
      for(let dy=-14;dy<=14;dy++)for(let dx=-18;dx<=18;dx++){
        if(x+dx-r<0||x+dx+r>=w||y+dy-r<0||y+dy+r>=h)continue;
        let sum=0,squares=0,cross=0,k=0;
        for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++){
          const v=now[(y+j+dy)*w+x+i+dx];sum+=v;squares+=v*v;cross+=v*(patch[k++]-mean);
        }
        const variance=squares-sum*sum/patch.length;
        if(variance>0)scores.push({dx,dy,score:cross/Math.sqrt(variance*energy)});
      }
      scores.sort((a,b)=>b.score-a.score);
      const best=scores[0],runner=best&&scores.find(v=>Math.hypot(v.dx-best.dx,v.dy-best.dy)>3);
      if(best?.score>.92&&runner&&best.score-runner.score>.055)votes.push(best);
    }
    const consensus=votes.map(v=>votes.filter(q=>Math.hypot(q.dx-v.dx,q.dy-v.dy)<=2)).sort((a,b)=>b.length-a.length)[0]||[];
    if(consensus.length<3)continue;
    const dx=consensus.reduce((sum,v)=>sum+v.dx,0)/consensus.length/w,dy=consensus.reduce((sum,v)=>sum+v.dy,0)/consensus.length/h;
    if(box.left+dx<0||box.right+dx>1||box.top+dy<0||box.bottom+dy>1)continue;
    tracked.push({id:crypto.randomUUID(),area_key:shape.area_key,aspect:shape.aspect,color:shape.color,label:shape.label,type:shape.type,role:'region',source:'ai_suggestion',points:shape.points.map(p=>({x:p.x+dx,y:p.y+dy}))});
  }
  return tracked;
}
async function locate(invoke,payload){
  try { return await invoke(payload); }
  catch(error){
    if(!/malformed JSON|cut off|unexpected token/i.test(error.message))throw error;
    return invoke({...payload,max_tokens:payload.max_tokens+800,prompt:payload.prompt+' Use a compact JSON object. Write every coordinate as a JSON number, with one key per coordinate.'});
  }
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
  const tracked=hints.length?await trackBaseline(baseline,image,candidates):[];
  const trackedKeys=new Set(tracked.map(s=>s.area_key));
  const result=await locate(invoke,{foreground:true,model:'claude_sonnet_4_6',temperature:0,max_tokens:1400,max_images:1,
    images:[{filename:'event-frame.jpg',media_type:'image/jpeg',data:canvas.toDataURL('image/jpeg',.85).split(',')[1]}],
    prompt:[visualCameraScope(draft.camera),draft.camera.key==='lower_body'?'In this foot-end view the person faces the lens: viewer left is anatomical right. Only propose a knee or thigh when the actual joint or upper leg is identifiable. A cut-off lower leg at the upper edge does not establish either.':'',hints.length?'Prior human-approved regions in normalized coordinates, search hints only. Re-identify on current pixels: '+JSON.stringify(hints):'','Locate clearly identifiable visible anatomical landmarks for a human to check. For hands use hand-1 then hand-2 in image order. Never infer anatomical hand side. For other paired limbs require visible continuity to establish anatomical side; skip if uncertain. Omit hidden or ambiguous structures. Empty results are valid. Do not infer anatomy from camera names. Draw tight bounds around visible pixels only. Do not guess behind hands or devices.',
      'Return one box per identifiable area as {area_key, x1, y1, x2, y2}. Write integer coordinates. Use absolute pixel edges x1,y1,x2,y2 from top left on this '+canvas.width+' by '+canvas.height+' image. Allowed area keys: '+candidates.map(a=>a.key).join(', ')].join('\n'),
    response_json_schema:{type:'object',properties:{landmarks:{type:'array',items:{type:'object',properties:{
      area_key:{type:'string',enum:candidates.map(a=>a.key)},x1:{type:'number'},y1:{type:'number'},x2:{type:'number'},y2:{type:'number'}},required:['area_key','x1','y1','x2','y2']}}},required:['landmarks']}});
  if(!Array.isArray(result?.landmarks))throw Error('Sarah returned an unreadable landmark response. Your marks are intact.');
  const proposals=landmarkShapes(result.landmarks,candidates,canvas.width,canvas.height).filter(s=>!trackedKeys.has(s.area_key));
  // A marked baseline can seed a missed region, but must still pass current-image verification.
  for(const {area,bounds} of hints){
    if(trackedKeys.has(area)||!candidates.some(a=>a.key===area)||proposals.some(s=>s.area_key===area))continue;
    proposals.push(...landmarkShapes([{area_key:area,x1:bounds.left*canvas.width,y1:bounds.top*canvas.height,x2:bounds.right*canvas.width,y2:bounds.bottom*canvas.height}],candidates,canvas.width,canvas.height));
  }
  if(!proposals.length)return tracked;
  // Review batches of four enlarged, locally gridded crops. Each tile has its own origin.
  const verified=[...tracked];
  const tile=384;
  for(let start=0;start<proposals.length;start+=4){
    const batch=proposals.slice(start,start+4);
    const images=[];
    const boxes=batch.map(s=>{
      const crop=document.createElement('canvas');crop.width=tile;crop.height=tile;
      const ctx=crop.getContext('2d');
      const [a,b]=s.points;
      const dx=(b.x-a.x)*.5,dy=(b.y-a.y)*.5;
      const x=Math.max(0,a.x-dx),y=Math.max(0,a.y-dy);
      const w=Math.min(1,b.x+dx)-x,h=Math.min(1,b.y+dy)-y;
      const scale=Math.min(tile/(w*image.width),tile/(h*image.height)),dw=w*image.width*scale,dh=h*image.height*scale;
      const ox=(tile-dw)/2,oy=(tile-dh)/2;
      ctx.fillStyle='#13202a';ctx.fillRect(0,0,tile,tile);
      ctx.drawImage(image,x*image.width,y*image.height,w*image.width,h*image.height,ox,oy,dw,dh);
      grid(ctx,tile,tile,64);
      images.push({filename:`verify-${s.area_key}.jpg`,media_type:'image/jpeg',data:crop.toDataURL('image/jpeg',.92).split(',')[1]});
      return {x,y,w,h,ox,oy,dw,dh};
    });
    const traceFeet=draft.camera.key==='lower_body'||draft.camera.role==='feet';
    const vertex={type:'object',properties:{x:{type:'number'},y:{type:'number'}},required:['x','y']};
    const checked=await locate(invoke,{foreground:true,model:'claude_sonnet_4_6',temperature:0,max_tokens:traceFeet?2200:700,
      images,max_images:images.length,
      response_json_schema:{type:'object',properties:{landmarks:{type:'array',items:{type:'object',properties:{area_key:{type:'string'},...(traceFeet?{outline:{type:'array',items:vertex}}:{}),x1:{type:'number'},y1:{type:'number'},x2:{type:'number'},y2:{type:'number'}},required:['area_key','x1','y1','x2','y2']}}},required:['landmarks']},
      prompt:visualCameraScope(draft.camera)+` Images in order: ${batch.map((s,i)=>`${i+1}=${s.area_key}`).join(', ')}. Each image is exactly 384 x 384. Its coordinate origin is the upper left corner. `+'Independently inspect each crop. Only return a box if the named structure is clearly present, including enough of it to outline. Drop misses, furniture, ambiguous anatomy and unusably clipped regions. Tighten to its visible edges. Each tile uses LOCAL pixel coordinates 0..384 from its own top left. Black padding is not anatomy. Do not return whole-sheet coordinates.'+(traceFeet?' Trace the visible silhouette of each named region with 8–12 ordered LOCAL outline vertices along its perimeter. Follow toe tips, heel and sides. Exclude the table, floor and adjacent limb. For a toe group exclude the sole. Omit any region whose boundary you cannot locate.':'')});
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
      if(points[1].x<=points[0].x||points[1].y<=points[0].y)continue;
      if(traceFeet){
        const outline=checked.landmarks.find(s=>s.area_key===shape.area_key)?.outline;
        if(!Array.isArray(outline)||outline.length<5||outline.length>32)continue;
        if(!outline.every(p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y)&&p.x>=box.ox-8&&p.x<=box.ox+box.dw+8&&p.y>=box.oy-8&&p.y<=box.oy+box.dh+8&&p.x>=lo.x-16&&p.x<=hi.x+16&&p.y>=lo.y-16&&p.y<=hi.y+16))continue;
        const twiceArea=Math.abs(outline.reduce((sum,p,i)=>{const q=outline[(i+1)%outline.length];return sum+p.x*q.y-q.x*p.y;},0));
        if(twiceArea<.36*(hi.x-lo.x)*(hi.y-lo.y))continue;
        verified.push({...shape,type:'highlight',points:outline.map(p=>({x:box.x+box.w*fraction((p.x-box.ox)/box.dw),y:box.y+box.h*fraction((p.y-box.oy)/box.dh)}))});
      }else verified.push({...shape,points});
    }
  }
  return verified;
}
export function landmarkShapes(rows,areas,width,height){
  const shapes=[];
  for(const row of rows.filter(Boolean)){
    const {area_key}=row;
    const [x1,y1,x2,y2]=[row.x1,row.y1,row.x2,row.y2].map(v=>typeof v==='number'||(typeof v==='string'&&v.trim()!=='')?Number(v):NaN);
    const area=areas.find(a=>a.key===area_key);
    if(!area||shapes.some(s=>s.area_key===area_key)||![x1,y1,x2,y2].every(Number.isFinite))continue;
    if(x1<0||y1<0||x2>width||y2>height||x2-x1<4||y2-y1<4)continue;
    shapes.push({id:crypto.randomUUID(),role:'region',type:'ellipse',area_key,label:area.label,aspect:area.region,color:area.color,
      source:'ai_suggestion',points:[{x:x1/width,y:y1/height},{x:x2/width,y:y2/height}]});
  }
  return shapes;
}
