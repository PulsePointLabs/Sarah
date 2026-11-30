import {VISUAL_REGIONS,visualRegion,visualToolGuide,readableVisualMetric,visualNeighbors,visualCropBox,retainLegacyVisualReview,VISUAL_ASPECTS,formatVisualProse,moveVisualShape,hitVisualShape} from '../lib/visualMarkupPresentation.js';
import {useEffect,useMemo,useRef,useState} from 'react';
import {drawVisualShapes,finalizeVisualAnnotation,imagePoint,loadVisualImage,sameVisualCamera,visualClock,visualMetricLines,visualAnnotationSignature,visualAnnotationViews,selectVisualAnnotationView} from '../lib/visualEventAnnotation.js';
import './visualEventMarkup.css';

const TOOLS=[['select','Select / move'],['highlight','Highlight'],['ellipse','Circle / ellipse'],['rectangle','Rectangle'],['distance','Distance / width'],['angle','Angle (3 points)'],['color','Sample color'],['scale','Set scale']];
const LEGACY_TARGETS=['Penile length','Penile width','Glans appearance','Glans color','Scrotal lift','Scrotal width','Foot position','Foot angle','Toe position','Toe angle','Skin tone','Other'];
const newId=()=>globalThis.crypto?.randomUUID?.()||`mark-${Date.now()}-${Math.random()}`;

function VisualChoiceMenu({label,value,options,onChange,disabled}){
 const [open,setOpen]=useState(false),root=useRef(null),trigger=useRef(null);
 useEffect(()=>{if(!open)return;const close=e=>{if(!root.current?.contains(e.target)){setOpen(false);if(e.target.closest?.('canvas')){e.preventDefault();e.stopPropagation();}}};const doc=root.current.ownerDocument;doc.addEventListener('pointerdown',close,true);return()=>doc.removeEventListener('pointerdown',close,true);},[open]);
 return <div ref={root} className="visual-choice"><span>{label}</span><button ref={trigger} type="button" disabled={disabled} aria-label={label} aria-haspopup="listbox" aria-expanded={open} onClick={()=>setOpen(v=>!v)} onKeyDown={e=>{if(e.key==='Escape'&&open){e.preventDefault();e.stopPropagation();setOpen(false);}if(e.key==='ArrowDown'){e.preventDefault();setOpen(true);setTimeout(()=>root.current?.querySelector('[role=option]')?.focus(),0);}}}>{options.find(o=>o.value===value)?.label||value||'Choose'} <span aria-hidden="true">▾</span></button>
 {open&&<div role="listbox" aria-label={`${label} choices`} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setOpen(false);trigger.current.focus();}if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();const list=[...e.currentTarget.querySelectorAll('[role=option]')],i=list.indexOf(root.current.ownerDocument.activeElement);list[e.key==='Home'?0:e.key==='End'?list.length-1:(i+(e.key==='ArrowUp'?-1:1)+list.length)%list.length]?.focus();}}}>{options.map(option=><button key={option.value} type="button" role="option" aria-selected={value===option.value} onClick={()=>{onChange(option.value);setOpen(false);trigger.current.focus();}}>{option.label}</button>)}</div>}
 </div>;
}

function RegionPreview({annotation,selectedShape,alt}){
  const matches=selectedShape?annotation.shapes.filter(s=>s.type===selectedShape.type&&s.label.trim().toLowerCase()===selectedShape.label.trim().toLowerCase()):[],shape=matches.length===1?matches[0]:null;
  const key=JSON.stringify([annotation.updated_at,annotation.frame.session_time_s,shape?.points]),[preview,setPreview]=useState(null);
  useEffect(()=>{let active=true;if(shape)loadVisualImage(annotation.frame).then(image=>{if(!active)return;const box=visualCropBox(shape,image.width,image.height);if(!box)return;const canvas=document.createElement('canvas');const scale=Math.min(320/box.width,240/box.height);canvas.width=Math.max(1,Math.round(box.width*scale));canvas.height=Math.max(1,Math.round(box.height*scale));canvas.getContext('2d').drawImage(image,box.x,box.y,box.width,box.height,0,0,canvas.width,canvas.height);setPreview({key,url:canvas.toDataURL('image/jpeg',.85)});}).catch(()=>{});return()=>{active=false;};},[key]);
  return <><img className="visual-markup-reference" src={preview?.key===key?preview.url:annotation.marked_frame_data_url||annotation.frame.data_url} alt={alt}/>{shape&&<small>{shape.label} · matching marked region</small>}</>;
}

