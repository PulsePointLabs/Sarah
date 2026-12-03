import {useEffect,useRef,useState} from 'react';
import MonitorCardToolbar from './MonitorCardToolbar.jsx';
import MonitorTrendChart from './MonitorTrendChart.jsx';
import {useOverlayCardSetting} from './VideoOverlayPreferences.jsx';
import {monitorTrendColor,monitorTrendStrength} from '../lib/monitorNativeLayout.js';
import MonitorTrendWindow,{monitorReviewDomain} from './MonitorTrendWindow.jsx';
import PhaseBandLegend from './PhaseBandLegend.jsx';
import './reviewMonitorCards.css';

export default function ReviewHrTrendCard({rows=[],hr,playheadS,onSeek,phaseBands=[],showPhaseBands,onTogglePhaseBands,physiologicalLoad,subjectiveEpisodes=[],onEpisodeEdit,onEpisodeEditStart,onEpisodePreview}){
  const root=useRef(null),[details,setDetails]=useState(false);
  const [window,setWindow]=useOverlayCardSetting('cardiac.window','900');
  useEffect(()=>{if(!details)return;const doc=root.current.ownerDocument;const close=event=>{if(!root.current.contains(event.target))setDetails(false);};doc.addEventListener('pointerdown',close,true);return()=>doc.removeEventListener('pointerdown',close,true);},[details]);
  const domain=monitorReviewDomain(rows,playheadS,window);
  const lines=[{key:'hr',label:'HR',color:'#34e37e'},
    {key:'smoothed',label:'Smoothed HR',color:'#ec4899',width:1.5},
    {key:'baseline',label:'HR baseline',color:'#8ca3b8',width:1.25,dash:'4 3'}].filter(line=>rows.some(row=>Number.isFinite(row[line.key])));
  return <section ref={root} className="review-hr-trend review-monitor-card" aria-label="HR trend">
    <MonitorCardToolbar><div className="review-hr-now" style={{color:monitorTrendColor(monitorTrendStrength(rows,'hr',playheadS))}}><strong>{hr==null?'—':Math.round(hr)}</strong><small>bpm</small></div>
      <MonitorTrendWindow value={window==='context'?'900':window} onChange={setWindow} label="HR trend window"/>
      <button type="button" aria-label="HR trend details" aria-expanded={details} onClick={()=>setDetails(!details)}>•••</button>
    </MonitorCardToolbar>
    <MonitorTrendChart rows={rows} lines={lines} xDomain={domain} playheadS={playheadS} onSeek={onSeek} minSpan={20} phaseBands={showPhaseBands?phaseBands:[]} subjectiveEpisodes={subjectiveEpisodes} onEpisodeEdit={onEpisodeEdit} onEpisodeEditStart={onEpisodeEditStart} onEpisodePreview={onEpisodePreview}/>
    {details&&<div className="review-trend-details" role="group" aria-label="HR trend options" onKeyDown={event=>{event.stopPropagation();if(event.key==='Escape')setDetails(false);}}>
      <header><b>HR trend</b><button onClick={()=>setDetails(false)}>Close</button></header>
      <div className="review-series-key">{lines.map(line=><span key={line.key} style={{color:line.color}}>{line.label}</span>)}</div>
      {onTogglePhaseBands&&<button type="button" aria-pressed={showPhaseBands} onClick={onTogglePhaseBands}>Phase bands: {showPhaseBands?'on':'off'}</button>}
      {showPhaseBands&&<PhaseBandLegend physiologicalLoad={physiologicalLoad}/>}
      {subjectiveEpisodes.length>0&&<p>Saved near-climax and climax intervals remain on the graph. Drag their boundary handles to adjust timing.</p>}
    </div>}
  </section>;
}
