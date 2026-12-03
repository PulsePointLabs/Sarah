import MonitorCardToolbar from './MonitorCardToolbar.jsx';
import MonitorTrendChart from './MonitorTrendChart.jsx';
import {useOverlayCardSetting} from './VideoOverlayPreferences.jsx';
import MonitorTrendWindow,{monitorReviewDomain} from './MonitorTrendWindow.jsx';
import {monitorTrendColor,monitorTrendStrength} from '../lib/monitorNativeLayout.js';

// Cards.kt HrvTrendCard: paired header readings, the same window picker,
// yellow/blue series and a paired legend. Both metrics stay at compact sizes.
export default function MonitorHrvTrendCard({rows,at,onSeek,subjectiveEpisodes,onEpisodeEdit,onEpisodeEditStart,onEpisodePreview}){
  const [window,setWindow]=useOverlayCardSetting('autonomic.window','900');
  const current=rows.findLast(row=>row.t<=at&&at-row.t<=5);
  return <section className="monitor-native-hrv-trend" aria-label="HRV trend" data-monitor-native="Cards.HrvTrendCard">
    <MonitorCardToolbar><div className="monitor-native-live-pair">{[['RMSSD','rmssd'],['SDNN','sdnn']].map(([label,key])=><span key={key}>{label} <b style={{color:monitorTrendColor(monitorTrendStrength(rows,key,at))}}>{current?.[key]==null?'—':current[key].toFixed(1)}</b></span>)}</div><MonitorTrendWindow value={window} onChange={setWindow} label="HRV trend window"/></MonitorCardToolbar>
    <MonitorTrendChart rows={rows} lines={[{key:'rmssd',label:'RMSSD',color:'#ffd43b',decimals:1},{key:'sdnn',label:'SDNN',color:'#38c8ff',decimals:1}]} xDomain={monitorReviewDomain(rows,at,window)} playheadS={at} onSeek={onSeek} minSpan={10} subjectiveEpisodes={subjectiveEpisodes} onEpisodeEdit={onEpisodeEdit} onEpisodeEditStart={onEpisodeEditStart} onEpisodePreview={onEpisodePreview}/>
    <footer><span style={{color:'#ffd43b'}}>━ RMSSD</span><span style={{color:'#38c8ff'}}>━ SDNN</span></footer>
  </section>;
}
