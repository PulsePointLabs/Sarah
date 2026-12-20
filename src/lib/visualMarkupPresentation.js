import {visualArea,visualShapeBounds,VISUAL_AREAS} from './visualAnatomy.js';
export const VISUAL_REGIONS=['Scrotum','Penis / glans','Feet','Toes','Skin','Other',...new Set(VISUAL_AREAS.slice(8).map(a=>a.region))];
export function visualRegion(shape){
  if(shape.area_key||shape.body_area)return visualArea(shape).region;
  const text=`${shape.aspect||''} ${shape.label||''}`.toLowerCase();
  return /scrot/.test(text)?'Scrotum':/glans|peni|shaft|meatus|erection/.test(text)?'Penis / glans':/toe/.test(text)?'Toes':/foot|feet|ankle|sole|heel|plantar/.test(text)?'Feet':/skin|color|colour|hue/.test(text)?'Skin':'Other';
}
export function visualToolGuide(tool,count=0){
  return ({
    select:['Select or move a mark','Click a marked region, then drag it. Delete or Backspace removes the selected mark.','Choose a drawing tool to add a new region. Your changes stay in this draft until you apply them.'],
    highlight:['Highlight an area','Hold and draw over the area you mean.','This is an attention mark, not a measurement.'],
    ellipse:['Outline a region','Drag from one corner of the region to the opposite corner.','The outline identifies the region; marked width and height can be compared.'],
    rectangle:['Outline a region','Drag a box around the area you mean.','Keep the same landmarks in later frames for a useful comparison.'],
    distance:['Measure a distance or width',count?'Click the second endpoint.':'Click the first endpoint, then the second.','Choose the same two anatomical landmarks at each event. Without a scale, compare relative change; physical length needs a known reference.'],
    angle:['Measure an angle',`Click ${count+1} of 3: ${count===0?'first limb':count===1?'the joint / vertex':'second limb'}.`,'For a toe or foot, the middle point is the joint you are measuring.'],
    color:['Sample actual skin color','Drag a small box over the skin to sample.','A swatch appears below. Outline color only colors the mark; it does not change the sampled skin color.'],
    scale:['Set an optional physical scale',count?'Click the other end of the known object.':'Click both ends of an object with a known length, in the same plane as the region.','Enter that known length and units. Without a known object, skip scale; relative changes still work.'],
  })[tool]||[];
}
const sign=value=>`${value>=0?'+':''}${value.toFixed(1)}`;
export function readableVisualMetric(shape,comparison){
  const m=shape.metrics||{},d=comparison?.delta||{},parts=[];
  if(Number.isFinite(m.distance))parts.push(`${m.distance.toFixed(2)} ${m.unit}`);
  else if(Number.isFinite(m.distance_px)&&!Number.isFinite(d.distance_percent))parts.push('Set a scale for length');
  if(Number.isFinite(d.distance_percent))parts.push(`${sign(d.distance_percent)}% distance`);
  if(Number.isFinite(m.width)&&Number.isFinite(m.height))parts.push(`Outline ${m.width.toFixed(1)} × ${m.height.toFixed(1)} ${m.unit}`);
  if(Number.isFinite(d.width_percent))parts.push(`${sign(d.width_percent)}% width`);
  if(Number.isFinite(d.height_percent))parts.push(`${sign(d.height_percent)}% height`);
  if(Number.isFinite(m.angle_deg))parts.push(`${m.angle_deg.toFixed(1)}°`);
  if(Number.isFinite(d.angle_deg))parts.push(`${sign(d.angle_deg)}° change`);
  if(m.color){parts.push('Skin color sampled');if(Number.isFinite(d.hue_deg))parts.push(`hue ${sign(d.hue_deg)}°`);if(Number.isFinite(d.brightness_pp))parts.push(`${Math.abs(d.brightness_pp).toFixed(1)} points ${d.brightness_pp>=0?'brighter':'darker'}`);}
  return parts.join(' · ')||'Area marked';
}
export function visualNeighbors(events,eventId,time,cameraMatches){
  const marked=events.filter(event=>(!eventId||event.event_id!==eventId)&&event.visual_annotation?.shapes?.length&&cameraMatches(event.visual_annotation.camera)).sort((a,b)=>a.time_s-b.time_s);
  return {previous:marked.filter(event=>event.time_s<time).at(-1)||null,next:marked.find(event=>event.time_s>time)||null};
}
export function visualCropBox(shape,width,height){
  if(!shape?.points?.length)return null;
  const xs=shape.points.map(p=>p.x),ys=shape.points.map(p=>p.y),left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
  const px=Math.max(.006,(right-left)*.045),py=Math.max(.006,(bottom-top)*.045),x=Math.max(0,left-px),y=Math.max(0,top-py);
  return {x:x*width,y:y*height,width:(Math.min(1,right+px)-x)*width,height:(Math.min(1,bottom+py)-y)*height};
}
export function retainLegacyVisualReview(review,initial,draft,referenceId,reference){
  return Boolean(review?.signature?.startsWith('{')&&review===initial?.ai_review
    &&JSON.stringify(draft.shapes)===JSON.stringify(initial.shapes)
    &&JSON.stringify(draft.calibration)===JSON.stringify(initial.calibration)
    &&referenceId===(initial.reference?.event_id||'auto')
    &&(!initial.reference||initial.reference.updated_at===reference?.updated_at));
}

