import {requestVisualLandmarks} from '../lib/visualLandmarks.js';
import {visualShapeBounds,visualCameraAreas,VISUAL_AREAS,visualArea,isVisualRegion,upsertVisualRegion,normalizeVisualRegions,visualAreaGroups,resizeVisualShape,visualResizeHit,VISUAL_TOOL_KEYS,visualMeasurementLabel} from '../lib/visualAnatomy.js';
import {visualToolGuide,readableVisualMetric,visualNeighbors,visualCropBox,retainLegacyVisualReview,VISUAL_ASPECTS,formatVisualProse,moveVisualShape,hitVisualShape} from '../lib/visualMarkupPresentation.js';
import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {drawVisualShapes,finalizeVisualAnnotation,imagePoint,loadVisualImage,sameVisualCamera,visualClock,visualMetricLines,visualAnnotationSignature,visualAnnotationViews,selectVisualAnnotationView} from '../lib/visualEventAnnotation.js';
import './visualEventMarkup.css';

const PRIMARY_TOOLS=['select','ellipse','rectangle'];
const TOOLS=[['select','Select / move'],['highlight','Highlight'],['ellipse','Circle / ellipse'],['rectangle','Rectangle'],['distance','Distance / width'],['angle','Angle (3 points)'],['color','Sample color'],['scale','Set scale']];
const newId=()=>globalThis.crypto?.randomUUID?.()||`mark-${Date.now()}-${Math.random()}`;

function VisualChoiceMenu({label,value,options,onChange,disabled}){
 const [open,setOpen]=useState(false),root=useRef(null),trigger=useRef(null);
 useEffect(()=>{if(!open)return;const close=e=>{if(!root.current?.contains(e.target)){setOpen(false);if(e.target.closest?.('canvas')){e.preventDefault();e.stopPropagation();}}};const doc=root.current.ownerDocument;doc.addEventListener('pointerdown',close,true);return()=>doc.removeEventListener('pointerdown',close,true);},[open]);
 return <div ref={root} className="visual-choice"><span>{label}</span><button ref={trigger} type="button" disabled={disabled} aria-label={label} aria-haspopup="listbox" aria-expanded={open} onClick={()=>setOpen(v=>!v)} onKeyDown={e=>{if(e.key==='Escape'&&open){e.preventDefault();e.stopPropagation();setOpen(false);}if(e.key==='ArrowDown'){e.preventDefault();setOpen(true);setTimeout(()=>root.current?.querySelector('[role=option]')?.focus(),0);}}}>{options.find(o=>o.value===value)?.label||value||'Choose'} <span aria-hidden="true">▾</span></button>
 {open&&<div role="listbox" aria-label={`${label} choices`} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setOpen(false);trigger.current.focus();}if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();const list=[...e.currentTarget.querySelectorAll('[role=option]')],i=list.indexOf(root.current.ownerDocument.activeElement);list[e.key==='Home'?0:e.key==='End'?list.length-1:(i+(e.key==='ArrowUp'?-1:1)+list.length)%list.length]?.focus();}}}>{options.map(option=><button key={option.value} type="button" role="option" aria-selected={value===option.value} onClick={()=>{onChange(option.value);setOpen(false);trigger.current.focus();}}>{option.label}</button>)}</div>}
 </div>;
}

function RegionPreview({annotation,selectedShape,alt}){
  const matches=selectedShape?annotation.shapes.filter(s=>isVisualRegion(s)&&isVisualRegion(selectedShape)?visualArea(s).key===visualArea(selectedShape).key:s.type===selectedShape.type&&s.label.trim().toLowerCase()===selectedShape.label.trim().toLowerCase()):[],shape=matches.length===1?matches[0]:null;
  const key=JSON.stringify([annotation.updated_at,annotation.frame.session_time_s,shape?.points]),[preview,setPreview]=useState(null);
  useEffect(()=>{let active=true;if(shape)loadVisualImage(annotation.frame).then(image=>{if(!active)return;const box=visualCropBox(shape,image.width,image.height);if(!box)return;const canvas=document.createElement('canvas');const scale=Math.min(320/box.width,240/box.height);canvas.width=Math.max(1,Math.round(box.width*scale));canvas.height=Math.max(1,Math.round(box.height*scale));canvas.getContext('2d').drawImage(image,box.x,box.y,box.width,box.height,0,0,canvas.width,canvas.height);setPreview({key,url:canvas.toDataURL('image/jpeg',.85)});}).catch(()=>{});return()=>{active=false;};},[key]);
  return <><img className="visual-markup-reference" src={preview?.key===key?preview.url:annotation.marked_frame_data_url||annotation.frame.data_url} alt={alt}/>{shape&&<small>{shape.label} · matching marked region</small>}</>;
}

function ColorSamplePair({shape,comparison,time,referenceTime}){
 const current=shape.metrics?.color,previous=comparison?.reference_metrics?.color;if(!current)return null;
 return <div className="visual-color-pair" aria-label="Sampled color comparison">{[[previous,referenceTime,referenceTime>time?'Later sample':'Earlier sample'],[current,time,'Current sample']].filter(([color])=>color).map(([color,t,label])=><div key={label}><span style={{background:`rgb(${color.rgb.join(',')})`}}/><b>{label}</b>{Number.isFinite(t)&&<small>{visualClock(t)}</small>}</div>)}{Number.isFinite(comparison?.delta?.color_distance)&&<p>Sampled color distance: {comparison.delta.color_distance.toFixed(1)}</p>}{current.sample_count<25&&<p>Use a slightly larger skin patch for a steadier sample.</p>}</div>;
}

