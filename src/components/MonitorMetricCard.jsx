import {createContext,useContext,useLayoutEffect,useMemo,useRef,useState} from 'react';
import './monitorMetricCard.css';
import {monitorMetricColor} from '../lib/monitorMetricColors.js';
export const MonitorMetricData=createContext({rows:[],playheadS:0});
const fields={'Heart Rate':'hr',RMSSD:'rmssd',SDNN:'sdnn',Respiration:'respiration','Chest Motion':'motion'};

// Follows Sarah Monitor MonitorStyle.kt OverlayReading: reserve a trend slot,
// choose beside/below by the number's usable size, and keep stable digit widths.
export default function MonitorMetricCard({label,value,unit,detail,change,icon:Icon}){
  const {rows,playheadS,currentBp,bloodPressureReadings=[],pulseOxReadings=[]}=useContext(MonitorMetricData),root=useRef(null),[size,setSize]=useState({width:240,height:160});
  useLayoutEffect(()=>{const el=root.current,win=el.ownerDocument.defaultView;const measure=()=>{const r=el.getBoundingClientRect();if(r.width>0&&r.height>0)setSize(old=>old.width===r.width&&old.height===r.height?old:{width:r.width,height:r.height});};const observer=new win.ResizeObserver(measure);observer.observe(el);measure();return()=>observer.disconnect();},[]);
  const key=fields[label]||(label==='SpO2'?'spo2':null),sourceRows=useMemo(()=>key==='spo2'?pulseOxReadings.map(row=>({t:Number(row.time_offset_s??row.time_s),spo2:Number(row.spo2_percent??row.spo2)})):rows,[key,pulseOxReadings,rows]),history=useMemo(()=>sourceRows.filter(row=>row.t<=playheadS&&Number.isFinite(row[key])&&row[key]>0),[sourceRows,playheadS,key]);
  const known=history.map(row=>row[key]),recent=history.filter(row=>row.t>=playheadS-120);
  const aggregate=known.reduce((a,n)=>({sum:a.sum+n,min:Math.min(a.min,n),max:Math.max(a.max,n)}),{sum:0,min:Infinity,max:-Infinity});
  const stats=known.length?[['avg',aggregate.sum/known.length],['min',aggregate.min],['max',aggregate.max]]:[];
  if(label==='Blood Pressure'&&currentBp){const pulse=currentBp.pulse_bpm??currentBp.pulse,sys=currentBp.systolic_mm_hg??currentBp.systolic,dia=currentBp.diastolic_mm_hg??currentBp.diastolic;stats.push(['pulse',pulse],['MAP',Number.isFinite(sys)&&Number.isFinite(dia)?(sys+2*dia)/3:null]);}
  const showStats=size.height>=115&&stats.length>0,chartHeight=size.height-(showStats?32:0),chars=label==='Blood Pressure'?7:label==='Heart Rate'?3:5,em=chars*.6+(label==='Heart Rate'?.75:0)+.4+(unit?.length||0)*.18;
  const beside=Math.min(size.width*.56/em,chartHeight*.88),below=Math.min(size.width/em,chartHeight*.6*.9),vertical=size.width-beside*em-8<96||below>beside*1.1;
  const font=Math.max(24,Math.min(160,vertical?below:beside)),color=['hr','rmssd','sdnn'].includes(key)?monitorMetricColor(key,history.at(-1)?.[key]):label==='Blood Pressure'?'#ff6b8b':'#34e37e';
  const format=n=>Number.isFinite(n)?n.toFixed(['RMSSD','SDNN'].includes(label)?1:0):'—';
  const trend=key?recent:bloodPressureReadings.filter(row=>Number(row.time_offset_s??row.time_s)<=playheadS).map(row=>({t:Number(row.time_offset_s??row.time_s),pressure:Number(row.systolic_mm_hg??row.systolic)}));
  const trendKey=key||'pressure',valid=trend.filter(row=>Number.isFinite(row[trendKey]));
  return <div ref={root} className="monitor-metric-adaptive" data-reading-layout={vertical?'below':'beside'} title={`${label}: ${value} ${unit||''}. ${detail}. ${stats.map(([name,n])=>`${name} ${format(n)}`).join(', ')}`} style={{'--reading-color':color,'--reading-font':`${font}px`}}>
    <div className="monitor-metric-main"><div className="monitor-reading-number">{label==='Heart Rate'&&Icon&&<Icon className="monitor-reading-heart"/>}<strong className="monitor-metric-value">{value}</strong><small>{unit}</small>{change?.arrow&&size.width>=240&&size.height>=115&&<span className="monitor-reading-arrow" aria-label="Recent trend">{change.arrow}</span>}</div><div className="monitor-metric-trend"><MiniTrend rows={valid} field={trendKey} playheadS={playheadS} color={color}/></div></div>
    {showStats&&<div className="monitor-metric-stats" title="Summary of recorded samples through the current playhead">{stats.map(([name,n])=><span key={name}>{name} <b>{format(n)}</b></span>)}</div>}
    {!key&&!currentBp&&<span className="monitor-metric-empty">No reading at this point</span>}
    {size.height>=200&&change&&<small className="monitor-metric-change">{change.text||`${change.arrow} ${change.delta>0?'+':''}${change.delta}`} {unit} / {change.label||'10s'}</small>}
  </div>;
}