function ColorSamplePair({shape,comparison,time,referenceTime}){
 const current=shape.metrics?.color,previous=comparison?.reference_metrics?.color;if(!current)return null;
 return <div className="visual-color-pair" aria-label="Sampled color comparison">{[[previous,referenceTime,'Earlier sample'],[current,time,'Current sample']].filter(([color])=>color).map(([color,t,label])=><div key={label}><span style={{background:`rgb(${color.rgb.join(',')})`}}/><b>{label}</b>{Number.isFinite(t)&&<small>{visualClock(t)}</small>}</div>)}{Number.isFinite(comparison?.delta?.color_distance)&&<p>Sampled color distance: {comparison.delta.color_distance.toFixed(1)}<small>Image color change, not a blood-flow measurement.</small></p>}{current.sample_count<25&&<p>Use a slightly larger skin patch for a steadier sample.</p>}</div>;
}

function VisualFindings({review}){
 return <div className="visual-review-cards"><p className="visual-review-overview">{formatVisualProse(review.summary)}</p>{VISUAL_REGIONS.map(region=>{const findings=(review.findings||[]).filter(f=>(VISUAL_REGIONS.includes(f.region)?f.region:visualRegion({label:f.label}))===region);return findings.length?<section key={region} data-region={region} className="visual-finding-group"><h4>{region}</h4>{findings.map((f,i)=><article key={i}><header><b>{f.label}</b>{f.status&&<span className={`visual-finding-status status-${f.status}`}>{({changed:'Visible change',unchanged:'Looks unchanged',unclear:'Needs a clearer view'})[f.status]}</span>}</header><p>{formatVisualProse(f.observation)}</p>{f.comparison&&<p className="visual-finding-comparison">{formatVisualProse(f.comparison)}</p>}{f.uncertainty&&<details><summary>What needs a closer look</summary><p>{formatVisualProse(f.uncertainty)}</p></details>}</article>)}</section>:null;})}</div>;
}

