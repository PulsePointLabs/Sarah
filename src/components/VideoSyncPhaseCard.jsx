import {createPortal} from "react-dom";
import MonitorTrendChart from './MonitorTrendChart.jsx';
import './reviewMonitorCards.css';
import MonitorStatChips from './MonitorStatChips.jsx';
import {useOverlayCardSetting,VideoOverlayPreferenceScope} from './VideoOverlayPreferences.jsx';
import { useContext,useLayoutEffect,useMemo, useRef, useState, useEffect } from "react";
import { buildPhaseEvidence, phaseEvidenceAt, PHASE_COLORS as COLORS, savedPhaseMarkers } from "../lib/videoSyncPhaseEvidence.js";

import { buildLoadEvidence } from "../lib/videoSyncLoadEvidence.js";

const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
const signed = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)}`;

export default function VideoSyncPhaseCard({ timelineRows, session, playheadS, xDomain, onSeek, evidenceModel, physiologicalLoad = false }) {
  const scope=useContext(VideoOverlayPreferenceScope),floating=!!scope&&!scope.startsWith('dashboard-');
  const plotRef = useRef(null),evidenceDialog=useRef(null);
  const [phaseSize,setPhaseSize]=useState({width:320,height:200});
  useLayoutEffect(()=>{const node=plotRef.current,observer=new node.ownerDocument.defaultView.ResizeObserver(()=>{const r=node.getBoundingClientRect();if(r.width&&r.height)setPhaseSize(old=>old.width===r.width&&old.height===r.height?old:{width:r.width,height:r.height});});observer.observe(node);return()=>observer.disconnect();},[]);
  const [evidenceOpen,setEvidenceOpen]=useState(false);
  useEffect(()=>{if(evidenceOpen)evidenceDialog.current?.showModal();},[evidenceOpen]);
  const [colorCue, setColorCue] = useOverlayCardSetting('phase.colorCue',true);
  const model = useMemo(() => evidenceModel || (physiologicalLoad ? buildLoadEvidence(timelineRows) : buildPhaseEvidence(timelineRows)), [timelineRows, evidenceModel, physiologicalLoad]);
  const markers = useMemo(() => physiologicalLoad ? [] : savedPhaseMarkers(session), [session, physiologicalLoad]);
  const current = phaseEvidenceAt(model.points, playheadS);
  const start = xDomain?.[0] ?? Math.max(0, playheadS - 60);
  const end = Math.max(start + 1, xDomain?.[1] ?? playheadS + 60);
  const elapsedMoments = model.moments.filter((m) => m.detectedAt <= playheadS);
  const previous = elapsedMoments.at(-1);
  const latestMarker = markers.filter((m) => m.t <= playheadS).at(-1);
  const color = ({unavailable:'#64748b',warming:'#38c8ff',baseline:'#8ca3b8',build:'#4ade80',plateau:'#ffd43b',approach:'#ff9f43',recovery:'#55e4ce'})[current.phase]||COLORS[current.phase];
  useEffect(()=>{plotRef.current?.closest('.monitor-native-frame')?.style.setProperty('--monitor-live-color',color);},[color]);
  const phaseLabel=({unavailable:'No data',warming:'Warming',baseline:physiologicalLoad?'Resting':'Baseline',build:physiologicalLoad?'HR up':'Building',plateau:physiologicalLoad?'Sustained':'Plateau',approach:'Approach',recovery:'Recovery'})[current.phase];
  const phaseFont=Math.max(14,Math.min(phaseSize.width/(Math.max(6,phaseLabel.length)*.62),Math.max(20,phaseSize.height-60)*.62,64));
  const stripRows=model.points.filter(p=>p.t<=playheadS&&p.t>=playheadS-120),stripField=physiologicalLoad?'load':'approach';
  return (
    <section ref={plotRef} aria-label={physiologicalLoad ? "Physiological load at playhead" : "Phase evidence at playhead"} className="review-monitor-phase video-phase-card" data-native-phase-strip={floating}
      style={{'--phase-color':color,'--phase-cue-fill':colorCue?`${color}12`:'transparent'}}>
      {floating ? <>
        <button className="monitor-native-detail-button" aria-label="Phase details" onClick={()=>setEvidenceOpen(true)}>•••</button>
        <div className="phase-overlay-summary">
          <strong style={{color}}>{phaseLabel}</strong>
          <small>{current.delta == null ? current.reason || 'Gathering baseline' : `HR ${signed(current.delta)} bpm vs rest${Number.isFinite(current.slope) ? (current.slope>1?' · rising':current.slope< -1?' · falling':' · steady') : ''}`}</small>
        </div>
        <div className="phase-overlay-scores" aria-label="Evidence scores out of 100">
          <small>Signal strength · 0–100</small>
          {[[physiologicalLoad?'Load':'Approach',current[stripField],'#fb7185'],[physiologicalLoad?'Sustained':'Plateau',current.plateau,'#ffd43b'],['Recovery',current.recovery,'#55e4ce']].map(([label,score,tint])=>
            <div key={label}><span>{label}</span><meter aria-label={label} min="0" max="100" value={score??0} style={{visibility:score==null?'hidden':'visible','--score-color':tint}}/><b>{score==null?'—':Math.round(score)}</b></div>)}
        </div>
      </> : <>
      <button className="monitor-native-detail-button" aria-label="Phase details" onClick={()=>setEvidenceOpen(true)}>•••</button>
      <div className="monitor-native-phase-name" style={{color,fontSize:phaseFont}}>{phaseLabel}</div>
      <div className="monitor-native-phase-note">{current.delta==null?'Learning your baseline…':`HR ${signed(current.delta)} vs rest · ${current.slope>1?'rising':current.slope<-1?'falling':'steady'}`}</div>
      <div className="monitor-native-phase-ribbon">{stripRows.filter(p=>p.phase).map((point,i)=><span key={i} style={{background:COLORS[point.phase]}}/>)}</div>
      <MonitorStatChips items={[[physiologicalLoad?'Load':'Approach',physiologicalLoad?current.load:current.approach,'#fb7185'],[physiologicalLoad?'Sustained':'Plateau',current.plateau,'#ffd43b'],['Recovery',current.recovery,'#55e4ce']].map(([label,value,color])=>({label,value:value==null?'—':Math.round(value),color}))}/>

      </>}
      <div className="video-phase-details">
        {evidenceOpen&&createPortal(<dialog ref={evidenceDialog} className="video-phase-evidence-dialog" aria-label="Phase evidence details" onCancel={()=>setEvidenceOpen(false)} onKeyDown={event=>event.stopPropagation()}>
        <header><b>Evidence & key moments</b><button type="button" onClick={()=>setEvidenceOpen(false)}>Close evidence</button></header>
        <button type="button" aria-pressed={colorCue} onClick={()=>setColorCue(!colorCue)}>Phase color: {colorCue?'on':'off'}</button>
        <p className="text-[9px] text-muted-foreground">{physiologicalLoad ? "Relative cardiac-load estimate from HR elevation, HR trend and usable HRV change. Not a measure of pain or whole-body exertion. Scores follow saved samples." : "Review heuristic, not a calibrated climax probability. Scores follow saved samples."}</p>
        <div style={{height:220}}><MonitorTrendChart rows={model.points} lines={[{key:stripField,label:physiologicalLoad?'Load':'Approach',color:'#fb7185'},{key:'plateau',label:'Plateau',color:'#ffd43b'},{key:'recovery',label:'Recovery',color:'#38bdf8'}]} xDomain={[start,end]} fixedBounds={[-3,103]} playheadS={playheadS} onSeek={onSeek} gapSeconds={5} markers={markers}/></div>
        <p>HR versus resting reference: {current.delta!=null?`${signed(current.delta)} bpm`:'unavailable'}.</p>
        {current.reason && <p className="mt-1">{current.reason}</p>}
        {previous && <button type="button" onClick={() => onSeek?.(previous.t)} className="review-detail-action">
          Latest cue: {previous.label} · {clock(previous.t)}</button>}
        {current.slope != null && <p className="mt-1">HR trend {signed(current.slope)} bpm/30s · elevated for {Math.round(current.dwell)}s · drop from recent peak {current.drop.toFixed(1)} bpm.</p>}
        <p>{current.hrvUsable ? `RMSSD ${current.rmssd.toFixed(1)} ms${current.reference ? `; prior reference ${current.reference.toFixed(1)} ms` : "; gathering prior reference"}.` : physiologicalLoad ? "HR-only estimate: HRV contribution is unavailable (up to 25 points); missing HRV is not evidence of low load." : "No usable moderate/high-quality HRV reference; approach is capped at 60."}</p>
        {!physiologicalLoad && current.contributions && <p>Approach contributions: HR elevation {Math.round(current.contributions.elevation)}/45; rising HR {Math.round(current.contributions.rise)}/20;
          elevated duration {Math.round(current.contributions.dwell)}/10; HRV compression {Math.round(current.contributions.hrv)}/25. Peak decline reduces approach.</p>}
        {physiologicalLoad && current.loadContributions && <p>Load contributions: HR elevation {Math.round(current.loadContributions.elevation)}/65; rising HR {Math.round(current.loadContributions.rise)}/10; HRV compression {Math.round(current.loadContributions.hrv)}/25. Sustained load reflects persistent elevation; recovery reflects a fall from a recent elevated HR peak.</p>}
        <p>{current.pelvicEvidence || ""}</p>
        <p className="mt-1">States require 3s persistence; initial warm-up 10s. Gaps over 5s reset evidence. HR and HRV share a cardiac source; CIVET pressure can add bounded supporting evidence when recorded; movement, breathing and visual findings are not scored here.</p>
        {latestMarker && <p className="mt-1 text-violet-300">{latestMarker.label} at {clock(latestMarker.t)} — recorded separately, never used to boost the score.</p>}
        <p className="mt-1">All key moments observed through this playhead ({elapsedMoments.length}):</p>
        <div className="mt-1 flex flex-wrap gap-1">{elapsedMoments.map((m, i) => <button key={i} type="button" onClick={() => onSeek?.(m.t)}
          className="rounded border border-border px-1.5 py-1">{clock(m.t)} · {m.label}</button>)}</div>
        </dialog>,plotRef.current.ownerDocument.fullscreenElement||plotRef.current.ownerDocument.body)}
      </div>
    </section>
  );
}
