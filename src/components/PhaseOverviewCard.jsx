import MonitorStatChips from './MonitorStatChips.jsx';
import {monitorPanelStyle} from '../lib/monitorNativeSurface.js';
import './monitorNativeSurface.css';
export default function PhaseOverviewCard({prediction,approach,plateau,recovery,encouragement}){
  const values=[['Approach',approach,'#ff9f43'],['Plateau',plateau,'#ffd43b'],['Trust',prediction?.controllerConfidence,'#38c8ff'],['Recovery',recovery,'#55e4ce']];
  return <section className="monitor-native-frame live-native-phase" style={monitorPanelStyle('140,163,184')} aria-label="Physiological response overview" data-monitor-native="ResponseCards.PhaseCard">
    <header className="live-monitor-native-heading"><b>Phase</b><span>Sarah {encouragement?'on':'off'}</span></header>
    <div className="monitor-native-phase-name">{prediction?.label||'Waiting for readings'}</div>
    <MonitorStatChips items={values.map(([label,value,color])=>({label,value:value!=null&&Number.isFinite(Number(value))?`${Math.round(value)}%`:'—',color}))}/>
  </section>;
}
