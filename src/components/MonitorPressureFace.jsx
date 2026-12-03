import {useContext,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {useOverlayCardSetting,VideoOverlayPreferenceScope} from './VideoOverlayPreferences.jsx';
import {monitorPressureDisplay} from '../lib/monitorPressureDisplay.js';
import {monitorMetricColor} from '../lib/monitorMetricColors.js';
import {monitorTrendColor,monitorTrendStrength} from '../lib/monitorNativeLayout.js';
import {civetTraceBreak} from '../lib/civetTiming.js';
import MonitorStatChips from './MonitorStatChips.jsx';
import MonitorNativeReading from './MonitorNativeReading.jsx';
import MonitorNativeStrip from './MonitorNativeStrip.jsx';
import MonitorTrendChart from './MonitorTrendChart.jsx';

// Cards.kt PelvicCard: BigReading, pressure chips, then the waveform if it fits.
// Review keeps its timeline/burst tools; no acquisition/calibration behavior here.
export default function MonitorPressureFace({summary,rows,at,presentation,onPresentation,onInspect,burst=[],events=[],markers=[],onSeek}){
  const root=useRef(null),[size,setSize]=useState({width:320,height:240}),scope=useContext(VideoOverlayPreferenceScope),floating=scope&&!scope.startsWith('dashboard-');
  const [unitKey]=useOverlayCardSetting('civet.displayUnit','mmHg',true),unit=useMemo(()=>monitorPressureDisplay(unitKey),[unitKey]);
  useLayoutEffect(()=>{const node=root.current,observer=new node.ownerDocument.defaultView.ResizeObserver(()=>{const r=node.getBoundingClientRect(),frame=node.closest('.video-telemetry-overlay')?.getBoundingClientRect();if(r.width&&r.height)setSize(old=>old.width===r.width&&old.height===r.height?old:{width:r.width,height:r.height,cardHeight:frame?.height,cardWidth:frame?.width});});observer.observe(node);return()=>observer.disconnect();},[]);
  const known=useMemo(()=>rows.filter(r=>r.t<=at&&r.t>=at-120).map(r=>({...r,shownPressure:unit.value(summary.relative?r.delta_kpa:r.pressure_kpa)})),[rows,at,unit,summary.relative]);
  const strength=monitorTrendStrength(known,'shownPressure',at,unit.factor),color=summary.current&&summary.relative?monitorTrendColor(strength):'#8ca3b8',tiny=floating&&((size.cardWidth??size.width)<170||(size.cardHeight??size.height)<112);
  useEffect(()=>{const frame=root.current?.closest('.monitor-native-frame');frame?.style.setProperty('--monitor-live-color',color);},[color,unit.label]);
  const pulses=events.filter(e=>e.quality==='usable'&&e.confirmed_at<=at&&e.peak>=at-60).length,stats=[{label:'30s avg',value:unit.format(summary.average)},{label:'30s max',value:unit.format(summary.peak)},{label:'max',value:unit.format(summary.maximum)},
    {label:summary.held?'rise':'last',value:summary.sustained?'—':summary.duration==null?'—':`${summary.duration.toFixed(1)}s`},{label:'pulses',value:`${pulses}/min`}];
  const band=v=>monitorMetricColor('pressure',v/unit.factor),value=unit.format(summary.value),graphStart=Math.max(rows[0]?.t??0,at-30),plotRows=known.map(r=>({...r,shownTone:unit.value(r.tone_kpa??null)}));
  return <div ref={root} className="monitor-native-pressure" data-monitor-native="Cards.PelvicCard">
    {tiny?<><button className="monitor-native-detail-button" aria-label="Inspect pressure" onClick={onInspect}>•••</button><MonitorNativeStrip value={value} chars={Math.max(4,value.length)} color={color} strength={strength} rows={known} field="shownPressure" at={at} extras={stats} band={band}/></>:<>
      <header className="monitor-native-pressure-tools"><span>{summary.relative?'Above rest':'Measured'}</span><select aria-label="Pressure card view" value={presentation} onChange={e=>onPresentation(e.target.value)}><option value="timeline">Timeline</option><option value="burst">Burst detail</option></select><button onClick={onInspect}>Inspect</button></header>
      <MonitorNativeReading value={value} chars={Math.max(4,value.length)} color={color} rows={known} field="shownPressure" at={at} strength={strength} band={band}/>
      <MonitorStatChips items={stats}/>
      {presentation==='burst'&&<div className="pressure-burst-detail" aria-label="Latest resolved pressure burst">{burst.length?<><b>{burst.length} peaks</b><span>{(burst.at(-1).peak-burst[0].peak).toFixed(1)}s</span><button onClick={()=>onSeek?.(burst[0].onset)}>Review {Math.floor(burst[0].peak/60)}:{String(Math.floor(burst[0].peak%60)).padStart(2,'0')}</button></>:<span>No resolved run yet</span>}</div>}
      {(size.height>=210||presentation==='burst')&&<MonitorTrendChart rows={plotRows} lines={[{key:'shownPressure',label:`Pressure (${unit.label})`,color:'#55e4ce'},{key:'shownTone',label:`Tone (${unit.label})`,color:'#ffc53d'}]} xDomain={[graphStart,Math.max(graphStart+.1,at)]} playheadS={at} onSeek={onSeek} gapSeconds={.35} breakBefore={civetTraceBreak} minSpan={1} markers={markers}/>}
      {summary.sustained&&size.height>=210&&<p className="monitor-native-pressure-status">Sustained elevation</p>}
    </>}
  </div>;
}
