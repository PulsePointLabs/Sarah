import {normalizeVisualRegions,visualArea,isVisualRegion,visualShapeBounds} from './visualAnatomy.js';
export const VISUAL_ANNOTATION_VERSION = 1;
const finite = value => typeof value === 'number' && Number.isFinite(value);
const clamp = value => Math.max(0, Math.min(1, value));
export const visualClock = t => `${Math.floor(t/60)}:${String(Math.floor(t%60)).padStart(2,'0')}`;
export const visualAnnotationSignature=annotation=>JSON.stringify({camera:annotation.camera,frame_time:annotation.frame.session_time_s,frame_capture:annotation.frame.capture_id||null,review_context:annotation.review_context||null,shapes:annotation.shapes.map(({id,type,label,aspect,color,points,area_key,role})=>({id,type,label,aspect,color,points,area_key,role})),calibration:annotation.calibration||null,camera_context:annotation.camera_context||null,reference_id:annotation.reference?.event_id||'',reference_revision:annotation.reference?.updated_at||''});

// Map pointer input to the actual contained image, not its letterboxed SVG element.
export function imagePoint(rect, width, height, clientX, clientY) {
  if(!width||!height||!rect.width||!rect.height)return null;
  const scale=Math.min(rect.width/width,rect.height/height);
  const x=(clientX-rect.left-(rect.width-width*scale)/2)/(width*scale);
  const y=(clientY-rect.top-(rect.height-height*scale)/2)/(height*scale);
  return x<0||y<0||x>1||y>1?null:{x:clamp(x),y:clamp(y)};
}

export function pixelDistance(a,b,width,height) {
  return Math.hypot((b.x-a.x)*width,(b.y-a.y)*height);
}
export function pointAngle([a,b,c],width,height) {
  if(!a||!b||!c)return null;
  const u={x:(a.x-b.x)*width,y:(a.y-b.y)*height},v={x:(c.x-b.x)*width,y:(c.y-b.y)*height};
  const norm=Math.hypot(u.x,u.y)*Math.hypot(v.x,v.y);
  return norm>0?Math.acos(Math.max(-1,Math.min(1,(u.x*v.x+u.y*v.y)/norm)))*180/Math.PI:null;
}
export function rgbToHsv([r,g,b]) {
  r/=255;g/=255;b/=255;
  const max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min;
  let hue=0;
  if(d)hue=max===r?60*((g-b)/d%6):max===g?60*((b-r)/d+2):60*((r-g)/d+4);
  return {hue_deg:(hue+360)%360,saturation:max?d/max:0,value:max};
}
export function rgbToLab(rgb){
 const [r,g,b]=rgb.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});
 const transform=t=>t>.008856?Math.cbrt(t):7.787*t+16/116;
 const x=transform((r*.4124564+g*.3575761+b*.1804375)/.95047),y=transform(r*.2126729+g*.7151522+b*.072175),z=transform((r*.0193339+g*.119192+b*.9503041)/1.08883);
 return {l:116*y-16,a:500*(x-y),b:200*(y-z)};
}
export function sampleColor(imageData,points,mask) {
  const {width,height,data}=imageData;
  if(points.length<2)return null;
  const left=Math.max(0,Math.floor(Math.min(points[0].x,points[1].x)*width));
  const right=Math.min(width,Math.ceil(Math.max(points[0].x,points[1].x)*width));
  const top=Math.max(0,Math.floor(Math.min(points[0].y,points[1].y)*height));
  const bottom=Math.min(height,Math.ceil(Math.max(points[0].y,points[1].y)*height));
  if(right<=left||bottom<=top)return null;
  const step=Math.max(1,Math.ceil(Math.sqrt((right-left)*(bottom-top)/50000)));
  let n=0,r=0,g=0,b=0;
  for(let y=top;y<bottom;y+=step)for(let x=left;x<right;x+=step){if(typeof mask==='function'&&!mask((x+.5)/width,(y+.5)/height))continue;if(mask==='ellipse'){const cx=(left+right)/2,cy=(top+bottom)/2;if(((x+.5-cx)/((right-left)/2))**2+((y+.5-cy)/((bottom-top)/2))**2>1)continue;}const i=(y*width+x)*4;if(data[i+3]<128)continue;r+=data[i];g+=data[i+1];b+=data[i+2];n++;}
  if(!n)return null;
  const rgb=[r/n,g/n,b/n],hsv=rgbToHsv(rgb);
  return {rgb:rgb.map(v=>Math.round(v)),lab:rgbToLab(rgb),...hsv,hue_deg:hsv.saturation>=.08?hsv.hue_deg:null,sample_count:n};
}