function MarkThumbnail({annotation,shape}){
 if(!annotation?.frame||!shape?.points?.length)return null;
 const {width,height,data_url}=annotation.frame,box=visualCropBox(shape,width,height);
 if(!box)return null;
 return <svg role="img" aria-label={shape.label} viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`}><image href={data_url} width={width} height={height}/></svg>;
}

function VisualFindings({review,annotation}){
 const [focused,setFocused]=useState(null),viewer=useRef(null);
 useEffect(()=>{if(focused&&!viewer.current?.open)viewer.current?.showModal();},[focused]);
 const groups=visualAreaGroups((review.findings||[]).map(f=>({...f,aspect:f.region})));
 return <div className="visual-review-cards"><p className="visual-review-overview">{formatVisualProse(review.summary)}</p>{groups.map(({area,shapes:findings})=>{
   const matches=annotation?.shapes?.filter(s=>visualArea(s).key===area.key)||[],shape=matches.find(isVisualRegion)||matches[0];
   return <section key={area.key} className="visual-finding-group" style={{'--region':area.color}}><h4>{area.label}</h4>
     {shape&&<button type="button" className="finding-photo" aria-label={`Open marked frame for ${area.label}`} onClick={()=>setFocused(shape)}><MarkThumbnail annotation={annotation} shape={shape}/></button>}
     {findings.map((f,i)=><article key={i}>{f.label&&f.label!==area.label&&<b>{f.label}</b>}<p>{formatVisualProse(f.observation)}</p>{f.comparison&&<p>{formatVisualProse(f.comparison)}</p>}</article>)}</section>;
 })}{focused&&<dialog ref={viewer} className="finding-frame" onKeyDown={e=>e.stopPropagation()} onCancel={e=>{e.preventDefault();e.stopPropagation();setFocused(null);}}>
 <header><b>{annotation.camera.label} · {visualClock(annotation.frame.session_time_s)} · {focused.label}</b><button onClick={()=>setFocused(null)}>Close frame</button></header>
 <div className="finding-frame-body"><svg viewBox={`0 0 ${annotation.frame.width} ${annotation.frame.height}`}><image href={annotation.frame.data_url} width={annotation.frame.width} height={annotation.frame.height}/>
 {annotation.shapes.map((s,i)=>{const b=visualShapeBounds(s),w=annotation.frame.width,h=annotation.frame.height;return <g key={s.id} stroke={s.color} fill="none" strokeWidth={s.id===focused.id?4:2}>
 {s.type==='ellipse'?<ellipse cx={(b.left+b.right)*w/2} cy={(b.top+b.bottom)*h/2} rx={(b.right-b.left)*w/2} ry={(b.bottom-b.top)*h/2}/>:s.type==='rectangle'||s.type==='color'?<rect x={b.left*w} y={b.top*h} width={(b.right-b.left)*w} height={(b.bottom-b.top)*h}/>:<polyline points={s.points.map(p=>`${p.x*w},${p.y*h}`).join(' ')}/>}
 <text x={Math.min(w-25,b.left*w)} y={Math.max(22,b.top*h)} fill={s.color} stroke="#111" paintOrder="stroke" fontSize="22">{i+1}</text></g>})}</svg>
 <nav>{annotation.shapes.map((s,i)=><button key={s.id} aria-pressed={focused.id===s.id} onClick={()=>setFocused(s)}>{i+1}. {s.label}</button>)}</nav></div></dialog>}</div>;
}

export function VisualEventSummary({annotation,onOpen,compact=false}) {
  if(!annotation?.shapes?.length)return onOpen?<button type="button" className="visual-event-open" onClick={()=>onOpen(annotation?.camera?.key)}>Mark frame / measure</button>:null;
  const groups=visualAreaGroups(annotation.shapes),shown=compact?groups.slice(0,2):groups;
  return <div className="visual-event-summary">
    {annotation.alternate_views?.length>0&&<div className="visual-summary-views"><b>Marked views</b>{visualAnnotationViews(annotation).map(v=><button key={v.camera.key} type="button" onClick={()=>onOpen?.(v.camera.key)}>{v.camera.label} · {visualAreaGroups(v.shapes).length} areas</button>)}</div>}
    {onOpen&&<button type="button" className="visual-event-open" onClick={()=>onOpen(annotation.camera?.key)}>View / edit {groups.length} marked areas · {annotation.camera?.label} · {visualClock(annotation.frame.session_time_s)}</button>}
    {shown.map(({area,shapes})=><section className="visual-summary-region" data-region={area.region} key={area.key} style={{'--region':area.color}}><b>{area.label}</b>{(compact?shapes.slice(0,1):shapes).map(shape=><div key={shape.id}>{!isVisualRegion(shape)&&<strong>{shape.label}: </strong>}{readableVisualMetric(shape,annotation.comparisons?.find(c=>c.shape_id===shape.id))}{!compact&&<ColorSamplePair shape={shape} comparison={annotation.comparisons?.find(c=>c.shape_id===shape.id)} time={annotation.frame.session_time_s} referenceTime={annotation.reference?.session_time_s}/>}</div>)}</section>)}
    {compact&&(groups.length>2||groups.some(g=>g.shapes.length>1))&&<button type="button" className="visual-event-open" onClick={()=>onOpen?.(annotation.camera?.key)}>View all areas and measurements</button>}
    {!compact&&annotation.neighbor_comparisons?.filter(n=>n.direction==='next').map(n=><details key={n.event_id}><summary>Later comparison · {visualClock(n.time_s)}</summary>{n.comparisons.map(c=>{const shape=annotation.shapes.find(s=>s.id===c.shape_id);return shape?<p key={c.shape_id}>{shape.label}: {readableVisualMetric(shape,c)}</p>:null;})}</details>)}
    {annotation.reference&&<div className="visual-event-reference">Compared with {visualClock(annotation.reference.session_time_s)} · same camera</div>}
    {!compact&&<details><summary>Frame &amp; technical details</summary><img className="visual-marked-preview" src={annotation.marked_frame_data_url||annotation.frame.data_url} alt={`Marked event at ${visualClock(annotation.frame.session_time_s)}`}/>{visualMetricLines(annotation).map((line,i)=><div key={i}>{line}</div>)}{annotation.shapes.some(s=>s.legacy_marks?.length)&&<details><summary>Original aspect marks retained</summary>{annotation.shapes.flatMap(s=>s.legacy_marks||[]).map((s,i)=><div key={i}>{s.label} · {s.type}</div>)}</details>}</details>}
    {!compact&&annotation.ai_review?.summary&&(annotation.ai_review.review_version===3&&!annotation.ai_review.needs_recheck?<div><strong>Sarah’s marked-frame read</strong><VisualFindings review={annotation.ai_review} annotation={annotation}/></div>:<details className="visual-old-review"><summary>Earlier saved review · open marks to recheck</summary><VisualFindings review={annotation.ai_review} annotation={annotation}/></details>)}
  </div>;
}

export function VisualVideoOverlay({annotation:allAnnotations,frameTimeS,feedKey,camera,view={zoom:1,x:0,y:0}}) {
  const annotation=selectVisualAnnotationView(allAnnotations,feedKey);
  if(!annotation?.shapes?.length||annotation.camera?.key!==feedKey||Math.abs(Number(frameTimeS)-Number(annotation.frame.session_time_s))>.75)return null;
  if(camera&&!sameVisualCamera(annotation.camera,camera))return null;
  const {width,height}=annotation.frame;
  return <svg aria-label="Selected event visual markings" className="visual-event-video-overlay" viewBox={`0 0 ${width} ${height}`} style={{transform:`translate(${view.x}%, ${view.y}%) scale(${view.zoom})`,transformOrigin:'center'}}>
    {annotation.shapes.map((shape,index)=>{
      const ps=shape.points.map(p=>({x:p.x*width,y:p.y*height}));if(!ps.length)return null;
      const color=shape.color||'#22d3ee',a=ps[0],b=ps[1]||a;
      const box={x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),width:Math.abs(b.x-a.x),height:Math.abs(b.y-a.y)};
      const weight=Math.max(2,width/450);
      return <g key={shape.id} fill="none" stroke={color} strokeWidth={shape.type==='highlight'&&!isVisualRegion(shape)?weight*6:weight} strokeLinejoin="round" opacity={shape.type==='highlight'&&!isVisualRegion(shape)?.45:1}>
        {['rectangle','color'].includes(shape.type)?<rect {...box}/>:shape.type==='ellipse'?<ellipse cx={box.x+box.width/2} cy={box.y+box.height/2} rx={box.width/2} ry={box.height/2}/>:shape.type==='highlight'&&isVisualRegion(shape)?<polygon points={ps.map(p=>`${p.x},${p.y}`).join(' ')} fill={color} fillOpacity={.12}/>:<polyline points={ps.map(p=>`${p.x},${p.y}`).join(' ')}/>}
        <text x={Math.max(4,Math.min(a.x,width*.8))} y={Math.max(20,a.y-8)} fill={color} stroke="black" strokeWidth={2} paintOrder="stroke" fontSize={Math.max(18,width/60)}>{index+1}. {shape.label}</text>
      </g>;
    })}
  </svg>;
}

export default function VisualEventMarkup({initial,frame,camera,events=[],eventId,onApply,onClose,onReview,onSuggest,onRecapture,onCameraChange,cameras=[],observation=''}) {
  const viewDrafts=useRef(Object.fromEntries(visualAnnotationViews(initial).map(a=>[a.camera.key,a])));
  const dialog=useRef(null),canvas=useRef(null),baseCanvas=useRef(null),gesture=useRef(null),angle=useRef([]);
  const [draft,setDraft]=useState(()=>{const view={...(initial||{version:1,frame,camera,shapes:[],calibration:null})};delete view.alternate_views;return {...view,shapes:normalizeVisualRegions(view.shapes),review_context:observation};});
  const cameraAreas=visualCameraAreas(draft.camera);
  const initialArea=initial?.shapes?.length?visualArea(initial.shapes[0]):cameraAreas[0];
  const [suggesting,setSuggesting]=useState(false),[suggestionStatus,setSuggestionStatus]=useState('');
  const suggestionCache=useRef(new WeakMap());
  const [tool,setTool]=useState(initial?.shapes?.length?'select':'ellipse'),[target,setTarget]=useState(initial?.shapes?.[0]?.aspect||initialArea.aspects[0]),[label,setLabel]=useState(initial?.shapes?.[0]?.label||'Region'),[areaKey,setAreaKey]=useState(initialArea.key);
  const [region,setRegion]=useState(initialArea.region),[moving,setMoving]=useState(null);
  const [drawing,setDrawing]=useState(null),[referenceId,setReferenceId]=useState(initial?.reference?.event_id||'auto'),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const [ready,setReady]=useState(false),[selected,setSelected]=useState(initial?.shapes?.[0]?.id||'');
  const [scaleValue,setScaleValue]=useState(initial?.calibration?.length||''),[scaleUnit,setScaleUnit]=useState(initial?.calibration?.unit||'cm');
  const [controlDown,setControlDown]=useState(false),[view,setView]=useState({zoom:1,x:0,y:0}),stage=useRef(null);
  const area=VISUAL_AREAS.find(a=>a.key===areaKey)||visualArea({area_key:areaKey,label:region});
  const [aiReview,setAiReview]=useState(initial?.ai_review||null);
  const references=useMemo(()=>events.map(event=>({...event,visual_annotation:selectVisualAnnotationView(event.visual_annotation,draft.camera.key)})).filter(event=>(!eventId||event.event_id!==eventId)&&event.visual_annotation?.shapes?.length&&sameVisualCamera(draft.camera,event.visual_annotation.camera)).map(event=>({...event,event_id:event.event_id||`time-${event.time_s}`})).sort((a,b)=>a.time_s-b.time_s),[events,eventId,draft.camera]);
  const neighbors=visualNeighbors(references,eventId,draft.frame.session_time_s,camera=>sameVisualCamera(draft.camera,camera));
  const reference=referenceId==='auto'?neighbors.previous:references.find(event=>event.event_id===referenceId);
  const nextReference=neighbors.next?{...neighbors.next.visual_annotation,shapes:normalizeVisualRegions(neighbors.next.visual_annotation.shapes),event_id:neighbors.next.event_id}:null;
  const referenceAnnotation=reference?{...reference.visual_annotation,shapes:normalizeVisualRegions(reference.visual_annotation.shapes),event_id:reference.event_id}:null;
  const signature=JSON.stringify([nextReference?.event_id,nextReference?.updated_at])+visualAnnotationSignature({...draft,reference:{event_id:referenceAnnotation?.event_id||referenceId,updated_at:referenceAnnotation?.updated_at}});
  const signatureRef=useRef(signature);signatureRef.current=signature;
  const unchanged=retainLegacyVisualReview(aiReview,initial,draft,referenceId,referenceAnnotation);
  const currentReview=!aiReview?.needs_recheck&&aiReview?.review_version===3&&aiReview.frame_capture_id===draft.frame.capture_id&&(aiReview.signature===signature||unchanged)?aiReview:null;
  const referenceRef=useRef(referenceAnnotation);referenceRef.current=referenceAnnotation;
  const nextRef=useRef(nextReference);nextRef.current=nextReference;
  const [measured,setMeasured]=useState(initial||null);
  useEffect(()=>{dialog.current.showModal();},[]);
  useEffect(()=>{const win=dialog.current.ownerDocument.defaultView;const back=event=>{event.preventDefault();if(busy)return;const picker=dialog.current.querySelector('[aria-haspopup=listbox][aria-expanded=true]');if(picker)picker.click();else onClose();};win.addEventListener('sarah:visual-back',back);return()=>win.removeEventListener('sarah:visual-back',back);},[busy,onClose]);
  useEffect(()=>{
    let canceled=false;setReady(false);
    loadVisualImage(draft.frame).then(image=>{if(canceled)return;baseCanvas.current=image;setReady(true);}).catch(e=>setError(e.message));
    return()=>{canceled=true;};
  },[draft.frame]);
  useEffect(()=>{
    if(!ready||!canvas.current)return;
    const context=canvas.current.getContext('2d');context.clearRect(0,0,canvas.current.width,canvas.current.height);context.drawImage(baseCanvas.current,0,0);
    drawVisualShapes(context,{...draft,shapes:[...draft.shapes.map(s=>moving?.id===s.id?moving:s),...(drawing?[drawing]:[])]},{selectedId:controlDown||tool==='select'?selected:null,editBounds:controlDown});
  },[draft,drawing,moving,selected,ready,controlDown,tool]);
  useEffect(()=>{
    if(!ready)return;
    let current=true;
    finalizeVisualAnnotation(draft,referenceRef.current,nextRef.current).then(result=>{if(current)setMeasured(result);}).catch(e=>{if(current)setError(e.message);});
    return()=>{current=false;};
  },[draft,referenceId,ready,nextReference?.updated_at,referenceAnnotation?.updated_at]);
  const changeTool=value=>{if(busy)return;setTool(value);gesture.current=null;angle.current=[];setDrawing(null);setMoving(null);};
  const point=event=>imagePoint(event.currentTarget.getBoundingClientRect(),draft.frame.width,draft.frame.height,event.clientX,event.clientY);
  const build=points=>{const regionTool=['ellipse','rectangle','highlight','color'].includes(tool);return {id:newId(),type:tool==='color'?'rectangle':tool,label:regionTool?area.label:tool==='scale'?'Camera scale':label.trim()||visualMeasurementLabel(area,tool),aspect:regionTool?area.region:target,area_key:tool==='scale'?undefined:area.key,role:regionTool?'region':'measurement',color:tool==='scale'?'#f8fafc':area.color,points};};
  const add=shape=>{setDraft(previous=>({...previous,shapes:upsertVisualRegion(previous.shapes,shape)}));setSelected(draft.shapes.find(s=>isVisualRegion(s)&&isVisualRegion(shape)&&visualArea(s).key===visualArea(shape).key)?.id||shape.id);setDrawing(null);};
  const chooseArea=key=>{gesture.current=null;angle.current=[];setDrawing(null);setMoving(null);const a=VISUAL_AREAS.find(a=>a.key===key)||area;setAreaKey(a.key);setRegion(a.region);setTarget(VISUAL_ASPECTS[a.region][0]);setLabel(visualMeasurementLabel(a,tool));const existing=draft.shapes.find(s=>isVisualRegion(s)&&visualArea(s).key===a.key);setSelected(existing?.id||'');};
  const activateTool=value=>{changeTool(value);if(['distance','angle','scale'].includes(value))setLabel(visualMeasurementLabel(area,value));if(value==='color'){const existing=draft.shapes.find(s=>isVisualRegion(s)&&visualArea(s).key===area.key);if(existing){setSelected(existing.id);changeTool('select');}}};
  useEffect(()=>{const win=dialog.current.ownerDocument.defaultView,down=e=>{if(e.key==='Control')setControlDown(true);},up=e=>{if(e.key==='Control')setControlDown(false);},blur=()=>setControlDown(false);win.addEventListener('keydown',down,true);win.addEventListener('keyup',up,true);win.addEventListener('blur',blur);return()=>{win.removeEventListener('keydown',down,true);win.removeEventListener('keyup',up,true);win.removeEventListener('blur',blur);};},[]);
  const zoomAt=(factor,clientX,clientY)=>{const rect=stage.current.getBoundingClientRect();setView(old=>{const zoom=Math.max(1,Math.min(8,old.zoom*factor)),ratio=zoom/old.zoom,x=clientX-rect.left-rect.width/2,y=clientY-rect.top-rect.height/2;return zoom===1?{zoom:1,x:0,y:0}:{zoom,x:x-(x-old.x)*ratio,y:y-(y-old.y)*ratio};});};
  useLayoutEffect(()=>{const n=stage.current,wheel=e=>{e.preventDefault();e.stopPropagation();zoomAt(Math.exp(-e.deltaY*(e.deltaMode===1?.03:.0015)),e.clientX,e.clientY);};n.addEventListener('wheel',wheel,{passive:false});return()=>n.removeEventListener('wheel',wheel);},[]);
  const pointerDown=event=>{
    if(event.button!==0||!ready||busy)return;event.preventDefault();const p=point(event);if(!p)return;
    setError('');event.currentTarget.focus({preventScroll:true});
    if(tool==='select'||event.ctrlKey){const rect=event.currentTarget.getBoundingClientRect(),factor=Math.max(draft.frame.width/rect.width,draft.frame.height/rect.height),tolerance=(event.pointerType==='touch'?28:12)*factor;const selectedShape=draft.shapes.find(s=>s.id===selected),ordered=selectedShape?[...draft.shapes.filter(s=>s!==selectedShape),selectedShape]:draft.shapes;const corner=[...ordered].reverse().find(s=>visualResizeHit(s,p,draft.frame.width,draft.frame.height,tolerance));const hit=corner||hitVisualShape(ordered,p,draft.frame.width,draft.frame.height,tolerance);setSelected(hit?.id||'');if(hit){gesture.current={kind:corner?'resize':'move',shape:hit,start:p};event.currentTarget.setPointerCapture(event.pointerId);}else if(event.ctrlKey){gesture.current={kind:'pan',x:event.clientX,y:event.clientY,view};event.currentTarget.setPointerCapture(event.pointerId);}return;}
    if(tool==='angle'||tool==='distance'||tool==='scale'){
      angle.current=[...angle.current,p];const shape=build(angle.current);
      if(angle.current.length===(tool==='angle'?3:2)){add(shape);if(tool==='scale')setDraft(previous=>({...previous,calibration:{shape_id:shape.id,length:scaleValue,unit:scaleUnit}}));angle.current=[];}
      else setDrawing(shape);
    }else{
      event.currentTarget.setPointerCapture(event.pointerId);const shape=build(tool==='highlight'?[p]:[p,p]);gesture.current=shape;setDrawing(shape);
    }
  };
  const pointerMove=event=>{
    const p=point(event);if(!p)return;
    if(!gesture.current){if(controlDown||event.ctrlKey||tool==='select'){const rect=event.currentTarget.getBoundingClientRect(),tolerance=12*Math.max(draft.frame.width/rect.width,draft.frame.height/rect.height);event.currentTarget.style.cursor=draft.shapes.some(s=>visualResizeHit(s,p,draft.frame.width,draft.frame.height,tolerance))?'nwse-resize':'grab';}else event.currentTarget.style.cursor='crosshair';return;}
    if(gesture.current.kind==='pan'){const g=gesture.current;setView({...g.view,x:g.view.x+event.clientX-g.x,y:g.view.y+event.clientY-g.y});return;}
    if(['move','resize'].includes(gesture.current.kind)){const g=gesture.current;g.preview=g.kind==='resize'?resizeVisualShape(g.shape,p):moveVisualShape(g.shape,p.x-g.start.x,p.y-g.start.y);setMoving(g.preview);return;}
    const shape=gesture.current;
    const history=shape.points.length>=249?shape.points.filter((_,i)=>i%2===0):shape.points;
    const next={...shape,points:tool==='highlight'?[...history,p]:[shape.points[0],p]};gesture.current=next;setDrawing(next);
  };
  const pointerUp=event=>{
    const shape=gesture.current;if(!shape)return;gesture.current=null;
    if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);
    if(shape.kind==='pan')return;
    if(['move','resize'].includes(shape.kind)){if(shape.preview)setDraft(previous=>({...previous,shapes:previous.shapes.map(s=>s.id===shape.preview.id?shape.preview:s)}));setMoving(null);return;}
    const [a,b]=shape.points;
    if(shape.points.length>1&&(Math.abs(a.x-b.x)+Math.abs(a.y-b.y)>.002||shape.type==='highlight'))add(shape);else setDrawing(null);
  };
  const remove=id=>{if(busy)return;setDraft(previous=>({...previous,shapes:previous.shapes.filter(s=>s.id!==id),calibration:previous.calibration?.shape_id===id?null:previous.calibration}));setSelected('');};
  const save=async()=>{
    setBusy(true);setError('');
    try{
      if(drawing||moving)throw Error('Finish the current marking, or change tools to cancel it.');
      if(draft.calibration&&!(Number(draft.calibration.length)>0))throw Error('Enter the known scale length, or remove the scale marking.');
      const result=await finalizeVisualAnnotation(draft,referenceAnnotation,nextReference);result.ai_review=currentReview||(initial?.ai_review&&sameVisualCamera(draft.camera,initial.camera)&&JSON.stringify(draft.shapes)===JSON.stringify(initial.shapes)&&JSON.stringify(draft.calibration)===JSON.stringify(initial.calibration)&&draft.frame.data_url===initial.frame.data_url?{...initial.ai_review,needs_recheck:true}:null);const alternates=[];
      for(const [key,view] of Object.entries(viewDrafts.current)){
        if(key===draft.camera.key||!view.shapes.length)continue;
        if(view.calibration&&!(Number(view.calibration.length)>0))throw Error(`Finish or remove the scale in ${view.camera.label} before saving.`);
        const matching=events.filter(e=>(!eventId||e.event_id!==eventId)).map(e=>({...e,visual_annotation:selectVisualAnnotationView(e.visual_annotation,key)})).filter(e=>e.visual_annotation&&sameVisualCamera(view.camera,e.visual_annotation.camera));
        const n=visualNeighbors(matching,eventId,view.frame.session_time_s,c=>sameVisualCamera(view.camera,c));
        alternates.push(await finalizeVisualAnnotation(view,n.previous?{...n.previous.visual_annotation,event_id:n.previous.event_id}:null,n.next?{...n.next.visual_annotation,event_id:n.next.event_id}:null));
      }
      const active=result.shapes.length?result:alternates.shift()||result;
      active.alternate_views=alternates;await onApply(active);
    }catch(e){setError(e.message||'Could not save visual markings.');}finally{setBusy(false);}
  };
  const baseline=references.filter(e=>e.visual_annotation.landmark_baseline&&e.time_s<=draft.frame.session_time_s).at(-1)?.visual_annotation;
  const suggest=async()=>{
    if(busy||!ready||drawing||moving)return;
    setBusy(true);setSuggesting(true);setError('');setSuggestionStatus('');
    try{
      let proposals=suggestionCache.current.get(draft.frame);
      if(!proposals){
        proposals=await requestVisualLandmarks(draft,onSuggest,baseline);
        suggestionCache.current.set(draft.frame,proposals);
      }
      const occupied=new Set(draft.shapes.filter(isVisualRegion).map(s=>visualArea(s).key));
      const occupiedHands=draft.shapes.filter(s=>isVisualRegion(s)&&/^(left-hand|right-hand|hand-[12])$/.test(s.area_key));
      const additions=proposals.filter(s=>!occupied.has(s.area_key)&&!draft.shapes.some(existing=>existing.suggested_area_key===s.area_key)&&
        !(s.area_key.startsWith('hand-')&&occupiedHands.some(hand=>{
          const {left,top,right,bottom}=visualShapeBounds(hand);
          const [a,b]=s.points;
          const overlap=Math.max(0,Math.min(right,b.x)-Math.max(left,a.x))*Math.max(0,Math.min(bottom,b.y)-Math.max(top,a.y));
          return overlap>0.5*Math.min((right-left)*(bottom-top),(b.x-a.x)*(b.y-a.y));
        })));
      if(additions.length){
        setDraft(prev=>({...prev,shapes:[...prev.shapes,...additions]}));
        setSelected(additions[0].id);setTool('select');
      }
      setSuggestionStatus(additions.length?`${additions.length} draft outline${additions.length===1?'':'s'}. Drag to adjust or delete any miss. Use these marks to accept.`:'No additional landmarks identified clearly.');
    }catch(e){setError(e.message||'Landmark suggestions unavailable. You can still draw manually.');}
    finally{setBusy(false);setSuggesting(false);}
  };
  const reviewOutput=useRef(null);
  const review=async()=>{
    const requestedSignature=signature;setBusy(true);setError('');
    try{
      const measured=await finalizeVisualAnnotation(draft,referenceAnnotation,nextReference);
      const result=await onReview(measured,referenceAnnotation,nextReference,observation);
      if(signatureRef.current!==requestedSignature)throw Error('The marks changed while Sarah was reviewing. Run the review again to use the updated markings.');
      setAiReview({...result,review_version:3,signature:requestedSignature,created_at:new Date().toISOString()});
      requestAnimationFrame(()=>reviewOutput.current?.scrollIntoView({block:'nearest'}));
    }catch(e){setError(e.message||'Sarah could not review these markings.');}finally{setBusy(false);}
  };
  const switchCamera=async key=>{
    if(key===draft.camera.key||busy)return;setBusy(true);setError('');
    try{
      if(drawing||moving)throw Error('Finish the current mark before switching views.');
      viewDrafts.current[draft.camera.key]={...draft,ai_review:currentReview||(aiReview?{...aiReview,needs_recheck:true}:null)};
      const next=viewDrafts.current[key]||await onCameraChange(key,draft.frame.session_time_s);
      const clean={...next,review_context:observation};delete clean.alternate_views;
      setDraft({...clean,shapes:normalizeVisualRegions(clean.shapes)});setView({zoom:1,x:0,y:0});setAiReview(clean.ai_review||null);setSelected(clean.shapes?.[0]?.id||'');setMeasured(null);setTool(clean.shapes?.length?'select':'ellipse');setDrawing(null);setMoving(null);angle.current=[];gesture.current=null;setReferenceId(clean.reference?.event_id||'auto');setScaleValue(clean.calibration?.length||'');setScaleUnit(clean.calibration?.unit||'cm');
      const nextArea=clean.shapes?.length?visualArea(clean.shapes[0]):visualCameraAreas(clean.camera)[0];setSuggestionStatus('');const r=nextArea.region;setAreaKey(nextArea.key);setRegion(r);setTarget(VISUAL_ASPECTS[r][0]);setLabel(clean.shapes?.[0]?.label||VISUAL_ASPECTS[r][0]);
    }catch(e){setError(e.message||'Could not change camera.');}finally{setBusy(false);}
  };
  useEffect(()=>{if(canvas.current)canvas.current.style.cursor=controlDown||tool==='select'?'grab':'crosshair';},[controlDown,tool]);
  const selectedShape=draft.shapes.find(s=>s.id===selected);
  const recapture=async()=>{setBusy(true);setError('');try{const fresh=await onRecapture(draft);setDraft(previous=>({...previous,frame:fresh}));setAiReview(null);setSuggestionStatus('');}catch(e){setError(e.message||'Could not refresh the frame.');}finally{setBusy(false);}};

  return <dialog ref={dialog} data-anatomy-dialog className="visual-markup-editor" aria-label="Visual event annotation" onCancel={event=>{event.preventDefault();if(!busy)onClose();}} onKeyDown={event=>{event.stopPropagation();if(!event.target.closest('input,textarea,select,[contenteditable=true],[role=listbox]')&&event.ctrlKey&&event.key==='Enter'){event.preventDefault();if(!busy&&!event.repeat&&ready&&!drawing&&!moving)void save();return;}if(!event.target.closest('input,textarea,select,[contenteditable=true],[role=listbox]')&&!event.ctrlKey&&!event.altKey&&!event.metaKey&&!event.repeat){const key=event.key.toLowerCase();if(/^[1-4]$/.test(key)){const cameraKey=['composite','main','lower_body','lateral'][Number(key)-1],choice=cameras.find(c=>c.key===cameraKey);event.preventDefault();if(choice?.available||viewDrafts.current[cameraKey])void switchCamera(cameraKey);return;}if(VISUAL_TOOL_KEYS[key]){event.preventDefault();activateTool(VISUAL_TOOL_KEYS[key]);return;}if(key==='0'){event.preventDefault();setView({zoom:1,x:0,y:0});return;}}if(event.key==='Escape'){event.preventDefault();if(!dialog.current?.querySelector('[role=listbox]')&&!busy)onClose();return;}if(['Delete','Backspace'].includes(event.key)&&!event.target.closest('input,textarea,select,[contenteditable=true],[role=listbox]')){event.preventDefault();if(selected&&!busy)remove(selected);}}}>
    <header><div><strong>Mark this event frame</strong><p>{draft.camera.label} · {visualClock(draft.frame.session_time_s)} · frozen event frame</p></div><button type="button" disabled={busy} onClick={onClose}>Cancel</button></header>
    <div className="visual-camera-picker" aria-label="Camera view for marking"><b>Camera</b>{[...cameras,...Object.values(viewDrafts.current).filter(v=>!cameras.some(c=>c.key===v.camera.key)).map(v=>({...v.camera,available:true}))].map(c=><button key={c.key} type="button" disabled={busy||(!c.available&&!viewDrafts.current[c.key]&&c.key!==draft.camera.key)} title={`${c.label} (${['composite','main','lower_body','lateral'].indexOf(c.key)+1})`} aria-keyshortcuts={String(['composite','main','lower_body','lateral'].indexOf(c.key)+1)} aria-pressed={draft.camera.key===c.key} onClick={()=>void switchCamera(c.key)}>{c.label}{!c.available&&!viewDrafts.current[c.key]?' · not loaded':''}<kbd aria-hidden="true">{['composite','main','lower_body','lateral'].indexOf(c.key)+1}</kbd></button>)}</div>
    <div className="visual-markup-toolbar" role="toolbar" aria-label="Drawing tools">{TOOLS.filter(([id])=>PRIMARY_TOOLS.includes(id)).map(([id,name])=><button type="button" key={id} aria-label={name} aria-pressed={tool===id} aria-keyshortcuts={Object.entries(VISUAL_TOOL_KEYS).find(([,value])=>value===id)?.[0].toUpperCase()} title={`${name} (${Object.entries(VISUAL_TOOL_KEYS).find(([,value])=>value===id)?.[0].toUpperCase()})`} disabled={busy} onClick={()=>activateTool(id)}>{name}<kbd>{Object.entries(VISUAL_TOOL_KEYS).find(([,value])=>value===id)?.[0].toUpperCase()}</kbd></button>)}<select aria-label="More marking tools" disabled={busy} value={PRIMARY_TOOLS.includes(tool)?'':tool} onChange={e=>activateTool(e.target.value)}><option value="" disabled hidden>More tools…</option>{TOOLS.filter(([id])=>!PRIMARY_TOOLS.includes(id)).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></div>
    <div className="visual-markup-body">
      <div ref={stage} className="visual-markup-stage" data-edit-bounds={controlDown} data-zoom={view.zoom}><div className="visual-zoom-tools" aria-label="Frame zoom"><button type="button" onClick={()=>zoomAt(1/1.2,stage.current.getBoundingClientRect().left+stage.current.clientWidth/2,stage.current.getBoundingClientRect().top+stage.current.clientHeight/2)}>−</button><span>{Math.round(view.zoom*100)}%</span><button type="button" onClick={()=>zoomAt(1.2,stage.current.getBoundingClientRect().left+stage.current.clientWidth/2,stage.current.getBoundingClientRect().top+stage.current.clientHeight/2)}>+</button><button type="button" onClick={()=>setView({zoom:1,x:0,y:0})}>Fit (0)</button></div><canvas style={{transform:`translate(${view.x}px, ${view.y}px) scale(${view.zoom})`,transformOrigin:'center'}} tabIndex={0} data-tool={tool} ref={canvas} width={draft.frame.width} height={draft.frame.height} aria-label="Event frame drawing canvas" onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={()=>{gesture.current=null;setDrawing(null);setMoving(null);}}/></div>
      <aside>
        {onSuggest&&<section className="visual-copilot">{baseline&&<small>Using baseline at {visualClock(baseline.frame.session_time_s)}</small>}<button type="button" disabled={busy||!ready||!!drawing} onClick={suggest}>{suggesting?'Finding landmarks…':'Suggest landmarks'}</button><small role="status">{suggestionStatus||'Claude checks the frozen frame, then its proposed regions. Comparisons also use saved frames and your note.'}</small></section>}
        <details className="visual-tool-guide" aria-label="How to use the selected tool"><summary>{visualToolGuide(tool,angle.current.length)[0]}</summary><p>{visualToolGuide(tool,angle.current.length)[1]}</p><small>{visualToolGuide(tool,angle.current.length)[2]} Drag the lower-right handle in Select to resize.</small>{drawing&&<span role="status">{['distance','scale','angle'].includes(tool)?`${angle.current.length} point(s) placed`:'Release to finish this mark'}</span>}</details>
        <section className="visual-control-card" data-region={area.region}><label>Body area<select aria-label="Body regions" value={areaKey} onChange={e=>chooseArea(e.target.value)}>
 {Object.entries(cameraAreas.reduce((groups,a)=>{const key=/foot|toes|thigh|knee|lower-leg/.test(a.key)?'Lower limbs':/hand|arm|shoulder/.test(a.key)?'Upper limbs':/skin|other/.test(a.key)?'Other areas':'Body';(groups[key]??=[]).push(a);return groups;},{})).map(([group,items])=><optgroup key={group} label={group}>{items.map(a=><option key={a.key} value={a.key}>{a.label}</option>)}</optgroup>)}</select></label>
        {['distance','angle'].includes(tool)&&<><VisualChoiceMenu label="Measurement" disabled={busy} value={label} options={[...new Set([visualMeasurementLabel(area,tool),...VISUAL_ASPECTS[area.region].filter(a=>tool==='angle'?/angle/i.test(a):/width|length/i.test(a))])].map(t=>({value:t,label:t}))} onChange={value=>{setTarget(value);setLabel(value);}}/></>}

        </section><details className="visual-control-card" open={tool==='scale'||undefined}><summary>Compare frames &amp; calibration</summary><label>Compare with a saved marked event<select disabled={busy} aria-label="Comparison event" value={referenceId} onChange={event=>setReferenceId(event.target.value)}><option value="auto">Nearest earlier marked event (automatic)</option><option value="">No comparison</option>{references.map(event=><option key={event.event_id} value={event.event_id}>{visualClock(event.visual_annotation.frame.session_time_s)} · {event.note?.slice(0,70)}</option>)}</select></label>

        <div className="visual-neighbor-frames">{[["Earlier",referenceAnnotation],["Later",nextReference]].filter(([,annotation])=>annotation).map(([direction,annotation])=><figure key={direction}><figcaption>{direction} · {visualClock(annotation.frame.session_time_s)}</figcaption><RegionPreview annotation={annotation} selectedShape={selectedShape} alt={`${direction} marked frame at ${visualClock(annotation.frame.session_time_s)}`}/></figure>)}</div>
        {initial?.reference?.event_id===referenceId&&referenceAnnotation&&initial.reference.updated_at!==referenceAnnotation.updated_at&&<p>Reference marks have changed. Applying these marks recalculates the comparison against the updated reference.</p>}
        {initial?.reference?.event_id===referenceId&&!referenceAnnotation&&<p>The original comparison event is unavailable. Applying these marks removes that comparison; the saved event is unchanged until then.</p>}
        <details className="visual-camera-context"><summary>Camera context (optional)</summary><label>Camera position<input value={draft.camera_context?.position||''} placeholder="For example: overhead, fixed mount" onChange={e=>setDraft(p=>({...p,camera_context:{...p.camera_context,position:e.target.value}}))}/></label><label>Approximate camera distance<input value={draft.camera_context?.distance||''} placeholder="For example: 80 cm" onChange={e=>setDraft(p=>({...p,camera_context:{...p.camera_context,distance:e.target.value}}))}/></label>{onRecapture&&<button type="button" disabled={busy} onClick={recapture}>Refresh frame at {visualClock(draft.frame.session_time_s)}</button>}</details>{(tool==='scale'||draft.calibration)&&<fieldset><legend>Optional known scale</legend><p>Use a ruler or object of known size in the same plane. Otherwise skip this tool.</p><label>Known length<input disabled={busy} aria-label="Known scale length" type="number" min="0.001" step="any" value={scaleValue} onChange={event=>{setScaleValue(event.target.value);setDraft(previous=>({...previous,calibration:previous.calibration?{...previous.calibration,length:event.target.value}:null}));}}/></label><label>Units<select disabled={busy} aria-label="Scale units" value={scaleUnit} onChange={event=>{setScaleUnit(event.target.value);setDraft(previous=>({...previous,calibration:previous.calibration?{...previous.calibration,unit:event.target.value}:null}));}}><option>cm</option><option>mm</option><option>in</option></select></label><p role="status">{draft.calibration&&Number(scaleValue)>0?`Scale ready: ${scaleValue} ${scaleUnit}`:'Click two endpoints, then enter the length between them.'}</p>{draft.calibration&&<button type="button" onClick={()=>remove(draft.calibration.shape_id)}>Remove scale</button>}</fieldset>}
        </details><section hidden={!draft.shapes.length} className="visual-control-card"><h3>Marks &amp; measurements</h3>
        <div className="visual-markup-list" aria-label="Visual marks">{draft.shapes.map((shape,i)=><div key={shape.id}><button type="button" aria-pressed={selected===shape.id} onClick={()=>{setSelected(shape.id);changeTool('select');}}><MarkThumbnail annotation={draft} shape={shape}/><span>{shape.label}<small>{shape.metrics?.distance!=null?`${shape.metrics.distance.toFixed(1)} ${shape.metrics.unit}`:shape.type}</small></span></button><button type="button" aria-label={`Delete mark ${i+1}`} onClick={()=>remove(shape.id)}>×</button></div>)}</div>
        {draft.shapes.some(isVisualRegion)&&<label className="baseline-check"><input type="checkbox" checked={!!draft.landmark_baseline} onChange={e=>{const checked=e.target.checked;setDraft(prev=>({...prev,landmark_baseline:checked}));}}/> Use these regions as this camera’s baseline</label>}
        {selectedShape?.source==='ai_suggestion'&&<label>Landmark<select aria-label="Suggested landmark identity" value={selectedShape.area_key} disabled={busy} onChange={e=>{
          const identity=VISUAL_AREAS.find(a=>a.key===e.target.value);
          if(identity)setDraft(prev=>({...prev,shapes:prev.shapes.map(s=>s.id===selected?{...s,suggested_area_key:s.suggested_area_key||s.area_key,area_key:identity.key,label:identity.label,aspect:identity.region,color:identity.color}:s)}));
        }}>{VISUAL_AREAS.filter(a=>(a.key===selectedShape.area_key||cameraAreas.some(c=>c.key===a.key))&&!draft.shapes.some(s=>s.id!==selected&&isVisualRegion(s)&&s.area_key===a.key)).map(a=><option key={a.key} value={a.key}>{a.label}</option>)}</select></label>}
        {selectedShape&&<details><summary>Advanced label</summary><label>Edit selected label<input disabled={busy} aria-label="Selected mark label" value={selectedShape.label} maxLength={100} onChange={event=>{const label=event.target.value;setDraft(previous=>({...previous,shapes:previous.shapes.map(s=>s.id===selected?{...s,label}:s)}));}}/></label></details>}
        {selectedShape&&<section className="visual-selected-measurement" aria-label="Selected mark result"><b>{selectedShape.label}</b>{(()=>{const shape=measured?.shapes?.find(item=>item.id===selectedShape.id)||selectedShape,finding=currentReview?.findings?.find(f=>f.area_key===visualArea(shape).key);
 return <><span className="mark-status">{finding?.status||'Marked'}</span>{finding&&<p>{formatVisualProse(finding.observation)}</p>}
 {['distance','angle','scale'].includes(shape.type)&&<p>{readableVisualMetric(shape,measured?.comparisons?.find(c=>c.shape_id===shape.id))}</p>}
 <details><summary>Technical details</summary>{visualMetricLines({shapes:[shape],comparisons:measured?.comparisons})[0]}</details></>;})()}</section>}
        <details className="visual-markup-measurements"><summary>Technical measurements and comparisons ({draft.shapes.length})</summary><VisualEventSummary annotation={{...measured,ai_review:null}}/></details>
        </section><section className="visual-control-card visual-review-section" hidden={!aiReview}><h3>Sarah’s visual review</h3>
        {currentReview&&<section ref={reviewOutput} aria-label="Sarah marked-frame review"><strong>Sarah’s marked-frame read</strong><VisualFindings review={currentReview} annotation={draft}/></section>}
        {!currentReview&&aiReview&&<details className="visual-old-review"><summary>Earlier saved review · rerun to recheck</summary><VisualFindings review={aiReview}/></details>}</section>
        {referenceAnnotation&&measured&&!measured.comparisons?.length&&<p>No matching measurable labels yet.</p>}
      </aside>
    </div>
    <footer>{error&&<p role="alert">{error}</p>}<div><button type="button" disabled={!draft.shapes.length||busy} onClick={()=>remove(draft.shapes.at(-1).id)}>Undo last mark</button>{onReview&&<button type="button" disabled={busy||!ready||!draft.shapes.length||Boolean(drawing)} onClick={review}>Ask Sarah about these marks</button>}<button type="button" aria-keyshortcuts="Control+Enter" title="Apply markings (Ctrl+Enter)" disabled={!ready||busy||Boolean(drawing)} onClick={save}>{busy?'Saving…':'Use these marks'}</button></div></footer>
  </dialog>;
}
