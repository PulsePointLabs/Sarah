import {useLayoutEffect,useMemo,useRef,useState} from 'react';
import MonitorTrendChart from './MonitorTrendChart.jsx';
import MonitorStatChips from './MonitorStatChips.jsx';
import {monitorPanelStyle} from '../lib/monitorNativeSurface.js';
import './monitorNativeSurface.css';
// Native chart drawing shared with review. Different units keep separate axes.
export default function LiveMonitorTrends({title,rows=[],groups=[],markers=[]}){
 const root=useRef(null),[height,setHeight]=useState(250),[details,setDetails]=useState(false);
 useLayoutEffect(()=>{const n=root.current,o=new ResizeObserver(()=>setHeight(n.clientHeight));o.observe(n);return()=>o.disconnect();},[]);
 const timeline=useMemo(()=>{const origin=rows.find(r=>Number.isFinite(r.ts))?.ts??0;return rows.filter(r=>Number.isFinite(r.ts)).map(r=>({...r,t:(r.ts-origin)/1000}));},[rows]);
 const at=timeline.at(-1)?.t??0,start=Math.max(0,at-900),known=groups.filter(g=>g.some(l=>timeline.some(r=>Number.isFinite(r[l.key])))),shown=height<180?known.slice(0,1):known;
 const chips=known.flatMap(group=>group.map(l=>{const r=timeline.findLast(r=>Number.isFinite(r[l.key]));return {label:l.label,value:r?r[l.key].toFixed(l.decimals??0):'—',color:l.color};}));
 const savedMarkers=markers.map(m=>({t:timeline.find(r=>r.time===m.chartTime)?.t,label:m.label})).filter(m=>Number.isFinite(m.t));
 const plots=items=>items.map((lines,i)=><div key={i} className="live-native-trend-group"><label>{lines.map(l=>l.label).join(' · ')}</label><MonitorTrendChart rows={timeline} lines={lines} xDomain={[start,Math.max(start+1,at)]} playheadS={at} markers={savedMarkers}/></div>);
 return <section ref={root} className="monitor-native-frame live-native-trends" style={monitorPanelStyle('52,227,126')} data-monitor-native="Cards.TrendCardFrame.LiveAdapter"><header className="live-monitor-native-heading"><b>{title}</b><button onClick={()=>setDetails(!details)} aria-expanded={details}>Details</button></header>{details?<div className="live-native-trend-details"><button onClick={()=>setDetails(false)}>Close details</button>{plots(known)}</div>:<>{plots(shown)}{!known.length&&<div className="live-native-trend-empty">Waiting for live samples</div>}{height<180&&<MonitorStatChips items={chips}/>}</>}</section>;
}
