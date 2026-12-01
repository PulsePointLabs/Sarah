import {useEffect,useRef,useState} from 'react';
import MonitorTrendChart from './MonitorTrendChart.jsx';
import {useOverlayCardSetting} from './VideoOverlayPreferences.jsx';
import {monitorMetricColor} from '../lib/monitorMetricColors.js';
import PhaseBandLegend from './PhaseBandLegend.jsx';
import './reviewMonitorCards.css';

export default function ReviewHrTrendCard({rows=[],hr,playheadS,xDomain,onSeek,phaseBands=[],showPhaseBands,onTogglePhaseBands,physiologicalLoad,subjectiveEpisodes=[],onEpisodeEdit,onEpisodeEditStart,onEpisodePreview}){
  const root=useRef(null),[details,setDetails]=useState(false);
  const [window,setWindow]=useOverlayCardSetting('cardiac.window','context');
  useEffect(()=>{if(!details)return;const doc=root.current.ownerDocument;const close=event=>{if(!root.current.contains(event.target))setDetails(false);};doc.addEventListener('pointerdown',close,true);return()=>doc.removeEventListener('pointerdown',close,true);},[details]);
  let domain=xDomain;
  if(window==='all'&&rows.length)domain=[rows[0].t,Math.max(rows[0].t+1,rows.at(-1).t)];
  else if(window!=='context'){
    const seconds=Number(window),first=rows[0]?.t??0,last=rows.at(-1)?.t??seconds;
    const start=Math.max(first,Math.min(playheadS-seconds/2,last-seconds));
    domain=[start,Math.max(start+1,Math.min(last,start+seconds))];
  }
  const lines=[{key:'hr',label:'HR',color:'#34e37e',band:value=>monitorMetricColor('hr',value)},
    {key:'smoothed',label:'Smoothed HR',color:'#ec4899',width:1.5},
    {key:'baseline',label:'HR baseline',color:'#8ca3b8',width:1.25,dash:'4 3'}].filter(line=>rows.some(row=>Number.isFinite(row[line.key])));
  return <section ref={root} className="review-hr-trend review-monitor-card" aria-label="HR trend">
    <header className="review-monitor-heading"><div className="review-hr-now" style={{color:monitorMetricColor('hr',hr)}}><strong>{hr==null?'—':Math.round(hr)}</strong><small>bpm</small></div>
      <div className="review-trend-windows" aria-label="HR trend window">{[['context','Auto'],['60','1m'],['120','2m'],['all','All']].map(([key,label])=><button key={key} type="button" aria-pressed={window===key} onClick={()=>setWindow(key)}>{label}</button>)}</div>
      <button type="button" aria-label="HR trend details" aria-expanded={details} onClick={()=>setDetails(!details)}>•••</button>
    </header>
    <MonitorTrendChart rows={rows} lines={lines} xDomain={domain} playheadS={playheadS} onSeek={onSeek} phaseBands={showPhaseBands?phaseBands:[]} subjectiveEpisodes={subjectiveEpisodes} onEpisodeEdit={onEpisodeEdit} onEpisodeEditStart={onEpisodeEditStart} onEpisodePreview={onEpisodePreview}/>
    {details&&<div className="review-trend-details" role="group" aria-label="HR trend options" onKeyDown={event=>{event.stopPropagation();if(event.key==='Escape')setDetails(false);}}>
      <header><b>HR trend</b><button onClick={()=>setDetails(false)}>Close</button></header>
      <div className="review-series-key">{lines.map(line=><span key={line.key} style={{color:line.color}}>{line.label}</span>)}</div>
      {onTogglePhaseBands&&<button type="button" aria-pressed={showPhaseBands} onClick={onTogglePhaseBands}>Phase bands: {showPhaseBands?'on':'off'}</button>}
      {showPhaseBands&&<PhaseBandLegend physiologicalLoad={physiologicalLoad}/>}
      {subjectiveEpisodes.length>0&&<p>Saved near-climax and climax intervals remain on the graph. Drag their boundary handles to adjust timing.</p>}
    </div>}
  </section>;
}
