// Display-only Pressure.kt unit conversion. Stored measurements stay in kPa.
export const MONITOR_PRESSURE_UNITS={mmHg:{label:'mmHg',factor:7.500617},cmH2O:{label:'cmH₂O',factor:10.19716},kPa:{label:'kPa',factor:1}};
export function monitorPressureDisplay(key='mmHg'){
  const unit=MONITOR_PRESSURE_UNITS[key]||MONITOR_PRESSURE_UNITS.mmHg;
  return {...unit,value:v=>Number.isFinite(v)?v*unit.factor:null,format:v=>{if(!Number.isFinite(v))return '—';const n=v*unit.factor;return n.toFixed(key==='kPa'||Math.abs(n)<10?1:0);}};
}