export function sameVisualCamera(a,b) {
  if(!a||!b||a.key!==b.key)return false;
  const identity=c=>c.fingerprint||c.path||c.source_name;
  return Boolean(identity(a)&&identity(a)===identity(b));
}

export function measureVisualShapes(annotation,imageData) {
  const {frame,shapes,calibration}=annotation;
  const width=frame.source_width||frame.width,height=frame.source_height||frame.height;
  const scaleShape=shapes.find(s=>s.id===calibration?.shape_id&&s.type==='scale');
  const scalePixels=scaleShape?.points.length===2?pixelDistance(...scaleShape.points,width,height):0;
  const unitsPerPixel=scalePixels>0&&Number(calibration?.length)>0?Number(calibration.length)/scalePixels:null;
  return shapes.map(shape=>{
    const metrics={};
    if(['distance','scale','arrow'].includes(shape.type)&&shape.points.length===2){
      metrics.distance_px=pixelDistance(...shape.points,width,height);
      if(unitsPerPixel&&shape.type==='distance'){metrics.distance=metrics.distance_px*unitsPerPixel;metrics.unit=calibration.unit;}
    }
    if(['ellipse','rectangle'].includes(shape.type)&&shape.points.length===2){metrics.width_px=Math.abs(shape.points[1].x-shape.points[0].x)*width;metrics.height_px=Math.abs(shape.points[1].y-shape.points[0].y)*height;metrics.area_px2=metrics.width_px*metrics.height_px*(shape.type==='ellipse'?Math.PI/4:1);}
    if(isVisualRegion(shape)&&shape.type==='highlight'&&shape.points.length>=3){
      const b=visualShapeBounds(shape),points=shape.points;
      metrics.width_px=(b.right-b.left)*width;metrics.height_px=(b.bottom-b.top)*height;
      metrics.area_px2=Math.abs(points.reduce((sum,p,i)=>{const q=points[(i+1)%points.length];return sum+p.x*q.y-p.y*q.x;},0))*width*height/2;
    }
    if(unitsPerPixel&&Number.isFinite(metrics.width_px)){metrics.width=metrics.width_px*unitsPerPixel;metrics.height=metrics.height_px*unitsPerPixel;metrics.unit=calibration.unit;}
    if(isVisualRegion(shape)&&imageData&&['ellipse','rectangle'].includes(shape.type))metrics.color=sampleColor(imageData,shape.points,shape.type);
    if(isVisualRegion(shape)&&shape.type==='highlight'&&shape.points.length>=3&&imageData){const b=visualShapeBounds(shape);metrics.color=sampleColor(imageData,[{x:b.left,y:b.top},{x:b.right,y:b.bottom}],(x,y)=>{let inside=false;const ps=shape.points;for(let i=0,j=ps.length-1;i<ps.length;j=i++){const a=ps[i],c=ps[j];if((a.y>y)!==(c.y>y)&&x<(c.x-a.x)*(y-a.y)/(c.y-a.y)+a.x)inside=!inside;}return inside;});}
    if(shape.type==='angle')metrics.angle_deg=pointAngle(shape.points,width,height);
    if(shape.type==='color'&&imageData)metrics.color=sampleColor(imageData,shape.points);
    return {...shape,metrics};
  });
}

