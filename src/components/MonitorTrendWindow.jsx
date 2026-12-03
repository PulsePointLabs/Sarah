// Cards.kt TrendWindow / WindowPicker, sarah-monitor 95ca52c6.
export const MONITOR_TREND_WINDOWS=[['300','5m'],['900','15m'],['3600','1h'],['14400','4h'],['all','All']];
export function monitorReviewDomain(rows,at,value){
  if(!rows.length)return [0,1];
  const first=rows[0].t,last=rows.at(-1).t;
  if(value==='all')return [first,Math.max(first+1,last)];
  const seconds=Number(value)||900,start=Math.max(first,Math.min(at-seconds/2,last-seconds));
  return [start,Math.max(start+1,Math.min(last,start+seconds))];
}
export default function MonitorTrendWindow({value,onChange,label}){
  return <div className="monitor-native-window-picker" aria-label={label}><select aria-label={label+' compact'} value={value} onChange={e=>onChange(e.target.value)}>{MONITOR_TREND_WINDOWS.map(([key,text])=><option key={key} value={key}>{text}</option>)}</select>{MONITOR_TREND_WINDOWS.map(([key,text])=><button key={key} type="button" aria-pressed={value===key} onClick={()=>onChange(key)}>{text}</button>)}</div>;
}
