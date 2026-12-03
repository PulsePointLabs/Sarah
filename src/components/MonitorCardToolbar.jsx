import {useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';

// TrendCardFrame places title, live values and picker on one row. On narrow
// review cards retain the interactive picker on its own row instead of clipping.
export default function MonitorCardToolbar({children}){
  const anchor=useRef(null),[target,setTarget]=useState(null);
  useLayoutEffect(()=>{const node=anchor.current,frame=node.closest('.monitor-native-frame');if(!frame)return;const slot=frame.querySelector('[data-native-toolbar-slot]');const measure=()=>setTarget(frame.getBoundingClientRect().width>=560?slot:null);const observer=new node.ownerDocument.defaultView.ResizeObserver(measure);observer.observe(frame);measure();return()=>observer.disconnect();},[]);
  return <><span ref={anchor} className="monitor-native-toolbar-anchor"/>{target?createPortal(<div className="monitor-native-toolbar">{children}</div>,target):<header className="monitor-native-toolbar">{children}</header>}</>;
}