export function compareVisualAnnotations(current,reference) {
  if(!reference||!sameVisualCamera(current.camera,reference.camera))return [];
  const sameResolution=(current.frame.source_width||current.frame.width)===(reference.frame.source_width||reference.frame.width)
    &&(current.frame.source_height||current.frame.height)===(reference.frame.source_height||reference.frame.height);
  return current.shapes.flatMap(shape=>{
    if(/^hand-[12]$/.test(shape.area_key))return []; // Image order does not establish identity across frames.
    const matches=reference.shapes.filter(s=>isVisualRegion(shape)&&isVisualRegion(s)?visualArea(s).key===visualArea(shape).key:s.type===shape.type&&s.label.trim().toLowerCase()===shape.label.trim().toLowerCase());
    if(matches.length!==1||current.shapes.filter(s=>isVisualRegion(shape)&&isVisualRegion(s)?visualArea(s).key===visualArea(shape).key:s.type===shape.type&&s.label.trim().toLowerCase()===shape.label.trim().toLowerCase()).length!==1)return [];
    const previous=matches[0],m=shape.metrics||{},p=previous.metrics||{},delta={};
    if(sameResolution&&finite(m.distance_px)&&finite(p.distance_px)&&p.distance_px>0){delta.distance_px=m.distance_px-p.distance_px;delta.distance_percent=(m.distance_px/p.distance_px-1)*100;}
    if(m.unit&&m.unit===p.unit&&finite(m.distance)&&finite(p.distance))delta.distance=m.distance-p.distance;
    if(sameResolution)for(const key of ['width','height','area']){const field=key==='area'?'area_px2':`${key}_px`;if(finite(m[field])&&finite(p[field])&&p[field]>0)delta[`${key}_percent`]=(m[field]/p[field]-1)*100;}
    if(finite(m.angle_deg)&&finite(p.angle_deg))delta.angle_deg=m.angle_deg-p.angle_deg;
    if(m.color&&p.color){
      if(finite(m.color.hue_deg)&&finite(p.color.hue_deg))delta.hue_deg=(m.color.hue_deg-p.color.hue_deg+540)%360-180;
      delta.saturation_pp=(m.color.saturation-p.color.saturation)*100;
      delta.brightness_pp=(m.color.value-p.color.value)*100;
      delta.rgb=m.color.rgb.map((v,i)=>v-p.color.rgb[i]);
      const currentLab=rgbToLab(m.color.rgb),priorLab=rgbToLab(p.color.rgb);
      delta.lightness=currentLab.l-priorLab.l;delta.color_distance=Math.hypot(currentLab.l-priorLab.l,currentLab.a-priorLab.a,currentLab.b-priorLab.b);
    }
    return Object.keys(delta).length?[{shape_id:shape.id,reference_shape_id:previous.id,label:shape.label,delta,reference_metrics:p}]:[];
  });
}

const signed=(value,digits=1)=>`${value>=0?'+':''}${value.toFixed(digits)}`;
export function visualMetricLines(annotation) {
  if(!annotation?.shapes)return [];
  return annotation.shapes.map(shape=>{
    const m=shape.metrics||{},parts=[];
    if(finite(m.distance_px))parts.push(`${m.distance_px.toFixed(1)} px${finite(m.distance)?` · ${m.distance.toFixed(2)} ${m.unit}`:''}`);
    if(finite(m.angle_deg))parts.push(`${m.angle_deg.toFixed(1)}°`);
    if(m.color)parts.push(`RGB ${m.color.rgb.join('/')} · H ${finite(m.color.hue_deg)?m.color.hue_deg.toFixed(1)+'°':'— (low saturation)'} · S ${(m.color.saturation*100).toFixed(0)}% · V ${(m.color.value*100).toFixed(0)}%`);
    const delta=annotation.comparisons?.find(c=>c.shape_id===shape.id)?.delta;
    if(delta){
      if(finite(delta.distance_percent))parts.push(`Δ ${signed(delta.distance_px)} px (${signed(delta.distance_percent)}%)`);
      if(finite(delta.angle_deg))parts.push(`Δ ${signed(delta.angle_deg)}°`);
      if(finite(delta.hue_deg))parts.push(`Δ hue ${signed(delta.hue_deg)}°`);
      if(finite(delta.brightness_pp))parts.push(`Δ V ${signed(delta.brightness_pp)} pp`);
    }
    return `${shape.label}: ${parts.join(' · ')||shape.type}`;
  });
}

// Synchronous snapshot of the frame actually on screen when annotation opens.
// No seek and no timestamp rounding: pixels are frozen before any dialog work.
export function capturePresentedVisualFrame(video,camera,mediaTime=video?.currentTime){
 if(!video||video.seeking||video.readyState<2||!video.videoWidth)throw Error('The displayed frame is not ready. Wait for buffering to finish.');
 const ratio=Math.min(1,1568/video.videoWidth,1568/video.videoHeight),canvas=document.createElement('canvas');
 canvas.width=Math.round(video.videoWidth*ratio);canvas.height=Math.round(video.videoHeight*ratio);canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);
 return {capture_id:globalThis.crypto?.randomUUID?.()||String(Date.now()),requested_session_time_s:mediaTime+(Number(camera.timelineOffsetSeconds)||0),frame_evidence_version:2,capture_method:'presented-frame',width:canvas.width,height:canvas.height,source_width:video.videoWidth,source_height:video.videoHeight,video_time_s:mediaTime,session_time_s:mediaTime+(Number(camera.timelineOffsetSeconds)||0),data_url:canvas.toDataURL('image/jpeg',.9)};
}