export function VisualEventSummary({annotation,onOpen,compact=false}) {
  if(!annotation?.shapes?.length)return onOpen?<button type="button" className="visual-event-open" onClick={()=>onOpen(annotation?.camera?.key)}>Mark frame / measure</button>:null;
  return <div className="visual-event-summary">
    {annotation.alternate_views?.length>0&&<div className="visual-summary-views"><b>Marked views</b>{visualAnnotationViews(annotation).map(v=><button key={v.camera.key} type="button" onClick={()=>onOpen?.(v.camera.key)}>{v.camera.label} · {v.shapes.length} marks</button>)}</div>}
    {onOpen&&<button type="button" className="visual-event-open" onClick={()=>onOpen(annotation?.camera?.key)}>View / edit {annotation.shapes.length} visual marks · {annotation.camera?.label} · {visualClock(annotation.frame.session_time_s)}</button>}
    {VISUAL_REGIONS.map(region=>{const shapes=(compact?annotation.shapes.slice(0,2):annotation.shapes).filter(shape=>visualRegion(shape)===region);return shapes.length?<section className="visual-summary-region" data-region={region} key={region}><b>{region}</b>{shapes.slice(0,compact?1:undefined).map(shape=><div key={shape.id}>{shape.label}: {readableVisualMetric(shape,annotation.comparisons?.find(item=>item.shape_id===shape.id))}<ColorSamplePair shape={shape} comparison={annotation.comparisons?.find(item=>item.shape_id===shape.id)} time={annotation.frame.session_time_s} referenceTime={annotation.reference?.session_time_s}/></div>)}</section>:null;})}
    {compact&&annotation.shapes.length>2&&<button type="button" className="visual-event-open" onClick={()=>onOpen(annotation?.camera?.key)}>View all {annotation.shapes.length} marks and measurements</button>}
    {annotation.reference&&<div className="visual-event-reference">Compared with {visualClock(annotation.reference.session_time_s)} · same camera</div>}
    {!compact&&annotation.neighbor_comparisons?.map(neighbor=><section key={neighbor.direction+neighbor.event_id}><b>Compared with {neighbor.direction==='next'?'later':'earlier'} · {visualClock(neighbor.time_s)}</b>{neighbor.comparisons.map(item=>{const shape=annotation.shapes.find(s=>s.id===item.shape_id);return shape?<div key={item.shape_id}>{shape.label}: {readableVisualMetric(shape,item)}</div>:null;})}</section>)}
    {!compact&&<details><summary>Frame and exact measurements</summary><img className="visual-marked-preview" src={annotation.marked_frame_data_url||annotation.frame.data_url} alt={`Marked event at ${visualClock(annotation.frame.session_time_s)}`}/>{visualMetricLines(annotation).map((line,i)=><div key={i}>{line}</div>)}</details>}
    {!compact&&annotation.ai_review?.summary&&(annotation.ai_review.review_version===2&&!annotation.ai_review.needs_recheck?<div><strong>Sarah’s marked-frame read</strong><VisualFindings review={annotation.ai_review}/></div>:<details className="visual-old-review"><summary>Earlier saved review · open marks to recheck</summary><VisualFindings review={annotation.ai_review}/></details>)}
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
      return <g key={shape.id} fill="none" stroke={color} strokeWidth={shape.type==='highlight'?weight*6:weight} strokeLinejoin="round" opacity={shape.type==='highlight'?.45:1}>
        {['rectangle','color'].includes(shape.type)?<rect {...box}/>:shape.type==='ellipse'?<ellipse cx={box.x+box.width/2} cy={box.y+box.height/2} rx={box.width/2} ry={box.height/2}/>:<polyline points={ps.map(p=>`${p.x},${p.y}`).join(' ')}/>}
        <text x={Math.max(4,Math.min(a.x,width*.8))} y={Math.max(20,a.y-8)} fill={color} stroke="black" strokeWidth={2} paintOrder="stroke" fontSize={Math.max(18,width/60)}>{index+1}. {shape.label}</text>
      </g>;
    })}
  </svg>;
}