export const VISUAL_ASPECTS={
 'Scrotum':['Scrotal appearance','Scrotal position','Scrotal width','Scrotal skin color'],
 'Penis / glans':['Penile appearance','Penile length','Penile width','Glans appearance','Glans color','Foreskin position'],
 'Feet':['Foot position','Foot angle','Left sole color','Right sole color'],
 'Toes':['Toe position','Toe angle','Toe skin color'],
 'Skin':['Skin tone','Skin color patch','Skin appearance'],
 'Other':['Other'],
 ...Object.fromEntries(VISUAL_AREAS.slice(8).map(a=>[a.region,a.aspects])),
};
export function formatVisualProse(value){
 return String(value||'').replace(/\b(\d+(?:\.\d+)?)\s*(?:seconds?|secs?|s)\b/gi,(_,s)=>{const n=Math.max(0,Math.round(Number(s)));return `${Math.floor(n/60)}:${String(n%60).padStart(2,'0')}`;});
}
// Keep older reports readable without modifying the stored observations.
export function visibleFindingText(value) {
  const sentences = formatVisualProse(value).replace(/\bthe subject['’]s\b/gi,'your').replace(/\bthe subject\b/gi,'Ben').replace(/\s+with no (?:prior|earlier|comparison) frame available\b/gi,'').split(/(?<=[.!?])\s+(?=[A-Z0-9])/);
  return sentences.filter(sentence => !/\b(?:RGB|HSV|white.balance|sampled color distance|global exposure|lighting variation|image.plane)\b|L\*|\bno (?:prior|earlier|comparison|baseline) (?:\w+ )?frames?\b|\bno frames? (?:was |were )?(?:supplied|provided)|\bblood.flow measurement/i.test(sentence)).join(' ').trim();
}
export function moveVisualShape(shape,dx,dy){
 const xs=shape.points.map(p=>p.x),ys=shape.points.map(p=>p.y);
 dx=Math.max(-Math.min(...xs),Math.min(1-Math.max(...xs),dx));dy=Math.max(-Math.min(...ys),Math.min(1-Math.max(...ys),dy));
 return {...shape,points:shape.points.map(p=>({x:p.x+dx,y:p.y+dy}))};
}
export function hitVisualShape(shapes,p,width,height,tolerance=10){
 const distance=(p,a,b)=>{const x=p.x*width,y=p.y*height,ax=a.x*width,ay=a.y*height,bx=b.x*width,by=b.y*height;const d=(bx-ax)**2+(by-ay)**2,t=d?Math.max(0,Math.min(1,((x-ax)*(bx-ax)+(y-ay)*(by-ay))/d)):0;return Math.hypot(x-ax-t*(bx-ax),y-ay-t*(by-ay));};
 const area=shape=>{if(shape.points.length<2||!['ellipse','rectangle','color','highlight'].includes(shape.type))return 0;const b=visualShapeBounds(shape);return (b.right-b.left)*(b.bottom-b.top);};
 const ordered=[...shapes].reverse().sort((a,b)=>area(a)-area(b));
 const pick=slop=>ordered.find(shape=>{
  if(['ellipse','rectangle','color'].includes(shape.type)&&shape.points.length===2){const[a,b]=shape.points,l=Math.min(a.x,b.x),r=Math.max(a.x,b.x),t=Math.min(a.y,b.y),bt=Math.max(a.y,b.y);if(shape.type==='ellipse'){const rx=(r-l)/2+slop/width,ry=(bt-t)/2+slop/height;return rx>0&&ry>0&&((p.x-(l+r)/2)/rx)**2+((p.y-(t+bt)/2)/ry)**2<=1;}return p.x>=l-slop/width&&p.x<=r+slop/width&&p.y>=t-slop/height&&p.y<=bt+slop/height;}
  if(shape.type==='highlight'&&shape.role==='region'&&shape.points.length>=3){
    let inside=false;
    for(let i=0,j=shape.points.length-1;i<shape.points.length;j=i++){
      const a=shape.points[i],b=shape.points[j];
      if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;
    }
    if(inside)return true;
  }
  return shape.points.some((a,i)=>i&&distance(p,shape.points[i-1],a)<=tolerance);
 });
 return pick(0)||pick(tolerance)||null;
}
