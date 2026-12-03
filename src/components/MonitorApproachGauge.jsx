import {useLayoutEffect,useRef,useState} from 'react';
// ResponseCards.kt NearClimaxCard canvas geometry. Receives the existing score;
// the renderer cannot classify a phase or turn a score into a confirmed event.
export default function MonitorApproachGauge({value}){
  const root=useRef(null),[size,setSize]=useState({w:300,h:160});
  useLayoutEffect(()=>{const n=root.current,o=new ResizeObserver(()=>{const r=n.getBoundingClientRect();if(r.width&&r.height)setSize({w:r.width,h:r.height});});o.observe(n);return()=>o.disconnect();},[]);
  const n=Number.parseFloat(value),known=Number.isFinite(n),a=known?Math.max(0,Math.min(100,n))/100:0,stroke=Math.min(size.w,size.h)*.13,r=Math.max(1,Math.min(size.w/2-stroke,size.h-stroke*.7)),cx=size.w/2,cy=size.h-stroke*.2;
  const point=z=>[cx+r*Math.cos(Math.PI*(1+z)),cy+r*Math.sin(Math.PI*(1+z))],arc=(from,to)=>{const p=point(from),q=point(to);return `M${p} A${r},${r} 0 0 1 ${q}`;};
  const zones=[[0,'#4ade80'],[.25,'#ffd43b'],[.45,'#ff9f43'],[.75,'#ff4d5e'],[.9,'#ff6bcb'],[1,'#ff6bcb']],color=zones.findLast(([z])=>a>=z)?.[1]||'#4ade80';
  return <div ref={root} className="monitor-native-gauge" data-monitor-native="ResponseCards.NearClimaxCard"><svg viewBox={`0 0 ${size.w} ${size.h}`} aria-label="Near-climax evidence gauge">{zones.slice(0,-1).map(([z,c],i)=><path key={z} d={arc(z,zones[i+1][0])} fill="none" stroke={c} opacity=".2" strokeWidth={stroke}/>)}{a>0&&<path d={arc(0,a)} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"/>}{[.45,.75,.9].map(z=>{const ang=Math.PI*(1+z);return <line key={z} x1={cx+(r-stroke*.6)*Math.cos(ang)} y1={cy+(r-stroke*.6)*Math.sin(ang)} x2={cx+(r+stroke*.6)*Math.cos(ang)} y2={cy+(r+stroke*.6)*Math.sin(ang)} stroke="#02060b" strokeWidth="3"/>;})}</svg><strong>{known?Math.round(n):'—'}</strong></div>;
}