function MiniTrend({rows,field,playheadS,color}){
  const ref=useRef(null),[size,setSize]=useState({w:150,h:65});
  useLayoutEffect(()=>{const el=ref.current,observer=new el.ownerDocument.defaultView.ResizeObserver(()=>{const r=el.getBoundingClientRect();if(r.width&&r.height)setSize({w:r.width,h:r.height});});observer.observe(el);return()=>observer.disconnect();},[]);
  const values=rows.map(row=>row[field]),minimum=values.length?Math.min(...values):0,maximum=values.length?Math.max(...values):1,low=maximum-minimum<1?minimum-.5:minimum,high=maximum-minimum<1?maximum+.5:maximum,span=Math.max(1,high-low),labels=rows.length>1&&size.h>=55&&size.w>=100,left=labels?36:3,right=size.w-3,top=labels?10:3,bottom=Math.max(top+1,size.h-(labels?18:3));
  const end=playheadS,start=end>0?Math.max(0,end-120):-1,x=t=>left+(t-start)/Math.max(1,end-start)*(right-left),y=n=>bottom-((n-low+span*.1)/(span*1.2))*(bottom-top);
  let previous=null;const path=rows.map(row=>{const prefix=!previous||row.t-previous.t>5?'M':'L';previous=row;return `${prefix}${x(row.t).toFixed(2)},${y(row[field]).toFixed(2)}`;}).join(' ');
  const last=rows.at(-1);
  return <svg ref={ref} role="img" aria-label="Trend ending at the current video time" viewBox={`0 0 ${size.w} ${size.h}`} preserveAspectRatio="none">
    {labels&&<><line x1={left} x2={right} y1={top} y2={top} stroke="#16252b"/><line x1={left} x2={right} y1={bottom} y2={bottom} stroke="#16252b"/><text x={left-4} y={top+5} textAnchor="end">{high.toFixed(high-low<3?1:0)}</text><text x={left-4} y={bottom} textAnchor="end">{low.toFixed(high-low<3?1:0)}</text><text x={left} y={size.h-2}>{playheadS-start>=120?'−2m':`−${Math.round(playheadS-start)}s`}</text><text x={right} y={size.h-2} textAnchor="end">cursor</text></>}
    {path&&<g data-monitor-mini-trend>{rows.slice(1).map((row,i)=>{const prior=rows[i];if(row.t-prior.t>5)return null;return <path key={i} d={`M${x(prior.t)},${y(prior[field])} L${x(row.t)},${y(row[field])}`} fill="none" stroke={['hr','rmssd','sdnn'].includes(field)?monitorMetricColor(field,row[field]):color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>;})}</g>}{last&&<circle cx={x(last.t)} cy={y(last[field])} r="2.5" fill={color}/>}{!last&&<text x={size.w/2} y={size.h/2} textAnchor="middle">No trend yet</text>}
  </svg>;
}