export async function captureVisualFrame(video,camera,sessionTimeS,allowSamplingDecoder=true) {
  if(!video||(!video.seeking&&video.readyState<2)||!video.videoWidth)throw Error('Load this camera video before marking a frame.');
  const target=sessionTimeS-(Number(camera.timelineOffsetSeconds)||0);
  if(target<0||Number.isFinite(video.duration)&&target>video.duration)throw Error('This event time is outside the selected camera video.');
  video.pause();
  const seekingFrame=video.seeking||Math.abs(video.currentTime-target)>.025;
  if(seekingFrame)await new Promise((resolve,reject)=>{
    const finish=error=>{clearTimeout(timer);video.removeEventListener('seeked',onSeek);error?reject(error):resolve();};
    const onSeek=()=>finish();const timer=setTimeout(()=>finish(Error('The camera did not finish seeking. Try again.')),8000);
    video.addEventListener('seeked',onSeek,{once:true});if(Math.abs(video.currentTime-target)>.025||!video.seeking)video.currentTime=target;
  });
  if(seekingFrame)await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  if(video.readyState<2)throw Error('The requested camera frame is not decoded yet. Try again after buffering finishes.');
  if(Math.abs(video.currentTime-target)>.15)throw Error('This video could not seek to the event frame. Load a local copy or a seekable camera stream before marking it.');
  try{
    const frame=capturePresentedVisualFrame(video,camera);
    return {...frame,requested_session_time_s:sessionTimeS,capture_method:'seek-decoded-frame'};
  }catch(error){
    if(error.name!=='SecurityError'||!allowSamplingDecoder)throw error;
    // The APK's origin differs from its desktop media API. Keep the playback
    // element untouched and request a CORS-enabled decoder only for pixel reads.
    const sampler=document.createElement('video');sampler.crossOrigin='anonymous';sampler.muted=true;sampler.preload='auto';sampler.playsInline=true;
    try{
      await new Promise((resolve,reject)=>{
        const finish=error=>{clearTimeout(timer);sampler.onloadeddata=null;sampler.onerror=null;error?reject(error):resolve();};
        const timer=setTimeout(()=>finish(Error('Frame sampling timed out. Load a local copy of this camera video and try again.')),12000);
        sampler.onloadeddata=()=>finish();sampler.onerror=()=>finish(Error('This video source does not allow image sampling. Load its local video file to annotate or measure it.'));
        sampler.src=video.currentSrc||video.src;sampler.load();
      });
      return await captureVisualFrame(sampler,camera,sessionTimeS,false);
    }finally{sampler.removeAttribute('src');sampler.load();}
  }
}

