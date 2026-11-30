export const VISUAL_REGIONS=['Scrotum','Penis / glans','Feet','Toes','Skin','Other'];
export function visualRegion(shape){
  const text=`${shape.aspect||''} ${shape.label||''}`.toLowerCase();
  return /scrot/.test(text)?'Scrotum':/glans|peni|shaft|meatus|erection/.test(text)?'Penis / glans':/toe/.test(text)?'Toes':/foot|feet|ankle|sole|heel|plantar/.test(text)?'Feet':/skin|color|colour|hue/.test(text)?'Skin':'Other';
}
export function visualToolGuide(tool,count=0){
  return ({
    highlight:['Highlight an area','Hold and draw over the area you mean.','This is an attention mark, not a measurement.'],
    ellipse:['Outline a region','Drag from one corner of the region to the opposite corner.','The outline identifies the region; marked width and height can be compared.'],
    rectangle:['Outline a region','Drag a box around the area you mean.','Keep the same landmarks in later frames for a useful comparison.'],
    distance:['Measure a distance or width',count?'Click the second endpoint.':'Click the first endpoint, then the second.','Choose the same two anatomical landmarks at each event. Without a scale, changes are shown in pixels and percent.'],
    angle:['Measure an angle',`Click ${count+1} of 3: ${count===0?'first limb':count===1?'the joint / vertex':'second limb'}.`,'For a toe or foot, the middle point is the joint you are measuring.'],
    color:['Sample actual skin color','Drag a small box over the skin to sample.','A swatch appears below. Outline color only colors the mark; it does not change the sampled skin color.'],
    scale:['Set an optional physical scale',count?'Click the other end of the known object.':'Click both ends of an object with a known length, in the same plane as the region.','Enter that known length and units. Without a known object, skip scale; relative changes still work.'],
  })[tool]||[];
}
const sign=value=>`${value>=0?'+':''}${value.toFixed(1)}`;
export function readableVisualMetric(shape,comparison){
  const m=shape.metrics||{},d=comparison?.delta||{},parts=[];
  if(Number.isFinite(m.distance))parts.push(`${m.distance.toFixed(2)} ${m.unit}`);
  else if(Number.isFinite(m.distance_px))parts.push(`${m.distance_px.toFixed(0)} image pixels`);
  if(Number.isFinite(d.distance_percent))parts.push(`${sign(d.distance_percent)}% distance`);
  if(Number.isFinite(m.width_px))parts.push(`marked width ${m.width_px.toFixed(0)} px`);
  if(Number.isFinite(d.width_percent))parts.push(`${sign(d.width_percent)}% width`);
  if(Number.isFinite(d.height_percent))parts.push(`${sign(d.height_percent)}% height`);
  if(Number.isFinite(m.angle_deg))parts.push(`${m.angle_deg.toFixed(1)}°`);
  if(Number.isFinite(d.angle_deg))parts.push(`${sign(d.angle_deg)}° change`);
  if(m.color){parts.push('Skin color sampled');if(Number.isFinite(d.hue_deg))parts.push(`hue ${sign(d.hue_deg)}°`);if(Number.isFinite(d.brightness_pp))parts.push(`${Math.abs(d.brightness_pp).toFixed(1)} points ${d.brightness_pp>=0?'brighter':'darker'}`);}
  return parts.join(' · ')||'Region marked; no numeric measurement';
}
export function visualNeighbors(events,eventId,time,cameraMatches){
  const marked=events.filter(event=>(!eventId||event.event_id!==eventId)&&event.visual_annotation?.shapes?.length&&cameraMatches(event.visual_annotation.camera)).sort((a,b)=>a.time_s-b.time_s);
  return {previous:marked.filter(event=>event.time_s<time).at(-1)||null,next:marked.find(event=>event.time_s>time)||null};
}
export function visualCropBox(shape,width,height){
  if(!shape?.points?.length)return null;
  const xs=shape.points.map(p=>p.x),ys=shape.points.map(p=>p.y),left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
  const px=Math.max(.035,(right-left)*.15),py=Math.max(.035,(bottom-top)*.15),x=Math.max(0,left-px),y=Math.max(0,top-py);
  return {x:x*width,y:y*height,width:(Math.min(1,right+px)-x)*width,height:(Math.min(1,bottom+py)-y)*height};
}
export function retainLegacyVisualReview(review,initial,draft,referenceId,reference){
  return Boolean(review?.signature?.startsWith('{')&&review===initial?.ai_review
    &&JSON.stringify(draft.shapes)===JSON.stringify(initial.shapes)
    &&JSON.stringify(draft.calibration)===JSON.stringify(initial.calibration)
    &&referenceId===(initial.reference?.event_id||'auto')
    &&(!initial.reference||initial.reference.updated_at===reference?.updated_at));
}
