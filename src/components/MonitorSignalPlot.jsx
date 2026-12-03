import {useId,useLayoutEffect,useRef,useState} from 'react';
import {monitorCurveRuns} from '../lib/monitorChartGeometry.js';
import {monitorTrendColor} from '../lib/monitorNativeLayout.js';

// MonitorStyle.kt TrendArrows: fixed slot, three fading rounded chevrons.
export function MonitorTrendArrows({strength=0}){
  const magnitude=Math.abs(strength),up=strength>0,w=24,h=54,step=h/3.6;
  return <svg className="monitor-native-arrows" viewBox={`0 0 ${w} ${h}`} aria-label={magnitude<.12?'Steady':up?'Rising':'Falling'}>
    {[.12,.4,.7].map((threshold,i)=>{const alpha=Math.max(0,Math.min(1,(magnitude-threshold)/.15));const cy=up?h*.62-i*step:h*.38+i*step,dy=step*.42*(up?-1:1);return <path key={i} d={`M${w*.1},${cy-dy/2} L${w*.5},${cy+dy/2} L${w*.9},${cy-dy/2}`} fill="none" stroke={monitorTrendColor(strength)} strokeWidth={Math.max(2,w*.16)} opacity={alpha} strokeLinecap="round" strokeLinejoin="round"/>;})}
  </svg>;
}

// MonitorStyle.kt TrendLine / TrendAxesChart / drawSmoothTrend. The same curve,
// 24-stop value gradient, faint grid, fill and endpoint at every metric size.
export default function MonitorSignalPlot({rows=[],field,at,color='#34e37e',band,tiny=false,axes=true}){
  const root=useRef(null),[size,setSize]=useState({width:160,height:70}),id=useId().replaceAll(':','');
  useLayoutEffect(()=>{const node=root.current;const observer=new node.ownerDocument.defaultView.ResizeObserver(()=>{const r=node.getBoundingClientRect();if(r.width>0&&r.height>0)setSize(old=>old.width===r.width&&old.height===r.height?old:{width:r.width,height:r.height});});observer.observe(node);return()=>observer.disconnect();},[]);
  const values=rows.map(r=>r[field]).filter(Number.isFinite),low0=values.length?Math.min(...values):0,high0=values.length?Math.max(...values):1,pad=Math.max((high0-low0)*.12,.5),low=low0-pad,high=high0+pad;
  const labels=axes&&!tiny&&size.width>100&&size.height>46,decimals=high-low<6?1:0,left=labels?Math.max(low0.toFixed(decimals).length,high0.toFixed(decimals).length)*6.6+6:0,bottom=size.height-(labels?17:0),right=size.width;
  const start=rows[0]?.t??at-120,end=rows.at(-1)?.t??at,x=t=>left+(t-start)/Math.max(.1,end-start)*(right-left),y=v=>bottom-(v-low)/(high-low)*bottom;
  const runs=monitorCurveRuns(rows,field,{start,end,x,y,gapSeconds:5}),last=rows.at(-1);
  return <svg ref={root} role="img" aria-label="Trend ending at the current video time" data-monitor-native="TrendAxesChart" viewBox={`0 0 ${size.width} ${size.height}`}>
    <defs><linearGradient id={`${id}-line`} x1="0" x2="0" y1="0" y2={bottom} gradientUnits="userSpaceOnUse">{Array.from({length:25},(_,k)=><stop key={k} offset={k/24} stopColor={band?band(high+(low-high)*k/24):color}/>)}</linearGradient><linearGradient id={`${id}-shade`} x1="0" x2="0" y1="0" y2={bottom} gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#050a10" stopOpacity="0"/><stop offset="1" stopColor="#050a10" stopOpacity=".8"/></linearGradient></defs>
    {!tiny&&[0,.5,1].map(f=><g key={f}><line x1={left} x2={right} y1={bottom*f} y2={bottom*f} stroke="#13202e"/><line x1={left+(right-left)*f} x2={left+(right-left)*f} y1="0" y2={bottom} stroke="#13202e"/></g>)}
    <g data-monitor-mini-trend>{runs.map(({points,path},i)=>{const area=`${path} L${points.at(-1).x},${bottom} L${points[0].x},${bottom} Z`;return <g key={i}><path d={area} fill={`url(#${id}-line)`} opacity=".22"/><path d={area} fill={`url(#${id}-shade)`}/><path d={path} stroke={`url(#${id}-line)`} fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/></g>;})}</g>
    {last&&Number.isFinite(last[field])&&<circle cx={x(last.t)} cy={y(last[field])} r="3" fill={band?band(last[field]):color}/>}
    {labels&&<><text x="0" y={Math.max(11,Math.min(bottom-3,y(high0)))}>{high0.toFixed(decimals)}</text><text x="0" y={Math.max(11,Math.min(bottom-3,y(low0)))}>{low0.toFixed(decimals)}</text>{['-2m','-1m','now'].map((label,i)=><text key={label} x={left+(right-left)*i/2} y={size.height-2} textAnchor={i===0?'start':i===2?'end':'middle'}>{label}</text>)}</>}
  </svg>;
}
