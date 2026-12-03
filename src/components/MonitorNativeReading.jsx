import {useContext,useLayoutEffect,useRef,useState} from 'react';
import {VideoOverlayPreferenceScope} from './VideoOverlayPreferences.jsx';
import {monitorReadingLayout,monitorOverlayReadingLayout} from '../lib/monitorNativeLayout.js';
import MonitorSignalPlot,{MonitorTrendArrows} from './MonitorSignalPlot.jsx';

// MonitorStyle.kt BigReading / OverlayReading; all scalar cards use these rules.
export default function MonitorNativeReading({value,chars=3,color,rows=[],field,at,strength=0,band,leading}){
  const root=useRef(null),[size,setSize]=useState({width:240,height:120}),scope=useContext(VideoOverlayPreferenceScope),floating=scope&&!scope.startsWith('dashboard-');
  useLayoutEffect(()=>{const node=root.current,observer=new node.ownerDocument.defaultView.ResizeObserver(()=>{const r=node.getBoundingClientRect();if(r.width&&r.height)setSize(old=>old.width===r.width&&old.height===r.height?old:{width:r.width,height:r.height});});observer.observe(node);return()=>observer.disconnect();},[]);
  const layout=(floating?monitorOverlayReadingLayout:monitorReadingLayout)(size.width,size.height,{chars,leading:Boolean(leading),arrows:true,cardWidth:size.width});
  return <div ref={root} className="monitor-native-reading" data-reading-layout={layout.vertical?'below':'beside'} data-monitor-native="MonitorStyle.BigReading" style={{'--reading-color':color,'--reading-font':`${layout.font}px`}}>
    <div className="monitor-reading-number">{leading}<strong className="monitor-metric-value">{value}</strong><MonitorTrendArrows strength={strength}/></div>
    <div className="monitor-metric-trend"><MonitorSignalPlot rows={rows} field={field} at={at} axes={!!floating} color={color} band={band}/></div>
  </div>;
}
