import { civetTraceBreak } from './civetTiming.js';

// Adapted from Sarah Monitor PelvicSignal.kt, rc/0.25-research-integrity,
// d06d95f1. Seconds/kPa here. Keep sampled peaks (no interpolated force/time).
export const PELVIC_SIGNAL_VERSION = 'monitor-tone-pulses-1';
export const MAX_PRESSURE_RISE_SECONDS = 30;

export function pressureRise(sample) {
  const duration = Number(sample?.duration_s) || 0;
  const valid = !!(sample?.usable ?? sample?.calibration_valid) && !sample?.gap;
  return { held: valid && duration > 0 && duration <= MAX_PRESSURE_RISE_SECONDS,
    sustained: valid && duration > MAX_PRESSURE_RISE_SECONDS,
    duration: valid && duration > 0 ? duration : null };
}

// A trailing local floor finds separate pulses riding on elevated pressure.
// Every result records when it became knowable; review and live use the same
// causal calculation. Never bridge gaps, capture changes or reference changes.
export function pelvicSignal(rows) {
  let window = [], candidate = null, previous = null, segment = 0, lastPeak = -Infinity;
  const points = [], events = [];
  const finish = row => {
    if (!candidate || !candidate.fell || row.t - candidate.peak < .4 - 1e-6) return;
    const c = candidate; candidate = null;
    if (!c.fell || c.peak - lastPeak < .4 - 1e-6) return;
    lastPeak = c.peak;
    events.push({ id: `${PELVIC_SIGNAL_VERSION}:${segment}:${c.peak}`, algorithm: PELVIC_SIGNAL_VERSION,
      mode: 'live', segment, onset: c.onset, peak: c.peak, end: c.end,
      confirmed_at: row.t, amplitude_kpa: c.amplitude, prominence_kpa: c.amplitude,
      duration_s: Math.max(.1, c.end - c.onset), tonic_kpa: c.tone,
      rise_s: c.peak-c.onset, fall_s: c.end-c.peak, quality: c.flags.length?'review':'usable', flags: c.flags, calibration_valid: true,
      calibration: c.calibration });
  };
  for (const row of rows) {
    const valid = (row.usable ?? row.calibration_valid) && Number.isFinite(row.delta_kpa) && !row.gap;
    const boundary = civetTraceBreak(previous, row) || previous?.calibration?.id !== row.calibration?.id || !valid;
    if (boundary) { window = []; candidate = null; lastPeak = -Infinity; segment++; }
    previous = row;
    if (!valid) { points.push({...row, tone_kpa: null, pulse_kpa: null}); continue; }
    window.push(row);
    while (window.length && row.t-window[0].t > 3) window.shift();
    const values = window.map(p=>p.delta_kpa).sort((a,b)=>a-b);
    const floor = values[Math.floor((values.length-1)*.2)];
    const tone = values.reduce((sum,v)=>sum+v,0)/values.length;
    const phasic = row.delta_kpa-floor;
    const minimum = Math.max(.25,4*(Number(row.calibration?.noise_kpa ?? row.calibration?.noise) || 0));
    const point = {...row, tone_kpa: tone, pulse_kpa: phasic, local_floor_kpa: floor};
    points.push(point);
    // Require a full local window: an insertion/step or startup cannot be a pulse.
    if (row.t-window[0].t < 2.9) continue;
    if (candidate) {
      candidate.flags=[...new Set([...candidate.flags,...(row.quality_flags||[]).filter(f=>['abrupt_pressure_change','movement_suspected'].includes(f))])];
      if (row.delta_kpa > candidate.pressure) {
        candidate.peak=row.t; candidate.pressure=row.delta_kpa; candidate.amplitude=phasic; candidate.tone=tone; candidate.fell=false;
      }
      if (row.delta_kpa < candidate.pressure-candidate.amplitude*.5) { candidate.fell=true; candidate.end=row.t; }
      if (row.t-candidate.onset>MAX_PRESSURE_RISE_SECONDS) candidate=null;
      finish(row);
    }
    const prior = points.at(-2);
    if (!candidate && prior && phasic >= minimum && phasic >= (prior.pulse_kpa ?? 0) && row.t-lastPeak >= .4) {
      candidate={onset:row.t,peak:row.t,end:row.t,pressure:row.delta_kpa,amplitude:phasic,tone,calibration:row.calibration,flags:(row.quality_flags||[]).filter(f=>['abrupt_pressure_change','movement_suspected'].includes(f)),fell:false};
    }
  }
  return { version: PELVIC_SIGNAL_VERSION, rows: points, events };
}

// Keep the last completed run available while the timeline continues. No
// zoom-in/zoom-out timer, no future peaks exposed at the playhead.
export function pressureBurstAt(events, at) {
  const known=events.filter(e=>e.quality==='usable'&&e.peak<=at&&e.confirmed_at<=at);
  let run=[], latest=[];
  for (const e of known) {
    const p=run.at(-1);
    if(p&&(p.segment!==e.segment||e.peak-p.peak>3||e.peak-p.peak<.4-1e-6))run=[];
    run.push(e);
    if(run.length>=3)latest=run;
  }
  return latest;
}
