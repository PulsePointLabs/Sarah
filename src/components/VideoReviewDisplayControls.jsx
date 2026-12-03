import {useState,useEffect,useRef} from 'react';
import './videoReviewDisplayControls.css';
import {useOverlayCardSetting} from './VideoOverlayPreferences.jsx';

export default function VideoReviewDisplayControls({controller,onRestore,onExit}){
  const [pressureUnit,setPressureUnit]=useOverlayCardSetting('civet.displayUnit','mmHg',true);
  const [open,setOpen]=useState(false),root=useRef(null);
  useEffect(()=>{if(!open)return;const doc=root.current.ownerDocument;const close=e=>{if(!root.current.contains(e.target))setOpen(false);};doc.addEventListener('pointerdown',close);return()=>doc.removeEventListener('pointerdown',close);},[open]);
  return <div ref={root} className="review-display-controls" data-review-display-controls onPointerDown={e=>e.stopPropagation()} onKeyDown={e=>{if(e.key==='Escape'){setOpen(false);e.stopPropagation();}else if(open)e.stopPropagation();}}>
    <button aria-expanded={open} onClick={()=>setOpen(!open)}>Display</button>
    {open&&<div className="review-display-menu" role="group" aria-label="Review display controls">
      <button onClick={()=>{onRestore();setOpen(false);}}>Show sidebar and controls</button>
      <p className="review-display-hint">Drag a card title to move it. Pull its corner to resize. Changes save automatically.</p>
      <label className="review-opacity">Panel opacity <output>{Math.round((controller.options.opacity??.45)*100)}%</output><input aria-label="Overlay opacity" type="range" min="15" max="100" step="5" value={(controller.options.opacity??.45)*100} onChange={e=>controller.setOpacity(Number(e.target.value)/100)}/></label>
      <label className="review-fade-readings"><input type="checkbox" checked={controller.options.fadeReadings===true} onChange={e=>controller.setFadeReadings(e.target.checked)}/> Fade readings with panel</label>
      <label className="review-pressure-units">Pressure units<select aria-label="Pressure display units" value={pressureUnit} onChange={e=>setPressureUnit(e.target.value)}><option value="mmHg">mmHg</option><option value="cmH2O">cmH₂O</option><option value="kPa">kPa</option></select></label>
      <button aria-pressed={controller.options.snap} onClick={()=>controller.setSnap(!controller.options.snap)}>Snap to grid: {controller.options.snap?'on':'off'}</button>
      <button onClick={()=>controller.setVisible(controller.options.hidden)}>{controller.options.hidden?'Show overlays':'Hide overlays'}</button>
      <button onClick={()=>{controller.resetPositions();controller.setVisible(true);setOpen(false);}}>Compact overlay positions</button>
      <button onClick={()=>{onExit();setOpen(false);}}>Exit full telemetry</button>
    </div>}
  </div>;
}
