import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import CivetCard from '/src/components/CivetCard.jsx';
import {VideoOverlayPreferenceScope} from '/src/components/VideoOverlayPreferences.jsx';
import '/src/index.css';
import '/src/components/videoTelemetryOverlays.css';
const rows=Array.from({length:601},(_,i)=>{const t=i/10,delta=2+(t>5&&t<18?Math.max(0,1-Math.abs((t%1.2)-.6)/.2):0);return {t,pressure_kpa:20+delta,delta_kpa:delta,usable:true,calibration_valid:true,duration_s:t,calibration:{id:'ref',baseline:20,reference:3},events:[]};});
function Fixture(){const [at,setAt]=useState(21),[small,setSmall]=useState(false);return <div className="dark" style={{background:'#10161b',color:'white',height:'100vh',padding:20}}><input aria-label="Playhead" type="number" value={at} onChange={e=>setAt(+e.target.value)}/><button onClick={()=>setSmall(!small)}>Resize</button><div className="video-overlay-content monitor-tile-body" style={{width:small?290:420,height:small?190:280,marginTop:20,border:'1px solid #55e4ce',borderRadius:8}}><VideoOverlayPreferenceScope.Provider value="civet"><CivetCard rows={rows} playheadS={at} markers={[{t:15,label:'User marked near climax'}]}/></VideoOverlayPreferenceScope.Provider></div></div>}
createRoot(document.getElementById('root')).render(<Fixture/>);
