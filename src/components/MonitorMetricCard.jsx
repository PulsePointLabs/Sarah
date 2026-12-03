import {createContext,useContext,useLayoutEffect,useMemo,useRef,useState,useEffect} from 'react';
import './monitorMetricCard.css';
import {VideoOverlayPreferenceScope} from './VideoOverlayPreferences.jsx';
import MonitorStatChips from './MonitorStatChips.jsx';
import MonitorNativeStrip from './MonitorNativeStrip.jsx';
import MonitorSignalPlot,{MonitorTrendArrows} from './MonitorSignalPlot.jsx';
import {monitorCardScale,monitorReadingLayout,monitorOverlayReadingLayout,monitorTinyLayout,monitorTrendColor,monitorTrendStrength} from '../lib/monitorNativeLayout.js';
import {monitorMetricColor} from '../lib/monitorMetricColors.js';
export const MonitorMetricData=createContext({rows:[],playheadS:0});
const fields={'Heart Rate':'hr',RMSSD:'rmssd',SDNN:'sdnn',Respiration:'respiration','Chest Motion':'motion'};

// Follows Sarah Monitor MonitorStyle.kt OverlayReading: reserve a trend slot,
// choose beside/below by the number's usable size, and keep stable digit widths.
export default function MonitorMetricCard({label,value,unit,detail,change,icon:Icon}){
  const scope=useContext(VideoOverlayPreferenceScope),floating=!!scope&&!scope.startsWith('dashboard-');
  const {rows,playheadS,currentBp,bloodPressureReadings=[],pulseOxReadings=[]}=useContext(MonitorMetricData),root=useRef(null),[size,setSize]=useState({width:240,height:160});
  useLayoutEffect(()=>{const el=root.current,win=el.ownerDocument.defaultView;const measure=()=>{const r=el.getBoundingClientRect();if(r.width>0&&r.height>0){const frame=el.closest('.video-telemetry-overlay')?.getBoundingClientRect();setSize(old=>old.width===r.width&&old.height===r.height&&old.frameHeight===frame?.height?old:{width:r.width,height:r.height,frameHeight:frame?.height,frameWidth:frame?.width});}};const observer=new win.ResizeObserver(measure);observer.observe(el);measure();return()=>observer.disconnect();},[]);
  const key=fields[label]||(label==='SpO2'?'spo2':null),sourceRows=useMemo(()=>key==='spo2'?pulseOxReadings.map(row=>({t:Number(row.time_offset_s??row.time_s),spo2:Number(row.spo2_percent??row.spo2)})):rows,[key,pulseOxReadings,rows]),history=useMemo(()=>sourceRows.filter(row=>row.t<=playheadS&&Number.isFinite(row[key])&&row[key]>0),[sourceRows,playheadS,key]);
  const known=history.map(row=>row[key]),recent=history.filter(row=>row.t>=playheadS-120);
  const aggregate=known.reduce((a,n)=>({sum:a.sum+n,min:Math.min(a.min,n),max:Math.max(a.max,n)}),{sum:0,min:Infinity,max:-Infinity});
  const stats=known.length?[['avg',aggregate.sum/known.length],['min',aggregate.min],['max',aggregate.max]]:[];
  if(label==='Blood Pressure'&&currentBp){const pulse=currentBp.pulse_bpm??currentBp.pulse,sys=currentBp.systolic_mm_hg??currentBp.systolic,dia=currentBp.diastolic_mm_hg??currentBp.diastolic;stats.push(['pulse',pulse],['MAP',Number.isFinite(sys)&&Number.isFinite(dia)?(sys+2*dia)/3:null]);}
  const tiny=floating&&((size.frameWidth??size.width)<170||(size.frameHeight??size.height+24)<112),scale=monitorCardScale(size.width,size.height+24),strength=key?monitorTrendStrength(history,key,playheadS):0;
  const showStats=!tiny&&stats.length>0&&size.height>=65,chartHeight=Math.max(20,size.height-(showStats?27:0)),chars=Math.max(label==='Blood Pressure'?7:label==='Heart Rate'?3:5,String(value).length);
  const layout=tiny?monitorTinyLayout(size.width,size.height+15,{chars,extras:stats.length}):(floating?monitorOverlayReadingLayout:monitorReadingLayout)(size.width,chartHeight,{chars,leading:label==='Heart Rate',arrows:true,cardWidth:size.width});
  const vertical=tiny||layout.vertical,font=tiny?layout.font:layout.font,color=['hr','rmssd','sdnn'].includes(key)?monitorTrendColor(strength):label==='Blood Pressure'?'#ff6b8b':'#34e37e';
  useEffect(()=>{const frame=root.current?.closest('.video-telemetry-overlay,.monitor-tile');if(frame)frame.style.setProperty('--monitor-live-color',color);},[color]);
  const format=n=>Number.isFinite(n)?n.toFixed(['RMSSD','SDNN'].includes(label)?1:0):'—';
  const trend=key?recent:bloodPressureReadings.filter(row=>Number(row.time_offset_s??row.time_s)<=playheadS).map(row=>({t:Number(row.time_offset_s??row.time_s),pressure:Number(row.systolic_mm_hg??row.systolic)}));
  const trendKey=key||'pressure',valid=trend.filter(row=>Number.isFinite(row[trendKey]));
  return <div ref={root} className="monitor-metric-adaptive" data-monitor-native="MonitorStyle.BigReading" data-native-tiny={tiny} data-reading-layout={vertical?'below':'beside'} title={`${label}: ${value} ${unit||''}. ${detail}. ${stats.map(([name,n])=>`${name} ${format(n)}`).join(', ')}`} style={{'--reading-color':color,'--reading-font':`${font}px`,'--native-scale':scale,'--native-text-em':layout.textEm??chars*.62,'--native-tiny-chart':`${layout.chartHeight??0}px`}}>
    {tiny?<MonitorNativeStrip value={value} chars={chars} color={color} strength={strength} rows={valid} field={trendKey} at={playheadS} band={['hr','rmssd','sdnn'].includes(trendKey)?v=>monitorMetricColor(trendKey,v):undefined} extras={stats.map(([label,n])=>({label,value:format(n)}))}/>:<>
    <div className="monitor-metric-main"><div className="monitor-reading-number">{label==='Heart Rate'&&Icon&&<Icon className="monitor-reading-heart"/>}<strong className="monitor-metric-value">{value}</strong><MonitorTrendArrows strength={strength}/></div><div className="monitor-metric-trend"><MonitorSignalPlot rows={valid} field={trendKey} at={playheadS} axes={floating} color={color} band={['hr','rmssd','sdnn'].includes(trendKey)?v=>monitorMetricColor(trendKey,v):undefined}/></div></div>
    {showStats&&<MonitorStatChips items={stats.map(([name,n])=>({label:name,value:format(n),tint:key?monitorMetricColor(key,n):'#ff6b8b'}))}/>}
    </>}

    {!key&&!currentBp&&<span className="monitor-metric-empty">No reading at this point</span>}
  </div>;
}
