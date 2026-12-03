// MonitorPanel / CardTitle / designSize, sarah-monitor 95ca52c6.
export const MONITOR_NATIVE_REFERENCE='95ca52c6a2063f60ca624fa35c2133fcc56df9f8';
export function monitorCardIdentity(id){
  const key=id.replace(/^metric:/,'metric-').toLowerCase().replaceAll(' ','-');
  return ({
    'metric-near-climax-watch':{label:'Near-climax watch',unit:'%',rgb:'255,107,203',design:[380,260]},
    'metric-hr-response':{label:'HR response',unit:'bpm',rgb:'52,227,126',design:[260,230]},
    'metric-heart-rate':{label:'HR',unit:'bpm',rgb:'52,227,126',design:[260,230]},
    'metric-respiration':{label:'Respiration',unit:'/min',rgb:'85,228,206',design:[260,230]},
    'metric-chest-motion':{label:'Chest motion',unit:'mg',rgb:'255,159,67',design:[260,230]},
    'metric-spo2':{label:'SpO2',unit:'%',rgb:'56,200,255',design:[260,230]},
    'metric-recovery':{label:'Recovery',unit:'bpm',rgb:'85,228,206',design:[260,230]},
    'metric-rmssd':{label:'RMSSD',unit:'ms',rgb:'255,212,59',design:[260,230]},
    'metric-sdnn':{label:'SDNN',unit:'ms',rgb:'56,200,255',design:[260,230]},
    'metric-blood-pressure':{label:'Blood pressure',unit:'mmHg',rgb:'255,107,139',design:[380,260]},
    cardiac:{label:'HR trend',unit:'bpm',rgb:'52,227,126',design:[560,190]},
    autonomic:{label:'HRV trend',unit:'ms',rgb:'255,212,59',design:[560,190]},
    hrv:{label:'HRV',unit:'2 min',rgb:'255,212,59',design:[260,230]},
    civet:{label:'Pelvic pressure',unit:'mmHg',rgb:'85,228,206',design:[380,420]},
    phase:{label:'Phase',unit:'',rgb:'140,163,184',design:[380,220]},
    howl:{label:'Howl',unit:'',rgb:'233,121,249',design:[380,260]},
  })[key]||{label:id.replace(/^metric[:-]/,'').replaceAll('-',' '),unit:'',rgb:'140,163,184',design:[260,200]};
}
export function monitorPanelStyle(rgb,alpha=1){
  return {'--monitor-panel-alpha':alpha,'--monitor-identity-rgb':rgb,
    background:`linear-gradient(180deg,rgba(${rgb},${.1*alpha}),rgba(7,17,26,${alpha})),rgba(2,6,11,${alpha})`,
    borderColor:`rgba(${rgb},${.35*Math.max(alpha,.4)})`};
}
