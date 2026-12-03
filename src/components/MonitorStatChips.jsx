import {useLayoutEffect,useMemo,useRef,useState} from 'react';
import {monitorChipGrid} from '../lib/monitorNativeLayout.js';

// FitParts.kt ChipGrid + MonitorStyle.kt StatChip. Each last row stretches to
// its full width; no orphaned one-chip rows or arbitrary CSS truncation.
export default function MonitorStatChips({items=[]}){
  const root=useRef(null),[box,setBox]=useState({width:240,scale:1});
  useLayoutEffect(()=>{const node=root.current;const measure=()=>{const width=node.getBoundingClientRect().width,scale=Number(getComputedStyle(node).getPropertyValue('--native-card-scale'))||1;if(width>0)setBox(old=>old.width===width&&old.scale===scale?old:{width,scale});};const observer=new node.ownerDocument.defaultView.ResizeObserver(measure);observer.observe(node);node.ownerDocument.fonts?.ready.then(measure);measure();return()=>observer.disconnect();},[]);
  const layout=useMemo(()=>{const canvas=root.current?.ownerDocument.createElement('canvas'),context=canvas?.getContext('2d');if(!context)return {keep:items.length,stacked:false,cols:Math.max(1,items.length)};const labelSize=Math.max(11,11*box.scale),valueSize=Math.max(11,12*box.scale);const widths=items.map(item=>{context.font=`${labelSize}px MonitorRoboto`;const label=context.measureText(item.label).width;context.font=`700 ${valueSize}px MonitorMono`;const value=context.measureText(String(item.value)).width;return {inline:label+value+16,tile:Math.max(label,value)+10};});return monitorChipGrid(box.width,widths.map(w=>w.inline),widths.map(w=>w.tile));},[items,box]);
  const shown=items.slice(0,layout.keep),rows=Array.from({length:Math.ceil(shown.length/layout.cols)},(_,i)=>shown.slice(i*layout.cols,(i+1)*layout.cols));
  return <div ref={root} className="monitor-native-stat-chips" data-monitor-native="FitParts.ChipGrid" data-stacked={layout.stacked}>{rows.map((row,i)=><div key={i}>{row.map(item=><span key={item.label} className="monitor-native-stat-chip" style={{'--chip-tint':item.tint||'#ffffff','--chip-bg-alpha':item.tint?'.26':'.12','--chip-border-alpha':item.tint?'.6':'.1','--chip-accent':item.color||'#e6eef5'}}><label>{item.label}</label><b>{item.value}</b></span>)}</div>)}</div>;
}
