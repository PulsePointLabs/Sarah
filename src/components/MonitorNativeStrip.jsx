import {useLayoutEffect,useRef,useState} from 'react';
import {monitorTinyLayout} from '../lib/monitorNativeLayout.js';
import MonitorSignalPlot,{MonitorTrendArrows} from './MonitorSignalPlot.jsx';

// TinyOverlay.kt Strip, without its title (the shared movable frame owns that).
export default function MonitorNativeStrip({value,chars=3,color,strength=0,rows=[],field,at,extras=[],band}){
  const root=useRef(null),[size,setSize]=useState({width:170,height:92});
  useLayoutEffect(()=>{const node=root.current,observer=new node.ownerDocument.defaultView.ResizeObserver(()=>{const r=node.getBoundingClientRect();if(r.width&&r.height)setSize({width:r.width,height:r.height});});observer.observe(node);return()=>observer.disconnect();},[]);
  const layout=monitorTinyLayout(size.width,size.height,{chars,extras:extras.length,trend:rows.length>=2,arrows:true});
  const shown=extras.slice(0,layout.extraRows*layout.extraColumns),columns=Array.from({length:layout.extraColumns},(_,i)=>shown.slice(i*layout.extraRows,(i+1)*layout.extraRows));
  return <div ref={root} className="monitor-native-strip" data-monitor-native="TinyOverlay.Strip" style={{'--reading-color':color,'--reading-font':`${layout.font}px`,'--strip-scale':layout.scale,'--strip-chart-height':`${layout.chartHeight}px`,'--strip-extra-width':`${layout.extraWidth}px`,'--strip-header-height':`${layout.headerHeight}px`}}>
    <div className="monitor-native-strip-top"><div className="monitor-reading-number"><strong className="monitor-metric-value">{value}</strong><MonitorTrendArrows strength={strength}/></div>
      {!!layout.extraRows&&<div className="monitor-native-strip-extras">{columns.map((column,i)=><div key={i}>{column.map(extra=><span key={extra.label}><label>{extra.label}</label><b style={{color:extra.color||'#e6eef5'}}>{extra.value}</b></span>)}</div>)}</div>}
    </div>
    {!!layout.chartHeight&&<div className="monitor-native-strip-plot"><MonitorSignalPlot rows={rows} field={field} at={at} color={color} band={band} tiny/></div>}
  </div>;
}
