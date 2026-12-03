import {useLayoutEffect,useRef,useState} from 'react';
import MonitorApproachGauge from './MonitorApproachGauge.jsx';
import MonitorNativeReading from './MonitorNativeReading.jsx';
import MonitorStatChips from './MonitorStatChips.jsx';
import {monitorCardIdentity,monitorPanelStyle} from '../lib/monitorNativeSurface.js';
import {monitorCardScale,monitorTrendStrength,monitorTrendColor} from '../lib/monitorNativeLayout.js';
import {monitorMetricColor} from '../lib/monitorMetricColors.js';
import './monitorNativeSurface.css';
import './monitorMetricCard.css';

// Display-only adapter. LiveCapture still owns acquisition, quality and time.
export default function LiveMonitorMetric({label,value,helper,active,trendRows=[],reading}){
  const root=useRef(null),[size,setSize]=useState({width:260,height:230});
  useLayoutEffect(()=>{const node=root.current,observer=new ResizeObserver(()=>{const r=node.getBoundingClientRect();if(r.width&&r.height)setSize({width:r.width,height:r.height});});observer.observe(node);return()=>observer.disconnect();},[]);
  const nativeLabel=label==='Current HR'?'Heart Rate':label,identity=monitorCardIdentity('metric:'+nativeLabel),rows=trendRows,at=rows.at(-1)?.t??0;
  const key=({'Current HR':'hr',RMSSD:'rmssd',SDNN:'sdnn'})[label],strength=monitorTrendStrength(rows,'v',at),color=active?(key?monitorTrendColor(strength):`rgb(${identity.rgb})`):'#8ca3b8';
  const values=rows.map(r=>r.v).filter(Number.isFinite),format=n=>Number.isFinite(n)?n.toFixed(['RMSSD','SDNN'].includes(label)?1:0):'—';
  const items=values.length?[['avg',values.reduce((a,b)=>a+b,0)/values.length],['min',Math.min(...values)],['max',Math.max(...values)]]:[];
  if(label==='Blood Pressure'&&reading){const sys=reading.systolic_mm_hg??reading.systolic,dia=reading.diastolic_mm_hg??reading.diastolic;items.push(['pulse',reading.pulse_bpm??reading.pulse],['MAP',Number.isFinite(sys)&&Number.isFinite(dia)?(sys+2*dia)/3:null]);}
  return <section ref={root} className="monitor-native-frame live-monitor-metric" data-monitor-native="Cards.LiveMetricAdapter" data-signal-active={Boolean(active)} title={helper} style={{...monitorPanelStyle(identity.rgb),'--monitor-live-color':color,'--native-card-scale':monitorCardScale(size.width,size.height,...identity.design)}}>
    <header className="live-monitor-native-heading"><b style={{color}}>{identity.label}</b>{identity.unit&&<span className="monitor-native-unit" style={{color}}>{identity.unit}</span>}<details><summary aria-label={label+' signal details'}>•••</summary><div>{helper||'No additional signal details'}</div></details></header>
    {label==='Near-Climax Watch'?<MonitorApproachGauge value={value}/>:<MonitorNativeReading value={value} chars={Math.max(label==='Blood Pressure'?7:label==='Current HR'?3:5,String(value).length)} color={color} rows={rows} field="v" at={at} strength={strength} band={key?v=>monitorMetricColor(key,v):undefined} leading={label==='Current HR'?<span className="monitor-reading-heart">♥</span>:undefined}/>}
    {!!items.length&&size.height>=100&&<MonitorStatChips items={items.map(([label,v])=>({label,value:format(v),tint:key?monitorMetricColor(key,v):'#ff6b8b'}))}/>}
  </section>;
}
