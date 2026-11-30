import {monitorMetricColor} from '../lib/monitorMetricColors.js';
import {createPortal} from 'react-dom';
import {civetAt} from '../lib/civet.js';
import {howlAt,howlTimeline} from '../lib/howlTimeline.js';
import MonitorMetricCard,{MonitorMetricData} from './MonitorMetricCard.jsx';
import MonitorTrendChart from './MonitorTrendChart.jsx';
import DocumentChartContainer,{DocumentChartTooltip} from './DocumentChartContainer.jsx';
import CivetCard from "./CivetCard.jsx";
import {useOverlayCardSetting,VideoOverlayPreferenceScope} from './VideoOverlayPreferences.jsx';
import VideoTelemetryOverlays from "./VideoTelemetryOverlays.jsx";
import EpisodeBoundaryHandle from "./EpisodeBoundaryHandle.jsx";
import { telemetryValueChange, discreteValueChange } from "../lib/telemetryValueChange.js";
import HowlTimelineCard from "./HowlTimelineCard.jsx";
import { buildLoadEvidence, loadBandsFromPoints } from "../lib/videoSyncLoadEvidence.js";
import { useContext, useMemo, useState } from "react";
import { buildPhaseEvidence, phaseBandsFromPoints, clipPhaseBands } from "../lib/videoSyncPhaseEvidence.js";
import PhaseBandLegend from "./PhaseBandLegend";
import VideoSyncPhaseCard from "./VideoSyncPhaseCard";
import { Activity, Droplets, Gauge, HeartPulse, ShieldCheck, Wind } from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ReferenceArea,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const numberOrNull = (value) => {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const positiveOrNull = (value) => {
  const parsed = numberOrNull(value);
  return parsed != null && parsed > 0 ? parsed : null;
};

function formatTime(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function humanize(value, fallback = "Unavailable") {
  const text = String(value || "").trim();
  if (!text) return fallback;
  return text.replaceAll("_", " ").replace(/\b\w/g, (character) => character.toUpperCase());
}

function evidenceScore(row = {}) {
  return (
    (positiveOrNull(row.hr) != null ? 1 : 0)
    + (String(row.rr_intervals_ms || "").trim() ? 5 : 0)
    + (positiveOrNull(row.hrv_rmssd_ms) != null ? 4 : 0)
    + (positiveOrNull(row.respiration_bpm) != null ? 4 : 0)
    + (positiveOrNull(row.motion_peak_dynamic_mg) != null ? 3 : 0)
    + (numberOrNull(row.signal_confidence_score) != null ? 1 : 0)
  );
}

function nearestEvidenceRow(rows, seconds) {
  if (!rows.length) return null;
  const distance = (row) => Math.abs(Number(row.time_offset_s) - seconds);
  let low = 0;
  let high = rows.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (Number(rows[middle].time_offset_s) < seconds) low = middle + 1;
    else high = middle;
  }
  const closestCandidates = [rows[low - 1], rows[low]].filter(Boolean);
  const closestDistance = Math.min(...closestCandidates.map(distance));
  const nearby = [];
  for (let index = low - 1; index >= 0; index -= 1) {
    if (distance(rows[index]) > closestDistance + 0.75) break;
    nearby.push(rows[index]);
  }
  for (let index = low; index < rows.length; index += 1) {
    if (distance(rows[index]) > closestDistance + 0.75) break;
    nearby.push(rows[index]);
  }
  return nearby.reduce((best, row) => {
    const scoreDifference = evidenceScore(row) - evidenceScore(best);
    if (scoreDifference !== 0) return scoreDifference > 0 ? row : best;
    return distance(row) < distance(best) ? row : best;
  }, nearby[0]);
}

function MetricCard({ icon: Icon, label, value, unit, detail, tone, compact = false, change }) {
  const scope=useContext(VideoOverlayPreferenceScope);
  if(scope&&!String(scope).startsWith('dashboard-'))return <MonitorMetricCard icon={Icon} label={label} value={value} unit={unit} detail={detail} change={change}/>;
  return (
    <div title={`${label}: ${value} ${unit || ''} · ${detail}${change ? ` · ${change.text || change.delta} ${unit || ''} / ${change.label || '10s'}` : ''}`} style={change?.delta ? { backgroundColor: change.delta > 0 ? "rgba(251,146,60,0.09)" : "rgba(56,189,248,0.09)", transition: "background-color 300ms" } : undefined} className={`telemetry-metric-card rounded-xl border border-border bg-background/70 shadow-sm ${compact ? "p-1.5" : "p-3"}`}>
      <div className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        <Icon className={`h-3.5 w-3.5 ${tone}`} />
        <span className="metric-full-label">{label}</span><span className="metric-short-label" title={label}>{({ 'Heart Rate': 'HR', 'Blood Pressure': 'BP', 'Respiration': 'Resp', 'Chest Motion': 'Motion' })[label] || label}</span>
      </div>
      <p style={{ '--metric-width-font': `${Math.min(64, 150 / Math.max(1, String(value).length))}cqi` }} className={`monitor-metric-value ${compact ? "mt-1 text-base" : "mt-2 text-xl"} font-mono font-bold leading-none ${tone}`}>
        {value}
        {unit && value !== "--" && <span className="ml-1 text-[10px] font-semibold">{unit}</span>}
      </p>
      {change && <p className="text-xs font-mono" title={change.label || "Change over the preceding 10 seconds"}>
        <span className={change.delta > 0 ? "text-orange-300" : change.delta < 0 ? "text-sky-300" : "text-muted-foreground"}>{change.text || `${change.arrow} ${change.delta > 0 ? "+" : ""}${change.delta}`} {unit}</span>
        <span className="text-[9px] text-muted-foreground"> / {change.label || "10s"}</span>
      </p>}
      <p title={detail} className={`${compact ? "mt-1 min-h-0 line-clamp-1" : "mt-2 min-h-7"} text-[9px] leading-relaxed text-muted-foreground`}>{detail}</p>
    </div>
  );
}

function TrendChart({ readable = false, rows, lines, playheadS, xDomain, onSeek, rightAxis = false, compact = false, phaseBands = [], subjectiveEpisodes = [], onEpisodeEdit, onEpisodeEditStart, onEpisodePreview }) {
  const overlay=useContext(VideoOverlayPreferenceScope);
  if(overlay)lines=lines.map(line=>({...line,band:['hr','rmssd','sdnn'].includes(line.key)?value=>monitorMetricColor(line.key,value):undefined,color:({hr:'#34e37e',rmssd:'#ffd43b',sdnn:'#38c8ff'})[line.key]||line.color}));
  const safePlayheadS = numberOrNull(playheadS);
  if(overlay&&!rightAxis)return <div className={`${compact?"min-h-0 flex-1":"h-40"} w-full`}><MonitorTrendChart rows={rows} lines={lines.filter(line=>rows.some(row=>Number.isFinite(row[line.key])))} xDomain={xDomain} playheadS={playheadS} onSeek={onSeek} phaseBands={phaseBands} subjectiveEpisodes={subjectiveEpisodes} onEpisodeEdit={onEpisodeEdit} onEpisodeEditStart={onEpisodeEditStart} onEpisodePreview={onEpisodePreview}/></div>;

  return (
    <div className={`${compact ? "min-h-0 flex-1" : "h-40"} w-full`}>
      <DocumentChartContainer>
        <LineChart
          data={rows}
          margin={{ top: 8, right: rightAxis ? 12 : 4, bottom: 0, left: readable ? 0 : -24 }}
          onClick={(event) => {
            if (Number.isFinite(Number(event?.activeLabel))) onSeek?.(Number(event.activeLabel));
          }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.35} />
          <XAxis
            dataKey="t"
            type="number"
            domain={xDomain}
            allowDataOverflow
            tickFormatter={formatTime}
            tick={{ fontSize: 8, fill: "hsl(var(--muted-foreground))" }}
            tickCount={6}
          />
          <YAxis yAxisId="left" domain={["auto", "auto"]} tick={{ fontSize: 8, fill: "hsl(var(--muted-foreground))" }} />
          {rightAxis && (
            <YAxis
              yAxisId="right"
              orientation="right"
              domain={["auto", "auto"]}
              tick={{ fontSize: 8, fill: "hsl(var(--muted-foreground))" }}
            />
          )}
          {phaseBands.map((band) => <ReferenceArea key={`${band.start}-${band.phase}`} yAxisId="left"
            x1={band.start} x2={band.end} fill={band.color} fillOpacity={0.18} strokeOpacity={0} ifOverflow="hidden" />)}
          {subjectiveEpisodes.filter((e) => e.start_s <= xDomain[1] && (e.end_s ?? playheadS) >= xDomain[0]).map((e) => <ReferenceArea key={e.id} yAxisId="left"
            x1={Math.max(e.start_s, xDomain[0])} x2={Math.min(e.end_s ?? Math.max(e.start_s, playheadS), xDomain[1])}
            fill={e.kind === "climax" ? "#e879f9" : "#a78bfa"} fillOpacity={0.12} stroke={e.kind === "climax" ? "#e879f9" : "#a78bfa"} strokeDasharray="3 2"
            label={{ value: e.kind === "climax" ? "C" : "N", position: "insideTop", fill: "#e9d5ff", fontSize: 9 }} ifOverflow="hidden" />)}
          {subjectiveEpisodes.flatMap((episode) => ["start_s", "end_s"].filter((boundary) => episode[boundary] != null && episode[boundary] >= xDomain[0] && episode[boundary] <= xDomain[1])
            .map((boundary) => <ReferenceLine key={`${episode.id}-${boundary}`} yAxisId="left" x={episode[boundary]}
              stroke={episode.kind === "climax" ? "#e879f9" : "#a78bfa"} strokeWidth={1.5} strokeDasharray="3 2"
              shape={onEpisodeEdit ? (props) => <EpisodeBoundaryHandle {...props} episode={episode} boundary={boundary} domain={xDomain}
                onPreview={onEpisodePreview} onCommit={onEpisodeEdit} onStart={onEpisodeEditStart} /> : undefined} />))}
          <Tooltip content={<DocumentChartTooltip/>}
            labelFormatter={(value) => `Time ${formatTime(value)}${phaseBands.find((b) => value >= b.start && value < b.end)?.label ? ` · ${phaseBands.find((b) => value >= b.start && value < b.end).label}` : ""}`}
            formatter={(value, key) => {
              const line = lines.find((candidate) => candidate.key === key);
              return [Number(value).toFixed(line?.decimals ?? 0), line?.label || key];
            }}
            contentStyle={{
              fontSize: 10,
              borderRadius: 10,
              color: "hsl(var(--foreground))",
              background: "hsl(var(--popover))",
              borderColor: "hsl(var(--border))",
            }}
          />
          {safePlayheadS != null && (
            <ReferenceLine
              yAxisId="left"
              x={safePlayheadS}
              stroke="hsl(var(--foreground))"
              strokeWidth={1.5}
              strokeDasharray="3 2"
            />
          )}
          {lines.map((line) => (
            <Line
              key={line.key}
              yAxisId={line.axis || "left"}
              type="monotone"
              dataKey={line.key}
              name={line.key}
              stroke={line.color}
              strokeWidth={line.width || 2}
              strokeDasharray={line.dash}
              dot={false}
              connectNulls
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </DocumentChartContainer>
    </div>
  );
}

function SavedSensorState({label,state}){
  return <div className="saved-sensor-state" role={state?.error?'alert':'status'}><b>{state?.loading?`Loading ${label.toLowerCase()}…`:state?.error?`${label} could not load`:`No ${label.toLowerCase()} saved for this record`}</b>{state?.error&&<p>{state.error}</p>}{!state?.loading&&state?.retry&&<button onClick={state.retry}>Retry {label}</button>}</div>;
}

export default function VideoSyncPhysiologySidebar({
  timelineRows = [],
  playheadS = 0,
  xDomain,
  zoomWindow,
  onZoomWindowChange,
  onSeek,
  onPlay,
  bloodPressureReadings = [],
  pulseOxReadings = [],
  compact = false,
  resizable = false,
  dashboard = false,
  showWindowControls = true,
  overlays,
  optionalChannels = { spo2: true, respiration: true, motion: true },
  howl,
  civet,
  phaseSession,
  physiologicalLoad = false,
  subjectiveEpisodes = [],
  onEpisodeEdit,
  onEpisodeEditStart,
}) {
  const [episodePreview, setEpisodePreview] = useState(null);
  const displayedEpisodes = subjectiveEpisodes.map((episode) => episode.id === episodePreview?.id
    ? { ...episode, [episodePreview.boundary]: episodePreview.time } : episode);
  const [showPhaseBands, setShowPhaseBands] = useOverlayCardSetting('cardiac.phaseBands',true,Boolean(overlays));
  const phaseModel = useMemo(() => phaseSession ? (physiologicalLoad ? buildLoadEvidence(timelineRows) : buildPhaseEvidence(timelineRows, civet?.rows)) : null, [timelineRows, phaseSession, physiologicalLoad, civet?.rows]);
  const phaseBands = useMemo(() => (physiologicalLoad ? loadBandsFromPoints : phaseBandsFromPoints)(phaseModel?.points || []), [phaseModel, physiologicalLoad]);
  const normalizedRows = useMemo(() => {const evidenceByTime=new Map((phaseModel?.points||[]).map(point=>[point.t,point]));return timelineRows
    .map((row) => ({
      ...row,
      t: numberOrNull(row.time_offset_s),
      hr: positiveOrNull(row.hr),
      smoothed: positiveOrNull(row.hr_smoothed)??positiveOrNull(evidenceByTime.get(Number(row.time_offset_s))?.smooth),
      baseline: positiveOrNull(row.baseline_hr)??positiveOrNull(evidenceByTime.get(Number(row.time_offset_s))?.baseline),
      rmssd: positiveOrNull(row.hrv_rmssd_ms),
      sdnn: positiveOrNull(row.hrv_sdnn_ms),
      respiration: positiveOrNull(row.respiration_bpm),
      motion: numberOrNull(row.motion_dynamic_rms_mg) ?? numberOrNull(row.motion_peak_dynamic_mg),
    }))
    .filter((row) => row.t != null)
    .sort((left, right) => left.t - right.t);}, [timelineRows,phaseModel]);
  const safeDomain = useMemo(() => {
    const requestedStart = numberOrNull(xDomain?.[0]);
    const requestedEnd = numberOrNull(xDomain?.[1]);
    if (requestedStart != null && requestedEnd != null && requestedEnd > requestedStart) {
      return [requestedStart, requestedEnd];
    }
    const first = normalizedRows[0]?.t ?? 0;
    const last = normalizedRows[normalizedRows.length - 1]?.t ?? first + 1;
    return [first, Math.max(first + 1, last)];
  }, [normalizedRows, xDomain]);
  const visibleRows = useMemo(() => normalizedRows.filter(
    (row) => row.t >= safeDomain[0] - 5 && row.t <= safeDomain[1] + 5,
  ), [normalizedRows, safeDomain]);
  const current = useMemo(
    () => nearestEvidenceRow(normalizedRows, playheadS),
    [normalizedRows, playheadS],
  );
  const currentTime = numberOrNull(current?.time_offset_s);
  const sampleDistance = currentTime == null ? null : Math.abs(currentTime - playheadS);
  const hr = positiveOrNull(current?.hr);
  const rmssd = positiveOrNull(current?.hrv_rmssd_ms);
  const sdnn = positiveOrNull(current?.hrv_sdnn_ms);
  const respiration = positiveOrNull(current?.respiration_bpm);
  const motion = numberOrNull(current?.motion_dynamic_rms_mg)
    ?? numberOrNull(current?.motion_peak_dynamic_mg);
  const priorReading = (readings) => readings
    .map((reading) => ({ ...reading, t: numberOrNull(reading?.time_offset_s ?? reading?.time_s ?? reading?.t) }))
    .filter((reading) => reading.t != null && reading.t <= playheadS)
    .sort((left, right) => right.t - left.t)[0] || null;
  const currentBp = useMemo(() => priorReading(bloodPressureReadings), [bloodPressureReadings, playheadS]);
  const currentSpo2 = useMemo(() => priorReading(pulseOxReadings), [pulseOxReadings, playheadS]);
  const bpSystolic = positiveOrNull(currentBp?.systolic_mm_hg ?? currentBp?.systolic);
  const bpDiastolic = positiveOrNull(currentBp?.diastolic_mm_hg ?? currentBp?.diastolic);
  const spo2 = positiveOrNull(currentSpo2?.spo2_percent ?? currentSpo2?.spo2 ?? currentSpo2?.oxygen_saturation);
  const bpAge = currentBp ? Math.max(0, playheadS - Number(currentBp.t)) : null;
  const spo2Age = currentSpo2 ? Math.max(0, playheadS - Number(currentSpo2.t)) : null;
  const rrAvailable = Boolean(String(current?.rr_intervals_ms || "").trim());
  const coreReliability = hr == null ? 0 : Math.min(100, 60 + (rrAvailable ? 25 : 0) + (rmssd != null ? 15 : 0));
  const multimodalReliability = Math.min(100, Math.max(
    current?.signal_confidence_level !== "unavailable"
      ? numberOrNull(current?.signal_confidence_score) || 0
      : 0,
    (respiration != null ? 50 : 0) + (motion != null ? 35 : 0),
  ));
  const hasAutonomic = useMemo(
    () => normalizedRows.some((row) => row.rmssd != null || row.sdnn != null),
    [normalizedRows],
  );
  const hasRespirationMotion = useMemo(
    () => normalizedRows.some((row) => row.respiration != null || row.motion != null),
    [normalizedRows],
  );

  const recent=normalizedRows.filter(row=>row.t<=playheadS&&playheadS-row.t<=5).at(-1);
  const howlPoints=useMemo(()=>howlTimeline(howl?.rows||[]),[howl?.rows]);
  const availability={
    'metric-heart-rate':recent?.hr!=null,'metric-rmssd':recent?.rmssd!=null,'metric-sdnn':recent?.sdnn!=null,
    'metric-blood-pressure':bpSystolic!=null&&bpDiastolic!=null,'metric-spo2':spo2!=null,
    'metric-respiration':recent?.respiration!=null,'metric-chest-motion':recent?.motion!=null,
    cardiac:visibleRows.some(row=>row.t<=playheadS&&row.hr!=null),autonomic:visibleRows.some(row=>row.t<=playheadS&&(row.rmssd!=null||row.sdnn!=null)),
    phase:recent?.hr!=null,metrics:Boolean(recent&&(recent.hr!=null||recent.rmssd!=null||recent.sdnn!=null||recent.respiration!=null||recent.motion!=null))||currentBp!=null||currentSpo2!=null,
    civet:Boolean(civetAt(civet?.rows||[],playheadS)),howl:Boolean(howlAt(howlPoints,playheadS))||howlPoints.some(p=>p.t<=playheadS&&p.connection_state==='command'),
    respiration:recent?.respiration!=null||recent?.motion!=null,
  };
  const dataNotice=(civet?.error||howl?.error)?<div className="review-data-retry">{[[civet,'Pressure'],[howl,'Howl']].filter(([state])=>state?.error).map(([state,label])=><button key={label} type="button" onClick={state.retry}>{label} data unavailable · Retry</button>)}</div>:null;
  return (
    <MonitorMetricData.Provider value={{rows:normalizedRows,playheadS,currentBp,bloodPressureReadings,pulseOxReadings}}>{dataNotice&&(overlays?.pickerTarget?createPortal(dataNotice,overlays.pickerTarget):!overlays?dataNotice:null)}<VideoTelemetryOverlays controller={overlays} resizable={resizable} dashboard={dashboard} availability={availability} overlayEntries={[
      {id:'civet',label:'Pelvic response',child:civet?.rows?.length>0?<CivetCard rows={civet.rows} analysis={civet.analysis} sessionId={civet.sessionId} markers={[{t:phaseSession?.climax_offset_s,label:"Manual climax"}]} playheadS={playheadS} onSeek={onSeek} onPlay={onPlay} compact windowSeconds={zoomWindow}/>:<SavedSensorState label="Pressure" state={civet}/>},
      {id:'howl',label:'Howl timeline',child:howl?.rows?.length>0?<HowlTimelineCard rows={howl.rows} error={howl.error} onRetry={howl.retry} compact playheadS={playheadS} xDomain={safeDomain} onSeek={onSeek}/>:<SavedSensorState label="Howl" state={howl}/>},
    ]}>
    <section className={`${compact ? "flex h-full min-h-0 flex-col gap-1 overflow-hidden p-2" : "space-y-3 p-3"} rounded-2xl border border-primary/15 bg-gradient-to-b from-primary/[0.055] via-card to-card shadow-sm`}>
      {(!compact || !resizable) && !dashboard && <div className="flex shrink-0 items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">
            <Gauge className="h-3.5 w-3.5" />
            Physiology At Playhead
          </p>
          <p className="mt-1 text-[10px] text-muted-foreground">
            Saved telemetry synchronized to {formatTime(playheadS)}
            {sampleDistance != null && sampleDistance >= 2 ? ` · nearest sample ${sampleDistance.toFixed(1)}s away` : ""}
          </p>
        </div>
        <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/[0.08] px-2 py-1 text-right">
          <p className="text-[8px] font-semibold uppercase tracking-wider text-emerald-600">Core evidence</p>
          <p className="font-mono text-sm font-bold text-emerald-600">{coreReliability}%</p>
        </div>
      </div>}

      <div data-sidebar-section={["metrics", "Vital signs"]} className={`grid shrink-0 gap-1 ${compact ? "" : "grid-cols-2"}`}
        style={compact ? { gridTemplateColumns: "repeat(auto-fit, minmax(112px, 1fr))" } : undefined}>
        <MetricCard
          icon={HeartPulse}
          label="Heart Rate"
          change={telemetryValueChange(normalizedRows, "hr", playheadS)}
          value={hr != null ? Math.round(hr) : "--"}
          unit="bpm"
          detail={hr != null ? humanize(current?.hr_source, "Saved HR sample") : "No HR sample near this playhead"}
          tone="text-rose-500"
          compact={compact}
        />
        <MetricCard
          icon={Activity}
          label="RMSSD"
          change={telemetryValueChange(normalizedRows, "rmssd", playheadS)}
          value={rmssd != null ? rmssd.toFixed(1) : "--"}
          unit="ms"
          detail={rmssd != null ? `${humanize(current?.hrv_quality, "RR-derived")} variability` : "No RR-derived HRV at this moment"}
          tone="text-teal-500"
          compact={compact}
        />
        <MetricCard
          icon={Activity}
          label="SDNN"
          change={telemetryValueChange(normalizedRows, "sdnn", playheadS)}
          value={sdnn != null ? sdnn.toFixed(1) : "--"}
          unit="ms"
          detail={sdnn != null ? `${humanize(current?.hrv_quality, "RR-derived")} variability` : "No RR-derived SDNN at this moment"}
          tone="text-violet-500"
          compact={compact}
        />
        <MetricCard
          icon={Gauge}
          label="Blood Pressure"
          change={discreteValueChange(bloodPressureReadings, ['systolic_mm_hg', 'diastolic_mm_hg'], playheadS)}
          value={bpSystolic != null && bpDiastolic != null ? `${Math.round(bpSystolic)}/${Math.round(bpDiastolic)}` : "--"}
          unit="mmHg"
          detail={currentBp ? `${formatTime(currentBp.t)} · ${Math.round(bpAge)}s old` : "No prior BP reading in this session"}
          tone="text-orange-500"
          compact={compact}
        />
        {optionalChannels.spo2 !== false && pulseOxReadings.length > 0 && <MetricCard
          icon={Droplets}
          label="SpO2"
          change={discreteValueChange(pulseOxReadings, ['spo2_percent'], playheadS)}
          value={spo2 != null ? Math.round(spo2) : "--"}
          unit="%"
          detail={currentSpo2 ? `${formatTime(currentSpo2.t)} · ${Math.round(spo2Age)}s old` : "No prior SpO2 reading"}
          tone="text-cyan-500"
          compact={compact}
        />}
        {optionalChannels.respiration !== false && <MetricCard
          icon={Wind}
          label="Respiration"
          change={telemetryValueChange(normalizedRows, "respiration", playheadS)}
          value={respiration != null ? respiration.toFixed(1) : "--"}
          unit="/min"
          detail={respiration != null
            ? `${humanize(current?.respiration_source)} · ${humanize(current?.respiration_confidence)}`
            : humanize(current?.respiration_unavailable_reason, "No respiratory evidence recorded")}
          tone="text-sky-500"
          compact={compact}
        />}
        {optionalChannels.motion !== false && <MetricCard
          icon={Activity}
          label="Chest Motion"
          change={telemetryValueChange(normalizedRows, "motion", playheadS)}
          value={motion != null ? Math.round(motion) : "--"}
          unit="mg"
          detail={motion != null
            ? `${humanize(current?.motion_class)} · dynamic H10 acceleration`
            : "No H10 accelerometer evidence recorded"}
          tone="text-amber-500"
          compact={compact}
        />}
      </div>

      {!compact && <div className="grid grid-cols-2 gap-2 text-[9px]">
        <div className="rounded-lg border border-border bg-muted/20 px-2.5 py-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold uppercase tracking-wider text-muted-foreground">RR / HRV</span>
            <span className={rrAvailable ? "text-teal-500" : "text-muted-foreground"}>
              {rrAvailable ? "Available" : "Unavailable"}
            </span>
          </div>
        </div>
        <div className="rounded-lg border border-border bg-muted/20 px-2.5 py-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold uppercase tracking-wider text-muted-foreground">Multimodal</span>
            <span className={multimodalReliability ? "text-amber-500" : "text-muted-foreground"}>
              {multimodalReliability ? `${multimodalReliability}%` : "Unavailable"}
            </span>
          </div>
        </div>
      </div>}

      {showWindowControls && <div className="flex shrink-0 flex-wrap items-center gap-1">
        <span className="mr-1 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">Window</span>
        {[30, 60, 120, 300].map((windowSeconds) => (
          <button
            key={windowSeconds}
            type="button"
            onClick={() => onZoomWindowChange(windowSeconds)}
            className={`rounded-md px-2 py-1 text-[9px] font-semibold transition-colors ${
              zoomWindow === windowSeconds
                ? "bg-primary text-primary-foreground"
                : "border border-border bg-background text-muted-foreground hover:text-foreground"
            }`}
          >
            {windowSeconds < 60 ? `${windowSeconds}s` : `${windowSeconds / 60}m`}
          </button>
        ))}
      </div>}

      {phaseSession && <VideoSyncPhaseCard data-sidebar-section={["phase", "Phase evidence"]} timelineRows={timelineRows} session={phaseSession}
        playheadS={playheadS} xDomain={safeDomain} onSeek={onSeek} evidenceModel={phaseModel} physiologicalLoad={physiologicalLoad} />}

      <div data-sidebar-section={["cardiac", "Cardiac trend"]} className={`rounded-xl border border-border bg-background/60 ${compact ? "flex min-h-0 flex-1 flex-col p-1.5" : "p-2.5"}`}>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Cardiac Trend</p>
          {phaseSession && <button type="button" aria-pressed={showPhaseBands} onClick={() => setShowPhaseBands(!showPhaseBands)}
            className="text-[8px] text-primary">Phase bands {showPhaseBands ? "on" : "off"}</button>}
          <div className="flex gap-2 text-[8px]">
            <span className="text-primary">HR{overlays&&hr!=null?` ${Math.round(hr)} bpm`:""}</span>
            {visibleRows.some(row=>Number.isFinite(row.smoothed))&&<span className="text-pink-400">Smoothed HR</span>}
            {visibleRows.some(row=>Number.isFinite(row.baseline))&&<span className="text-slate-300">HR baseline</span>}
          </div>
        </div>
        {phaseSession && showPhaseBands && <PhaseBandLegend physiologicalLoad={physiologicalLoad} />}
        {subjectiveEpisodes.length > 0 && <p className="text-[8px] text-violet-300">N · Near climax &nbsp; C · Climax{onEpisodeEdit ? " · Drag boundary handles to edit" : ""}</p>}
        <TrendChart readable={resizable}
          subjectiveEpisodes={displayedEpisodes}
          onEpisodeEdit={onEpisodeEdit} onEpisodeEditStart={onEpisodeEditStart} onEpisodePreview={setEpisodePreview}
          phaseBands={showPhaseBands ? clipPhaseBands(phaseBands, safeDomain[0], safeDomain[1]) : []}
          rows={visibleRows}
          lines={[
            { key: "hr", label: "HR", color: "hsl(var(--primary))" },
            { key: "smoothed", label: "Smoothed HR", color: "#ec4899", width: 1.5 },
            { key: "baseline", label: "HR baseline", color: "#64748b", width: 1.25, dash: "4 3" },
          ]}
          playheadS={playheadS}
          xDomain={safeDomain}
          onSeek={onSeek}
          compact={compact}
        />
      </div>

      {hasAutonomic && (
        <div data-sidebar-section={["autonomic", "Autonomic trend"]} className={`rounded-xl border border-border bg-background/60 ${compact ? "flex min-h-0 flex-1 flex-col p-1.5" : "p-2.5"}`}>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Autonomic Trend</p>
            <div className="flex gap-2 text-[8px]">
              <span className="text-teal-500">RMSSD{overlays?` ${rmssd?.toFixed(1)??"—"}`:""}</span>
              <span className="text-violet-500">SDNN{overlays?` ${sdnn?.toFixed(1)??"—"}`:""}</span>
            </div>
          </div>
          <TrendChart readable={resizable}
            subjectiveEpisodes={displayedEpisodes}
            onEpisodeEdit={onEpisodeEdit} onEpisodeEditStart={onEpisodeEditStart} onEpisodePreview={setEpisodePreview}
            rows={visibleRows}
            lines={[
              { key: "rmssd", label: "RMSSD", color: "#14b8a6", decimals: 1 },
              { key: "sdnn", label: "SDNN", color: "#8b5cf6", decimals: 1 },
            ]}
            playheadS={playheadS}
            xDomain={safeDomain}
            onSeek={onSeek}
            compact={compact}
          />
        </div>
      )}

      {optionalChannels.civet !== false && (civet?.loading || civet?.error) && <section data-sidebar-section={["civet-status", "CIVET status"]} className="rounded-xl border border-border bg-background/60 p-3" role={civet.error ? 'alert' : 'status'}>
        <b>CIVET · Pelvic response</b>
        <p className="text-sm">{civet.error ? `Could not load saved pressure: ${civet.error}` : 'Loading saved CIVET pressure and analysis…'}</p>
        {civet.error && <button type="button" className="text-primary underline" onClick={civet.retry}>Retry CIVET</button>}
      </section>}
      {optionalChannels.civet !== false && civet?.rows?.length > 0 && <CivetCard data-sidebar-section={["civet", "Pelvic response"]} rows={civet.rows} analysis={civet.analysis} sessionId={civet.sessionId} markers={[{t:phaseSession?.climax_offset_s,label:"Manual climax"}]} playheadS={playheadS} onSeek={onSeek} onPlay={onPlay} compact={compact} windowSeconds={zoomWindow} />}
      {optionalChannels.howl && howl && <HowlTimelineCard data-sidebar-section={["howl", "Howl timeline"]} rows={howl.rows} error={howl.error} onRetry={howl.retry} compact={compact} playheadS={playheadS} xDomain={safeDomain} onSeek={onSeek} />}

      {hasRespirationMotion && (optionalChannels.respiration !== false || optionalChannels.motion !== false) ? (
        <div data-sidebar-section={["respiration", "Respiration and motion"]} className={`rounded-xl border border-border bg-background/60 ${compact ? "flex min-h-0 flex-1 flex-col p-1.5" : "p-2.5"}`}>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Respiration & Motion</p>
            <div className="flex gap-2 text-[8px]">
              <span className="text-sky-500">Breaths/min</span>
              <span className="text-amber-500">Motion mg</span>
            </div>
          </div>
          <TrendChart readable={resizable}
            rows={visibleRows}
            lines={[
              optionalChannels.respiration !== false && { key: "respiration", label: "Respiration", color: "#0ea5e9", decimals: 1 },
              optionalChannels.motion !== false && { key: "motion", label: "Chest motion", color: "#f59e0b", axis: "right" },
            ].filter(Boolean)}
            playheadS={playheadS}
            xDomain={safeDomain}
            onSeek={onSeek}
            rightAxis
            compact={compact}
          />
        </div>
      ) : !compact ? (
        <div className="rounded-xl border border-dashed border-border bg-muted/15 p-3">
          <p className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5" />
            Raw Sensor Evidence
          </p>
          <p className="mt-1.5 text-[10px] leading-relaxed text-muted-foreground">
            This recording contains no saved H10 accelerometer or respiratory estimate. Sarah leaves these channels blank rather than inventing movement or breathing.
          </p>
        </div>
      ) : null}
    </section>
    </VideoTelemetryOverlays></MonitorMetricData.Provider>
  );
}
