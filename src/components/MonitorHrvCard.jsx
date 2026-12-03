import {useContext,useLayoutEffect,useRef,useState} from 'react';
import {VideoOverlayPreferenceScope} from './VideoOverlayPreferences.jsx';
import {MonitorMetricData} from './MonitorMetricCard.jsx';
import MonitorSignalPlot,{MonitorTrendArrows} from './MonitorSignalPlot.jsx';
import {monitorMetricColor} from '../lib/monitorMetricColors.js';
import {monitorOverlayReadingLayout,monitorTrendColor,monitorTrendStrength} from '../lib/monitorNativeLayout.js';

// Cards.kt HrvCard/HrvValue: three equal columns when wide, otherwise three
// equal rows, each with its own BigReading/curve. Keep RMSSD and SDNN together.
function Value({label,field,identity,rows,at}){
  const scope=useContext(VideoOverlayPreferenceScope);
  const root=useRef(null),[size,setSize]=useState({width:130,height:100});
  useLayoutEffect(()=>{const node=root.current,observer=new node.ownerDocument.defaultView.ResizeObserver(()=>{const r=node.getBoundingClientRect();if(r.width&&r.height)setSize({width:r.width,height:r.height});});observer.observe(node);return()=>observer.disconnect();},[]);
  const known=rows.filter(r=>r.t<=at&&at-r.t<=120&&Number.isFinite(r[field])),current=known.at(-1),strength=monitorTrendStrength(known,field,at),color=current?monitorTrendColor(strength):'#5b6e80';
  const layout=monitorOverlayReadingLayout(size.width,Math.max(20,size.height-18),{chars:field==='pnn50'?3:5,arrows:true,maxSize:100});
  return <div ref={root} className="monitor-native-hrv-value" style={{'--reading-color':color,'--reading-font':`${layout.font}px`}} data-reading-layout={layout.vertical?'below':'beside'}>
    <label style={{color:scope&&!scope.startsWith('dashboard-')?color:identity}}>{label}</label>
    <div className="monitor-native-hrv-reading"><div className="monitor-reading-number"><strong className="monitor-metric-value">{current&&at-current.t<=5?current[field].toFixed(field==='pnn50'?0:1):'—'}</strong><MonitorTrendArrows strength={strength}/></div><div className="monitor-metric-trend"><MonitorSignalPlot rows={known} field={field} at={at} color={identity} band={v=>monitorMetricColor(field,v)} axes={false}/></div></div>
  </div>;
}
export default function MonitorHrvCard(){
  const {rows,playheadS}=useContext(MonitorMetricData),root=useRef(null),[wide,setWide]=useState(true);
  useLayoutEffect(()=>{const node=root.current,observer=new node.ownerDocument.defaultView.ResizeObserver(()=>{const r=node.getBoundingClientRect();setWide(r.width>r.height*1.5);});observer.observe(node);return()=>observer.disconnect();},[]);
  return <section ref={root} className="monitor-native-hrv" data-monitor-native="Cards.HrvCard" data-wide={wide} aria-label="HRV readings">
    {[['RMSSD','rmssd','#ffd43b'],['SDNN','sdnn','#38c8ff'],['pNN50','pnn50','#e38bff']].map(([label,field,identity])=><Value key={field} label={label} field={field} identity={identity} rows={rows} at={playheadS}/>)}
  </section>;
}
