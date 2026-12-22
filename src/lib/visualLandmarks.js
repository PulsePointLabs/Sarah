import {loadVisualImage,sameVisualCamera} from './visualEventAnnotation.js';
import {defaultRegionTool,VISUAL_AREAS,visualCameraAreas,visualCameraScope,visualShapeBounds,isVisualRegion} from './visualAnatomy.js';

// Ask for pixel coordinates on exactly the JPEG supplied to the model.
function grid(ctx,w,h){
  const raw=Math.max(w,h)/10;
  const step=[10,20,25,40,50,80,100,125,150,160,200,250,300,400,500].reduce((a,b)=>Math.abs(a-raw)<=Math.abs(b-raw)?a:b);
  ctx.save();
  const size=Math.min(22,Math.max(11,Math.min(w,h)/42));
  ctx.font=`bold ${size}px sans-serif`;
  ctx.beginPath();
  for(let x=step;x<w;x+=step){ctx.moveTo(x,0);ctx.lineTo(x,h);}
  for(let y=step;y<h;y+=step){ctx.moveTo(0,y);ctx.lineTo(w,y);}
  ctx.strokeStyle='#0006';ctx.lineWidth=3;ctx.stroke();
  ctx.strokeStyle='#ffffff88';ctx.lineWidth=1;ctx.stroke();
  ctx.fillStyle='white';ctx.strokeStyle='#000c';ctx.lineWidth=3;
  function label(value,x,y){ctx.strokeText(String(value),x,y);ctx.fillText(String(value),x,y);}
  for(let x=step;x<w;x+=step)label(x,x+3,size+2);
  for(let y=step;y<h;y+=step)label(y,3,y-4);
  ctx.restore();
}
// Reuse a human outline only when several textured patches inside it agree on
// a unique translation. A changed pose or ambiguous match goes to the verifier.
export async function createLandmarkTracker(baseline){
  if(!baseline?.frame?.data_url)return ()=>[];
  const prior=await loadVisualImage(baseline.frame);
  const w=240,h=Math.max(1,Math.round(w*prior.height/prior.width));
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  function luminance(source){
    ctx.clearRect(0,0,w,h);
    ctx.drawImage(source,0,0,w,h);
    const rgba=ctx.getImageData(0,0,w,h).data;
    return Float32Array.from({length:w*h},(_,i)=>rgba[4*i]*.3+rgba[4*i+1]*.59+rgba[4*i+2]*.11);
  }
  const before=luminance(prior);
  const templates=baseline.shapes.filter(isVisualRegion).map(shape=>{
    const box=visualShapeBounds(shape),patches=[];
    for(const [fx,fy] of [[.3,.3],[.7,.3],[.5,.5],[.3,.7],[.7,.7]]){
      const x=Math.round((box.left+fx*(box.right-box.left))*w),y=Math.round((box.top+fy*(box.bottom-box.top))*h);
      const r=Math.min(6,Math.floor((box.right-box.left)*w*.14),Math.floor((box.bottom-box.top)*h*.14));
      if(r<2||x-r<0||x+r>=w||y-r<0||y+r>=h)continue;
      const patch=[];
      for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++)patch.push(before[(y+j)*w+x+i]);
      const mean=patch.reduce((a,b)=>a+b,0)/patch.length;
      const energy=patch.reduce((sum,v)=>sum+(v-mean)**2,0);
      if(energy<patch.length*36)continue;
      patches.push({x,y,r,patch,mean,energy});
    }
    return {shape,box,patches};
  });
  const offsets=new Map();
  return function match(current,reset=false){
    if(reset)offsets.clear();
    const width=current.videoWidth||current.width,height=current.videoHeight||current.height;
    if(!height||Math.abs(prior.width/prior.height-width/height)>.01)return [];
    const now=luminance(current),tracked=[];
    for(const {shape,box,patches} of templates){
      const offset=offsets.get(shape.id),votes=[];
      const cx=offset?.x||0,cy=offset?.y||0,rx=offset?6:18,ry=offset?6:14;
      for(const {x,y,r,patch,mean,energy} of patches){
        const scores=[];
        for(let dy=cy-ry;dy<=cy+ry;dy++)for(let dx=cx-rx;dx<=cx+rx;dx++){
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
      if(consensus.length<3){offsets.delete(shape.id);continue;}
      const dx=consensus.reduce((sum,v)=>sum+v.dx,0)/consensus.length/w,dy=consensus.reduce((sum,v)=>sum+v.dy,0)/consensus.length/h;
      if(box.left+dx<0||box.right+dx>1||box.top+dy<0||box.bottom+dy>1)continue;
      offsets.set(shape.id,{x:Math.round(dx*w),y:Math.round(dy*h)});
      tracked.push({...shape,points:shape.points.map(p=>({x:p.x+dx,y:p.y+dy}))});
    }
    return tracked;
  };
}
async function locate(invoke,{response_json_schema,...payload}){
  const prompt=payload.prompt+'\nReturn only JSON matching '+JSON.stringify(response_json_schema)+'.';
  for(let attempt=0;attempt<2;attempt++){
    try{
      const reply=await invoke({...payload,prompt,max_tokens:payload.max_tokens+attempt*800});
      if(typeof reply!=='string')return reply;
      // Some vision replies put ">" between a numeric box key and its value.
      // Repair that separator only. All coordinates still pass bounds checks.
      const json=reply.trim().replace(/^```(?:json)?\s*|\s*```$/gi,'');
      const object=json.slice(json.indexOf('{'),json.lastIndexOf('}')+1);
      return JSON.parse(object.replace(/"(box|x1|y1|x2|y2|x|y)"\s*>\s*(?=\[|-?\d)/g,'"$1":'));
    }catch(error){
      if(attempt||!(error instanceof SyntaxError)&&!/malformed JSON|cut off|unexpected token/i.test(error.message))throw error;
    }
  }
}
export async function requestVisualLandmarks(draft,invoke,baseline=null,onPartial=()=>{}){
  const areas=visualCameraAreas(draft.camera).filter(a=>a.key!=='other');
  const hands=areas.filter(a=>a.key.endsWith('-hand'));
  const candidates=areas.filter(a=>!hands.includes(a));
  const mainView=['main','composite'].includes(draft.camera.key);
  if(hands.length&&!mainView)candidates.push(...VISUAL_AREAS.filter(a=>a.key.startsWith('hand-')));
  if(!candidates.length)return [];
  const original=await loadVisualImage(draft.frame);
  let image=original,turn=0;
  if(mainView){
    const preview=document.createElement('canvas');
    preview.width=640;preview.height=Math.max(1,Math.round(640*original.height/original.width));
    preview.getContext('2d').drawImage(original,0,0,preview.width,preview.height);
    const scene=await locate(invoke,{foreground:true,model:'claude_sonnet_4_6',temperature:0,max_tokens:220,max_images:1,
      images:[{filename:'camera-orientation.jpg',media_type:'image/jpeg',data:preview.toDataURL('image/jpeg',.85).split(',')[1]}],
      prompt:'Orient the dominant body in the main photograph. Ignore all inset video and telemetry. In which image direction does the body extend from hips toward the chest/head? A sideways body can have the head beyond the right or left edge. Use unknown if unclear.',
      response_json_schema:{type:'object',properties:{headward:{enum:['left','right','top','bottom','unknown'],type:'string'}},required:['headward']}});
    turn=({right:-1,left:1,bottom:2})[scene?.headward]||0;
    if(turn){
      image=document.createElement('canvas');
      image.width=Math.abs(turn)===1?original.height:original.width;
      image.height=Math.abs(turn)===1?original.width:original.height;
      const ctx=image.getContext('2d');
      ctx.translate(image.width/2,image.height/2);ctx.rotate(turn*Math.PI/2);
      ctx.drawImage(original,-original.width/2,-original.height/2);
    }
  }
  const scale=Math.min(1,1568/Math.max(image.width,image.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
  canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
  grid(canvas.getContext('2d'),canvas.width,canvas.height);
  const originalHints=baseline&&sameVisualCamera(draft.camera,baseline.camera)?baseline.shapes.filter(isVisualRegion).map(s=>({area:s.area_key,bounds:visualShapeBounds(s)})):[];
  const hints=originalHints.map(({area,bounds})=>{
    const [a,b]=rotateBox([{x:bounds.left,y:bounds.top},{x:bounds.right,y:bounds.bottom}],turn);
    return {area,bounds:{left:a.x,top:a.y,right:b.x,bottom:b.y}};
  });
  const tracked=hints.length?(await createLandmarkTracker(baseline))(original)
    .filter(s=>candidates.some(a=>a.key===s.area_key)&&!/^hand-[12]$/.test(s.area_key))
    .map(s=>({...s,id:crypto.randomUUID(),source:'ai_suggestion'})):[];
  const trackedKeys=new Set(tracked.map(s=>s.area_key));
  const result=await locate(invoke,{foreground:true,model:'claude_sonnet_4_6',temperature:0,max_tokens:1400,max_images:1,
    images:[{filename:'event-frame.jpg',media_type:'image/jpeg',data:canvas.toDataURL('image/jpeg',.85).split(',')[1]}],
    prompt:[visualCameraScope(draft.camera),draft.camera.key==='lower_body'?'In this foot-end view the person faces the lens: viewer left is anatomical right. Only propose a knee or thigh when the actual joint or upper leg is identifiable. A cut-off lower leg at the upper edge does not establish either.':'',hints.length?'Prior human-approved regions in normalized coordinates, search hints only. Re-identify on current pixels: '+JSON.stringify(hints):'',mainView?'Prioritize visible shaft and glans together, scrotum separately, and abdominal wall above the groin. Keep the abdominal wall on the torso side of the inguinal crease. Exclude inset video, hands and telemetry. A thigh outline must follow the leg toward its knee, never surround genital anatomy.':'','Locate clearly identifiable visible anatomical landmarks for a human to check. For hands, only propose them if listed among allowed keys. Never infer anatomical hand side. For other paired limbs require visible continuity to establish anatomical side; skip if uncertain. Omit hidden or ambiguous structures. Empty results are valid. Do not infer anatomy from camera names. Draw tight bounds around visible pixels only. Do not guess behind hands or devices.',
      'Use skin only for one clearly localized focal skin feature, for example a visible raised spot. Describe its appearance without diagnosing it. Return one object per visible area with area_key and box, an array of exactly four integers [left,top,right,bottom]. Include a short detail only for a focal skin finding. Use the ruler numbers on the top and left edges of this '+canvas.width+' by '+canvas.height+' image. Allowed area keys: '+candidates.map(a=>a.key).join(', ')].join('\n'),
    response_json_schema:{type:'object',properties:{landmarks:{type:'array',items:{type:'object',properties:{
      area_key:{type:'string',enum:candidates.map(a=>a.key)},detail:{type:'string'},box:{type:'array',items:{type:'integer'},minItems:4,maxItems:4}},required:['area_key','box']}}},required:['landmarks']}});
  if(!Array.isArray(result?.landmarks))throw Error('Sarah returned an unreadable landmark response. Your marks are intact.');
  const proposals=landmarkShapes(result.landmarks,candidates,canvas.width,canvas.height).filter(s=>!trackedKeys.has(s.area_key));
  // A marked baseline can seed a missed region, but must still pass current-image verification.
  for(const {area,bounds} of hints){
    if(trackedKeys.has(area)||!candidates.some(a=>a.key===area)||proposals.some(s=>s.area_key===area))continue;
    proposals.push(...landmarkShapes([{area_key:area,x1:bounds.left*canvas.width,y1:bounds.top*canvas.height,x2:bounds.right*canvas.width,y2:bounds.bottom*canvas.height}],candidates,canvas.width,canvas.height));
  }

  // Review batches of four enlarged, locally gridded crops. Each tile has its own origin.
  const verified=[...tracked];
  const tile=768;
  async function verify(list){
  for(let start=0;start<list.length;start+=4){
    const batch=list.slice(start,start+4);
    const images=[];
    const boxes=batch.map(s=>{
      const crop=document.createElement('canvas');
      const ctx=crop.getContext('2d');
      const [a,b]=s.points;
      const shortSide=Math.min(image.width,image.height);
      const side=Math.max(shortSide*.30,2.4*Math.max((b.x-a.x)*image.width,(b.y-a.y)*image.height));
      const w=Math.min(1,side/image.width),h=Math.min(1,side/image.height);
      const x=Math.max(0,Math.min(1-w,(a.x+b.x-w)/2));
      const y=Math.max(0,Math.min(1-h,(a.y+b.y-h)/2));
      crop.width=Math.max(1,Math.round(tile*w*image.width/side));crop.height=Math.max(1,Math.round(tile*h*image.height/side));
      ctx.fillStyle='#13202a';ctx.fillRect(0,0,tile,tile);
      ctx.drawImage(image,x*image.width,y*image.height,w*image.width,h*image.height,0,0,crop.width,crop.height);
      grid(ctx,crop.width,crop.height);
      images.push({filename:`verify-${s.area_key}.jpg`,media_type:'image/jpeg',data:crop.toDataURL('image/jpeg',.92).split(',')[1]});
      const guess=[(a.x-x)/w,(a.y-y)/h,(b.x-x)/w,(b.y-y)/h].map((v,i)=>Math.round(v*(i%2?crop.height:crop.width)));
      return {x,y,w,h,guess,width:crop.width,height:crop.height};
    });
    const traceFeet=draft.camera.key==='lower_body'||draft.camera.role==='feet';
    const vertex={type:'object',properties:{x:{type:'number'},y:{type:'number'}},required:['x','y']};
    const checked=await locate(invoke,{foreground:true,model:'claude_sonnet_4_6',temperature:0,max_tokens:traceFeet?2200:700,
      images,max_images:images.length,
      response_json_schema:{type:'object',properties:{landmarks:{type:'array',items:{type:'object',properties:{i:{type:'integer',minimum:1,maximum:batch.length},...(traceFeet?{outline:{type:'array',items:vertex}}:{}),x1:{type:'number'},y1:{type:'number'},x2:{type:'number'},y2:{type:'number'}},required:['i','x1','y1','x2','y2']}}},required:['landmarks']},
      prompt:visualCameraScope(draft.camera)+` Images in order: ${batch.map((s,i)=>`image i=${i+1}: ${s.area_key}, ${s.detail||''}, ${boxes[i].width} x ${boxes[i].height} pixels, approximate crop-local bounds [${boxes[i].guess}]`).join('; ')}. Return the image index i with its result. The approximate bounds identify the intended instance when neighboring regions look similar. For a whole foot include the heel through the toe tips. For toes include only the digits. Its coordinate origin is the upper left corner. `+'Independently inspect each crop. Only return a box if the named structure is clearly present, including enough of it to outline. Drop misses, furniture, ambiguous anatomy and unusably clipped regions. Tighten to its visible edges. Each tile uses LOCAL pixel coordinates from its own top left. Black padding is not anatomy. Do not return whole-sheet coordinates.'+(traceFeet?' Trace the visible silhouette of each named region with 8–12 ordered LOCAL outline vertices along its perimeter. Follow toe tips, heel and sides. Exclude the table, floor and adjacent limb. For a toe group exclude the sole. Omit any region whose boundary you cannot locate.':'')});
    if(!Array.isArray(checked?.landmarks))throw Error('Could not verify the proposed landmarks.');
    const rows=checked.landmarks.filter(row=>Number.isInteger(row?.i)&&batch[row.i-1]).map(row=>({...row,area_key:batch[row.i-1].area_key}));
    for(const row of rows){
      const box=boxes[row.i-1];
      const [shape]=landmarkShapes([row],candidates,box.width,box.height);
      if(!shape||verified.some(s=>s.area_key===shape.area_key))continue;
      const pixels=shape.points.map(p=>({x:p.x*box.width,y:p.y*box.height}));
      const [lo,hi]=pixels;
      const points=shape.points.map(p=>({x:box.x+box.w*p.x,y:box.y+box.h*p.y}));
      const proposed=batch.find(s=>s.area_key===shape.area_key);
      // Two looks at different anatomy can both look plausible. Do not attach a
      // close-up from elsewhere on the body to this first-pass landmark.
      const [pa,pb]=proposed.points,[va,vb]=points;
      const overlap=Math.max(0,Math.min(pb.x,vb.x)-Math.max(pa.x,va.x))*Math.max(0,Math.min(pb.y,vb.y)-Math.max(pa.y,va.y));
      const smaller=Math.min((pb.x-pa.x)*(pb.y-pa.y),(vb.x-va.x)*(vb.y-va.y));
      if(overlap<smaller*.35)continue;
      if(proposed.detail)shape.detail=proposed.detail;
      if(shape.area_key==='skin'&&shape.detail)shape.label=shape.detail;
      if(points[1].x<=points[0].x||points[1].y<=points[0].y)continue;
      if(traceFeet&&!/-(foot|toes)$/.test(shape.area_key)){
        const outline=rows.find(s=>s.area_key===shape.area_key)?.outline;
        const ellipse={...shape,points};
        if(!Array.isArray(outline)||outline.length<5||outline.length>32){verified.push(ellipse);continue;}
        if(!outline.every(p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y)&&p.x>=0&&p.x<=box.width&&p.y>=0&&p.y<=box.height&&p.x>=lo.x-16&&p.x<=hi.x+16&&p.y>=lo.y-16&&p.y<=hi.y+16)){verified.push(ellipse);continue;}
        const twiceArea=Math.abs(outline.reduce((sum,p,i)=>{const q=outline[(i+1)%outline.length];return sum+p.x*q.y-q.x*p.y;},0));
        if(twiceArea<.36*(hi.x-lo.x)*(hi.y-lo.y)){verified.push(ellipse);continue;}
        verified.push({...shape,type:'highlight',points:outline.map(p=>({x:box.x+box.w*p.x/box.width,y:box.y+box.h*p.y/box.height}))});
      }else verified.push({...shape,points});
    }
  }
  }
  try {
  await verify(proposals);
  if(mainView){
    const targetAreas={penis:'visible shaft and glans, including visible tissue seen through a clear device; exclude device walls',scrotum:'visible scrotal skin below the shaft',abdomen:'visible lower abdominal wall on the torso side of the groin',pelvis:'surface region across the pubis between the lower abdomen and upper inner thighs; a broader region which may contain other structures','left-thigh':'your anatomical left upper leg, including visible portions reaching the frame edge','right-thigh':'your anatomical right upper leg, including visible portions reaching the frame edge'};
    const missing=Object.keys(targetAreas).filter(key=>!verified.some(shape=>shape.area_key===key));
    if(missing.length){
      const check=await locate(invoke,{foreground:true,model:'claude_sonnet_4_6',temperature:0,max_tokens:800,
        images:[{filename:'remaining-main-regions.jpg',media_type:'image/jpeg',data:canvas.toDataURL('image/jpeg',.9).split(',')[1]}],
        prompt:visualCameraScope(draft.camera)+' Look individually for these remaining regions in the dominant body. Regions can overlap. Partial visibility at an image edge is sufficient if identifiable. Use the center of the actual tissue, following its visible extent only. Read the ruler in pixels on this '+canvas.width+' by '+canvas.height+' image. Omit hidden areas. Return landmarks with area_key and box [left,top,right,bottom]. '+missing.map(k=>k+' = '+targetAreas[k]).join('; '),
        response_json_schema:{type:'object',properties:{landmarks:{type:'array',items:{type:'object',properties:{area_key:{enum:missing,type:'string'},box:{type:'array',items:{type:'integer'}}},required:['area_key','box']}}},required:['landmarks']}});
      await verify(landmarkShapes(Array.isArray(check?.landmarks)?check.landmarks:[],candidates.filter(a=>missing.includes(a.key)),canvas.width,canvas.height));
    }
  }
  const scrotum=verified.find(s=>s.area_key==='scrotum'),shaft=verified.find(s=>s.area_key==='penis');
  if(mainView&&scrotum&&shaft&&!tracked.includes(scrotum)){
    // Check the skin boundary alongside the shaft root in the original camera orientation.
    const originalPoints=s=>tracked.includes(s)?s.points:rotateBox(s.points,-turn);
    const region=visualShapeBounds({points:[...originalPoints(scrotum),...originalPoints(shaft)]});
    const margin=.08,x=Math.max(0,region.left-margin),y=Math.max(0,region.top-margin);
    const w=Math.min(1,region.right+margin)-x,h=Math.min(1,region.bottom+margin)-y;
    const crop=document.createElement('canvas'),scale=768/Math.max(w*original.width,h*original.height);
    crop.width=Math.round(w*original.width*scale);crop.height=Math.round(h*original.height*scale);
    const ctx=crop.getContext('2d');ctx.drawImage(original,x*original.width,y*original.height,w*original.width,h*original.height,0,0,crop.width,crop.height);grid(ctx,crop.width,crop.height);
    const checked=await locate(invoke,{foreground:true,model:'claude_sonnet_4_6',temperature:0,max_tokens:500,images:[{filename:'shaft-root-closeup.jpg',media_type:'image/jpeg',data:crop.toDataURL('image/jpeg',.92).split(',')[1]}],prompt:'Locate only the visibly exposed scrotal sac in this unrotated close-up. Follow the actual wrinkles and contour at the shaft root. Exclude thigh, hand, shaft, clear device and background. Bound the visible scrotal skin tightly on all sides. Read grid coordinates on this '+crop.width+' by '+crop.height+' image. Return box [left,top,right,bottom] or null if not identifiable.',response_json_schema:{type:'object',properties:{box:{type:['array','null'],items:{type:'integer'}}},required:['box']}});
    const [localized]=landmarkShapes([{area_key:'scrotum',box:checked?.box}],candidates,crop.width,crop.height);
    if(localized)scrotum.points=rotateBox(localized.points.map(p=>({x:x+p.x*w,y:y+p.y*h})),turn);
  }
  if(mainView){
    // Inspect the assembled overlay in the orientation the user will see.
    const pending=verified.filter(shape=>!tracked.includes(shape));
    if(pending.length){
      const overlay=document.createElement('canvas');
      overlay.width=Math.max(1,Math.round(original.width*scale));
      overlay.height=Math.max(1,Math.round(original.height*scale));
      const ctx=overlay.getContext('2d');
      ctx.drawImage(original,0,0,overlay.width,overlay.height);
      grid(ctx,overlay.width,overlay.height);
      for(const shape of pending){
        const [a,b]=rotateBox(shape.points,-turn);
        const x=a.x*overlay.width,y=a.y*overlay.height;
        ctx.strokeStyle=shape.color;ctx.lineWidth=2;
        ctx.strokeRect(x,y,(b.x-a.x)*overlay.width,(b.y-a.y)*overlay.height);
        ctx.font='bold 16px sans-serif';ctx.fillStyle='#111';
        ctx.fillRect(x,y,ctx.measureText(shape.area_key).width+6,21);
        ctx.fillStyle='#fff';ctx.fillText(shape.area_key,x+3,y+16);
      }
      const keys=pending.map(shape=>shape.area_key);
      const check=await locate(invoke,{foreground:true,model:'claude_sonnet_4_6',temperature:0,max_tokens:1600,
        images:[{filename:'assembled-camera-overlay.jpg',media_type:'image/jpeg',data:overlay.toDataURL('image/jpeg',.9).split(',')[1]}],
        prompt:visualCameraScope(draft.camera)+' Audit these labeled bounds on the original camera view. Return keep for accurate placement, adjust with a corrected tight box [left,top,right,bottom] in grid pixels for misplaced regions, or omit for uncertain identity. Check that each thigh follows a different visible upper leg and has demonstrable anatomical side. Exclude inset views, device, furniture and telemetry. Inspect the actual scrotal boundary separately from the shaft and hand. Use the dominant torso beyond the inguinal crease for abdomen. Return one verdict per listed key: '+keys.join(', '),
        response_json_schema:{type:'object',properties:{verdicts:{type:'array',items:{type:'object',properties:{area_key:{type:'string',enum:keys},action:{type:'string',enum:['keep','adjust','omit']},box:{type:'array',items:{type:'integer'}}},required:['area_key','action']}}},required:['verdicts']}});
      if(!Array.isArray(check?.verdicts))throw Error('Camera overlay check did not finish.');
      for(const shape of pending){
        const verdict=check.verdicts.find(row=>row?.area_key===shape.area_key);
        if(verdict?.action==='keep')continue;
        const [adjusted]=verdict?.action==='adjust'?landmarkShapes([verdict],candidates,overlay.width,overlay.height):[];
        if(adjusted)shape.points=rotateBox(adjusted.points,turn);
        else verified.splice(verified.indexOf(shape),1);
      }
    }
  }
  } catch(error){
    if(!verified.length)throw error;
    onPartial();
  }
  return verified.map(s=>tracked.includes(s)||!turn?s:{...s,points:rotateBox(s.points,-turn)});
}

function rotateBox(points,turn){
  const rotated=points.map(({x,y})=>turn===1?{x:1-y,y:x}:turn===-1?{x:y,y:1-x}:Math.abs(turn)===2?{x:1-x,y:1-y}:{x,y});
  if(rotated.length!==2)return rotated;
  const [a,b]=rotated;
  return [{x:Math.min(a.x,b.x),y:Math.min(a.y,b.y)},{x:Math.max(a.x,b.x),y:Math.max(a.y,b.y)}];
}
export function landmarkShapes(rows,areas,width,height){
  const shapes=[];
  for(const row of rows.filter(Boolean)){
    const {area_key}=row;
    const edges=row.box??[row.x1,row.y1,row.x2,row.y2];
    if(!Array.isArray(edges)||edges.length!==4)continue;
    const [x1,y1,x2,y2]=edges.map(v=>typeof v==='number'||(typeof v==='string'&&v.trim()!=='')?Number(v):NaN);
    const area=areas.find(a=>a.key===area_key);
    if(!area||shapes.some(s=>s.area_key===area_key)||![x1,y1,x2,y2].every(Number.isFinite))continue;
    if(x1<0||y1<0||x2>width||y2>height||x2-x1<4||y2-y1<4)continue;
    shapes.push({id:crypto.randomUUID(),role:'region',type:defaultRegionTool(area_key),area_key,label:area.label,aspect:area.region,color:area.color,
      source:'ai_suggestion',detail:typeof row.detail==='string'?row.detail.slice(0,160):'',points:[{x:x1/width,y:y1/height},{x:x2/width,y:y2/height}]});
  }
  return shapes;
}