export default function VisualEventMarkup({initial,frame,camera,events=[],eventId,onApply,onClose,onReview,onRecapture,onCameraChange,cameras=[],observation=''}) {
  const viewDrafts=useRef(Object.fromEntries(visualAnnotationViews(initial).map(a=>[a.camera.key,a])));
  const dialog=useRef(null),canvas=useRef(null),baseCanvas=useRef(null),gesture=useRef(null),angle=useRef([]);
  const [draft,setDraft]=useState(()=>{const view={...(initial||{version:1,frame,camera,shapes:[],calibration:null})};delete view.alternate_views;return {...view,review_context:observation};});
  const [tool,setTool]=useState(initial?.shapes?.length?'select':'ellipse'),[target,setTarget]=useState(initial?.shapes?.[0]?.aspect||VISUAL_ASPECTS[visualRegion(initial?.shapes?.[0]||{})][0]),[label,setLabel]=useState(initial?.shapes?.[0]?.label||'Region'),[color,setColor]=useState('#22d3ee');
  const [region,setRegion]=useState(visualRegion(initial?.shapes?.[0]||{label:'Other'})),[moving,setMoving]=useState(null);
  const [drawing,setDrawing]=useState(null),[referenceId,setReferenceId]=useState(initial?.reference?.event_id||'auto'),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const [ready,setReady]=useState(false),[selected,setSelected]=useState(initial?.shapes?.[0]?.id||'');
  const [scaleValue,setScaleValue]=useState(initial?.calibration?.length||''),[scaleUnit,setScaleUnit]=useState(initial?.calibration?.unit||'cm');
  const [aiReview,setAiReview]=useState(initial?.ai_review||null);
  const references=useMemo(()=>events.map(event=>({...event,visual_annotation:selectVisualAnnotationView(event.visual_annotation,draft.camera.key)})).filter(event=>(!eventId||event.event_id!==eventId)&&event.visual_annotation?.shapes?.length&&sameVisualCamera(draft.camera,event.visual_annotation.camera)).map(event=>({...event,event_id:event.event_id||`time-${event.time_s}`})).sort((a,b)=>a.time_s-b.time_s),[events,eventId,draft.camera]);
  const neighbors=visualNeighbors(references,eventId,draft.frame.session_time_s,camera=>sameVisualCamera(draft.camera,camera));
  const reference=referenceId==='auto'?neighbors.previous:references.find(event=>event.event_id===referenceId);
  const nextReference=neighbors.next?{...neighbors.next.visual_annotation,event_id:neighbors.next.event_id}:null;
  const referenceAnnotation=reference?{...reference.visual_annotation,event_id:reference.event_id}:null;
  const signature=JSON.stringify([nextReference?.event_id,nextReference?.updated_at])+visualAnnotationSignature({...draft,reference:{event_id:referenceAnnotation?.event_id||referenceId,updated_at:referenceAnnotation?.updated_at}});
  const signatureRef=useRef(signature);signatureRef.current=signature;
  const unchanged=retainLegacyVisualReview(aiReview,initial,draft,referenceId,referenceAnnotation);
  const currentReview=!aiReview?.needs_recheck&&aiReview?.review_version===2&&(aiReview?.signature===signature||unchanged)?aiReview:null;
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
    drawVisualShapes(context,{...draft,shapes:[...draft.shapes.map(s=>moving?.id===s.id?moving:s),...(drawing?[drawing]:[])]},{selectedId:selected});
  },[draft,drawing,moving,selected,ready]);
  useEffect(()=>{
    if(!ready)return;
    let current=true;
    finalizeVisualAnnotation(draft,referenceRef.current,nextRef.current).then(result=>{if(current)setMeasured(result);}).catch(e=>{if(current)setError(e.message);});
    return()=>{current=false;};
  },[draft,referenceId,ready,nextReference?.updated_at,referenceAnnotation?.updated_at]);
  const changeTool=value=>{if(busy)return;setTool(value);gesture.current=null;angle.current=[];setDrawing(null);};
  const point=event=>imagePoint(event.currentTarget.getBoundingClientRect(),draft.frame.width,draft.frame.height,event.clientX,event.clientY);
  const build=points=>({id:newId(),type:tool,label:label.trim()||target||tool,aspect:target,color,points});
  const add=shape=>{setDraft(previous=>({...previous,shapes:[...previous.shapes,shape]}));setSelected(shape.id);setDrawing(null);};
  const pointerDown=event=>{
    if(event.button!==0||!ready||busy)return;event.preventDefault();const p=point(event);if(!p)return;
    setError('');event.currentTarget.focus({preventScroll:true});
    if(tool==='select'){const hit=hitVisualShape(draft.shapes,p,draft.frame.width,draft.frame.height,event.pointerType==='touch'?28:12);setSelected(hit?.id||'');if(hit){gesture.current={kind:'move',shape:hit,start:p};event.currentTarget.setPointerCapture(event.pointerId);}return;}
    if(tool==='angle'||tool==='distance'||tool==='scale'){
      angle.current=[...angle.current,p];const shape=build(angle.current);
      if(angle.current.length===(tool==='angle'?3:2)){add(shape);if(tool==='scale')setDraft(previous=>({...previous,calibration:{shape_id:shape.id,length:scaleValue,unit:scaleUnit}}));angle.current=[];}
      else setDrawing(shape);
    }else{
      event.currentTarget.setPointerCapture(event.pointerId);const shape=build(tool==='highlight'?[p]:[p,p]);gesture.current=shape;setDrawing(shape);
    }
  };
  const pointerMove=event=>{
    if(!gesture.current)return;const p=point(event);if(!p)return;
    if(gesture.current.kind==='move'){const {shape,start}=gesture.current;setMoving(moveVisualShape(shape,p.x-start.x,p.y-start.y));return;}
    const shape=gesture.current;
    const history=shape.points.length>=249?shape.points.filter((_,i)=>i%2===0):shape.points;
    const next={...shape,points:tool==='highlight'?[...history,p]:[shape.points[0],p]};gesture.current=next;setDrawing(next);
  };
  const pointerUp=event=>{
    const shape=gesture.current;if(!shape)return;gesture.current=null;
    if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);
    if(shape.kind==='move'){if(moving)setDraft(previous=>({...previous,shapes:previous.shapes.map(s=>s.id===moving.id?moving:s)}));setMoving(null);return;}
    const [a,b]=shape.points;
    if(shape.points.length>1&&(Math.abs(a.x-b.x)+Math.abs(a.y-b.y)>.002||shape.type==='highlight'))add(shape);else setDrawing(null);
  };
  const remove=id=>{if(busy)return;setDraft(previous=>({...previous,shapes:previous.shapes.filter(s=>s.id!==id),calibration:previous.calibration?.shape_id===id?null:previous.calibration}));setSelected('');};
  const save=async()=>{
    setBusy(true);setError('');
    try{
      if(drawing)throw Error('Finish the current marking, or change tools to cancel it.');
      if(draft.calibration&&!(Number(draft.calibration.length)>0))throw Error('Enter the known scale length, or remove the scale marking.');
      const result=await finalizeVisualAnnotation(draft,referenceAnnotation,nextReference);result.ai_review=currentReview||(initial?.ai_review&&JSON.stringify(draft.shapes)===JSON.stringify(initial.shapes)&&JSON.stringify(draft.calibration)===JSON.stringify(initial.calibration)&&draft.frame.data_url===initial.frame.data_url?{...initial.ai_review,needs_recheck:true}:null);const alternates=[];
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
  const review=async()=>{
    const requestedSignature=signature;setBusy(true);setError('');
    try{
      const measured=await finalizeVisualAnnotation(draft,referenceAnnotation,nextReference);
      const result=await onReview(measured,referenceAnnotation,nextReference,observation);
      if(signatureRef.current!==requestedSignature)throw Error('The marks changed while Sarah was reviewing. Run the review again to use the updated markings.');
      setAiReview({...result,review_version:2,signature:requestedSignature,created_at:new Date().toISOString()});
    }catch(e){setError(e.message||'Sarah could not review these markings.');}finally{setBusy(false);}
  };
  const switchCamera=async key=>{
    if(key===draft.camera.key||busy)return;setBusy(true);setError('');
    try{
      if(drawing||moving)throw Error('Finish the current mark before switching views.');
      viewDrafts.current[draft.camera.key]={...draft,ai_review:currentReview||(aiReview?{...aiReview,needs_recheck:true}:null)};
      const next=viewDrafts.current[key]||await onCameraChange(key,draft.frame.session_time_s);
      const clean={...next,review_context:observation};delete clean.alternate_views;
      setDraft(clean);setAiReview(clean.ai_review||null);setSelected(clean.shapes?.[0]?.id||'');setMeasured(null);setTool(clean.shapes?.length?'select':'ellipse');setDrawing(null);setMoving(null);angle.current=[];gesture.current=null;setReferenceId(clean.reference?.event_id||'auto');setScaleValue(clean.calibration?.length||'');setScaleUnit(clean.calibration?.unit||'cm');
      const r=visualRegion(clean.shapes?.[0]||{});setRegion(r);setTarget(VISUAL_ASPECTS[r][0]);setLabel(clean.shapes?.[0]?.label||VISUAL_ASPECTS[r][0]);
    }catch(e){setError(e.message||'Could not change camera.');}finally{setBusy(false);}
  };
  const selectedShape=draft.shapes.find(s=>s.id===selected);
  const aspects=[...VISUAL_ASPECTS[region],...LEGACY_TARGETS.filter(t=>visualRegion({label:t})===region&&!VISUAL_ASPECTS[region].includes(t))];
  const recapture=async()=>{setBusy(true);setError('');try{const fresh=await onRecapture(draft);setDraft(previous=>({...previous,frame:fresh}));setAiReview(null);}catch(e){setError(e.message||'Could not refresh the frame.');}finally{setBusy(false);}};

  return <dialog ref={dialog} data-anatomy-dialog className="visual-markup-editor" aria-label="Visual event annotation" onCancel={event=>{event.preventDefault();if(!busy)onClose();}} onKeyDown={event=>{event.stopPropagation();if(event.key==='Escape'){event.preventDefault();if(!dialog.current?.querySelector('[role=listbox]')&&!busy)onClose();return;}if(['Delete','Backspace'].includes(event.key)&&!event.target.closest('input,textarea,select,[contenteditable=true],[role=listbox]')){event.preventDefault();if(selected&&!busy)remove(selected);}}}>
    <header><div><strong>Mark this event frame</strong><p>{draft.camera.label} · {visualClock(draft.frame.session_time_s)} · source {draft.frame.source_width} × {draft.frame.source_height}</p></div><button type="button" disabled={busy} onClick={onClose}>Cancel</button></header>
    <div className="visual-camera-picker" aria-label="Camera view for marking"><b>Marking view · {visualClock(draft.frame.session_time_s)}</b>{[...cameras,...Object.values(viewDrafts.current).filter(v=>!cameras.some(c=>c.key===v.camera.key)).map(v=>({...v.camera,available:true}))].map(c=><button key={c.key} type="button" disabled={busy||(!c.available&&!viewDrafts.current[c.key]&&c.key!==draft.camera.key)} aria-pressed={draft.camera.key===c.key} onClick={()=>void switchCamera(c.key)}>{c.label}{!c.available&&!viewDrafts.current[c.key]?' · not loaded':''}</button>)}</div>
    <div className="visual-markup-toolbar" role="toolbar" aria-label="Drawing tools">{TOOLS.map(([id,name])=><button type="button" key={id} aria-pressed={tool===id} onClick={()=>changeTool(id)}>{name}</button>)}</div>
    <div className="visual-markup-body">
      <div className="visual-markup-stage"><canvas tabIndex={0} data-tool={tool} ref={canvas} width={draft.frame.width} height={draft.frame.height} aria-label="Event frame drawing canvas" onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={()=>{gesture.current=null;setDrawing(null);setMoving(null);}}/></div>
      <aside>
        <section className="visual-tool-guide" aria-label="How to use the selected tool"><b>{visualToolGuide(tool,angle.current.length)[0]}</b><p>{visualToolGuide(tool,angle.current.length)[1]}</p><small>{visualToolGuide(tool,angle.current.length)[2]}</small>{drawing&&<span role="status">{['distance','scale','angle'].includes(tool)?`${angle.current.length} point(s) placed`:'Release to finish this mark'}</span>}</section>
        <section className="visual-control-card"><h3>Region &amp; aspect</h3><div className="visual-region-choices" aria-label="Body regions">{VISUAL_REGIONS.map(region=><button key={region} type="button" aria-pressed={visualRegion({label:target})===region} onClick={()=>{const aspect=({'Scrotum':'Scrotal appearance','Penis / glans':'Glans appearance','Feet':'Foot position','Toes':'Toe position','Skin':'Skin tone','Other':'Other'})[region];setRegion(region);setTarget(aspect);setLabel(aspect==='Other'?'Region':aspect);}}>{region}</button>)}</div>

        <VisualChoiceMenu label="Aspect" disabled={busy} value={target} options={aspects.map(t=>({value:t,label:t}))} onChange={value=>{setTarget(value);setLabel(value==='Other'?'Region':value);}}/>
        <label>Label for the next mark<input disabled={busy} aria-label="Label for the next mark" value={label} maxLength={100} onChange={event=>setLabel(event.target.value)}/></label>
        {draft.shapes.some(shape=>shape.type===tool&&shape.label.toLowerCase()===label.trim().toLowerCase())&&<p role="status">That label already has a mark. Select it below to edit, or use a distinct label such as Left sole / Right sole so comparisons can match it.</p>}
        <label>Outline color (not the skin sample)<input disabled={busy} aria-label="Mark color" type="color" value={color} onChange={event=>setColor(event.target.value)}/></label>
        </section><section className="visual-control-card"><h3>Compare frames</h3><label>Compare with a saved marked event<select disabled={busy} aria-label="Comparison event" value={referenceId} onChange={event=>setReferenceId(event.target.value)}><option value="auto">Nearest earlier marked event (automatic)</option><option value="">No comparison</option>{references.map(event=><option key={event.event_id} value={event.event_id}>{visualClock(event.visual_annotation.frame.session_time_s)} · {event.note?.slice(0,70)}</option>)}</select></label>
        <p>Use the same aspect, label and landmarks on each frame. Previous and later marked events from this camera appear below.</p>
        <div className="visual-neighbor-frames">{[["Earlier",referenceAnnotation],["Later",nextReference]].filter(([,annotation])=>annotation).map(([direction,annotation])=><figure key={direction}><figcaption>{direction} · {visualClock(annotation.frame.session_time_s)}</figcaption><RegionPreview annotation={annotation} selectedShape={selectedShape} alt={`${direction} marked frame at ${visualClock(annotation.frame.session_time_s)}`}/></figure>)}</div>
        {initial?.reference?.event_id===referenceId&&referenceAnnotation&&initial.reference.updated_at!==referenceAnnotation.updated_at&&<p>Reference marks have changed. Applying these marks recalculates the comparison against the updated reference.</p>}
        {initial?.reference?.event_id===referenceId&&!referenceAnnotation&&<p>The original comparison event is unavailable. Applying these marks removes that comparison; the saved event is unchanged until then.</p>}
        {(tool==='scale'||draft.calibration)&&<fieldset><legend>Optional known scale</legend><p>Use a ruler or object of known size in the same plane. Otherwise skip this tool.</p><label>Known length<input disabled={busy} aria-label="Known scale length" type="number" min="0.001" step="any" value={scaleValue} onChange={event=>{setScaleValue(event.target.value);setDraft(previous=>({...previous,calibration:previous.calibration?{...previous.calibration,length:event.target.value}:null}));}}/></label><label>Units<select disabled={busy} aria-label="Scale units" value={scaleUnit} onChange={event=>{setScaleUnit(event.target.value);setDraft(previous=>({...previous,calibration:previous.calibration?{...previous.calibration,unit:event.target.value}:null}));}}><option>cm</option><option>mm</option><option>in</option></select></label><p role="status">{draft.calibration&&Number(scaleValue)>0?`Scale ready: ${scaleValue} ${scaleUnit}`:'Click two endpoints, then enter the length between them.'}</p>{draft.calibration&&<button type="button" onClick={()=>remove(draft.calibration.shape_id)}>Remove scale</button>}</fieldset>}
        </section><section className="visual-control-card"><h3>Marks &amp; measurements</h3><p>Select / move: click a mark, drag it, or press Delete / Backspace. Choose a drawing tool to add a new mark.</p>
        <div className="visual-markup-list" aria-label="Visual marks">{draft.shapes.map((shape,i)=><div key={shape.id}><button type="button" aria-pressed={selected===shape.id} onClick={()=>{setSelected(shape.id);changeTool('select');}}>{i+1}. {shape.label} · {shape.type}</button><button type="button" aria-label={`Delete mark ${i+1}`} onClick={()=>remove(shape.id)}>×</button></div>)}</div>
        {selectedShape&&<label>Edit selected label<input disabled={busy} aria-label="Selected mark label" value={selectedShape.label} maxLength={100} onChange={event=>{const label=event.target.value;setDraft(previous=>({...previous,shapes:previous.shapes.map(s=>s.id===selected?{...s,label}:s)}));}}/></label>}
        {selectedShape&&<section className="visual-selected-measurement" aria-label="Selected mark result"><b>{selectedShape.label}</b>{(()=>{const shape=measured?.shapes?.find(item=>item.id===selectedShape.id)||selectedShape,color=shape.metrics?.color;return <>{color&&<ColorSamplePair shape={shape} comparison={measured?.comparisons?.find(item=>item.shape_id===shape.id)} time={draft.frame.session_time_s} referenceTime={measured?.reference?.session_time_s}/>}<p>{readableVisualMetric(shape,measured?.comparisons?.find(item=>item.shape_id===shape.id))}</p>{measured?.neighbor_comparisons?.filter(item=>item.direction==='next').map(neighbor=>{const match=neighbor.comparisons.find(item=>item.shape_id===shape.id);return match?<p key={neighbor.event_id}>Compared with later at {visualClock(neighbor.time_s)}: {readableVisualMetric(shape,match)}</p>:null;})}<details><summary>Measurement details</summary>{visualMetricLines({shapes:[shape],comparisons:measured?.comparisons})[0]}</details></>;})()}</section>}
        <details className="visual-markup-measurements"><summary>All marks and comparisons ({draft.shapes.length})</summary><VisualEventSummary annotation={{...measured,ai_review:null}}/></details>
        </section><section className="visual-control-card visual-review-section"><h3>Sarah’s visual review</h3>{observation&&<p className="visual-user-context"><b>Your observation</b><br/>{observation}</p>}{onRecapture&&<button type="button" disabled={busy} onClick={recapture}>Refresh frame at {visualClock(draft.frame.session_time_s)}</button>}{onReview&&<button type="button" disabled={busy||!ready||!draft.shapes.length||Boolean(drawing)} onClick={review}>Ask Sarah about these marks</button>}
        {currentReview&&<section aria-label="Sarah marked-frame review"><strong>Sarah’s marked-frame read</strong><VisualFindings review={currentReview}/></section>}
        {!currentReview&&aiReview&&<details className="visual-old-review"><summary>Earlier saved review · rerun to recheck</summary><VisualFindings review={aiReview}/></details>}<p>Ask Sarah sends the shown frames, region close-ups, measurements, and your observation to your configured analysis provider.</p></section>
        {referenceAnnotation&&measured&&!measured.comparisons?.length&&<p>No matching measurable labels yet.</p>}
      </aside>
    </div>
    <footer><p>Distances are image-plane estimates. Width is not girth. Color comparisons depend on lighting and camera exposure.</p>{error&&<p role="alert">{error}</p>}<div><button type="button" disabled={!draft.shapes.length||busy} onClick={()=>remove(draft.shapes.at(-1).id)}>Undo last mark</button><button type="button" disabled={!ready||busy||Boolean(drawing)} onClick={save}>{busy?'Saving…':'Use these marks'}</button></div></footer>
  </dialog>;
}
