import {useEffect,useMemo,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {videoEventContext} from '../lib/videoEventContext.js';
import {VisualEventSummary} from './VisualEventMarkup.jsx';
const clock=t=>`${Math.floor(t/60)}:${String(Math.floor(t%60)).padStart(2,'0')}`;
export default function VideoEventContextCard({label,entry,rows,onSeek,onVisualOpen}) {
  const root=useRef(null),dialog=useRef(null),[open,setOpen]=useState(false);
  const event=entry?.ev,metrics=useMemo(()=>event?videoEventContext(rows,event.time_s):[],[rows,event]);
  const note=event?.note||'No event',long=note.length>100,marks=(event?.visual_annotation?.shapes?.length||0)+(event?.visual_annotation?.alternate_views||[]).reduce((n,a)=>n+a.shapes.length,0);
  useEffect(()=>{if(open)dialog.current?.showModal();},[open]);
  return <article ref={root} className="video-event-context" aria-label={label}>
    <button type="button" disabled={!event} onClick={()=>onSeek(entry)} className="video-event-context-main">
      <header><b>{label}</b><time>{event?clock(event.time_s):'—'}</time></header>
      <p>{long?`${note.slice(0,97)}…`:note}</p>
    </button>
    <footer>{marks>0&&onVisualOpen&&<button type="button" className="video-event-mark-link" onClick={()=>onVisualOpen(event,entry.i)}>{marks} visual mark{marks===1?'':'s'}</button>}{metrics.filter(([key])=>key==='HR'||key==='RMSSD').map(([key,value])=><span key={key}><span>{key}</span> <b>{value}</b></span>)}{event&&!metrics.length&&<span>No aligned HR sample</span>}
      {event&&<button type="button" onClick={()=>setOpen(true)}>Read full note</button>}
    </footer>
    {open&&createPortal(<dialog ref={dialog} className="video-note-dialog" aria-label={`${label} full note`} onCancel={()=>setOpen(false)}>
      <header><b>{label} · {clock(event.time_s)}</b><button onClick={()=>setOpen(false)}>Close note</button></header><p>{note}</p>{event.visual_annotation&&<VisualEventSummary annotation={event.visual_annotation} onOpen={onVisualOpen?key=>{setOpen(false);onVisualOpen(event,entry.i,key);}:undefined}/>}
      <footer>{metrics.map(([key,value])=><span key={key}>{key} {value}</span>)}</footer>
    </dialog>,root.current.ownerDocument.fullscreenElement||root.current.ownerDocument.body)}
  </article>;
}