export function drawVisualShapes(context,annotation,{labels=true,selectedId=null,editBounds=false}={}) {
  const {width,height}=annotation.frame,weight=Math.max(2,width/450);
  context.lineWidth=weight;context.lineJoin='round';context.lineCap='round';
  const occupiedLabels=[];
  for(const [index,shape]of annotation.shapes.entries()){
    const points=shape.points.map(p=>({x:p.x*width,y:p.y*height}));if(!points.length)continue;
    context.strokeStyle=shape.color||'#22d3ee';context.fillStyle=context.strokeStyle;context.beginPath();
    if(['rectangle','color','ellipse'].includes(shape.type)&&points.length>1){
      const [a,b]=points,l=Math.min(a.x,b.x),t=Math.min(a.y,b.y),w=Math.abs(b.x-a.x),h=Math.abs(b.y-a.y);
      if(shape.type==='ellipse')context.ellipse(l+w/2,t+h/2,w/2,h/2,0,0,Math.PI*2);else context.rect(l,t,w,h);
    }else{context.moveTo(points[0].x,points[0].y);points.slice(1).forEach(p=>context.lineTo(p.x,p.y));}
    if(shape.type==='highlight'){if(isVisualRegion(shape)){context.closePath();context.globalAlpha=.12;context.fill();context.globalAlpha=1;}else{context.lineWidth=weight*6;context.globalAlpha=.4;}}context.stroke();context.lineWidth=weight;context.globalAlpha=1;
    if(['distance','angle','scale'].includes(shape.type))for(const p of points){context.beginPath();context.arc(p.x,p.y,weight*2,0,Math.PI*2);context.fill();}
    if(shape.id===selectedId||editBounds){const xs=points.map(p=>p.x),ys=points.map(p=>p.y);context.save();context.setLineDash([6,4]);context.strokeStyle='#fff';context.lineWidth=2;context.strokeRect(Math.min(...xs)-6,Math.min(...ys)-6,Math.max(...xs)-Math.min(...xs)+12,Math.max(...ys)-Math.min(...ys)+12);if(editBounds){const b=visualShapeBounds(shape),x=b.right*width,y=b.bottom*height;context.setLineDash([]);context.fillStyle='#ffffff';context.fillRect(x-5,y-5,10,10);context.strokeStyle=shape.color;context.strokeRect(x-5,y-5,10,10);}context.restore();}
    if(labels){
      const font=Math.max(16,width/65),line=Math.ceil(font*1.35);
      context.font=`bold ${font}px sans-serif`;
      const text=`${index+1}. ${shape.label}`,labelWidth=context.measureText(text).width+8;
      const x=Math.max(0,Math.min(width-labelWidth,points[0].x));
      const anchor=Math.max(0,Math.min(height-line,points[0].y-line-4));
      let top=anchor;
      for(let step=0;step<=2*Math.ceil(height/line);step++){
        const candidate=anchor+(step%2?1:-1)*Math.ceil(step/2)*line;
        if(candidate<0||candidate+line>height)continue;
        if(!occupiedLabels.some(b=>x<b.x+b.w&&x+labelWidth>b.x&&candidate<b.y+line&&candidate+line>b.y)){
          top=candidate;break;
        }
      }
      occupiedLabels.push({x,y:top,w:labelWidth});
      context.fillStyle='#000d';context.fillRect(x,top,labelWidth,line);
      context.fillStyle=shape.color||'#22d3ee';context.fillText(text,x+4,top+font);
    }
  }
}

export async function loadVisualImage(frame) {
  if(!/^data:image\/(?:jpeg|png);base64,/.test(frame.data_url||''))throw Error('Saved frame is missing or unsupported.');
  const image=new Image();image.src=frame.data_url;await image.decode();
  const canvas=document.createElement('canvas');canvas.width=frame.width;canvas.height=frame.height;canvas.getContext('2d').drawImage(image,0,0,frame.width,frame.height);return canvas;
}

// Seed only a new frame. Saved drafts (including deliberate deletions) are authoritative.
export function seedVisualFrame(view,events,eventId) {
  const shapes=normalizeVisualRegions(view.shapes);
  if(view.updated_at||view.carried_from||!view.frame)return {...view,shapes};
  const prior=events.filter(event=>!eventId||event.event_id!==eventId)
    .flatMap(event=>visualAnnotationViews(event.visual_annotation))
    .filter(a=>sameVisualCamera(a.camera,view.camera)&&a.frame?.session_time_s<view.frame.session_time_s
      &&normalizeVisualRegions(a.shapes).some(isVisualRegion))
    .sort((a,b)=>b.frame.session_time_s-a.frame.session_time_s)[0];
  if(!prior)return {...view,shapes};
  const present=new Set(shapes.filter(isVisualRegion).map(s=>visualArea(s).key));
  const carried=normalizeVisualRegions(prior.shapes).filter(s=>isVisualRegion(s)&&!present.has(visualArea(s).key))
    .map(({type,area_key,label,aspect,color,points})=>({type,area_key,label,aspect,color,role:'region',
      id:crypto.randomUUID(),source:'prior_position',points:points.map(p=>({...p}))}));
  return {...view,shapes:[...shapes,...carried],carried_from:{capture_id:prior.frame.capture_id,time_s:prior.frame.session_time_s}};
}

export function hasPlaybackRegions(annotation) {
  return Boolean(annotation?.frame?.data_url && annotation.shapes?.some(isVisualRegion));
}

