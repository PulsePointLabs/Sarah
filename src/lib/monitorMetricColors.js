// Sarah Monitor MonitorStyle.kt metricBand, 95ca52c6. Display colors only.
const green='#4ade80',yellow='#ffd43b',orange='#ff9f43',red='#ff4d5e',blue='#38c8ff';
export function monitorMetricColor(metric,value){
  if(!Number.isFinite(value))return '#8ca3b8';
  if(metric==='hr')return value<55?blue:value<100?green:value<120?yellow:value<140?orange:red;
  if(metric==='rmssd')return value<15?red:value<25?orange:value<40?yellow:green;
  if(metric==='sdnn')return value<20?red:value<35?orange:value<50?yellow:green;
  if(metric==='pnn50')return value<3?red:value<8?orange:value<20?yellow:green;
  if(metric==='pressure'){const mmHg=value*7.50061683;return mmHg<5?'#55e4ce':mmHg<15?yellow:mmHg<30?orange:red;}
  return green;
}
