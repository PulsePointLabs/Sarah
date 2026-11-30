import {createPortal} from 'react-dom';
import {civetAt} from '../lib/civet.js';
import {visualClock} from '../lib/visualEventAnnotation.js';
import './reviewEpisodeStatus.css';
export default function ReviewEpisodeStatus({episodes,time,rows=[],pressure=[],onFinish,saving,error,onRetry}){
 const open=episodes.filter(e=>e.end_s==null);if(!open.length)return null;
 const row=rows.filter(r=>Number(r.time_offset_s)<=time&&time-Number(r.time_offset_s)<=5).at(-1),civet=civetAt(pressure,time);
 const metrics=[['HR',row?.hr,'bpm'],['RMSSD',row?.hrv_rmssd_ms,'ms'],['SDNN',row?.hrv_sdnn_ms,'ms'],['Pressure',civet?.delta_kpa,'kPa']].filter(([,value])=>value!=null&&Number.isFinite(Number(value)));
 return createPortal(<div className="review-episode-status dark" aria-label="Active episode marking" role="status"><div className="review-episode-open">{open.map(e=><div key={e.id} data-kind={e.kind||'near_climax'}><span className="review-episode-dot"/><b>{e.kind==='climax'?'Climax':'Near climax'}</b><strong>{visualClock(Math.max(0,time-e.start_s))}</strong><span>video time</span><button type="button" onClick={()=>onFinish(e.kind||'near_climax')}>Finish ({e.kind==='climax'?'C':'N'})</button></div>)}</div><div className="review-episode-metrics">{metrics.map(([label,value,unit])=><span key={label}>{label} <b>{Number(value).toFixed(label==='HR'?0:1)}</b> {unit}</span>)}{!metrics.length&&<span>No aligned telemetry at this frame</span>}{error?<button onClick={onRetry}>Save pending · retry</button>:saving&&<span>Saving…</span>}</div></div>,document.fullscreenElement||document.body);
}