export async function finalizeVisualAnnotation(annotation,reference,nextReference) {
  const canvas=await loadVisualImage(annotation.frame),context=canvas.getContext('2d');
  const result={...annotation,landmark_baseline:hasPlaybackRegions(annotation),version:VISUAL_ANNOTATION_VERSION,measurement_space:'source image pixels; optional explicit in-plane scale',color_method:'mean sRGB region converted to HSV',updated_at:new Date().toISOString(),shapes:measureVisualShapes(annotation,context.getImageData(0,0,canvas.width,canvas.height))};
  const measuredNeighbor=async item=>{if(!item)return null;const image=await loadVisualImage(item.frame),data=image.getContext('2d').getImageData(0,0,image.width,image.height);return {...item,shapes:measureVisualShapes(item,data)};};
  reference=await measuredNeighbor(reference);nextReference=await measuredNeighbor(nextReference);
  result.comparisons=compareVisualAnnotations(result,reference);
  result.neighbor_comparisons=[...(reference?[{direction:reference.frame.session_time_s>annotation.frame.session_time_s?'next':'previous',event_id:reference.event_id,time_s:reference.frame.session_time_s,comparisons:result.comparisons}]:[]),...(nextReference&&nextReference.event_id!==reference?.event_id?[{direction:'next',event_id:nextReference.event_id,time_s:nextReference.frame.session_time_s,comparisons:compareVisualAnnotations(result,nextReference)}]:[])];
  result.reference=reference?{event_id:reference.event_id,updated_at:reference.updated_at,camera:reference.camera,session_time_s:reference.frame.session_time_s}:null;
  drawVisualShapes(context,result);result.marked_frame_data_url=canvas.toDataURL('image/jpeg',.84);
  return result;
}

// Bound and sanitize the context sent to the existing visual-review provider.
export function visualAnnotationAIContext(annotation) {
  if(annotation?.version!==1||!annotation.frame||!Array.isArray(annotation.shapes))return {prompt:'',images:[]};
  const images=[];
  if(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(annotation.marked_frame_data_url||'')&&annotation.marked_frame_data_url.length<1500000)images.push({filename:'user-marked-event-frame.jpg',media_type:'image/jpeg',data:annotation.marked_frame_data_url.split(',')[1]});
  const metadata={camera:annotation.camera?.label,frame_session_time_s:annotation.frame.session_time_s,frame_time:visualClock(annotation.frame.session_time_s),review_context:annotation.review_context||null,source_width:annotation.frame.source_width,source_height:annotation.frame.source_height,shapes:annotation.shapes.map(s=>({id:s.id,type:s.type,area_key:s.area_key,role:s.role,aspect:s.aspect,label:String(s.label||'').slice(0,120),points:s.points?.slice(0,250),metrics:s.metrics})),calibration:annotation.calibration,camera_context:annotation.camera_context,reference:annotation.reference,comparisons:annotation.comparisons,neighbor_comparisons:annotation.neighbor_comparisons};
  return {images,prompt:`\nUSER VISUAL MARKINGS (the extra labeled marked frame is an attention guide at its own stated timestamp):\n${JSON.stringify(metadata)}\nCoordinates are normalized to the unmirrored original camera image, not to the playback window. Follow the numbered labels to identify exactly which region or landmarks the person means. Do not treat drawn lines as anatomy. Reference comparisons are image-plane measurements, not proof of physiological change: perspective, pose, lighting, white balance and exposure can change them. Two-point width is not circumference; pixel distance is not physical length unless an explicit in-plane scale is present. Hue is undefined at low saturation. Keep the person's labels as attention cues, not facts to validate. Report relevant visible evidence and uncertainty; never invent hidden anatomy or causation.\n`};
}

export function visualAnnotationViews(annotation){
 return annotation?[annotation,...(annotation.alternate_views||[])].map(({alternate_views,...view})=>view):[];
}
export function selectVisualAnnotationView(annotation,key){
 const views=visualAnnotationViews(annotation),chosen=views.find(a=>a.camera?.key===key);
 return chosen?{...chosen,alternate_views:views.filter(a=>a!==chosen)}:null;
}
export async function captureVisualSource(src,camera,time){
 const video=document.createElement('video');video.crossOrigin='anonymous';video.preload='auto';video.muted=true;video.playsInline=true;
 try{
  await new Promise((resolve,reject)=>{const finish=error=>{clearTimeout(timer);video.onloadeddata=null;video.onerror=null;error?reject(error):resolve();};const timer=setTimeout(()=>finish(Error('This camera did not load. Check its connection and try again.')),15000);video.onloadeddata=()=>finish();video.onerror=()=>finish(Error('This camera could not be loaded for marking.'));video.src=src;video.load();});
  return await captureVisualFrame(video,camera,time);
 }finally{video.removeAttribute('src');video.load();}
}
