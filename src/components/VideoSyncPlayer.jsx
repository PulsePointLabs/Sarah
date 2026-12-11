import ReviewEpisodeStatus from './ReviewEpisodeStatus.jsx';
import {visualCameraAreas,visualCameraScope,visualArea} from '../lib/visualAnatomy.js';
import {buildMarkedReviewEvidence,markedReviewPrompt,MARKED_REVIEW_SCHEMA} from '../lib/visualMarkedReview.js';
import {useReviewDisplayBack} from '../hooks/useReviewDisplayBack.js';
import {createVideoPlaybackBuffer} from '../lib/videoPlaybackBuffer.js';
import {buildSarahPersonalityPrompt,readSarahPersonalitySettings} from '../utils/sarahPersonality.js';
import {createReviewMicrophone,reviewMicrophoneMeter} from '../lib/reviewMicrophone.js';
import VideoReviewDisplayControls from './VideoReviewDisplayControls.jsx';
import VideoEventContextCard from "./VideoEventContextCard.jsx";
import {useOverlayCardSetting} from './VideoOverlayPreferences.jsx';
import VisualEventMarkup,{VisualEventSummary,VisualVideoOverlay} from './VisualEventMarkup.jsx';
import {capturePresentedVisualFrame,captureVisualFrame,captureVisualSource,selectVisualAnnotationView} from '../lib/visualEventAnnotation.js';
import AnatomyEvidenceReview from "./AnatomyEvidenceReview.jsx";
import TelemetryPickerMenu from './TelemetryPickerMenu.jsx';
import StackedVideoViews from './StackedVideoViews.jsx';
import { useVideoTelemetryOverlays } from './VideoTelemetryOverlays.jsx';
import VideoPhaseVoice from "./VideoPhaseVoice.jsx";
import { useVideoPhaseAnnouncements } from "../hooks/useVideoPhaseAnnouncements.js";
import { useCivetTimeline } from "../hooks/useCivet.js";
import { useTelemetryWindow } from "../hooks/useTelemetryWindow.js";
import "./dualMonitor.css";
import VideoLinkRecovery from "./VideoLinkRecovery.jsx";
import LinkedLocalVideoManager from "./LinkedLocalVideoManager.jsx";
import PlaybackPreparationStatus from "./PlaybackPreparationStatus.jsx";
import { useHowlTimeline } from '../hooks/useHowlTimeline.js';
import { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import { videoShortcutCode } from "../lib/videoKeyboard.js";
import { sidebarLimits, sidebarWidth, isFocusShortcut } from "../lib/fullTelemetryLayout.js";
import { useSubjectiveEpisodes } from "../hooks/useSubjectiveEpisodes.js";
import { DEFAULT_VIDEO_VIEW, changeVideoView } from '../lib/videoViewport.js';
import { toggleSubjectiveEpisode, editSubjectiveEpisode } from "../lib/subjectiveNearClimax.js";
import SubjectiveNearClimaxEpisodes from "./SubjectiveNearClimaxEpisodes";
import { Play, Pause, Video, ChevronDown, ChevronUp, ChevronLeft, ChevronRight, Pencil, Trash2, Plus, Check, X, SkipBack, SkipForward, Mic, MicOff, ArrowUp, ArrowDown, Minus, Sparkles, Maximize2, Minimize2, Heart, Activity, Wind, Move } from "lucide-react";
import { Slider } from "@/components/ui/slider";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { EVENT_CATEGORIES, EXPLORATION_EVENT_CATEGORIES, normalizeCategoryArray } from "./session-form/EventTimelineSection";
import { base44 } from "@/api/base44Client";
import SavedMotionSummaryCard from "./SavedMotionSummaryCard";
import ClimaxMotionSnapshotCard from "./ClimaxMotionSnapshotCard";
import MotionPlaybackReadout from "./MotionPlaybackReadout";
import VideoSyncPhysiologySidebar from "./VideoSyncPhysiologySidebar";
import { getMotionEvidenceSummary } from "@/utils/sessionMotionEvidence";
import { smoothReviewDictation, mergeReviewDictation } from "../lib/reviewDictation.js";
import { isSarahNativeShell } from "@/lib/mobileApiBase";
import { readSttProviderPreference } from "@/lib/sttSettings";
import { bloodPressureReadingsFromSession, pulseOxReadingsFromSession } from "@/lib/sessionContext";
import { normalizeTimedReadings } from "@/lib/telemetryTheater";
import { listBackgroundJobs, startBackgroundJob, waitForBackgroundJob } from "@/lib/backgroundJobs";
import {
  getVideoSyncCorrection,
  preferredMasterFeedKey,
  mediaTimeToSessionTime,
  sessionTimeToMediaTime,
} from "@/lib/videoSyncClock";
import { formatManualAnnotationReviewText } from "@/lib/manualAnnotationReviewText";
import { manualAnnotationReport } from "@/lib/manualAnnotationReport";
import { savedAnnotationReview, annotationTimelineEntries, manualReviewEventKey, normalizeReviewCameraRole, missingManualAnnotationEvents, buildManualReviewBackfillPlan, annotationCameraFromFeed, filterAnnotationTimeline, annotationReviewFeed } from "@/lib/manualAnnotationFrameCoverage";

function getCategoryMeta(value) {
  return [...EVENT_CATEGORIES, ...EXPLORATION_EVENT_CATEGORIES].find((c) => c.value === value) || EVENT_CATEGORIES[EVENT_CATEGORIES.length - 1];
}

function fmtMmSs(totalSeconds) {
  const v = Math.round(Number(totalSeconds));
  const m = Math.floor(v / 60);
  const s = v % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function fmtSignedMmSs(totalSeconds) {
  const value = Number(totalSeconds) || 0;
  return `${value < 0 ? "-" : ""}${fmtMmSs(Math.abs(value))}`;
}

const EVENT_COLORS = [
  "#f59e0b", "#a855f7", "#10b981", "#f43f5e", "#0ea5e9",
  "#fb923c", "#84cc16", "#e879f9", "#34d399", "#f87171",
];

const AI_EVENT_TAGS = {
  physical_finding: { label: "Physical finding", color: "#10b981" },
  physiological_observation: { label: "Physiology", color: "#14b8a6" },
  stimulation_action: { label: "Stimulation action", color: "#3b82f6" },
  stimulation_change: { label: "Stim change", color: "#06b6d4" },
  instrumentation_action: { label: "Instrumentation", color: "#0ea5e9" },
  instrumentation_change: { label: "Instrument change", color: "#06b6d4" },
  sensation_report: { label: "Sensation", color: "#a855f7" },
  position_or_comfort: { label: "Position/comfort", color: "#f59e0b" },
  comfort_or_tolerance: { label: "Comfort/tolerance", color: "#f59e0b" },
  equipment_or_setup: { label: "Equipment", color: "#64748b" },
  other_context: { label: "Other context", color: "#94a3b8" },
};

const SESSION_AI_EVENT_TAGS = [
  "physical_finding",
  "physiological_observation",
  "stimulation_action",
  "stimulation_change",
  "sensation_report",
  "position_or_comfort",
  "equipment_or_setup",
  "other_context",
];
const EXPLORATION_AI_EVENT_TAGS = [
  "physical_finding",
  "physiological_observation",
  "instrumentation_action",
  "instrumentation_change",
  "sensation_report",
  "position_or_comfort",
  "comfort_or_tolerance",
  "equipment_or_setup",
  "other_context",
];
const VALID_AI_EVENT_TAGS = new Set(Object.keys(AI_EVENT_TAGS));
const EVENT_FILTERS = [
  { key: "ai_generated", label: "AI Generated", matches: (ev) => isAIGeneratedAnnotation(ev) },
  { key: "non_ai", label: "Non-AI", matches: (ev) => !isAIGeneratedAnnotation(ev) },
  { key: "stimulation", label: "Stimulation", matches: (ev) => normalizeCategoryArray(ev.category).includes("stimulation") || (ev.annotation_tags || []).includes("stimulation_action") },
  { key: "stimulation_change", label: "Stimulation Change", matches: (ev) => (ev.annotation_tags || []).includes("stimulation_change") || normalizeCategoryArray(ev.category).some((cat) => cat.includes("stimulation_")) },
  { key: "physical", label: "Physical", matches: (ev) => normalizeCategoryArray(ev.category).includes("physical") || (ev.annotation_tags || []).includes("physical_finding") },
  { key: "movement", label: "Movement", matches: (ev) => ev.source === "motion_derived" || (ev.annotation_tags || []).some((tag) => ["lower_body", "movement", "motion_derived"].includes(tag)) || normalizeCategoryArray(ev.category).includes("movement_observed") },
  { key: "physiology", label: "Physiology", matches: (ev) => (ev.annotation_tags || []).includes("physiological_observation") },
  { key: "sensation", label: "Sensation", matches: (ev) => normalizeCategoryArray(ev.category).includes("sensation") || (ev.annotation_tags || []).includes("sensation_report") },
  { key: "context", label: "Context", matches: (ev) => (ev.annotation_tags || []).some((tag) => ["position_or_comfort", "equipment_or_setup", "other_context"].includes(tag)) },
];
const VISUAL_SNAPSHOT_FILTERS = [
  { key: "penis", label: "Penis", terms: /\b(penis|penile|shaft|glans|foreskin|erection|erect|engorg)/i },
  { key: "scrotum", label: "Scrotum", terms: /\b(scrot|testic|rugae)/i },
  { key: "feet", label: "Feet", terms: /\b(feet|foot|toe|toes|heel|plantar|sole)/i },
  { key: "legs", label: "Legs", terms: /\b(leg|legs|thigh|thighs|knee|knees|calf|calves|ankle)/i },
  { key: "abdomen", label: "Abdomen", terms: /\b(abdomen|abdominal|belly)/i },
  { key: "torso", label: "Torso", terms: /\b(torso|trunk|chest|shoulder|back|pelvis|pelvic|breath|respirat)/i },
  { key: "skin", label: "Skin", terms: /\b(skin|flush|flushing|color|pallor|mottl|sheen|sweat)/i },
];
const VIDEO_FEED_SLOTS = [
  { key: "composite", label: "Composite / Picture-in-Picture", description: "Current single-video workflow with all views already combined." },
  { key: "main", label: "Main Focus Camera", description: "Primary close view used for the main review angle." },
  { key: "lower_body", label: "Feet / Lower Body Camera", description: "Separate feet, legs, and pelvis view." },
  { key: "lateral", label: "Lateral Angle", description: "Optional side-angle context view." },
];

function blankVideoFeeds() {
  return Object.fromEntries(VIDEO_FEED_SLOTS.map((feed) => [feed.key, {
    label: feed.label,
    fileName: "",
    src: null,
    localPath: "",
    timelineOffsetSeconds: 0,
    preparing: false,
    playbackError: "",
  }]));
}

function inferLinkedVideoFeedKey(video) {
  if (VIDEO_FEED_SLOTS.some(slot=>slot.key===video?.cameraRole)) return video.cameraRole;
  const text = `${video?.label || ""} ${video?.filename || ""} ${video?.path || ""}`.toLowerCase();
  if (/\b(feet|foot|toe|toes|heel|heels|lower[-_\s]?body|legs?|pelvis)\b/.test(text)) return "lower_body";
  if (/\b(main|focus|primary|close|genital|penis|shaft|glans|meatus)\b/.test(text)) return "main";
  if (/\b(side|lateral|angle)\b/.test(text)) return "lateral";
  if (/\b(composite|pip|picture[-_\s]?in[-_\s]?picture|obs)\b/.test(text)) return "composite";
  return "";
}

function assignLinkedVideosToFeeds(videos = []) {
  const fallbackSlots = ["composite", "lower_body", "main", "lateral"];
  const usedSlots = new Set();
  return videos.slice(0, VIDEO_FEED_SLOTS.length).map((video) => {
    const preferred = inferLinkedVideoFeedKey(video);
    const slotKey = preferred && !usedSlots.has(preferred)
      ? preferred
      : fallbackSlots.find((slot) => !usedSlots.has(slot));
    usedSlots.add(slotKey);
    return { video, slotKey };
  }).filter((assignment) => assignment.slotKey);
}

// Nearest HR from sorted chart data
function nearestHR(chartData, time_s) {
  if (!chartData.length) return null;
  let best = chartData[0];
  let bestDist = Math.abs(chartData[0].t - time_s);
  for (const pt of chartData) {
    const d = Math.abs(pt.t - time_s);
    if (d < bestDist) { bestDist = d; best = pt; }
  }
  return Math.round(best.hr);
}

function numberOrNull(value) {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function positiveOrNull(value) {
  const parsed = numberOrNull(value);
  return parsed != null && parsed > 0 ? parsed : null;
}

function nearestTelemetryRow(rows, timeS) {
  if (!rows.length) return null;
  return rows.reduce((best, row) => (
    Math.abs(Number(row.time_offset_s) - timeS) < Math.abs(Number(best.time_offset_s) - timeS)
      ? row
      : best
  ), rows[0]);
}

function humanizeTelemetryValue(value, fallback = "--") {
  const text = String(value || "").trim();
  if (!text || text === "unavailable") return fallback;
  return text.replaceAll("_", " ").replace(/\b\w/g, (character) => character.toUpperCase());
}

function playbackPhaseAt(session, row, playheadS, isExploration) {
  if (isExploration) {
    return {
      label: humanizeTelemetryValue(row?.multimodal_state, "Body exploration"),
      tone: "border-cyan-300/30 bg-cyan-400/15 text-cyan-100",
    };
  }

  const preClimax = numberOrNull(session?.pre_climax_offset_s);
  const climax = numberOrNull(session?.climax_offset_s);
  const recovery = numberOrNull(session?.recovery_offset_s);
  const delta = numberOrNull(row?.elevated_delta);
  const hasSavedPhaseMarkers = preClimax != null || climax != null || recovery != null;
  if (recovery != null && playheadS >= recovery) {
    return { label: "Recovery", tone: "border-sky-300/30 bg-sky-400/15 text-sky-100" };
  }
  if (climax != null && Math.abs(playheadS - climax) <= 12) {
    return { label: "Climax window", tone: "border-rose-300/35 bg-rose-500/20 text-rose-100" };
  }
  if (climax != null && playheadS > climax) {
    return { label: "Post-climax", tone: "border-violet-300/30 bg-violet-400/15 text-violet-100" };
  }
  if (preClimax != null && playheadS >= preClimax) {
    return { label: "Near climax", tone: "border-fuchsia-300/35 bg-fuchsia-500/20 text-fuchsia-100" };
  }
  if (delta != null && delta >= 8) {
    return { label: "Strong build", tone: "border-amber-300/35 bg-amber-400/20 text-amber-100" };
  }
  if (delta != null && delta >= 3) {
    return { label: "Building", tone: "border-amber-300/30 bg-amber-400/15 text-amber-100" };
  }
  if (!hasSavedPhaseMarkers && delta == null) {
    return { label: "Phase unavailable", tone: "border-white/20 bg-white/10 text-white/70" };
  }
  return { label: "Baseline / early build", tone: "border-emerald-300/30 bg-emerald-400/15 text-emerald-100" };
}

function FullscreenTelemetryBar({ row, playheadS, session, isExploration, position, barRef, onPointerDown, onPointerMove, onPointerUp, onReset }) {
  const hr = positiveOrNull(row?.hr_smoothed) || positiveOrNull(row?.hr);
  const baseline = positiveOrNull(row?.baseline_hr);
  const delta = numberOrNull(row?.elevated_delta) ?? (hr != null && baseline != null ? hr - baseline : null);
  const rmssd = positiveOrNull(row?.hrv_rmssd_ms);
  const respiration = positiveOrNull(row?.respiration_bpm);
  const motion = humanizeTelemetryValue(row?.motion_class);
  const sampleTime = numberOrNull(row?.time_offset_s);
  const sampleDistance = sampleTime == null ? null : Math.abs(sampleTime - playheadS);
  const phase = playbackPhaseAt(session, row, playheadS, isExploration);

  const metrics = [
    { icon: Heart, label: "Heart rate", value: hr != null ? Math.round(hr) : "--", unit: "bpm", tone: "text-rose-200", fill: true },
    { icon: Activity, label: "From baseline", value: delta != null ? `${delta >= 0 ? "+" : ""}${Math.round(delta)}` : "--", unit: "bpm", tone: "text-amber-200" },
    { icon: Activity, label: "RMSSD", value: rmssd != null ? rmssd.toFixed(1) : "--", unit: "ms", tone: "text-teal-200" },
    { icon: Wind, label: "Respiration", value: respiration != null ? respiration.toFixed(1) : "--", unit: "/min", tone: "text-sky-200" },
    { icon: Move, label: "Motion", value: motion, unit: "", tone: "text-violet-200" },
  ];

  return (
    <div
      ref={barRef}
      className="absolute z-[55] w-[min(42rem,calc(100%-2rem))] select-none overflow-hidden rounded-2xl border border-white/20 bg-[rgba(7,12,18,0.82)] text-white shadow-[0_18px_50px_rgba(0,0,0,0.48)] backdrop-blur-xl"
      style={{ left: position.x, top: position.y, touchAction: "none" }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={onReset}
      role="group"
      aria-label="Movable fullscreen physiology telemetry"
      title="Drag to move · double-click to reset"
    >
      <div className="flex cursor-grab items-center justify-between gap-3 border-b border-white/10 px-3 py-2 active:cursor-grabbing">
        <div className="flex min-w-0 items-center gap-2">
          <Move className="h-3.5 w-3.5 shrink-0 text-white/55" />
          <span className="text-[9px] font-bold uppercase tracking-[0.18em] text-white/60">Physiology</span>
          <span className="font-mono text-[10px] text-white/75">{fmtMmSs(playheadS)}</span>
          {sampleDistance != null && sampleDistance >= 2 && (
            <span className="truncate text-[9px] text-white/45">sample {sampleDistance.toFixed(1)}s away</span>
          )}
        </div>
        <span className={`shrink-0 rounded-full border px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.14em] ${phase.tone}`}>
          {phase.label}
        </span>
      </div>
      <div className="grid grid-cols-2 divide-x divide-y divide-white/10 sm:grid-cols-5 sm:divide-y-0">
        {metrics.map((metric) => {
          const Icon = metric.icon;
          return (
            <div key={metric.label} className="min-w-0 px-3 py-2.5">
              <div className="flex items-center gap-1.5 text-[8px] font-semibold uppercase tracking-[0.12em] text-white/50">
                <Icon className={`h-3 w-3 ${metric.tone} ${metric.fill ? "fill-current" : ""}`} />
                <span className="truncate">{metric.label}</span>
              </div>
              <p className={`mt-1 truncate font-mono text-lg font-bold leading-none ${metric.tone}`}>
                {metric.value}
                {metric.unit && metric.value !== "--" && <span className="ml-1 text-[9px] font-semibold text-white/55">{metric.unit}</span>}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// Events within ±windowSec of a playhead position
function _nearbyEvents(events, currentSec, windowSec = 30) {
  return events
    .map((ev, i) => ({ ev, i, dist: Math.abs(ev.time_s - currentSec) }))
    .filter(({ dist }) => dist <= windowSec)
    .sort((a, b) => a.dist - b.dist);
}

function CategorySelector({ selected, onChange, categories }) {
  const toggle = (val) => {
    onChange(selected.includes(val) ? selected.filter((v) => v !== val) : [...selected, val]);
  };
  return (
    <div className="flex flex-wrap gap-1">
      {categories.map((c) => {
        const active = selected.includes(c.value);
        return (
          <button key={c.value} type="button" onClick={() => toggle(c.value)}
            className="text-[9px] px-1.5 py-0.5 rounded-full border font-medium transition-all"
            style={active
              ? { background: c.color, color: "#fff", borderColor: c.color }
              : { background: c.color + "18", color: c.color, borderColor: c.color + "44" }
            }>{c.label}</button>
        );
      })}
    </div>
  );
}

function AnnotationTagPill({ value }) {
  const meta = AI_EVENT_TAGS[value];
  if (!meta) return null;
  return (
    <span
      className="inline-flex items-center rounded-full px-1.5 py-0 text-[8px] font-medium"
      style={{ background: meta.color + "1f", color: meta.color, border: `1px solid ${meta.color}40` }}
    >
      {meta.label}
    </span>
  );
}

function ManualNoteSarahRead({ review, pending = false, compact = false, cameraLabel, onReview }) {
  if (!review && !pending && !onReview) return null;
  const { summary, findings } = manualAnnotationReport(review || {});
  const visibleFindings = findings.slice(0, compact ? 2 : 3);
  return (
    <div onClick={(event) => event.stopPropagation()} className="mt-2 rounded-md border border-primary/20 bg-primary/[0.06] px-2.5 py-2 text-left">
      <div className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-wider text-primary">
        <Sparkles className={`h-3 w-3 ${pending ? "animate-pulse" : ""}`} /> Sarah&apos;s ±5s read
      </div>
      <p className="mt-1 text-[10px] text-muted-foreground">{review?.source_video?.label || review?.source_video_role || cameraLabel || "Selected camera"} · visual review</p>
      {pending ? (
        <p className="mt-1 text-[10px] leading-snug text-muted-foreground">Reviewing the full ±5-second window…</p>
      ) : (
        <>
          {summary && <p className="mt-1 text-[10px] leading-snug text-foreground/85">{summary}</p>}
          {!summary && findings.length === 0 && <p className="mt-1 text-[10px] leading-snug text-muted-foreground">{review
            ? "No report text was saved for this review. Use Review again to generate it."
            : "No saved review for this note on the selected camera."}</p>}
          {review?.sampled_frames?.length > 0 && <p className="mt-1 text-[10px] text-muted-foreground">Reviewed: {fmtMmSs(review.analyzed_window?.start_s ?? Math.min(...review.sampled_frames.map((frame) => Number(frame.recordTimeSeconds))))}–{fmtMmSs(review.analyzed_window?.end_s ?? Math.max(...review.sampled_frames.map((frame) => Number(frame.recordTimeSeconds))))}</p>}
          {review?.coverage_status === "fully_reused" && findings.length > 0 && <p className="mt-1 text-[10px] text-muted-foreground">Saved observations from this camera</p>}
          {visibleFindings.length > 0 && (
            <div className="mt-1.5 space-y-1 border-t border-primary/10 pt-1.5">
              {visibleFindings.map((finding, index) => (
                <p key={`${finding.anatomical_area || "finding"}-${finding.evidence_time_s || index}`} className="text-[10px] leading-snug text-foreground/75">
                  <span className="font-semibold text-primary/90">{finding.anatomical_area || "Visible finding"}:</span>{" "}
                  {(finding.evidence_status === "candidate" || finding.confidence === "low") && <span className="text-muted-foreground">Possible · </span>}{formatManualAnnotationReviewText(finding.observation)}
                </p>
              ))}
              {findings.length > visibleFindings.length && (
                <p className="text-[9px] text-muted-foreground">+{findings.length - visibleFindings.length} more finding{findings.length - visibleFindings.length === 1 ? "" : "s"} in anatomy & images</p>
              )}
            </div>
          )}
          {review && <AnatomyEvidenceReview findings={[...findings,...(review.anatomy_checklist || [])]} frames={review.sampled_frames || []} role={review.source_video_role || review.source_video?.role || "main"} />}
          {onReview && <button type="button" onClick={onReview} className="mt-2 text-[10px] font-semibold text-primary underline">{review ? "Review again" : "Review this camera"}</button>}
        </>
      )}
    </div>
  );
}

function visualSnapshotSearchText(snapshot = {}) {
  return [
    snapshot.summary,
    ...(snapshot.findings || []).flatMap((item) => [item.anatomical_area, item.observation]),
    ...(snapshot.significant_changes || []).flatMap((item) => [item.anatomical_area, item.label, item.direction]),
  ].filter(Boolean).join(" ");
}

function snapshotCameraKey(snapshot = {}) {
  const role = String(snapshot.source_video_role || snapshot.source_video?.role || "main");
  return role === "feet" ? "lower_body" : role;
}

function formatAuditLabel(value, fallback = "") {
  const text = String(value || fallback || "").trim();
  if (!text) return "";
  return text
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function readableAuditState(value, { hideDefault = false } = {}) {
  const text = String(value || "").trim().toLowerCase();
  if (hideDefault && ["none", "flat", "baseline", "relaxed", "uncertain", "unknown"].includes(text)) return "";
  return text && !["unassessable", "unclear", "uncertain", "unknown", "neutral", "stable"].includes(text)
    ? formatAuditLabel(text)
    : "";
}

function footAuditLabel(side, suffix) {
  const normalizedSide = String(side || "").trim().toLowerCase();
  const foot = normalizedSide === "left" || normalizedSide === "right" ? formatAuditLabel(normalizedSide) : "Foot";
  return `${foot} ${suffix}`;
}

const FEET_LANE_FORBIDDEN_RE = /\b(?:penis|penile|genital(?:s)?|scrot(?:um|al)?|glans|shaft|foreskin|sleeve|hand(?:s)?|grip|stroke|cadence|erect(?:ion|ile)?|stimulati(?:on|ng)|masturbat\w*|device)\b/i;
const FEET_LANE_AREA_RE = /\b(?:feet?|toes?|soles?|ankles?|heels?|calves?|knees?|thighs?|legs?|lower body|lower limbs?|pelvis|pelvic|hips?|glute)/i;
const AMBIGUOUS_SINGLE_FOOT_RE = /\b(?:one|other|nearer|farther)\s+foot\b|\b(?:one|other)\s+sole\b/i;

function isFeetLaneDisplayItem(item = {}) {
  const text = [item.anatomical_area, item.label, item.observation].filter(Boolean).join(" ");
  return FEET_LANE_AREA_RE.test(text) && !FEET_LANE_FORBIDDEN_RE.test(text) && !AMBIGUOUS_SINGLE_FOOT_RE.test(text);
}

function feetLaneDisplaySummary(value = "") {
  return formatManualAnnotationReviewText(value)
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => !FEET_LANE_FORBIDDEN_RE.test(sentence) && !AMBIGUOUS_SINGLE_FOOT_RE.test(sentence))
    .join(" ")
    .trim();
}

function SnapshotChangeBadge({ change }) {
  const direction = String(change?.direction || "stable");
  const high = String(change?.confidence || "").toLowerCase() === "high";
  const styles = {
    increasing: high ? "border-rose-400/60 bg-rose-500/15 text-rose-300" : "border-amber-400/40 bg-amber-500/10 text-amber-300",
    new: high ? "border-rose-400/60 bg-rose-500/15 text-rose-300" : "border-amber-400/40 bg-amber-500/10 text-amber-300",
    decreasing: high ? "border-sky-400/60 bg-sky-500/15 text-sky-300" : "border-cyan-400/40 bg-cyan-500/10 text-cyan-300",
    released: high ? "border-sky-400/60 bg-sky-500/15 text-sky-300" : "border-cyan-400/40 bg-cyan-500/10 text-cyan-300",
    stable: "border-slate-400/35 bg-slate-500/10 text-slate-300",
  };
  const Icon = ["increasing", "new"].includes(direction) ? ArrowUp : ["decreasing", "released"].includes(direction) ? ArrowDown : Minus;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${styles[direction] || styles.stable}`}>
      <Icon className="h-3 w-3" />
      {formatAuditLabel(change.anatomical_area, "Body state")}: {change.label}
      {high && <span className="ml-0.5 text-[8px] uppercase tracking-wide opacity-75">strong</span>}
    </span>
  );
}

function VisualSnapshotCard({ snapshot, priorSnapshot, onSeek, onCompare }) {
  const nearest = snapshot?.telemetry?.nearest || {};
  const isFeetLane = snapshotCameraKey(snapshot) === "lower_body";
  const changes = (Array.isArray(snapshot?.significant_changes) ? snapshot.significant_changes : [])
    .filter((change) => !isFeetLane || isFeetLaneDisplayItem(change));
  const findings = (Array.isArray(snapshot?.findings) ? snapshot.findings : [])
    .filter((finding) => !isFeetLane || isFeetLaneDisplayItem(finding));
  const technique = snapshot?.technique_state || {};
  const bodyResponse = snapshot?.body_response || {};
  const footStates = (Array.isArray(snapshot?.foot_states) ? snapshot.foot_states : [])
    .filter((foot) => !isFeetLane || ["left", "right"].includes(String(foot?.side || "").toLowerCase()));
  const summary = isFeetLane ? feetLaneDisplaySummary(snapshot.summary) : formatManualAnnotationReviewText(snapshot.summary);
  const auditStates = [
    ...(!isFeetLane ? [
      ["Cadence", readableAuditState(technique.cadence)],
      ["Coverage", readableAuditState(technique.shaft_coverage)],
      ["Grip", readableAuditState(technique.grip)],
    ] : []),
    ["Body tension", readableAuditState(bodyResponse.overall_tension)],
    ["Breathing", readableAuditState(bodyResponse.respiration_visible)],
    ["Pelvis", readableAuditState(bodyResponse.pelvic_state)],
    ...footStates.flatMap((foot) => [
      [footAuditLabel(foot.side, "heel"), readableAuditState(foot.heel, { hideDefault: true })],
      [footAuditLabel(foot.side, "knee"), readableAuditState(foot.knee)],
      [footAuditLabel(foot.side, "oscillation"), readableAuditState(foot.oscillation, { hideDefault: true })],
    ]),
  ].filter(([, value]) => value);
  return (
    <article className={`grid gap-3 rounded-xl border p-3 sm:grid-cols-[160px_1fr] ${snapshot.possible_near_climax ? "border-rose-400/50 bg-rose-500/[0.06]" : "border-border bg-muted/15"}`}>
      <button type="button" onClick={onSeek} className="group relative aspect-video self-start overflow-hidden rounded-lg border border-border bg-black text-left">
        {snapshot.thumbnail_url ? (
          <img src={snapshot.thumbnail_url} alt={`Visual checkpoint at ${fmtMmSs(snapshot.time_s)}`} className="h-full w-full object-contain transition-transform group-hover:scale-[1.02]" />
        ) : <div className="flex aspect-video items-center justify-center text-xs text-white/60">No thumbnail</div>}
        <span className="absolute bottom-1 left-1 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">{fmtMmSs(snapshot.time_s)}</span>
      </button>
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {!isFeetLane && snapshot.possible_near_climax && <span className="rounded-full border border-rose-400/50 bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-rose-400">Possible near climax</span>}
          {changes.map((change, index) => <SnapshotChangeBadge key={`${change.anatomical_area}-${change.direction}-${index}`} change={change} />)}
        </div>
        {(snapshot.comparison_frame?.url || priorSnapshot?.thumbnail_url) && (
          <button type="button" onClick={onCompare} className="rounded-md border border-primary/30 bg-primary/10 px-2 py-1 text-[10px] font-semibold text-primary hover:bg-primary/20">
            Compare prior checkpoint · {fmtMmSs(Number(snapshot.comparison_frame?.recordTimeSeconds ?? priorSnapshot?.time_s ?? Math.max(0, snapshot.time_s - 10)))}
          </button>
        )}
        {summary && <p className="text-sm leading-relaxed text-foreground/90">{summary}</p>}
        {findings.length > 0 && (
          <div className="grid gap-1.5 lg:grid-cols-2">
            {findings.map((finding, index) => (
              <p key={`${finding.anatomical_area}-${index}`} className="text-xs leading-relaxed text-foreground/75">
                <span className="font-semibold text-primary">{formatAuditLabel(finding.anatomical_area, "Visible change")}:</span> {formatManualAnnotationReviewText(finding.observation)}
              </p>
            ))}
          </div>
        )}
        {auditStates.length > 0 && (
          <div className="flex flex-wrap gap-1.5 border-t border-border/60 pt-2">
            {auditStates.map(([label, value]) => (
              <span key={`${label}:${value}`} className="rounded-full border border-primary/20 bg-primary/[0.06] px-2 py-0.5 text-[10px] font-medium text-primary/90">
                {label}: {value}
              </span>
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-x-3 gap-y-1 border-t border-border/60 pt-2 font-mono text-[10px] text-muted-foreground">
          <span>{nearest.hr_bpm != null ? `HR ${nearest.hr_bpm} bpm` : "HR unavailable"}</span>
          <span>{nearest.hrv_rmssd_ms != null ? `RMSSD ${Number(nearest.hrv_rmssd_ms).toFixed(1)} ms` : "HRV unavailable"}</span>
          {nearest.respiration_bpm > 0 && <span>Resp {Number(nearest.respiration_bpm).toFixed(1)}/min</span>}
          {nearest.motion_class && nearest.motion_class !== "unavailable" && <span>Motion {nearest.motion_class}</span>}
        </div>
        {snapshot.possible_near_climax && snapshot.near_climax_reason && <p className="text-[11px] leading-relaxed text-rose-300/90">{snapshot.near_climax_reason}</p>}
      </div>
    </article>
  );
}

function MotionDerivedBadge({ event }) {
  if (event?.verification_status === "reviewed_verified") {
    return (
      <span className="inline-flex items-center rounded-full border border-emerald-400/30 bg-emerald-400/10 px-1.5 py-0 text-[8px] font-medium text-emerald-300">
        Verified
      </span>
    );
  }
  if (event?.verification_status === "reviewed_adjusted") {
    return (
      <span className="inline-flex items-center rounded-full border border-amber-400/30 bg-amber-400/10 px-1.5 py-0 text-[8px] font-medium text-amber-300">
        Reviewed / adjusted
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-primary/30 bg-primary/10 px-1.5 py-0 text-[8px] font-medium text-primary">
      Motion-derived
    </span>
  );
}

function normalizeTagResult(result, categoryOptions, annotationTagOptions) {
  const validEventCategories = new Set(categoryOptions.map((category) => category.value));
  const validAnnotationTags = new Set(annotationTagOptions);
  const categories = (Array.isArray(result?.categories) ? result.categories : [])
    .filter((cat) => validEventCategories.has(cat));
  const annotationTags = (Array.isArray(result?.annotation_tags) ? result.annotation_tags : [])
    .filter((tag) => validAnnotationTags.has(tag));
  return {
    categories: categories.length ? [...new Set(categories)] : ["other"],
    annotation_tags: annotationTags.length ? [...new Set(annotationTags)] : ["other_context"],
    rationale: typeof result?.rationale === "string" ? result.rationale.slice(0, 180) : "",
  };
}

function getAnnotationTags(ev) {
  const tags = Array.isArray(ev?.annotation_tags) ? ev.annotation_tags : [];
  return tags.filter((tag) => VALID_AI_EVENT_TAGS.has(tag));
}

function isAIGeneratedAnnotation(ev) {
  return ev?.source === "ai_video_pass"
    || ev?.source === "ai_audio_pass"
    || ev?.ai_generated === true
    || ev?.annotation_origin === "ai"
    || ev?.ai_annotation?.source === "sarah_video_pass"
    || ev?.ai_annotation?.source === "sarah_audio_pass"
    || Boolean(ev?.audio_review);
}

function AIGeneratedBadge() {
  return (
    <span className="inline-flex items-center rounded-full border border-primary/30 bg-primary/10 px-1.5 py-0.5 text-[8px] font-semibold uppercase tracking-wide text-primary">
      AI
    </span>
  );
}

function heuristicTagEventNote(note, isExploration) {
  const text = String(note || "").toLowerCase();
  const categories = new Set();
  const annotationTags = new Set();

  if (isExploration) {
    if (/\b(foley|catheter|insert|insertion|remove|removal|sound|sounding|dilator|meatus|urethra|urethral|balloon|advance|withdraw|instrument|probe|device|lubric)\b/.test(text)) {
      categories.add("instrumentation");
      annotationTags.add("instrumentation_action");
    }
    if (/\b(adjust|change|switch|reposition|advance|withdraw|move|movement|rotate|pause|resume|stop|start|tension|size)\b/.test(text)) {
      categories.add("instrumentation_change");
      annotationTags.add("instrumentation_change");
    }
    if (/\b(leg|legs|feet|foot|toe|toes|tense|relax|shudder|tremor|spasm|breath|breathing|erection|scrot|foreskin|glans|flush|sweat|heart rate|hr|bpm)\b/.test(text)) {
      categories.add("physical");
      annotationTags.add(/\b(heart rate|hr|bpm)\b/.test(text) ? "physiological_observation" : "physical_finding");
    }
    if (/\b(sensation|feel|felt|pressure|fullness|stretch|awareness|sensitive|discomfort|pain|burn|sting|irritat|comfort|tolerat|pinch)\b/.test(text)) {
      categories.add(/\b(discomfort|pain|burn|sting|irritat|comfort|tolerat|pinch)\b/.test(text) ? "comfort" : "sensation");
      annotationTags.add(/\b(discomfort|pain|burn|sting|irritat|comfort|tolerat|pinch)\b/.test(text) ? "comfort_or_tolerance" : "sensation_report");
    }
    if (/\b(position|table|pillow|setup|camera|video|light|electrode|wire|strap|towel|sheet)\b/.test(text)) {
      categories.add(/\b(setup|camera|video|light|electrode|wire|strap|towel|sheet)\b/.test(text) ? "setup" : "comfort");
      annotationTags.add(/\b(setup|camera|video|light|electrode|wire|strap|towel|sheet)\b/.test(text) ? "equipment_or_setup" : "position_or_comfort");
    }
    if (!categories.size) categories.add("other");
    if (!annotationTags.size) annotationTags.add("other_context");
    return normalizeTagResult({
      categories: [...categories],
      annotation_tags: [...annotationTags],
      rationale: "Local keyword fallback",
    }, EXPLORATION_EVENT_CATEGORIES, EXPLORATION_AI_EVENT_TAGS);
  }

  if (/\b(stroke|stroking|grip|squeeze|speed|pace|pressure|manual|sleeve|vibrat|estim|e-stim|tens|foley|catheter|probe|lubric|suction|glans|frenulum|perineal|perineum|shaft)\b/.test(text)) {
    categories.add("stimulation");
    annotationTags.add("stimulation_action");
  }
  if (/\b(increas|decreas|faster|slower|firmer|lighter|harder|softer|adjust|switch|change|resume|pause|stop|start)\b/.test(text)) {
    annotationTags.add("stimulation_change");
  }
  if (/\b(start|begin|initiated|first contact)\b/.test(text)) categories.add("stimulation_started");
  if (/\b(paused|pause|break|stopped touching)\b/.test(text)) categories.add("stimulation_paused");
  if (/\b(resumed|resume|restarted)\b/.test(text)) categories.add("stimulation_resumed");
  if (/\b(stopped|stop stimulation|ended stimulation)\b/.test(text)) categories.add("stimulation_stopped");

  if (/\b(leg|legs|feet|foot|toe|toes|curl|plant|planted|tense|tensing|relax|shudder|tremor|spasm|pelvic|floor|thigh|hips|abdomen|breath|breathing|erection|scrot|foreskin|glans|flush|sweat)\b/.test(text)) {
    categories.add("physical");
    annotationTags.add("physical_finding");
  }
  if (/\b(hr|heart rate|bpm|sympathetic|parasympathetic|arousal|climax|ejaculat|release|recovery|engorg|contraction|autonomic)\b/.test(text)) {
    categories.add("physical");
    annotationTags.add("physiological_observation");
  }
  if (/\b(sensation|feel|felt|pleasure|warm|fullness|pressure|tingle|urge|near|edge|sensitive|discomfort|pain|burn|numb)\b/.test(text)) {
    categories.add("sensation");
    annotationTags.add("sensation_report");
  }
  if (/\b(reposition|position|table|comfort|pillow|adjusted body|moved|shifted|sat up|laid back|lithotomy|supine)\b/.test(text)) {
    categories.add("other");
    annotationTags.add("position_or_comfort");
  }
  if (/\b(camera|video|light|setup|electrode|wire|strap|device|tool|towel|sheet)\b/.test(text)) {
    categories.add("other");
    annotationTags.add("equipment_or_setup");
  }
  if (!categories.size) categories.add("other");
  if (!annotationTags.size) annotationTags.add("other_context");

  return normalizeTagResult({
    categories: [...categories],
    annotation_tags: [...annotationTags],
    rationale: "Local keyword fallback",
  }, EVENT_CATEGORIES, SESSION_AI_EVENT_TAGS);
}

async function classifyEventNoteWithAI(note, isExploration) {
  const categoryOptions = isExploration ? EXPLORATION_EVENT_CATEGORIES : EVENT_CATEGORIES;
  const annotationTagOptions = isExploration ? EXPLORATION_AI_EVENT_TAGS : SESSION_AI_EVENT_TAGS;
  const fallback = heuristicTagEventNote(note, isExploration);
  try {
    const result = await base44.integrations.Core.InvokeLLM({
      model: "claude_sonnet_4_5",
      temperature: 0,
      max_tokens: 600,
      response_json_schema: {
        type: "object",
        properties: {
          categories: {
            type: "array",
            items: { type: "string", enum: categoryOptions.map((c) => c.value) },
          },
          annotation_tags: {
            type: "array",
            items: { type: "string", enum: annotationTagOptions },
          },
          rationale: { type: "string" },
        },
        required: ["categories", "annotation_tags", "rationale"],
        additionalProperties: false,
      },
      prompt: isExploration ? `Classify this timestamped event annotation from a body exploration or instrumentation video review.

This record is not a stimulation-session timeline. Do not label notes as stimulation start, pause, resume, or stop.

Return broad event categories plus more specific annotation tags.

Broad category rules:
- instrumentation: Foley catheter, urethral sounding, dilator, insertion, removal, device contact, movement, or direct instrumentation observation.
- instrumentation_change: instrument adjustment, depth/position change, size/tool change, insertion/removal transition, or tension/movement change.
- physical: visible body finding or physiological sign, including legs, feet, breathing, tissue appearance, heart-rate/body response.
- sensation: subjective sensation such as pressure, fullness, stretch, sensitivity, awareness, or other felt response.
- comfort: comfort, discomfort, tolerance, irritation, pain, positioning-for-comfort, or pressure concerns.
- setup: camera/table/environment/device setup details that are not the body finding itself.
- other: useful context that does not fit above.

Specific annotation tag rules:
- physical_finding: visible body finding.
- physiological_observation: telemetry or body response interpretation grounded in the note.
- instrumentation_action: insertion, removal, Foley/sound/dilator use, or direct device/body interaction.
- instrumentation_change: tool movement, tension/position adjustment, size/device change, or insertion transition.
- sensation_report: subjective sensation or felt response.
- position_or_comfort: body repositioning or comfort adjustment.
- comfort_or_tolerance: comfort, discomfort, pressure tolerance, irritation, pain, or fit concern.
- equipment_or_setup: equipment, recording, table, or setup note.
- other_context: useful context outside the above.

Use multiple categories and tags when one annotation contains multiple things.

Annotation:
"${String(note).replace(/"/g, '\\"')}"` : `Classify this timestamped event annotation from a sexual response physiology video review.

Return broad event categories plus more specific annotation tags.

Broad category rules:
- stimulation: direct stimulation technique, speed, pressure, grip, tool use, e-stim, manual action.
- stimulation_started / stimulation_paused / stimulation_resumed / stimulation_stopped: use when the note clearly marks that state change.
- physical: visible body finding or physiological sign, including legs, feet, toes, pelvic floor, breathing, erection, heart-rate/body response.
- sensation: subjective sensation, pleasure, discomfort, fullness, sensitivity, urge, near-climax sensation.
- other: non-stimulation actions, repositioning, setup, comfort adjustment, camera/table/environment, or context.

Specific annotation tag rules:
- physical_finding: visible physical finding such as tense legs, foot planting, toe curl, tremor, pelvic movement.
- physiological_observation: arousal physiology, heart rate, autonomic shift, erection/climax/recovery pattern.
- stimulation_action: what is being done to stimulate.
- stimulation_change: increasing/decreasing speed, pressure, grip, switching tools, pausing/resuming.
- sensation_report: subjective feeling or sensation.
- position_or_comfort: repositioning or comfort adjustment that is not stimulation.
- equipment_or_setup: device, camera, electrode, catheter, sleeve, table, or setup note.
- other_context: useful context that does not fit above.

Use multiple categories and tags when one annotation contains multiple things.

Annotation:
"${String(note).replace(/"/g, '\\"')}"`,
    });
    const normalized = normalizeTagResult(result, categoryOptions, annotationTagOptions);
    return {
      categories: normalized.categories.length ? normalized.categories : fallback.categories,
      annotation_tags: normalized.annotation_tags.length ? normalized.annotation_tags : fallback.annotation_tags,
      rationale: normalized.rationale || "AI classification",
    };
  } catch (err) {
    console.warn("AI event auto-tagging failed, using local fallback:", err);
    return fallback;
  }
}

export default function VideoSyncPlayer({
  civetTrim = null,
  session,
  timelineRows,
  recordType = "session",
  externalSeekTime = null,
  onEventsChange,
}) {
  const isExploration = recordType === "body_exploration";
  const [sourceVideos,setSourceVideos] = useState(session.linked_local_videos || []);
  useEffect(()=>setSourceVideos(session.linked_local_videos || []),[session.linked_local_videos]);
  const preparationControllers = useRef({});
  useEffect(()=>()=>Object.values(preparationControllers.current).forEach(c=>c.abort()),[]);
  const saveSourceVideos = async nextVideos => {
    const entity = recordType === 'body_exploration' ? base44.entities.BodyExploration : base44.entities.Session;
    await entity.update(session.id,{linked_local_videos:nextVideos});
    setSourceVideos(nextVideos);
    const retained = new Set(nextVideos.map(v=>v.path));
    Object.entries(videoFeeds).forEach(([key,feed])=>{ if(feed.localPath && !retained.has(feed.localPath)) preparationControllers.current[key]?.abort(); });
    setVideoFeeds(current=>Object.fromEntries(Object.entries(current).map(([key,feed])=>[key,feed.localPath&&!retained.has(feed.localPath)?blankVideoFeeds()[key]:feed])));
    if(videoFeeds[activeFeedKey]?.localPath && !retained.has(videoFeeds[activeFeedKey].localPath)) setVideoSrc(null);
  };

  const howl = useHowlTimeline(session?.id);
  const civet = useCivetTimeline(session?.id,civetTrim);
  const subjective = useSubjectiveEpisodes(session, isExploration);
  const toggleSubjectiveRef = useRef(null);
  const recordLabel = isExploration ? "exploration" : "session";
  const categoryOptions = isExploration ? EXPLORATION_EVENT_CATEGORIES : EVENT_CATEGORIES;
  const defaultCategory = isExploration ? "instrumentation" : "stimulation";
  const videoRef = useRef(null);
  const fileInputRef = useRef(null);
  const videoFeedRefs = useRef({});
  const videoFeedUrls = useRef({});
  const pendingMasterTimeRef = useRef(null);
  const frameDurationRef = useRef(1 / 30);
  const pendingFeedTimesRef = useRef({});
  const playbackClockFrameRef = useRef(null);
  const lastSecondarySyncAtRef = useRef(0);
  const autoLinkedSignatureRef = useRef("");
  const [videoSrc, setVideoSrc] = useState(null);
  const [videoFeeds, setVideoFeeds] = useState(blankVideoFeeds);
  const [activeFeedKey, setActiveFeedKey] = useState("composite");
  const [videoLayout, setVideoLayout] = useState("single");
  const [videoOffset, setVideoOffset] = useState(0);
  const [playheadS, setPlayheadS] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [videoDuration, setVideoDuration] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [secondAngleKey, setSecondAngleKey] = useState('');
  const [cameraLayout, setCameraLayout] = useState('stacked');
  const [selectedViewKey, setSelectedViewKey] = useState('composite');
  const selectedViewKeyRef = useRef('composite');
  const [feedViews, setFeedViews] = useState({});
  const feedViewsRef = useRef({});
  const [videoView, setVideoView] = useState(DEFAULT_VIDEO_VIEW);
  const selectView = key => {
    selectedViewKeyRef.current=key; setSelectedViewKey(key);
    videoViewRef.current=feedViewsRef.current[key] || DEFAULT_VIDEO_VIEW;
    setVideoView(videoViewRef.current);
  };
  const videoViewRef = useRef(DEFAULT_VIDEO_VIEW);
  const updateVideoView = (key) => {
    const next = key === 'reset' ? DEFAULT_VIDEO_VIEW : changeVideoView(videoViewRef.current, key);
    feedViewsRef.current={...feedViewsRef.current,[selectedViewKeyRef.current]:next};
    setFeedViews(feedViewsRef.current);
    videoViewRef.current = next; setVideoView(next);
  };
  useEffect(() => { feedViewsRef.current={}; setFeedViews({}); setSecondAngleKey(''); }, [session.id]);
  useEffect(() => { selectView(activeFeedKey); }, [activeFeedKey, videoSrc]);
  const videoViewStyle = {transform:`translate(${videoView.x}%, ${videoView.y}%) scale(${videoView.zoom})`,transformOrigin:'center'};
  const speedShortcutRef = useRef(null);
  const directSpeedShortcutRef = useRef(null);
  const playbackSpeedRef = useRef(1);
  const [playerHeight, setPlayerHeight] = useState(68);
  const [playerWidth, setPlayerWidth] = useState(66);
  const [telemetryDisplayMode, setTelemetryDisplayMode] = useState("sidebar");
  const [fullTelemetryView, setFullTelemetryView] = useState(false);
  const playbackBufferRef = useRef(null);
  const [playbackBuffer, setPlaybackBuffer] = useState({waiting:false});
  const pauseReviewVideo = useCallback(() => { playbackBufferRef.current?.pause(); videoRef.current?.pause(); }, []);

  useEffect(() => { if (!fullTelemetryView) selectView(activeFeedKey); }, [fullTelemetryView, activeFeedKey]);
  const telemetryWindow = useTelemetryWindow();
  const telemetryOverlays = useVideoTelemetryOverlays();
  const [videoControlsHidden, setVideoControlsHidden] = useOverlayCardSetting('display.controlsHidden',false,true);
  const videoOnly = fullTelemetryView && videoControlsHidden && !telemetryWindow.target;
  const [telemetryFocus, setTelemetryFocus] = useState(false);
  const reviewTap=useRef({at:0,count:0,x:0,y:0});
  const [monitorImmersive,setMonitorImmersive]=useState(false);
  const toggleMonitorImmersive=()=>{
    const popup=telemetryWindow.target;if(!popup)return;
    const next=!monitorImmersive;setMonitorImmersive(next);
    if(next)popup.document.documentElement.requestFullscreen?.().catch(()=>{});
    else if(popup.document.fullscreenElement)popup.document.exitFullscreen?.().catch(()=>{});
  };
  useEffect(()=>{
    const popup=telemetryWindow.target;if(!popup){setMonitorImmersive(false);return;}
    const sync=()=>{if(!popup.document.fullscreenElement)setMonitorImmersive(false);};
    popup.document.addEventListener('fullscreenchange',sync);
    return()=>popup.document.removeEventListener('fullscreenchange',sync);
  },[telemetryWindow.target]);
  const [telemetryViewport, setTelemetryViewport] = useState(() => typeof window === "undefined" ? 1920 : window.innerWidth);
  const [preferredSidebarWidth, setPreferredSidebarWidth] = useState(() => {
    try { return Number(localStorage.getItem("sarah.videoSync.sidebarWidth")) || null; } catch { return null; }
  });
  const telemetrySidebarWidth = sidebarWidth(preferredSidebarWidth, telemetryViewport);
  const telemetrySidebarLimits = sidebarLimits(telemetryViewport);
  useEffect(() => {
    const resize = () => setTelemetryViewport(window.innerWidth);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  useEffect(() => {
    if (!fullTelemetryView) { setTelemetryFocus(false); }
  }, [fullTelemetryView]);
  const resizeTelemetrySidebar = (width) => {
    const next = sidebarWidth(width, window.innerWidth);
    setPreferredSidebarWidth(next);
    try { localStorage.setItem("sarah.videoSync.sidebarWidth", String(next)); } catch { /* Private browser storage may be unavailable. */ }
  };
  const [fullTelemetryChannels, setFullTelemetryChannels] = useOverlayCardSetting('display.channels',{ spo2: true, respiration: false, motion: false, howl: false, civet: true },true);
  const [feedsExpanded, setFeedsExpanded] = useState(true);
  const layoutRef = useRef(null);
  const fullscreenSurfaceRef = useRef(null);
  const fullTelemetryRootRef = useRef(null);
  const [domFullscreenActive, setDomFullscreenActive] = useState(false);
  const [shellFullscreenActive, setShellFullscreenActive] = useState(false);
  const fullscreenActive = domFullscreenActive || shellFullscreenActive;
  const [fullscreenControlsVisible, setFullscreenControlsVisible] = useState(true);
  const [mobileEventSheetOpen, setMobileEventSheetOpen] = useState(false);
  const fullscreenControlsTimerRef = useRef(null);
  const fullscreenTelemetryBarRef = useRef(null);
  const fullscreenTelemetryDragRef = useRef(null);
  const [fullscreenTelemetryPosition, setFullscreenTelemetryPosition] = useState({ x: 16, y: 64 });
  const resumeAfterShellFullscreenToggleRef = useRef(false);
  const resumeAfterFeedSwitchRef = useRef(false);
  const suppressNextFullscreenVideoToggleRef = useRef(false);
  const nativeShell = isSarahNativeShell();
  const useSarahManagedFullscreen = nativeShell;
  const pulseHaptic = useCallback((pattern = 18) => {
    if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
    navigator.vibrate(pattern);
  }, []);
  const widthDragStartRef = useRef({ x: 0, width: 66, layoutWidth: 1 });
  const [normalZoomWindow,setNormalZoomWindow]=useState(60);
  const [overlayZoomWindow,setOverlayZoomWindow]=useOverlayCardSetting('display.zoomWindow',60,true);
  const zoomWindow=fullTelemetryView?overlayZoomWindow:normalZoomWindow;
  const setZoomWindow=fullTelemetryView?setOverlayZoomWindow:setNormalZoomWindow;
  const [activeEventIdx, setActiveEventIdx] = useState(null);
  const [selectedEventFilters, setSelectedEventFilters] = useState([]);
  const [annotationSourceFilter, setAnnotationSourceFilter] = useState("both");
  const loadedFeeds = useMemo(
    () => VIDEO_FEED_SLOTS.map((meta) => ({ ...meta, ...videoFeeds[meta.key] })).filter((feed) => feed.src),
    [videoFeeds],
  );
  const preparingFeeds = useMemo(
    () => VIDEO_FEED_SLOTS.map((meta) => ({ ...meta, ...videoFeeds[meta.key] })).filter((feed) => feed.preparing),
    [videoFeeds],
  );
  const playbackFeedErrors = useMemo(
    () => VIDEO_FEED_SLOTS.map((meta) => ({ ...meta, ...videoFeeds[meta.key] })).filter((feed) => feed.playbackError),
    [videoFeeds],
  );
  const linkedLocalVideos = useMemo(
    () => (sourceVideos).filter((video) => video?.path && video.exists !== false),
    [sourceVideos],
  );

  // Local mutable events list
  const [events, setEvents] = useState(session.event_timeline || []);
  const [clearingEventAnnotations, setClearingEventAnnotations] = useState(false);
  const [clearEventError, setClearEventError] = useState("");
  const annotationDraftFeedRef = useRef(null),annotationAnchorRef=useRef(null),lastPresentedFrameRef=useRef(null);
  const analysisField = isExploration ? "ai_body_exploration" : "ai_analysis";
  const [manualVisualReviews, setManualVisualReviews] = useState(
    Array.isArray(session?.[analysisField]?._manual_annotation_visual_reviews)
      ? session[analysisField]._manual_annotation_visual_reviews
      : [],
  );
  const [visualSnapshotReviews, setVisualSnapshotReviews] = useState(
    Array.isArray(session?.[analysisField]?._visual_snapshot_reviews)
      ? session[analysisField]._visual_snapshot_reviews
      : [],
  );
  const [pendingManualReviewIds, setPendingManualReviewIds] = useState(() => new Set());
  const [reviewTab, setReviewTab] = useState("events");
  const [selectedSnapshotFilters, setSelectedSnapshotFilters] = useState([]);
  const [snapshotCameraFilter, setSnapshotCameraFilter] = useState("all");
  const [snapshotAuditFeedKey, setSnapshotAuditFeedKey] = useState("");
  const [snapshotAuditJob, setSnapshotAuditJob] = useState(null);
  const [clearingVisualSnapshots, setClearingVisualSnapshots] = useState(false);
  const [snapshotComparison, setSnapshotComparison] = useState(null);
  const [manualBackfillState, setManualBackfillState] = useState(null);
  const snapshotRefreshAtRef = useRef(0);

  useEffect(() => {
    setEvents(session.event_timeline || []);
    setManualVisualReviews(
      Array.isArray(session?.[analysisField]?._manual_annotation_visual_reviews)
        ? session[analysisField]._manual_annotation_visual_reviews
        : [],
    );
    setVisualSnapshotReviews(
      Array.isArray(session?.[analysisField]?._visual_snapshot_reviews)
        ? session[analysisField]._visual_snapshot_reviews
        : [],
    );
    setSelectedEventFilters([]);
    setActiveEventIdx(null);
    setEditingIdx(null);
  }, [analysisField, session.id, session.event_timeline, session?.[analysisField]?._manual_annotation_visual_reviews_updated_at, session?.[analysisField]?._visual_snapshot_reviews_updated_at]);

  useEffect(() => {
    setPendingManualReviewIds(new Set());
    setAnnotationSourceFilter("both");
  }, [session.id]);

  const activeReviewVideo = useMemo(() => ({
    ...videoFeeds[activeFeedKey],
    role: normalizeReviewCameraRole(activeFeedKey),
    filename: videoFeeds[activeFeedKey]?.fileName || videoFeeds[activeFeedKey]?.label || activeFeedKey,
    timelineOffsetSeconds: Number(videoFeeds[activeFeedKey]?.timelineOffsetSeconds ?? videoOffset) || 0,
  }), [activeFeedKey, videoFeeds, videoOffset]);
  const manualReviewForEvent = useCallback((event) => (
    savedAnnotationReview(manualVisualReviews, event)
  ), [manualVisualReviews]);

  const auditFeeds = useMemo(
    () => VIDEO_FEED_SLOTS.map((meta) => ({ ...meta, ...videoFeeds[meta.key] })).filter((feed) => feed.localPath),
    [videoFeeds],
  );

  useEffect(() => {
    if (snapshotAuditFeedKey && auditFeeds.some((feed) => feed.key === snapshotAuditFeedKey)) return;
    const preferred = auditFeeds.find((feed) => feed.key === activeFeedKey) || auditFeeds[0];
    setSnapshotAuditFeedKey(preferred?.key || "");
  }, [activeFeedKey, auditFeeds, snapshotAuditFeedKey]);

  const selectVisualReviewFeed = useCallback((preferredKey = "") => {
    const key = preferredKey || activeFeedKey;
    return videoFeeds[key]?.localPath ? { ...videoFeeds[key], key } : null;
  }, [activeFeedKey, videoFeeds]);
  const selectedAnnotationFeedRef = useRef(null);
  selectedAnnotationFeedRef.current = { ...videoFeeds[activeFeedKey], key: activeFeedKey, timelineOffsetSeconds: Number(videoFeeds[activeFeedKey]?.timelineOffsetSeconds ?? videoOffset) || 0 };

  useEffect(() => {
    if (reviewTab !== "snapshots") return undefined;
    let active = true;
    const refresh = async () => {
      try {
        const entity = isExploration ? base44.entities.BodyExploration : base44.entities.Session;
        const [refreshed, jobResponse] = await Promise.all([
          entity.get(session.id),
          listBackgroundJobs({ type: "session_visual_snapshot_review", metaSessionId: session.id, limit: 10 }),
        ]);
        if (!active) return;
        const reviews = refreshed?.[analysisField]?._visual_snapshot_reviews;
        if (Array.isArray(reviews)) setVisualSnapshotReviews(reviews);
        const jobs = Array.isArray(jobResponse?.jobs) ? jobResponse.jobs : [];
        const running = jobs.find((job) => ["queued", "running"].includes(job.status));
        if (running) setSnapshotAuditJob({ running: true, progress: running.progress || null });
        else setSnapshotAuditJob((current) => current?.running ? { ...current, running: false } : current);
      } catch (error) {
        console.warn("Could not refresh visual-audit progress:", error);
      }
    };
    void refresh();
    const timer = window.setInterval(refresh, 4000);
    return () => { active = false; window.clearInterval(timer); };
  }, [analysisField, isExploration, reviewTab, session.id]);

  // Edit state: idx of event being edited, or null
  const [editingIdx, setEditingIdx] = useState(null);
  const [editNote, setEditNote] = useState("");
  const [editCats, setEditCats] = useState([]);
  const [editMin, setEditMin] = useState("");
  const [editSec, setEditSec] = useState("");

  // Add-new state
  const [addingNew, setAddingNew] = useState(false);
  const [newNote, setNewNote] = useState("");
  const [newVisualAnnotation,setNewVisualAnnotation]=useState(null);
  const [visualMarkupTarget,setVisualMarkupTarget]=useState(null);
  const [lastUsedCat, setLastUsedCat] = useState(defaultCategory);
  const [newCats, setNewCats] = useState([lastUsedCat]);
  const [newMin, setNewMin] = useState("");
  const [newSec, setNewSec] = useState("");
  const [autoTagging, setAutoTagging] = useState(false);
  const [autoTagSuggestion, setAutoTagSuggestion] = useState(null);
  const [autoTagSuggestionNote, setAutoTagSuggestionNote] = useState("");
  const [autoTagError, setAutoTagError] = useState("");
  const [newCatsTouched, setNewCatsTouched] = useState(false);
  const [savingEvent, setSavingEvent] = useState(false);
  const autoTagPromiseRef = useRef(null);
  const autoTagPromiseNoteRef = useRef("");
  const autoTagRequestIdRef = useRef(0);
  const latestNewNoteRef = useRef("");

  // Speech-to-text uses the configured provider through the existing local API.
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState("");
  const [dictationLevel,setDictationLevel]=useState(0);
  const [quickListening, setQuickListening] = useState(false);
  const [quickTranscribing, setQuickTranscribing] = useState(false);
  const [quickNotice, setQuickNotice] = useState(null);
  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const quickDictationRef = useRef({ timeS: 0, resume: false });
  const quickNoticeTimerRef = useRef(null);
  const eventsRef = useRef(events);
  const sttSupported = !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined";
  const newNoteRef = useRef(null);
  const openEventEditorRef=useRef(null), dialogDictationEpoch=useRef(0),dialogMicrophone=useRef(null),annotationSubmitPending=useRef(false);
  const [dictationPhase,setDictationPhase]=useState('idle');
  const [playbackControlsRevealed,setPlaybackControlsRevealed]=useState(false);
  const [reviewCursorIdle,setReviewCursorIdle]=useState(false);
  const pointerMediaFocused=useRef(false);
  useEffect(()=>{
    if(!fullTelemetryView)return;
    const root=fullTelemetryRootRef.current;if(!root)return;
    const doc=root.ownerDocument;let controlsTimer,cursorTimer;
    const wake=()=>{clearTimeout(cursorTimer);root.dataset.reviewCursorIdle='false';setReviewCursorIdle(false);};
    const armCursor=()=>{clearTimeout(cursorTimer);if(!pointerMediaFocused.current||videoRef.current?.paused)return;
      cursorTimer=setTimeout(()=>{if(pointerMediaFocused.current&&!videoRef.current?.paused){root.dataset.reviewCursorIdle='true';setReviewCursorIdle(true);}},2000);};
    const armControls=()=>{clearTimeout(controlsTimer);controlsTimer=setTimeout(()=>{
      if(doc.querySelector('[data-review-display-controls] button[aria-expanded="true"]')||root.querySelector(':active')){armControls();return;}
      setPlaybackControlsRevealed(false);
      const active=doc.activeElement;
      if(active?.closest('[aria-label="Video playback controls"]')&&!active.matches('input,select,textarea'))active.blur();
    },3200);};
    const activity=event=>{
      wake();
      const videoTarget=event.target?.tagName==='VIDEO'&&root.contains(event.target);
      if(event.type==='pointerdown'||event.type==='mousedown')pointerMediaFocused.current=videoTarget;
      else if(!videoTarget)pointerMediaFocused.current=false;
      armControls();armCursor();
    };
    const media=event=>{if(event.target!==videoRef.current)return;if(event.type==='pause'||event.type==='ended')wake();else armCursor();};
    const events=['pointermove','mousemove','pointerover','pointerdown','mousedown','pointerup','input','keydown','wheel'];
    // Capture before a video, draggable card or control consumes movement.
    events.forEach(name=>doc.addEventListener(name,activity,true));
    ['play','pause','ended'].forEach(name=>doc.addEventListener(name,media,true));
    armControls();return()=>{clearTimeout(controlsTimer);wake();pointerMediaFocused.current=false;events.forEach(name=>doc.removeEventListener(name,activity,true));['play','pause','ended'].forEach(name=>doc.removeEventListener(name,media,true));};
  },[fullTelemetryView]);



  useEffect(() => {
    latestNewNoteRef.current = newNote.trim();
  }, [newNote]);

  useEffect(() => {
    eventsRef.current = events;
  }, [events]);

  const getEventClassification = useCallback(async (note) => {
    const cleanNote = String(note || "").trim();
    if (!cleanNote) return heuristicTagEventNote(cleanNote, isExploration);
    if (autoTagSuggestion && autoTagSuggestionNote === cleanNote) return autoTagSuggestion;
    if (autoTagPromiseRef.current && autoTagPromiseNoteRef.current === cleanNote) {
      return autoTagPromiseRef.current;
    }

    const requestId = autoTagRequestIdRef.current + 1;
    autoTagRequestIdRef.current = requestId;
    autoTagPromiseNoteRef.current = cleanNote;
    setAutoTagging(true);
    setAutoTagError("");

    const promise = classifyEventNoteWithAI(cleanNote, isExploration)
      .then((suggestion) => {
        if (
          autoTagRequestIdRef.current === requestId
          && autoTagPromiseNoteRef.current === cleanNote
          && latestNewNoteRef.current === cleanNote
        ) {
          setAutoTagSuggestion(suggestion);
          setAutoTagSuggestionNote(cleanNote);
          if (!newCatsTouched) setNewCats(suggestion.categories);
        }
        return suggestion;
      })
      .catch((err) => {
        console.warn("Event classification failed:", err);
        const fallback = heuristicTagEventNote(cleanNote, isExploration);
        if (autoTagRequestIdRef.current === requestId && latestNewNoteRef.current === cleanNote) {
          setAutoTagSuggestion(fallback);
          setAutoTagSuggestionNote(cleanNote);
        }
        return fallback;
      })
      .finally(() => {
        if (autoTagRequestIdRef.current === requestId) {
          setAutoTagging(false);
          autoTagPromiseRef.current = null;
          autoTagPromiseNoteRef.current = "";
        }
      });

    autoTagPromiseRef.current = promise;
    return promise;
  }, [autoTagSuggestion, autoTagSuggestionNote, isExploration, newCatsTouched]);

  const saveEvents = async (updated) => {
    const sorted = [...updated].sort((a, b) => a.time_s - b.time_s);
    eventsRef.current = sorted;
    setEvents(sorted);
    const entity = isExploration ? base44.entities.BodyExploration : base44.entities.Session;
    await entity.update(session.id, { event_timeline: sorted });
    onEventsChange?.(sorted);
  };

  const queueManualAnnotationVisualReview = async (event, { quiet = true, forceReview = false, feedOverride = null } = {}) => {
    const feed = feedOverride || annotationReviewFeed(event, manualVisualReviews, videoFeeds, sourceVideos, selectVisualReviewFeed());
    if (event.annotation_camera && normalizeReviewCameraRole(event.annotation_camera.role) !== normalizeReviewCameraRole(feed?.key)) {
      showQuickNotice("Select this annotation's camera before reviewing it.", "error");
      return false;
    }
    if (!session?.id || !feed?.localPath || !event?.note) {
      showQuickNotice("Link the original video for this annotation’s camera before requesting Sarah’s ±5s read.", "error");
      return false;
    }
    const role = feed.key === "lower_body" ? "feet" : feed.key;
    const eventId = `${feed.key}:${manualReviewEventKey(event)}`;
    setPendingManualReviewIds((current) => new Set([...current, eventId]));
    try {
      const startedJob = await startBackgroundJob("manual_annotation_visual_review", {
        recordId: session.id,
        recordType,
        forceReview,
        // The job loads saved markings by event ID; do not duplicate private frame images in its payload.
        event: { ...event, visual_annotation: undefined, event_id: event.event_id || event.id || null },
        video: {
          path: feed.localPath,
          label: feed.label || feed.fileName || feed.key,
          filename: feed.fileName || "",
          fingerprint: feed.fingerprint || "",
          role,
          timelineOffsetSeconds: Number(feed.timelineOffsetSeconds ?? videoOffset) || 0,
        },
      }, {
        source: "manual_annotation_visual_review",
        sessionId: session.id,
        recordType,
        title: `Visual review near ${fmtMmSs(event.time_s)}`,
        route: isExploration
          ? `/ai-annotation?type=body_exploration&id=${encodeURIComponent(session.id)}`
          : `/sessions/${encodeURIComponent(session.id)}/ai-annotation`,
        quietInTray: true,
        notifications: false,
      });
      await waitForBackgroundJob(startedJob.id, { intervalMs: 1800 });
      const entity = isExploration ? base44.entities.BodyExploration : base44.entities.Session;
      const refreshed = await entity.get(session.id);
      const reviews = refreshed?.[analysisField]?._manual_annotation_visual_reviews;
      if (Array.isArray(reviews)) setManualVisualReviews(reviews);
      return true;
    } catch (error) {
      console.warn("Manual annotation visual review could not be completed:", error);
      showQuickNotice(error?.message || "Sarah's ±5s review could not be completed.", "error");
      return false;
    } finally {
      setPendingManualReviewIds((current) => {
        const next = new Set(current);
        next.delete(eventId);
        return next;
      });
    }
  };

  // Dictation callbacks can outlive the render in which a camera was selected.
  const queueManualReviewRef = useRef(queueManualAnnotationVisualReview);
  queueManualReviewRef.current = queueManualAnnotationVisualReview;

  const missingManualReviewEvents = useMemo(() => (
    activeReviewVideo.localPath ? missingManualAnnotationEvents(events, manualVisualReviews, activeReviewVideo) : []
  ), [events, manualVisualReviews, activeReviewVideo]);

  const backfillMissingManualReviews = async () => {
    if (manualBackfillState?.running) return;
    const plan = buildManualReviewBackfillPlan(events, manualVisualReviews, selectVisualReviewFeed(), videoOffset);
    if (!plan.events.length) return;
    const cameraLabel = plan.feed.label || plan.feed.key;
    const total = plan.events.length;
    setManualBackfillState({ running: true, current: 0, total, cameraLabel });
    let completed = 0;
    for (const event of plan.events) {
      const ok = await queueManualAnnotationVisualReview(event, { quiet: false, forceReview: true, feedOverride: plan.feed });
      if (!ok) break;
      completed += 1;
      setManualBackfillState({ running: true, current: completed, total, cameraLabel });
    }
    setManualBackfillState({ running: false, current: completed, total, cameraLabel });
    showQuickNotice(completed === total
      ? `Filled ${completed} missing ±5s review${completed === 1 ? "" : "s"} · ${cameraLabel}.`
      : `Stopped after ${completed} of ${total} reviews · ${cameraLabel}.`, completed === total ? "success" : "error");
  };

  const startOrResumeVisualSnapshotAudit = async () => {
    if (snapshotAuditJob?.running) return;
    const feed = selectVisualReviewFeed(snapshotAuditFeedKey);
    if (!feed?.localPath) {
      showQuickNotice("Load or link a local video before starting the 10-second visual audit.", "error");
      return;
    }
    const role = feed.key === "lower_body" ? "feet" : feed.key;
    setSnapshotAuditJob({ running: true, progress: null });
    setReviewTab("snapshots");
    try {
      const job = await startBackgroundJob("session_visual_snapshot_review", {
        recordId: session.id,
        recordType,
        intervalSeconds: 10,
        durationSeconds: Number(videoDuration) || Number(session.duration_minutes || 0) * 60,
        video: {
          path: feed.localPath,
          label: feed.label || feed.fileName || feed.key,
          filename: feed.fileName || "",
          fingerprint: feed.fingerprint || "",
          role,
          timelineOffsetSeconds: Number(feed.timelineOffsetSeconds ?? videoOffset) || 0,
        },
      }, {
        source: "session_visual_snapshot_review",
        sessionId: session.id,
        recordType,
        title: `10-second visual audit · ${feed.label || role}`,
        route: "/video",
        quietInTray: false,
        notifications: true,
      });
      await waitForBackgroundJob(job.id, {
        intervalMs: 1800,
        onProgress: (currentJob) => {
          setSnapshotAuditJob({ running: true, progress: currentJob?.progress || null });
          const now = Date.now();
          if (now - snapshotRefreshAtRef.current < 3000) return;
          snapshotRefreshAtRef.current = now;
          const entity = isExploration ? base44.entities.BodyExploration : base44.entities.Session;
          void entity.get(session.id).then((refreshed) => {
            const reviews = refreshed?.[analysisField]?._visual_snapshot_reviews;
            if (Array.isArray(reviews)) setVisualSnapshotReviews(reviews);
          }).catch((error) => console.warn("Could not refresh partial visual-audit rows:", error));
        },
      });
      const entity = isExploration ? base44.entities.BodyExploration : base44.entities.Session;
      const refreshed = await entity.get(session.id);
      const reviews = refreshed?.[analysisField]?._visual_snapshot_reviews;
      if (Array.isArray(reviews)) setVisualSnapshotReviews(reviews);
      showQuickNotice("10-second visual audit is current.");
    } catch (error) {
      console.warn("10-second visual audit could not be completed:", error);
      showQuickNotice(error?.message || "The visual audit stopped. Saved rows are preserved; Resume will skip them.", "error");
    } finally {
      setSnapshotAuditJob((current) => ({ ...(current || {}), running: false }));
    }
  };

  const clearVisualSnapshotAudit = async () => {
    if (snapshotAuditJob?.running || clearingVisualSnapshots || !session?.id) return;
    setClearingVisualSnapshots(true);
    try {
      const entity = isExploration ? base44.entities.BodyExploration : base44.entities.Session;
      const refreshed = await entity.get(session.id);
      const analysis = { ...(refreshed?.[analysisField] || {}) };
      const removed = Array.isArray(analysis._visual_snapshot_reviews) ? analysis._visual_snapshot_reviews.length : 0;
      delete analysis._visual_snapshot_reviews;
      delete analysis._visual_snapshot_reviews_updated_at;
      await entity.update(session.id, { [analysisField]: analysis });
      setVisualSnapshotReviews([]);
      setSelectedSnapshotFilters([]);
      setSnapshotCameraFilter("all");
      showQuickNotice(`Cleared ${removed} saved 10-second checkpoint${removed === 1 ? "" : "s"}. Manual notes and ±5s reads were kept.`, "success");
    } catch (error) {
      console.warn("Could not clear visual-audit checkpoints:", error);
      showQuickNotice(error?.message || "Could not clear the saved 10-second checkpoints.", "error");
    } finally {
      setClearingVisualSnapshots(false);
    }
  };

  const showQuickNotice = useCallback((message, tone = "success") => {
    if (quickNoticeTimerRef.current) clearTimeout(quickNoticeTimerRef.current);
    setQuickNotice({ message, tone });
    quickNoticeTimerRef.current = setTimeout(() => {
      setQuickNotice(null);
      quickNoticeTimerRef.current = null;
    }, 3200);
  }, []);

  const resumeAfterQuickDictation = useCallback(async () => {
    const shouldResume = quickDictationRef.current.resume;
    quickDictationRef.current.resume = false;
    if (!shouldResume || !videoRef.current) return;
    try {
      await videoRef.current.play();
    } catch (error) {
      console.warn("Video could not resume after voice event:", error);
    }
  }, []);

  const refineQuickVoiceEventTags = useCallback(async (eventId, note) => {
    try {
      const classification = await classifyEventNoteWithAI(note, isExploration);
      const currentEvents = eventsRef.current;
      if (!currentEvents.some((event) => event.event_id === eventId)) return;

      const updatedEvents = currentEvents.map((event) => (
        event.event_id === eventId
          ? {
              ...event,
              category: classification.categories,
              annotation_tags: classification.annotation_tags,
              ai_annotation: {
                source: classification.rationale === "Local keyword fallback" ? "local-fallback" : "ai",
                rationale: classification.rationale,
              },
            }
          : event
      ));
      await saveEvents(updatedEvents);
      setLastUsedCat(classification.categories[0] || defaultCategory);
    } catch (error) {
      // The event already has local tags, so an AI outage must not remove or lose it.
      console.warn("Quick voice event AI tagging failed; local tags remain:", error);
    }
  }, [defaultCategory, isExploration]);

  const saveQuickVoiceEvent = useCallback(async (rawText) => {
    const cleanNote = String(rawText || "").trim();
    if (!cleanNote) {
      showQuickNotice("No speech detected. Nothing was saved.", "error");
      await resumeAfterQuickDictation();
      return;
    }

    const classification = heuristicTagEventNote(cleanNote, isExploration);
    const categories = classification.categories.length
      ? classification.categories
      : [lastUsedCat || defaultCategory];
    const eventTime = Math.max(0, Number(quickDictationRef.current.timeS) || 0);
    const eventId = typeof globalThis.crypto?.randomUUID === "function"
      ? `voice-${globalThis.crypto.randomUUID()}`
      : `voice-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const event = {
      event_id: eventId,
      time_s: eventTime,
      note: cleanNote,
      category: categories,
      source: "voice",
      annotation_camera: annotationCameraFromFeed(quickDictationRef.current.feed || selectedAnnotationFeedRef.current),
      annotation_tags: classification.annotation_tags,
      ai_annotation: {
        source: "local-pending-ai",
        rationale: "Local tags saved; AI classification pending",
      },
    };

    try {
      await saveEvents([...eventsRef.current, event]);
      queueManualReviewRef.current(event, { feedOverride: quickDictationRef.current.feed, forceReview: event.annotation_camera.role === "feet" });
      setLastUsedCat(categories[0] || defaultCategory);
      pulseHaptic([20, 35, 20]);
      const preview = cleanNote.length > 110 ? `${cleanNote.slice(0, 107)}...` : cleanNote;
      showQuickNotice(`Saved at ${fmtMmSs(eventTime)}: "${preview}"`);
      void refineQuickVoiceEventTags(eventId, cleanNote);
    } catch (error) {
      console.error("Failed to save quick voice event:", error);
      showQuickNotice("Voice note was transcribed but could not be saved.", "error");
    } finally {
      await resumeAfterQuickDictation();
    }
  }, [defaultCategory, isExploration, lastUsedCat, pulseHaptic, refineQuickVoiceEventTags, resumeAfterQuickDictation, showQuickNotice]);

  const transcribeAudio = useCallback(async (blob, mimeType) => {
    const ab = await blob.arrayBuffer();
    const bytes = new Uint8Array(ab);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
    const res = await base44.functions.invoke("whisperSTT", {
      audio_base64: btoa(bin),
      prompt: "Clinical observation notes. Vocabulary includes glans, engorged, engorgement, tumescence, foreskin, scrotum, perineum and plantar flexion.",
      mime_type: mimeType,
      provider: readSttProviderPreference(),
    });
    return smoothReviewDictation(res.data?.text);
  }, []);

  const stopListening = useCallback(() => {
    if(dialogMicrophone.current&&['requesting','listening','transcribing'].includes(dialogMicrophone.current.phase))return dialogMicrophone.current.stop();
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
  }, []);

  const startSpeechRecording = useCallback(async (mode) => {
    if(mode==='dialog'){
      if(!dialogMicrophone.current)dialogMicrophone.current=createReviewMicrophone({
        getUserMedia:()=>navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}}),
        createRecorder:stream=>new MediaRecorder(stream,{mimeType:MediaRecorder.isTypeSupported('audio/webm;codecs=opus')?'audio/webm;codecs=opus':MediaRecorder.isTypeSupported('audio/webm')?'audio/webm':'audio/ogg'}),
        transcribe:transcribeAudio,createMeter:reviewMicrophoneMeter,onLevel:setDictationLevel,
        onText:(text,previous)=>{const next=mergeReviewDictation(latestNewNoteRef.current,previous,text);latestNewNoteRef.current=next;setNewNote(next);},
        onState:(phase,message)=>{setDictationPhase(phase);setIsListening(['requesting','listening'].includes(phase));setInterimText(phase==='transcribing'?'Finishing dictation…':'');if(message)setAutoTagError(message);else if(phase==='requesting')setAutoTagError('');},
      });
      await dialogMicrophone.current.start();return;
    }

    if (mediaRecorderRef.current?.state === "recording") return;
    const draftEpoch=mode === "dialog" ? ++dialogDictationEpoch.current : null;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if(mode==='dialog'&&draftEpoch!==dialogDictationEpoch.current){stream.getTracks().forEach(track=>track.stop());return;}
    mediaStreamRef.current = stream;
    const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
      ? "audio/webm;codecs=opus"
      : MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "audio/ogg";
    const recorder = new MediaRecorder(stream, { mimeType });
    const chunks=[];
    let stopped=false,lastPreviewAt=Date.now(),previewInFlight=null,lastTranscript='';
    let audioContext=null,meterTimer=null,heardSpeech=false,meterAvailable=false;
    try {
      const AudioContextClass=window.AudioContext||window.webkitAudioContext;
      if(AudioContextClass){
        audioContext=new AudioContextClass();void audioContext.resume().catch(()=>{});
        const analyser=audioContext.createAnalyser();analyser.fftSize=1024;
        audioContext.createMediaStreamSource(stream).connect(analyser);
        const samples=new Float32Array(analyser.fftSize);
        meterTimer=setInterval(()=>{
          if(audioContext.state!=='running')return;
          meterAvailable=true;analyser.getFloatTimeDomainData(samples);
          const rms=Math.sqrt(samples.reduce((sum,value)=>sum+value*value,0)/samples.length);
          if(rms>.003)heardSpeech=true;
          if(mode==='dialog'&&draftEpoch===dialogDictationEpoch.current)setDictationLevel(Math.min(1,rms*12));
        },100);
      }
    } catch { /* Transcription still works when Web Audio metering is unavailable. */ }
    const current=()=>mode!=='dialog'||draftEpoch===dialogDictationEpoch.current;
    const applyText=text=>{
      if(!text||!current())return;
      const previousTranscript=lastTranscript;lastTranscript=text;
      setNewNote(previous=>current()?mergeReviewDictation(previous,previousTranscript,text):previous);
    };
    const preview=()=>{
      if(mode!=='dialog'||stopped||previewInFlight||!current()||(meterAvailable&&!heardSpeech))return;
      const blob=new Blob(chunks,{type:mimeType});
      if(!blob.size)return;
      lastPreviewAt=Date.now();
      previewInFlight=transcribeAudio(blob,mimeType).then(text=>{if(!stopped&&current())applyText(text);})
        .catch(()=>{ /* A partial WebM may not decode yet; final audio gets a full retry. */ })
        .finally(()=>{previewInFlight=null;});
    };
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
      if(Date.now()-lastPreviewAt>=3000)preview();
    };
    recorder.onstop = async () => {
      stopped=true;clearInterval(meterTimer);void audioContext?.close().catch(()=>{});
      if(mode==='dialog'&&current())setDictationLevel(0);
      stream.getTracks().forEach((track) => track.stop());
      if(mediaStreamRef.current===stream)mediaStreamRef.current = null;
      if(mediaRecorderRef.current===recorder)mediaRecorderRef.current = null;
      const blob = new Blob(chunks, { type: mimeType });

      if (mode === "quick") {
        setQuickListening(false);
        setQuickTranscribing(true);
        showQuickNotice("Transcribing voice event...", "working");
      } else if(current()) {
        setIsListening(false);
        setInterimText("Transcribing...");
      }

      try {
        if(mode === "dialog" && draftEpoch!==dialogDictationEpoch.current)return;
        await previewInFlight;
        if(!current())return;
        if(meterAvailable&&!heardSpeech)throw new Error('No microphone signal was detected. Check the Android/DeX microphone input and permission, then try again.');
        const text = await transcribeAudio(blob, mimeType);
        if(mode === "dialog" && draftEpoch!==dialogDictationEpoch.current)return;
        if (mode === "quick") {
          await saveQuickVoiceEvent(text);
        } else if (text) {
          applyText(text);
        } else {
          setAutoTagError('No clear speech was recognized. Your typed text is preserved; check the microphone input and try again.');
        }
      } catch (error) {
        if(mode==='dialog'&&draftEpoch!==dialogDictationEpoch.current)return;
        console.error("Speech transcription failed:", error);
        if (mode === "quick") {
          showQuickNotice("Speech-to-text failed. Nothing was saved.", "error");
          await resumeAfterQuickDictation();
        } else {
          setAutoTagError(error?.message || "Speech-to-text failed. Your typed text is preserved; please try again.");
        }
      } finally {
        if (mode === "quick") setQuickTranscribing(false);
        else if(draftEpoch===dialogDictationEpoch.current)setInterimText("");
      }
    };
    if(!current()){clearInterval(meterTimer);void audioContext?.close().catch(()=>{});stream.getTracks().forEach(track=>track.stop());return;}
    recorder.start(mode==='dialog'?1000:undefined);
    mediaRecorderRef.current = recorder;
    if (mode === "quick") setQuickListening(true);
    else setIsListening(true);
  }, [resumeAfterQuickDictation, saveQuickVoiceEvent, showQuickNotice, transcribeAudio]);

  const toggleListening = useCallback(async () => {
    if (dialogMicrophone.current&&['requesting','listening','transcribing'].includes(dialogMicrophone.current.phase)) {
      await dialogMicrophone.current.stop();
      return;
    }
    try {
      await startSpeechRecording("dialog");
    } catch (error) {
      console.error("Mic access error:", error);
      setAutoTagError("Microphone access failed. Check the app permission and try again.");
    }
  }, [isListening, startSpeechRecording, stopListening]);

  const toggleQuickDictation = useCallback(async () => {
    if (quickListening) {
      stopListening();
      return;
    }
    if (quickTranscribing || isListening) return;

    const video = videoRef.current;
    quickDictationRef.current = {
      timeS: Math.max(0, Number(playheadS) || 0),
      resume: !!video && !video.paused,
      feed: { ...selectedAnnotationFeedRef.current },
    };
    pauseReviewVideo();
    pulseHaptic(15);
    try {
      await startSpeechRecording("quick");
      showQuickNotice(`Recording event at ${fmtMmSs(quickDictationRef.current.timeS)}. Tap mic again to save.`, "recording");
    } catch (error) {
      console.error("Mic access error:", error);
      showQuickNotice("Microphone access failed. Check the app permission.", "error");
      await resumeAfterQuickDictation();
    }
  }, [isListening, playheadS, pulseHaptic, quickListening, quickTranscribing, resumeAfterQuickDictation, showQuickNotice, startSpeechRecording, stopListening]);

  useEffect(() => () => {
    dialogDictationEpoch.current++;
    dialogMicrophone.current?.cancel();
    if (quickNoticeTimerRef.current) clearTimeout(quickNoticeTimerRef.current);
    if (mediaRecorderRef.current?.state !== "inactive") mediaRecorderRef.current?.stop();
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  const persistVideoOffset = async () => {
    const activePath = videoFeeds[activeFeedKey]?.localPath;
    if (!activePath) return;
    const nextVideos = (sourceVideos).map((video) => (
      video.path === activePath ? { ...video, timelineOffsetSeconds: Number(videoOffset) || 0 } : video
    ));
    const entity = isExploration ? base44.entities.BodyExploration : base44.entities.Session;
    try {
      await entity.update(session.id, { linked_local_videos: nextVideos });
      setSourceVideos(nextVideos);
      setVideoFeeds((current) => ({
        ...current,
        [activeFeedKey]: {
          ...current[activeFeedKey],
          timelineOffsetSeconds: Number(videoOffset) || 0,
        },
      }));
    } catch (err) {
      console.warn("Could not save linked video timeline offset:", err);
    }
  };

  const startEdit = (ev, idx) => {
    setEditingIdx(idx);
    setEditNote(ev.note);
    setEditCats(normalizeCategoryArray(ev.category).length ? normalizeCategoryArray(ev.category) : ["other"]);
    setEditMin(String(Math.floor(ev.time_s / 60)));
    setEditSec(String(ev.time_s % 60));
  };

  const commitEdit = async () => {
    const m = parseInt(editMin, 10) || 0;
    const s = Math.min(59, parseInt(editSec, 10) || 0);
    const updated = events.map((ev, i) =>
      i === editingIdx ? { ...ev, time_s: m * 60 + s, note: editNote.trim() || ev.note, category: editCats } : ev
    );
    setEditingIdx(null);
    await saveEvents(updated);
  };

  const cancelEdit = () => setEditingIdx(null);

  const deleteEvent = async (idx) => {
    await saveEvents(events.filter((_, i) => i !== idx));
  };

  const clearEventAnnotations = async () => {
    if (clearingEventAnnotations || savingEvent || manualBackfillState?.running) return;
    setClearingEventAnnotations(true); setClearEventError("");
    try {
      const entity = isExploration ? base44.entities.BodyExploration : base44.entities.Session;
      const result = await entity.resetEventAnnotations(session.id);
      eventsRef.current = []; setEvents([]); setManualVisualReviews([]);
      setPendingManualReviewIds(new Set()); setManualBackfillState(null);
      setActiveEventIdx(null); setEditingIdx(null); setSelectedEventFilters([]);
      onEventsChange?.([], result.record);
      if (result.cleanupFailures?.length) setClearEventError(`Annotations cleared, but ${result.cleanupFailures.length} generated files could not be removed from disk.`);
      showQuickNotice(`Cleared ${result.removedEvents} event annotations and their saved reviews.`);
    } catch (error) { setClearEventError(error.message || "Could not clear annotations. Please retry."); }
    finally { setClearingEventAnnotations(false); }
  };

  const commitAdd = async ({ resume = false,noteOverride } = {}) => {
    const cleanNote = String(noteOverride??newNote).trim();
    if (!cleanNote || savingEvent || (noteOverride===undefined&&(isListening||interimText))) return;
    stopListening();
    setSavingEvent(true);
    const annotationFeed = newVisualAnnotation?.camera?{...videoFeeds[newVisualAnnotation.camera.key],key:newVisualAnnotation.camera.key,timelineOffsetSeconds:newVisualAnnotation.camera.timelineOffsetSeconds}:{ ...(annotationDraftFeedRef.current || selectedAnnotationFeedRef.current) };
    try {
      setAutoTagError("");
      const eventTime=annotationTime();
      const markedTime=newVisualAnnotation?.frame?.requested_session_time_s??newVisualAnnotation?.frame?.session_time_s;
      if(Number.isFinite(markedTime)&&Math.abs(markedTime-eventTime)>.04){
        setAutoTagError('The note time differs from the marked frame. Restore the marked time or clear the marks to use the new time.');
        return;
      }
      const classification = await getEventClassification(cleanNote);
      const categories = newCatsTouched ? newCats : classification.categories;
      const ev = {
        event_id: typeof globalThis.crypto?.randomUUID === "function"
          ? `manual-${globalThis.crypto.randomUUID()}`
          : `manual-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
        time_s: eventTime,
        note: cleanNote,
        category: categories,
        source: "manual",
        annotation_camera: newVisualAnnotation?.camera||annotationCameraFromFeed(annotationFeed),
        ...(newVisualAnnotation?{visual_annotation:newVisualAnnotation}:{}),
        annotation_tags: classification.annotation_tags,
        ai_annotation: {
          source: classification.rationale === "Local keyword fallback" ? "local-fallback" : "ai",
          rationale: classification.rationale,
        },
      };
      await saveEvents([...events, ev]);
      if(!ev.visual_annotation?.ai_review?.summary)queueManualAnnotationVisualReview(ev, { feedOverride: annotationFeed, forceReview: ev.annotation_camera.role === "feet" });
      setLastUsedCat(categories[0] || "other");
      setNewVisualAnnotation(null);annotationAnchorRef.current=null;
      setNewNote(""); setNewMin(""); setNewSec(""); setNewCats([categories[0] || "other"]);
      setNewCatsTouched(false);
      setAutoTagSuggestion(null);
      setAutoTagSuggestionNote("");
      setAutoTagError("");
      setAutoTagging(false);
      setSavingEvent(false);
      setAddingNew(false);
      pulseHaptic([20, 35, 20]);
      if (resume && videoRef.current) {
        await new Promise((resolve) => requestAnimationFrame(() => resolve()));
        await videoRef.current.play();
      }
    } catch (err) {
      console.error("Failed to save event:", err);
      setAutoTagging(false);
      setSavingEvent(false);
      setAutoTagError("Could not save event. Please try again.");
    }
  };

  const submitAnnotation=async()=>{
    if(annotationSubmitPending.current||savingEvent)return;
    annotationSubmitPending.current=true;const epoch=dialogDictationEpoch.current;
    try{await dialogMicrophone.current?.stop();if(epoch!==dialogDictationEpoch.current)return;await commitAdd({resume:true,noteOverride:latestNewNoteRef.current});}finally{annotationSubmitPending.current=false;}
  };

  const annotationTime=()=>{
    const entered=(Number(newMin)||0)*60+Math.min(59.999999,Number(newSec)||0),anchor=annotationAnchorRef.current;
    return anchor&&newMin===anchor.min&&newSec===anchor.sec?anchor.time:entered;
  };
  const startAddAtPlayhead = () => {
    setNewVisualAnnotation(null);
    annotationDraftFeedRef.current = { ...selectedAnnotationFeedRef.current };
    const video=videoRef.current,feed=annotationDraftFeedRef.current,camera={...annotationCameraFromFeed(feed),source_name:feed.fileName||feed.label||feed.key};
    const shown=lastPresentedFrameRef.current,mediaTime=shown?.video===video&&shown.src===video.currentSrc&&!video.seeking&&Math.abs(video.currentTime-shown.time)<.12?shown.time:video?.currentTime;
    pauseReviewVideo();
    const time=Number.isFinite(mediaTime)?mediaTime+(Number(camera.timelineOffsetSeconds)||0):playheadS;
    const shownTime=Math.round(time*1000)/1000,min=String(Math.floor(shownTime/60)),sec=String(Number((shownTime%60).toFixed(3)));
    let frame=null;try{frame=capturePresentedVisualFrame(video,camera,mediaTime);}catch{/* CORS decoder can capture the pinned time when marking opens. */}
    annotationAnchorRef.current={time,min,sec,frame,camera};
    pulseHaptic(15);
    setPlayheadS(time);setNewMin(min);setNewSec(sec);
    setNewCats([lastUsedCat]);
    setNewCatsTouched(false);
    setAutoTagSuggestion(null);
    setAutoTagSuggestionNote("");
    setAutoTagError("");
    setAutoTagging(false);
    setAddingNew(true);
    setTimeout(() => newNoteRef.current?.focus(), 80);
  };

  openEventEditorRef.current=(dictate=false)=>{if(!addingNew)startAddAtPlayhead();if(dictate)void toggleListening();};

  const openVisualMarkup=async(event=null,index=null,cameraKey=null)=>{
    void dialogMicrophone.current?.stop();
    try{
      let initial=event?.visual_annotation||(!event?newVisualAnnotation:null);if(cameraKey&&initial)initial=selectVisualAnnotationView(initial,cameraKey)||initial;
      if(initial){setVisualMarkupTarget({initial,event,index});return;}
      const owner=event?.annotation_camera;
      const feed=owner?.key?{...videoFeeds[owner.key],key:owner.key,timelineOffsetSeconds:owner.timelineOffsetSeconds}:(cameraKey?{...videoFeeds[cameraKey],key:cameraKey}:event?selectedAnnotationFeedRef.current:annotationDraftFeedRef.current||selectedAnnotationFeedRef.current);
      if(!feed?.key)throw Error('Select and load the camera to annotate.');
      const video=feed.key===activeFeedKey?videoRef.current:videoFeedRefs.current[feed.key];
      const camera={...annotationCameraFromFeed(feed),source_name:feed.fileName||feed.label||feed.key};
      const time=event?Number(event.time_s):annotationTime(),anchor=annotationAnchorRef.current;
      const pinned=!event&&anchor?.frame&&anchor.time===time&&anchor.camera.key===camera.key;
      const frame=pinned?anchor.frame:video?await captureVisualFrame(video,camera,time):await captureVisualSource(feed.src,camera,time);
      setVisualMarkupTarget({initial:{version:1,frame,camera,shapes:[],calibration:null},event,index});
    }catch(error){showQuickNotice(error.message||'Could not capture this event frame.','error');if(!event)setAutoTagError(error.message);}
  };
  const applyVisualMarkup=async(annotation)=>{
    const target=visualMarkupTarget;
    if(!target.event)setNewVisualAnnotation(annotation);
    else{
      const index=eventsRef.current.findIndex((event,i)=>target.event.event_id?event.event_id===target.event.event_id:i===target.index&&event.time_s===target.event.time_s&&event.note===target.event.note);
      if(index<0)throw Error('This event changed or was removed. Close and reopen its markings.');
      const event={...eventsRef.current[index],event_id:eventsRef.current[index].event_id||`manual-${crypto.randomUUID()}`,visual_annotation:annotation,annotation_camera:annotation.camera};
      const previous=eventsRef.current;
      try{await saveEvents(previous.map((item,i)=>i===index?event:item));}
      catch(error){eventsRef.current=previous;setEvents(previous);throw error;}
      setActiveEventIdx(index);
    }
    setVisualMarkupTarget(null);
  };
  const reviewVisualMarkup=async(annotation,reference,nextReference,observation)=>{
    const evidence=await buildMarkedReviewEvidence(annotation,null,null);
    const allowed=visualCameraAreas(annotation.camera);
    const permitted=[...new Set(annotation.shapes.filter(s=>s.type!=='scale').map(visualArea))].filter(a=>
      allowed.some(candidate=>candidate.key===a.key)||(allowed.some(candidate=>candidate.key==='left-hand')&&/^hand-[12]$/.test(a.key)));
    const reviewSchema={...MARKED_REVIEW_SCHEMA,properties:{...MARKED_REVIEW_SCHEMA.properties,findings:{type:'array',items:{...MARKED_REVIEW_SCHEMA.properties.findings.items,properties:{...MARKED_REVIEW_SCHEMA.properties.findings.items.properties,region:{type:'string',enum:[...new Set(permitted.map(a=>a.region))]}}}}}};
    const result=await base44.integrations.Core.InvokeLLM({foreground:true,model:'claude_sonnet_4_6',temperature:0,max_tokens:2000,images:evidence.images,response_json_schema:reviewSchema,
      prompt:`${markedReviewPrompt('',annotation.camera)}
${evidence.prompt}
${buildSarahPersonalityPrompt(readSarahPersonalitySettings(),{isTechnical:false})}\nCURRENT FRAME ONLY. Determine visible posture, shaft orientation, hand contact and support directly from CURRENT pixels before naming a state. Check whether flesh is held, resting, or obscured. Do not infer rigidity, support, arousal, or change from color, session time or a note. If unresolved, omit that claim. Set comparison and uncertainty to empty strings. Use one short observation per region, plain English.`});
    const findings=(Array.isArray(result?.findings)?result.findings:[]).filter(f=>permitted.some(a=>f.area_key?a.key===f.area_key:a.region===f.region)).map(f=>({...f,comparison:'',status:'observed'}));
    if((reference||nextReference)&&findings.length){
      const paired=await buildMarkedReviewEvidence(annotation,reference,nextReference);
      const comparison=await base44.integrations.Core.InvokeLLM({foreground:true,model:'claude_sonnet_4_6',temperature:0,max_tokens:1200,images:paired.images,response_json_schema:reviewSchema,
        prompt:`${visualCameraScope(annotation.camera)}
${paired.prompt}
Current-frame observations: ${JSON.stringify(findings.map(({area_key,observation})=>({area_key,observation})))}. Local color checks: ${JSON.stringify(paired.colorEvidence)}. Make a color comparison only where distinct is true AND the same patch is visually identifiable. Compare only the same identifiable visible structure across labeled frames. For color, first check surrounding surfaces for a global lighting or exposure shift, then compare the same local patch. Omit unsupported differences, physiology, generic caveats and repetitions. Do not identify Hand 1 or Hand 2 across frames. Put only a concise, time-labeled difference in comparison. Use exact area_key. User context is not visual evidence: ${observation||''}`});
      for(const f of findings){const match=comparison?.findings?.find(c=>c.area_key&&c.area_key===f.area_key);
        if(match?.status==='changed'&&match.comparison){f.comparison=String(match.comparison);f.status='changed';}
        else if(match?.status==='unchanged')f.status='unchanged';
      }
    }
    return {summary:String(result?.summary||''),findings,frame_capture_id:annotation.frame.capture_id,frame_session_time_s:annotation.frame.session_time_s};

  };
  const captureMarkupCamera=async(key,time)=>{
    const feed=videoFeeds[key];if(!feed?.src)throw Error('Load this camera in Video Feeds before marking it.');
    const camera={...annotationCameraFromFeed({...feed,key}),source_name:feed.fileName||feed.label||key};
    return {version:1,camera,frame:await captureVisualSource(feed.src,camera,time),shapes:[],calibration:null};
  };
  const recaptureVisualMarkup=async(annotation)=>{
    const feed=videoFeeds[annotation.camera.key];
    if(!feed?.src)throw Error('Load the original camera before refreshing this event frame.');
    const identity=annotation.camera.fingerprint||annotation.camera.path||annotation.camera.source_name;
    if(identity!==(feed.fingerprint||feed.localPath||feed.fileName))throw Error('The loaded video differs from this marked camera. Load the original video first.');
    return captureVisualSource(feed.src,annotation.camera,annotation.frame.session_time_s);
  };
  const renderVisualMarkup=()=>visualMarkupTarget?<VisualEventMarkup key={visualMarkupTarget.event?.event_id||'new-event'} initial={visualMarkupTarget.initial} eventId={visualMarkupTarget.event?.event_id} events={events} observation={visualMarkupTarget.event?visualMarkupTarget.event.note||'':latestNewNoteRef.current||''} cameras={VIDEO_FEED_SLOTS.map(slot=>({key:slot.key,label:({'composite':'Main / PiP','main':'Main close-up','lower_body':'Feet','lateral':'Lateral'})[slot.key],available:Boolean(videoFeeds[slot.key]?.src)}))} onCameraChange={captureMarkupCamera} onRecapture={recaptureVisualMarkup} onApply={applyVisualMarkup} onSuggest={params=>base44.integrations.Core.InvokeLLM(params)} onReview={reviewVisualMarkup} onClose={()=>setVisualMarkupTarget(null)}/>:null;

  const chartData = useMemo(() => timelineRows
    .map((r) => ({
      t: Number(r.time_offset_s),
      hr: Number(r.hr_smoothed ?? r.hr),
    }))
    .filter((row) => Number.isFinite(row.t) && Number.isFinite(row.hr) && row.hr > 0)
    .sort((left, right) => left.t - right.t)
    .map((row) => ({ ...row, hr: Math.round(row.hr) })), [timelineRows]);

  const maxT = useMemo(() => {
    const measuredMax = chartData.reduce((maximum, row) => Math.max(maximum, row.t), 0);
    const sessionFallback = Number(session.duration_minutes) * 60;
    return Math.max(1, measuredMax, Number.isFinite(sessionFallback) ? sessionFallback : 0);
  }, [chartData, session.duration_minutes]);

  // Visible x-domain centered on playhead
  const xDomain = useMemo(() => {
    const boundedWindow = Number.isFinite(Number(zoomWindow)) && Number(zoomWindow) > 0
      ? Number(zoomWindow)
      : 300;
    const safePlayhead = Number.isFinite(Number(playheadS)) ? Number(playheadS) : 0;
    const half = boundedWindow / 2;
    const lo = Math.max(0, safePlayhead - half);
    const hi = Math.min(maxT, lo + boundedWindow);
    return [lo, Math.max(lo + 1, hi)];
  }, [playheadS, zoomWindow, maxT]);

  const setSynchronizedVideoTime = useCallback((timeS) => {
    const masterDuration = videoRef.current?.duration || videoDuration || Infinity;
    const safeTime = sessionTimeToMediaTime(
      mediaTimeToSessionTime(timeS, videoOffset),
      videoOffset,
      masterDuration,
    );
    const sessionTime = mediaTimeToSessionTime(safeTime, videoOffset);
    setPlayheadS(sessionTime);
    if (videoRef.current?.readyState > 0) {
      videoRef.current.currentTime = safeTime;
    } else {
      pendingMasterTimeRef.current = safeTime;
    }
    loadedFeeds.forEach((feed) => {
      if (feed.key === activeFeedKey) return;
      const video = videoFeedRefs.current[feed.key];
      const targetTime = sessionTimeToMediaTime(
        sessionTime,
        feed.timelineOffsetSeconds,
        video?.duration,
      );
      pendingFeedTimesRef.current[feed.key] = targetTime;
      if (video?.readyState > 0) video.currentTime = targetTime;
    });
  }, [activeFeedKey, loadedFeeds, videoDuration, videoOffset]);

  useEffect(() => {
    const requestedTime = typeof externalSeekTime === "object" && externalSeekTime !== null
      ? externalSeekTime.time
      : externalSeekTime;
    if (!Number.isFinite(Number(requestedTime))) return;
    const sessionTime = Math.max(0, Number(requestedTime));
    const localTime = Math.max(0, sessionTime - Number(videoOffset || 0));
    setPlayheadS(sessionTime);
    setSynchronizedVideoTime(localTime);
  }, [externalSeekTime, setSynchronizedVideoTime, videoOffset]);

  const syncSecondaryVideos = useCallback((primaryTime, playing = false, force = false) => {
    const sessionTime = mediaTimeToSessionTime(primaryTime, videoOffset);
    loadedFeeds.forEach((feed) => {
      if (feed.key === activeFeedKey) return;
      const video = videoFeedRefs.current[feed.key];
      const targetTime = sessionTimeToMediaTime(
        sessionTime,
        feed.timelineOffsetSeconds,
        video?.duration,
      );
      pendingFeedTimesRef.current[feed.key] = targetTime;
      if (!video || video.readyState === 0 || (!force && video.seeking)) return;

      // Stop the media clock before seeking; at high speed it can advance
      // between the seek request and pause and leave the cameras misaligned.
      if (!playing && !video.paused) video.pause();
      const correction = getVideoSyncCorrection(video.currentTime, targetTime, playbackSpeed);
      if ((force && Math.abs(video.currentTime-targetTime)>.025) || correction.seek) video.currentTime = targetTime;
      video.playbackRate = force ? playbackSpeed : correction.playbackRate;

      const feedHasStarted = sessionTime >= (Number(feed.timelineOffsetSeconds) || 0);
      const feedHasEnded = Number.isFinite(video.duration) && targetTime >= video.duration;
      if (playing && feedHasStarted && !feedHasEnded && video.paused) video.play().catch(() => {});
      if ((!playing || !feedHasStarted || feedHasEnded) && !video.paused) video.pause();
    });
  }, [activeFeedKey, loadedFeeds, playbackSpeed, videoOffset]);

  const handleSecondaryReady = useCallback((feedKey) => {
    const master = videoRef.current;
    const video = videoFeedRefs.current[feedKey];
    if (!master || !video || video.readyState === 0) return;
    syncSecondaryVideos(master.currentTime, !master.paused, true);
  }, [syncSecondaryVideos]);

  const selectMasterFeed = useCallback(async (key) => {
    const feed = videoFeeds[key];
    if (!feed?.src || key === activeFeedKey) return;
    const currentVideo = videoRef.current;
    const preservedSessionTime = currentVideo
      ? mediaTimeToSessionTime(currentVideo.currentTime, videoOffset)
      : playheadS;
    const nextOffset = Number(feed.timelineOffsetSeconds) || 0;
    pendingMasterTimeRef.current = sessionTimeToMediaTime(preservedSessionTime, nextOffset);
    resumeAfterFeedSwitchRef.current = Boolean(currentVideo && !currentVideo.paused);
    pauseReviewVideo();
    setPlayheadS(preservedSessionTime);
    setVideoOffset(nextOffset);
    setActiveFeedKey(key);
    setVideoSrc(feed.src);
  }, [activeFeedKey, playheadS, videoFeeds, videoOffset]);

  // Load browser-local video feeds. Files remain in memory only for this review.
  const handleFileLoad = (e, feedKey = "composite") => {
    const file = e.target.files?.[0];
    if (!file) return;
    preparationControllers.current[feedKey]?.abort();
    const url = URL.createObjectURL(file);
    const previousUrl = videoFeedUrls.current[feedKey];
    if (previousUrl) URL.revokeObjectURL(previousUrl);
    videoFeedUrls.current[feedKey] = url;
    setVideoFeeds((current) => ({
      ...current,
      [feedKey]: {
        ...current[feedKey],
        src: url,
        fileName: file.name,
        localPath: "",
        timelineOffsetSeconds: 0,
        preparing: false,
        playbackError: "",
      },
    }));
    if (!videoSrc || feedKey === activeFeedKey) {
      setActiveFeedKey(feedKey);
      setVideoSrc(url);
      setVideoOffset(0);
    }
    e.target.value = "";
  };

  const prepareLinkedVideoForPlayback = useCallback(async (video, feedKey, { activate = false, retry = false } = {}) => {
    if (!video?.path) return;
    preparationControllers.current[feedKey]?.abort();
    const controller = new AbortController();
    preparationControllers.current[feedKey] = controller;
    const previousUrl = videoFeedUrls.current[feedKey];
    if (previousUrl) {
      URL.revokeObjectURL(previousUrl);
      delete videoFeedUrls.current[feedKey];
    }
    setVideoFeeds((current) => ({
      ...current,
      [feedKey]: {
        ...current[feedKey],
        label: video.label || video.filename || current[feedKey]?.label || "Linked video",
        src: null,
        fileName: video.label || video.filename || video.path,
        fingerprint: video.fingerprint || "",
        localPath: video.path,
        timelineOffsetSeconds: Number(video.timelineOffsetSeconds) || 0,
        preparing: true,
        preparationProgress: null,
        playbackError: "",
      },
    }));
    if (activate) {
      setActiveFeedKey(feedKey);
      setVideoSrc(null);
      setVideoOffset(Number(video.timelineOffsetSeconds) || 0);
    }
    try {
      const result = await base44.integrations.Core.ConvertLocalVideoForPlayback({
        path: video.path,
        label: video.label || video.filename || "video-sync",
        signal: controller.signal, retry,
        onProgress: progress => { if(!controller.signal.aborted) setVideoFeeds(current=>({...current,[feedKey]:{...current[feedKey],preparationProgress:progress}})); },
      });
      const rawPlaybackUrl = result?.url || result?.file_url;
      if (!rawPlaybackUrl) throw new Error("Playback conversion did not return an MP4 URL.");
      const playbackUrl = base44.integrations.Core.localVisionAssetUrl(rawPlaybackUrl);
      setVideoFeeds((current) => ({
        ...current,
        [feedKey]: {
          ...current[feedKey],
          src: playbackUrl,
          preparing: false,
          playbackError: "",
        },
      }));
      if (activate) setVideoSrc(playbackUrl);
    } catch (error) {
      if (controller.signal.aborted) return;
      console.warn("Could not prepare linked Video Sync feed for browser playback:", error);
      setVideoFeeds((current) => ({
        ...current,
        [feedKey]: {
          ...current[feedKey],
          src: null,
          preparing: false,
          playbackError: error?.data?.error || error?.message || "Could not prepare a mobile-friendly MP4 preview.",
        },
      }));
    }
  }, []);

  const loadLinkedLocalVideo = useCallback(async (video, feedKey = "composite") => {
    const activate = !videoSrc || feedKey === activeFeedKey;
    await prepareLinkedVideoForPlayback(video, feedKey, { activate });
  }, [activeFeedKey, prepareLinkedVideoForPlayback, videoSrc]);

  useEffect(() => {
    if (!linkedLocalVideos.length) return;
    const signature = linkedLocalVideos
      .map((video) => `${video.id || video.path}:${Number(video.timelineOffsetSeconds) || 0}:${video.cameraRole || ""}:${video.label || ""}`)
      .join("|");
    if (autoLinkedSignatureRef.current === signature) return;
    autoLinkedSignatureRef.current = signature;

    const assignments = assignLinkedVideosToFeeds(linkedLocalVideos);
    if (!assignments.length) return;
    const shouldActivateFirst = !videoSrc;
    const initialMaster = preferredMasterFeedKey(assignments);
    assignments.forEach(({ video, slotKey }) => {
      prepareLinkedVideoForPlayback(video, slotKey, {
        activate: shouldActivateFirst && slotKey === initialMaster,
      });
    });

    if (!shouldActivateFirst) {
      const activePath = videoFeeds[activeFeedKey]?.localPath;
      const activeLinkedVideo = linkedLocalVideos.find((video) => video.path === activePath);
      if (activeLinkedVideo) setVideoOffset(Number(activeLinkedVideo.timelineOffsetSeconds) || 0);
    }
    if (assignments.length > 1) {
      setVideoLayout("multi");
      setFeedsExpanded(false);
    }
  }, [activeFeedKey, linkedLocalVideos, prepareLinkedVideoForPlayback, videoFeeds, videoSrc]);

  const renameFeed = (feedKey, label) => {
    setVideoFeeds((current) => ({
      ...current,
      [feedKey]: { ...current[feedKey], label },
    }));
  };

  const removeFeed = (feedKey) => {
    preparationControllers.current[feedKey]?.abort();
    const removedUrl = videoFeedUrls.current[feedKey];
    const remaining = loadedFeeds.filter((feed) => feed.key !== feedKey);
    setVideoFeeds((current) => ({
      ...current,
      [feedKey]: {
        ...current[feedKey],
        src: null,
        fileName: "",
        localPath: "",
        timelineOffsetSeconds: 0,
        preparing: false,
        playbackError: "",
      },
    }));
    delete videoFeedRefs.current[feedKey];
    delete videoFeedUrls.current[feedKey];
    if (feedKey === activeFeedKey) {
      const next = remaining[0];
      const nextOffset = Number(next?.timelineOffsetSeconds) || 0;
      pendingMasterTimeRef.current = sessionTimeToMediaTime(playheadS, nextOffset);
      setActiveFeedKey(next?.key || "composite");
      setVideoSrc(next?.src || null);
      setVideoOffset(nextOffset);
      setVideoDuration(0);
    }
    if (removedUrl) URL.revokeObjectURL(removedUrl);
    if (remaining.length <= 1) setVideoLayout("single");
  };

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const controller = createVideoPlaybackBuffer(video, {onState:setPlaybackBuffer});
    playbackBufferRef.current = controller;
    return () => { controller.dispose(); if(playbackBufferRef.current===controller)playbackBufferRef.current=null; };
  }, [videoSrc, fullTelemetryView, cameraLayout, activeFeedKey]);

  // Track presented (rather than React timeupdate) timestamps for frozen notes.
  useEffect(()=>{const video=videoRef.current;if(!video?.requestVideoFrameCallback)return;let id,active=true;const frame=(_,metadata)=>{if(!active)return;lastPresentedFrameRef.current={video,src:video.currentSrc,time:metadata.mediaTime};id=video.requestVideoFrameCallback(frame);};id=video.requestVideoFrameCallback(frame);return()=>{active=false;video.cancelVideoFrameCallback?.(id);if(lastPresentedFrameRef.current?.video===video)lastPresentedFrameRef.current=null;};},[videoSrc,fullTelemetryView,cameraLayout,activeFeedKey]);

  // Sync video → playhead
  const handleTimeUpdate = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    const sessionTime = mediaTimeToSessionTime(v.currentTime, videoOffset);
    setPlayheadS(sessionTime);
    syncSecondaryVideos(v.currentTime, !v.paused && v.readyState >= 3);
  }, [syncSecondaryVideos, videoOffset]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const handlePlay = () => {
      setIsPlaying(true);
      syncSecondaryVideos(v.currentTime, true, true);
    };
    const handlePause = () => {
      setIsPlaying(false);
      syncSecondaryVideos(v.currentTime, false, true);
    };
    const handleLoadedMetadata = () => {
      const desiredTime = pendingMasterTimeRef.current;
      if (Number.isFinite(desiredTime)) {
        v.currentTime = Math.min(desiredTime, v.duration || desiredTime);
        pendingMasterTimeRef.current = null;
      }
      setVideoDuration(v.duration);
      v.playbackRate = playbackSpeed;
      syncSecondaryVideos(v.currentTime, false, true);
      if (resumeAfterShellFullscreenToggleRef.current) {
        resumeAfterShellFullscreenToggleRef.current = false;
        const resumePromise = v.play();
        if (resumePromise?.catch) {
          resumePromise.catch(() => {});
        }
      }
      if (resumeAfterFeedSwitchRef.current) {
        resumeAfterFeedSwitchRef.current = false;
        const resumePromise = v.play();
        if (resumePromise?.catch) resumePromise.catch(() => {});
      }
    };
    const handleWaiting = () => syncSecondaryVideos(v.currentTime, false);
    const handlePlaying = () => syncSecondaryVideos(v.currentTime, true);
    v.addEventListener("waiting", handleWaiting);
    v.addEventListener("playing", handlePlaying);
    v.addEventListener("timeupdate", handleTimeUpdate);
    v.addEventListener("play", handlePlay);
    v.addEventListener("pause", handlePause);
    v.addEventListener("loadedmetadata", handleLoadedMetadata);
    return () => {
      v.removeEventListener("waiting", handleWaiting);
      v.removeEventListener("playing", handlePlaying);
      v.removeEventListener("timeupdate", handleTimeUpdate);
      v.removeEventListener("play", handlePlay);
      v.removeEventListener("pause", handlePause);
      v.removeEventListener("loadedmetadata", handleLoadedMetadata);
    };
  }, [fullTelemetryView, handleTimeUpdate, playbackSpeed, syncSecondaryVideos, videoSrc]);

  useEffect(() => {
    if (!fullTelemetryView) return undefined;
    const previousBodyOverflow = document.body.style.overflow;
    const previousHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousHtmlOverflow;
    };
  }, [fullTelemetryView]);

  useEffect(() => {
    if (!isPlaying) return undefined;

    const updatePlaybackClock = (now) => {
      const master = videoRef.current;
      if (!master || master.paused) return;
      if (now - lastSecondarySyncAtRef.current >= 100) {
        lastSecondarySyncAtRef.current = now;
        setPlayheadS(mediaTimeToSessionTime(master.currentTime, videoOffset));
        if (!master.seeking && master.readyState >= 3) syncSecondaryVideos(master.currentTime, true);
      }
      playbackClockFrameRef.current = requestAnimationFrame(updatePlaybackClock);
    };

    playbackClockFrameRef.current = requestAnimationFrame(updatePlaybackClock);
    return () => {
      if (playbackClockFrameRef.current) cancelAnimationFrame(playbackClockFrameRef.current);
      playbackClockFrameRef.current = null;
    };
  }, [isPlaying, syncSecondaryVideos, videoOffset]);

  useEffect(() => {
    if (!videoRef.current) return;
    syncSecondaryVideos(videoRef.current.currentTime, !videoRef.current.paused, true);
  }, [syncSecondaryVideos, videoLayout]);

  useEffect(() => () => {
    Object.values(videoFeedUrls.current).forEach((url) => URL.revokeObjectURL(url));
  }, []);

  useEffect(() => {
    const handleFullscreenChange = () => {
      const fullscreenElement = document.fullscreenElement || document.webkitFullscreenElement;
      setDomFullscreenActive(
        fullscreenElement === fullscreenSurfaceRef.current
        || fullscreenElement === videoRef.current
      );
      setFullscreenControlsVisible(true);
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("webkitfullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener("webkitfullscreenchange", handleFullscreenChange);
    };
  }, []);

  useEffect(() => {
    if (!shellFullscreenActive) return undefined;
    const previousBodyOverflow = document.body.style.overflow;
    const previousHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousHtmlOverflow;
    };
  }, [shellFullscreenActive]);

  const clearFullscreenControlsTimer = useCallback(() => {
    if (fullscreenControlsTimerRef.current) {
      window.clearTimeout(fullscreenControlsTimerRef.current);
      fullscreenControlsTimerRef.current = null;
    }
  }, []);

  const showFullscreenControls = useCallback((hideDelay = 1800) => {
    setFullscreenControlsVisible(true);
    clearFullscreenControlsTimer();
    if (fullscreenActive && isPlaying) {
      fullscreenControlsTimerRef.current = window.setTimeout(() => {
        setFullscreenControlsVisible(false);
        fullscreenControlsTimerRef.current = null;
      }, hideDelay);
    }
  }, [clearFullscreenControlsTimer, fullscreenActive, isPlaying]);

  const resetFullscreenTelemetryPosition = useCallback(() => {
    setFullscreenTelemetryPosition({ x: 16, y: 64 });
  }, []);

  const handleFullscreenTelemetryPointerDown = useCallback((event) => {
    if (event.button != null && event.button !== 0) return;
    const bar = fullscreenTelemetryBarRef.current;
    const surface = fullscreenSurfaceRef.current;
    if (!bar || !surface) return;
    event.preventDefault();
    event.stopPropagation();
    bar.setPointerCapture?.(event.pointerId);
    fullscreenTelemetryDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: fullscreenTelemetryPosition.x,
      originY: fullscreenTelemetryPosition.y,
    };
    showFullscreenControls(2200);
  }, [fullscreenTelemetryPosition.x, fullscreenTelemetryPosition.y, showFullscreenControls]);

  const handleFullscreenTelemetryPointerMove = useCallback((event) => {
    const drag = fullscreenTelemetryDragRef.current;
    const bar = fullscreenTelemetryBarRef.current;
    const surface = fullscreenSurfaceRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !bar || !surface) return;
    event.preventDefault();
    event.stopPropagation();
    const surfaceRect = surface.getBoundingClientRect();
    const barRect = bar.getBoundingClientRect();
    const nextX = drag.originX + event.clientX - drag.startX;
    const nextY = drag.originY + event.clientY - drag.startY;
    setFullscreenTelemetryPosition({
      x: Math.max(8, Math.min(nextX, Math.max(8, surfaceRect.width - barRect.width - 8))),
      y: Math.max(8, Math.min(nextY, Math.max(8, surfaceRect.height - barRect.height - 8))),
    });
  }, []);

  const handleFullscreenTelemetryPointerUp = useCallback((event) => {
    const drag = fullscreenTelemetryDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    fullscreenTelemetryBarRef.current?.releasePointerCapture?.(event.pointerId);
    fullscreenTelemetryDragRef.current = null;
  }, []);

  useEffect(() => {
    if (!fullscreenActive || !isPlaying) {
      clearFullscreenControlsTimer();
      setFullscreenControlsVisible(true);
      return undefined;
    }
    showFullscreenControls(1800);
    return clearFullscreenControlsTimer;
  }, [clearFullscreenControlsTimer, fullscreenActive, isPlaying, showFullscreenControls]);

  useEffect(() => {
    if (isPlaying && mobileEventSheetOpen) setMobileEventSheetOpen(false);
  }, [isPlaying, mobileEventSheetOpen]);

  const toggleFullscreenOverlay = useCallback(async () => {
    const surface = fullscreenSurfaceRef.current;
    const video = videoRef.current;
    if (!surface && !video) return;
    try {
      if (useSarahManagedFullscreen) {
        if (video) {
          pendingMasterTimeRef.current = video.currentTime;
          resumeAfterShellFullscreenToggleRef.current = !video.paused;
        }
        setTelemetryDisplayMode("overlay");
        const fullscreenElement = document.fullscreenElement || document.webkitFullscreenElement;
        if (fullscreenElement === video || fullscreenElement === surface) {
          const exitFullscreen = document.exitFullscreen || document.webkitExitFullscreen;
          await exitFullscreen?.call(document);
        } else {
          if (fullscreenElement) {
            const exitFullscreen = document.exitFullscreen || document.webkitExitFullscreen;
            await exitFullscreen?.call(document);
          }
          const requestVideoFullscreen = video?.requestFullscreen
            || video?.webkitRequestFullscreen
            || video?.webkitEnterFullscreen;
          if (requestVideoFullscreen) {
            await Promise.resolve(requestVideoFullscreen.call(video));
          } else {
            setShellFullscreenActive((current) => !current);
          }
        }
        setFullscreenControlsVisible(true);
        pulseHaptic([12, 24, 12]);
        return;
      }
      if (document.fullscreenElement === surface || document.fullscreenElement === video) {
        await document.exitFullscreen?.();
        pulseHaptic([12, 24, 12]);
        return;
      }
      if (document.fullscreenElement) await document.exitFullscreen?.();
      const requestFullscreen = surface?.requestFullscreen
        || surface?.webkitRequestFullscreen
        || surface?.msRequestFullscreen;
      if (!requestFullscreen) throw new Error("This browser does not expose the Fullscreen API.");
      await requestFullscreen.call(surface);
      setTelemetryDisplayMode("overlay");
      pulseHaptic([12, 24, 12]);
    } catch (err) {
      console.warn("Fullscreen playback could not be opened:", err);
    }
  }, [pulseHaptic, useSarahManagedFullscreen]);

  // Scroll-to-top
  const [showScrollTop, setShowScrollTop] = useState(false);
  useEffect(() => {
    const onScroll = () => setShowScrollTop(window.scrollY > 300);
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (addingNew || e.isComposing) return;
      const code = videoShortcutCode(e);
      const active = e.target?.ownerDocument?.activeElement || document.activeElement;
      if (e.defaultPrevented || active?.closest?.("[data-anatomy-dialog],[role=menu]") || active?.getAttribute?.("role") === "slider") return;
      if ((e.ctrlKey || e.altKey || e.metaKey) && !(e.ctrlKey && !e.altKey && !e.metaKey && ['ArrowLeft','ArrowRight'].includes(code))) return;
      const inInput = active?.tagName === "INPUT" || active?.tagName === "TEXTAREA" || active?.tagName === "SELECT";
      if (fullTelemetryView && code === "KeyH" && !inInput && !active?.isContentEditable && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); active?.blur?.(); setPlaybackControlsRevealed(false);setVideoControlsHidden(v => !v); return; }
      if (active?.isContentEditable) return;
      if (videoOnly && code === 'Escape') { e.preventDefault(); setVideoControlsHidden(false); return; }
      const focusedCamera = active?.matches?.('[data-camera]') ? active : null;
      if (code === 'Escape' && focusedCamera) { e.preventDefault(); focusedCamera.blur(); return; }
      if (!inInput && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey && /^(Numpad|Digit)[1-9]$/.test(code)) {
        e.preventDefault(); directSpeedShortcutRef.current?.(Number(code.slice(-1))); return;
      }
      if (!inInput && !e.ctrlKey && !e.altKey && !e.metaKey) {
        const zoomKey = e.key === '+' || e.key === '=' || code === 'NumpadAdd' ? '+' : e.key === '-' || code === 'NumpadSubtract' ? '-' : null;
        if (zoomKey || ((focusedCamera||e.currentTarget===telemetryWindow.target) && videoViewRef.current.zoom > 1 && ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(code))) {
          e.preventDefault(); updateVideoView(zoomKey || code); return;
        }
      }
      if (!inInput && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey && (e.key === "[" || e.key === "]")) {
        e.preventDefault();
        speedShortcutRef.current?.(e.key === "]" ? 1 : -1);
        return;
      }
      if (fullTelemetryView && ["KeyN", "KeyC"].includes(code) && !inInput && !active?.isContentEditable && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault(); toggleSubjectiveRef.current?.(code === "KeyC" ? "climax" : "near_climax"); return;
      }
      if (isFocusShortcut({code,repeat:e.repeat,ctrlKey:e.ctrlKey,metaKey:e.metaKey,altKey:e.altKey}, active)) {
        e.preventDefault();
        if(fullTelemetryView&&telemetryWindow.target&&(e.currentTarget===telemetryWindow.target||e.target?.ownerDocument===telemetryWindow.target.document)){toggleMonitorImmersive();}
        else if(fullTelemetryView){setPlaybackControlsRevealed(false);setTelemetryFocus((current) => !current);}
        else void toggleFullscreenOverlay();
        return;
      }
      if(fullTelemetryView&&code==="Escape"&&monitorImmersive&&(e.currentTarget===telemetryWindow.target||e.target?.ownerDocument===telemetryWindow.target?.document)){e.preventDefault();setMonitorImmersive(false);if(telemetryWindow.target.document.fullscreenElement)telemetryWindow.target.document.exitFullscreen?.().catch(()=>{});return;}
      if (fullTelemetryView && code === "Escape" && telemetryFocus) {
        e.preventDefault();
        setTelemetryFocus(false);
        return;
      }

      // Space: play/pause (not when typing)
      if (code === "Space" && !inInput) {
        e.preventDefault();
        if (videoRef.current) {
          playbackBufferRef.current ? playbackBufferRef.current.toggle() : videoRef.current.paused ? videoRef.current.play() : pauseReviewVideo();
        }
      }

      if ((code === "ArrowLeft" || code === "ArrowRight") && !inInput && !e.altKey && !e.metaKey && videoRef.current) {
        e.preventDefault();
        const direction = code === "ArrowLeft" ? -1 : 1;
        const quality = videoRef.current.getVideoPlaybackQuality?.();
        const measuredFps = quality?.totalVideoFrames > 10 && videoRef.current.currentTime > 0.5
          ? quality.totalVideoFrames / videoRef.current.currentTime
          : 0;
        if (measuredFps >= 10 && measuredFps <= 120) frameDurationRef.current = 1 / measuredFps;
        const jumpS = e.ctrlKey ? 5 : fullTelemetryView ? frameDurationRef.current : (e.shiftKey ? 30 : 5);
        if (fullTelemetryView && !e.ctrlKey) pauseReviewVideo();
        setSynchronizedVideoTime(Math.max(0, Math.min(videoDuration || Infinity, videoRef.current.currentTime + (direction * jumpS))));
      }

      // M: toggle timestamped voice annotation. Playback resumes only after transcription + save.
      if (['KeyM','KeyS'].includes(code) && !inInput && !addingNew && !e.repeat) {
        e.preventDefault();
        openEventEditorRef.current?.(code==='KeyM');
      }


    };
    window.addEventListener("keydown", handleKeyDown);
    telemetryWindow.target?.addEventListener("keydown", handleKeyDown);
    return () => { window.removeEventListener("keydown", handleKeyDown); telemetryWindow.target?.removeEventListener("keydown", handleKeyDown); };
  }, [telemetryWindow.target, monitorImmersive, addingNew, fullTelemetryView, telemetryFocus, videoOnly, playheadS, lastUsedCat, setSynchronizedVideoTime, toggleQuickDictation, videoDuration, toggleFullscreenOverlay]);

  // Click on chart → seek video
  const handleChartClick = useCallback((data) => {
    if (data?.activeLabel == null) return;
    const sessionT = Number(data.activeLabel);
    setPlayheadS(sessionT);
    const videoT = Math.max(0, sessionT - videoOffset);
    setSynchronizedVideoTime(videoT);
  }, [setSynchronizedVideoTime, videoOffset]);

  // Click event note → seek to it
  const seekToEvent = (ev, idx) => {
    setActiveEventIdx(idx);
    const time=ev.visual_annotation?.frame?.session_time_s??ev.time_s;
    setPlayheadS(time);
    const videoT = Math.max(0, time - videoOffset);
    setSynchronizedVideoTime(videoT);
  };

  const seekToMotionPeak = (timeS) => {
    setPlayheadS(timeS);
    const videoT = Math.max(0, timeS - videoOffset);
    setSynchronizedVideoTime(videoT);
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    pulseHaptic(10);
    if (playbackBufferRef.current) playbackBufferRef.current.toggle(); else if (v.paused) void v.play().catch(() => {}); else v.pause();
  };

  const stepFrames = (seconds) => {
    const v = videoRef.current;
    if (!v) return;
    pulseHaptic(8);
    setSynchronizedVideoTime(Math.max(0, v.currentTime + seconds));
  };

  const stepOneFrame = (direction) => {
    const v = videoRef.current;
    if (!v) return;
    pauseReviewVideo();
    const quality = v.getVideoPlaybackQuality?.();
    const measuredFps = quality?.totalVideoFrames > 10 && v.currentTime > 0.5
      ? quality.totalVideoFrames / v.currentTime
      : 0;
    if (measuredFps >= 10 && measuredFps <= 120) frameDurationRef.current = 1 / measuredFps;
    pulseHaptic(8);
    setSynchronizedVideoTime(Math.max(0, Math.min(videoDuration || Infinity, v.currentTime + (direction * frameDurationRef.current))));
  };

  const openFullTelemetryView = () => {
    const video = videoRef.current;
    if (video) {
      pendingMasterTimeRef.current = video.currentTime;
      pauseReviewVideo();
    }
    setFullTelemetryView(true);
  };

  const openDualMonitor = () => {
    if (!telemetryWindow.open()) { showQuickNotice("Allow pop-ups for Sarah to open the telemetry monitor.", "error"); return; }
    setVideoControlsHidden(false);setPlaybackControlsRevealed(false); setTelemetryFocus(false); openFullTelemetryView();
  };
  const closeFullTelemetryView = () => {
    telemetryWindow.close();
    const video = videoRef.current;
    if (video) {
      pendingMasterTimeRef.current = video.currentTime;
      pauseReviewVideo();
    }
    setFullTelemetryView(false);
  };

  useReviewDisplayBack({active:fullTelemetryView, targetWindow:telemetryWindow.target, onBack:() => {
    if(visualMarkupTarget){const win=telemetryWindow.target||window;if(win.dispatchEvent(new win.Event('sarah:visual-back',{cancelable:true})))setVisualMarkupTarget(null);return true;}
    if (addingNew) { handleAnnotationOpenChange(false); return true; }
    if (monitorImmersive) {
      setMonitorImmersive(false);
      const doc=telemetryWindow.target?.document;
      if(doc?.fullscreenElement)void doc.exitFullscreen?.().catch(()=>{});
      return true;
    }
    if (videoControlsHidden || telemetryFocus || document.fullscreenElement) {
      setVideoControlsHidden(false); setTelemetryFocus(false); setPlaybackControlsRevealed(false);
      if(document.fullscreenElement)void document.exitFullscreen?.().catch(()=>{});
      return true;
    }
    closeFullTelemetryView(); return false;
  }});

  const openSnapshotInFullTelemetry = useCallback((snapshot) => {
    const sessionTime = Math.max(0, Number(snapshot?.time_s) || 0);
    const requestedFeedKey = snapshotCameraKey(snapshot);
    const requestedFeed = videoFeeds[requestedFeedKey];
    const currentVideo = videoRef.current;
    pauseReviewVideo();

    if (requestedFeed?.src) {
      const nextOffset = Number(requestedFeed.timelineOffsetSeconds) || 0;
      pendingMasterTimeRef.current = sessionTimeToMediaTime(sessionTime, nextOffset);
      setPlayheadS(sessionTime);
      setVideoOffset(nextOffset);
      setActiveFeedKey(requestedFeedKey);
      setVideoSrc(requestedFeed.src);
    } else {
      setSynchronizedVideoTime(sessionTimeToMediaTime(sessionTime, videoOffset, videoDuration));
    }
    setFullTelemetryView(true);
  }, [setSynchronizedVideoTime, videoDuration, videoFeeds, videoOffset]);

  const setSpeed = (speed) => {
    playbackSpeedRef.current = speed;
    setPlaybackSpeed(speed);
    if (videoRef.current) videoRef.current.playbackRate = speed;
    loadedFeeds.forEach((feed) => {
      if (feed.key !== activeFeedKey && videoFeedRefs.current[feed.key]) {
        videoFeedRefs.current[feed.key].playbackRate = speed;
      }
    });
  };

  directSpeedShortcutRef.current = speed => { setSpeed(speed); showQuickNotice(`Playback speed: ${speed}×`); };
  speedShortcutRef.current = (direction) => {
    // Haruna uses additive 0.1x steps; bound them to Chromium's playback range.
    const speed = Math.min(16, Math.max(0.1, Number((playbackSpeedRef.current + direction * 0.1).toFixed(2))));
    setSpeed(speed);
    showQuickNotice(`Playback speed: ${speed.toFixed(2)}×`);
  };

  const editSubjective = (id, boundary, time) => {
    try { subjective.save(editSubjectiveEpisode(subjective.current.current, id, boundary, time, timelineRows, session)); }
    catch (error) { showQuickNotice(error.message, "error"); }
  };
  const toggleSubjective = (kind = "near_climax") => {
    const video = videoRef.current;
    const closing=subjective.current.current.some(e=>e.end_s==null&&(e.kind||'near_climax')===kind);
    if (!closing&&(!video||video.readyState<2)) { showQuickNotice("Load the video before starting an episode mark.", "error"); return; }
    const source = videoFeeds[activeFeedKey] || {};
    const time = video?mediaTimeToSessionTime(video.currentTime, videoOffset):playheadS;
    let thumbnail = "";
    if (!subjective.current.current.some((e) => e.end_s == null && (e.kind || "near_climax") === kind)) {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 320; canvas.height = Math.max(1, Math.round(320 * video.videoHeight / video.videoWidth));
        canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
        thumbnail = canvas.toDataURL("image/jpeg", 0.7);
      } catch {
        const filename = source.localPath?.split(/[\\/]/).at(-1) || source.fileName;
        if (filename) thumbnail = `/api/files/local-video/still?${new URLSearchParams({ filename, time: String(video.currentTime), fingerprint: source.fingerprint || "" })}`;
      }
      if (!thumbnail) { showQuickNotice("Could not capture the start thumbnail. Link the original source video and try again.", "error"); return; }
    }
    try {
      subjective.save(toggleSubjectiveEpisode(subjective.current.current, time,
        { key: activeFeedKey, label: source.label, localPath: source.localPath, filename: source.fileName, fingerprint: source.fingerprint, timelineOffsetSeconds: videoOffset },
        thumbnail, timelineRows, session, crypto.randomUUID(), kind));
    } catch (error) { showQuickNotice(error.message, "error"); }
  };
  toggleSubjectiveRef.current = toggleSubjective;
  const seekSubjective = (episode) => {
    const savedSource = episode.source || {};
    const match = Object.entries(videoFeeds).find(([key, candidate]) => savedSource.localPath
      ? candidate.localPath === savedSource.localPath || (savedSource.fingerprint && candidate.fingerprint === savedSource.fingerprint)
      : key === savedSource.key);
    const feedKey = match?.[0];
    const feed = match?.[1];
    if (!feed?.src) { showQuickNotice("Load this episode's source camera to view its start.", "error"); return; }
    const nextOffset = Number(feed.timelineOffsetSeconds) || 0;
    pauseReviewVideo();
    if (activeFeedKey !== feedKey) {
      pendingMasterTimeRef.current = sessionTimeToMediaTime(episode.start_s, nextOffset);
      setActiveFeedKey(feedKey); setVideoOffset(nextOffset); setVideoSrc(feed.src); setPlayheadS(episode.start_s);
    } else setSynchronizedVideoTime(sessionTimeToMediaTime(episode.start_s, nextOffset, videoDuration));
    if (!fullTelemetryView) {
      pendingMasterTimeRef.current = sessionTimeToMediaTime(episode.start_s, nextOffset);
      setFullTelemetryView(true);
    }
  };

  const handleWidthDragStart = useCallback((e) => {
    if (!layoutRef.current) return;
    e.preventDefault();
    const rect = layoutRef.current.getBoundingClientRect();
    widthDragStartRef.current = {
      x: e.clientX,
      width: playerWidth,
      layoutWidth: rect.width || 1,
    };

    const onMove = (ev) => {
      const { x, width, layoutWidth } = widthDragStartRef.current;
      const delta = ((ev.clientX - x) / layoutWidth) * 100;
      setPlayerWidth(Math.max(48, Math.min(78, Math.round(width + delta))));
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }, [playerWidth]);

  const scrubTimelineFromPointer = useCallback((e) => {
    const v = videoRef.current;
    if (!v || !videoDuration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setSynchronizedVideoTime(frac * videoDuration);
  }, [setSynchronizedVideoTime, videoDuration]);

  const handleTimelinePointerDown = useCallback((e) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    scrubTimelineFromPointer(e);
  }, [scrubTimelineFromPointer]);

  const handleTimelinePointerMove = useCallback((e) => {
    if (!e.currentTarget.hasPointerCapture?.(e.pointerId)) return;
    scrubTimelineFromPointer(e);
  }, [scrubTimelineFromPointer]);

  const handleTimelinePointerUp = useCallback((e) => {
    if (!e.currentTarget.hasPointerCapture?.(e.pointerId)) return;
    scrubTimelineFromPointer(e);
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    if (videoRef.current) {
      syncSecondaryVideos(videoRef.current.currentTime, !videoRef.current.paused, true);
    }
  }, [scrubTimelineFromPointer, syncSecondaryVideos]);

  const handleTimelinePointerCancel = useCallback((e) => {
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    }
  }, []);

  const currentHR = useMemo(() => nearestHR(chartData, playheadS), [chartData, playheadS]);
  const currentTelemetryRow = useMemo(
    () => nearestTelemetryRow(timelineRows, playheadS),
    [playheadS, timelineRows],
  );
  const displayedVideoTime = sessionTimeToMediaTime(playheadS, videoOffset, videoDuration);

  const savedMotionSummary = !isExploration ? session.motion_analysis_summary : null;
  const motionEvidence = !isExploration ? getMotionEvidenceSummary(session) : null;
  const timelineEventEntries = useMemo(() => annotationTimelineEntries(events), [events]);
  const visibleEventEntries = useMemo(() => filterAnnotationTimeline(timelineEventEntries, manualVisualReviews, annotationSourceFilter)
    .filter(({ ev }) => (
      selectedEventFilters.length === 0
      || EVENT_FILTERS.some((filter) => selectedEventFilters.includes(filter.key) && filter.matches(ev))
    )), [timelineEventEntries, selectedEventFilters, manualVisualReviews, annotationSourceFilter]);
  const visibleEvents = useMemo(() => visibleEventEntries.map(({ ev }) => ev), [visibleEventEntries]);
  const filteredVisualSnapshots = useMemo(() => visualSnapshotReviews.filter((snapshot) => {
    if (snapshotCameraFilter !== "all" && snapshotCameraKey(snapshot) !== snapshotCameraFilter) return false;
    if (!selectedSnapshotFilters.length) return true;
    const text = visualSnapshotSearchText(snapshot);
    return VISUAL_SNAPSHOT_FILTERS.some((filter) => selectedSnapshotFilters.includes(filter.key) && filter.terms.test(text));
  }), [selectedSnapshotFilters, snapshotCameraFilter, visualSnapshotReviews]);
  const priorSnapshotById = useMemo(() => {
    const priorById = new Map();
    const grouped = new Map();
    visualSnapshotReviews.forEach((snapshot) => {
      const key = snapshotCameraKey(snapshot);
      grouped.set(key, [...(grouped.get(key) || []), snapshot]);
    });
    grouped.forEach((snapshots) => {
      snapshots.sort((left, right) => Number(left.time_s) - Number(right.time_s));
      snapshots.forEach((snapshot, index) => {
        if (index > 0) priorById.set(snapshot.id || `${snapshot.source_video_role}-${snapshot.time_s}`, snapshots[index - 1]);
      });
    });
    return priorById;
  }, [visualSnapshotReviews]);
  const closestVisibleEvent = useMemo(() => {
    if (!visibleEventEntries.length) return null;
    return visibleEventEntries.reduce((closest, entry) => (
      Math.abs(Number(entry.ev.time_s) - playheadS) < Math.abs(Number(closest.ev.time_s) - playheadS)
        ? entry
        : closest
    ), visibleEventEntries[0]);
  }, [playheadS, visibleEventEntries]);
  const closestVisibleEventHR = useMemo(
    () => closestVisibleEvent ? nearestHR(chartData, Number(closestVisibleEvent.ev.time_s)) : null,
    [chartData, closestVisibleEvent],
  );
  const closestVisibleEventCategories = closestVisibleEvent
    ? normalizeCategoryArray(closestVisibleEvent.ev.category)
    : [];
  const closestVisibleEventPrimaryCategory = closestVisibleEventCategories[0] || "other";
  const closestVisibleEventPrimaryMeta = getCategoryMeta(closestVisibleEventPrimaryCategory);
  const closestVisibleEventDeltaSeconds = closestVisibleEvent
    ? Math.round(Math.abs(Number(closestVisibleEvent.ev.time_s) - playheadS))
    : 0;
  const closestVisibleEventRelativeText = closestVisibleEvent
    ? closestVisibleEventDeltaSeconds < 1
      ? "At current playback position"
      : `${closestVisibleEventDeltaSeconds}s ${Number(closestVisibleEvent.ev.time_s) < playheadS ? "ago" : "ahead"}`
    : "";
  const closestVisibleEventHrText = closestVisibleEventHR != null && currentHR != null
    ? `HR ${closestVisibleEventHR} → Now ${currentHR}`
    : closestVisibleEventHR != null
      ? `HR ${closestVisibleEventHR}`
      : currentHR != null
        ? `Now ${currentHR}`
        : "";
  const hasSidebarContent = chartData.length > 0 || events.length > 0 || !!savedMotionSummary;
  const showSidebar = hasSidebarContent && telemetryDisplayMode === "sidebar";
  const showMobileEventPanel = telemetryDisplayMode === "overlay" && closestVisibleEvent && !fullscreenActive;
  const mobileEventPanelExpanded = mobileEventSheetOpen && !fullscreenActive;
  const mobileNearbyEventEntries = useMemo(() => visibleEventEntries
    .map(({ ev, i }) => ({ ev, i, dist: Math.abs(Number(ev.time_s) - playheadS) }))
    .filter(({ dist }) => dist <= 120)
    .sort((a, b) => a.dist - b.dist)
    .slice(0, 5), [playheadS, visibleEventEntries]);
  const fullscreenEventSequence = useMemo(() => {
    if (!visibleEventEntries.length) return [];
    const ordered = [...visibleEventEntries].sort((a, b) => Number(a.ev.time_s) - Number(b.ev.time_s));
    let nearestIndex = 0;
    for (let index = 1; index < ordered.length; index += 1) {
      if (
        Math.abs(Number(ordered[index].ev.time_s) - playheadS)
        < Math.abs(Number(ordered[nearestIndex].ev.time_s) - playheadS)
      ) nearestIndex = index;
    }
    return [
      { ...ordered[nearestIndex - 1], position: "Previous" },
      { ...ordered[nearestIndex], position: "Nearest" },
      { ...ordered[nearestIndex + 1], position: "Next" },
    ].filter((entry) => entry.ev);
  }, [playheadS, visibleEventEntries]);
  const fullTelemetryEvents = useMemo(() => {
    const ordered = [...timelineEventEntries]
      .sort((left, right) => Number(left.ev.time_s) - Number(right.ev.time_s));
    const current = [...ordered].reverse().find(({ ev }) => Number(ev.time_s) <= playheadS) || null;
    const upcoming = ordered.find(({ ev }) => Number(ev.time_s) > playheadS) || null;
    return { current, upcoming };
  }, [timelineEventEntries, playheadS]);
  const bloodPressureReadings = useMemo(() => (
    normalizeTimedReadings(bloodPressureReadingsFromSession(session), session)
  ), [session]);
  const pulseOxReadings = useMemo(() => (
    normalizeTimedReadings(pulseOxReadingsFromSession(session), session)
  ), [session]);
  const hasSpo2 = useMemo(() => pulseOxReadings.some((reading) => (
    Number.isFinite(Number(reading?.spo2_percent ?? reading?.spo2 ?? reading?.oxygen_saturation))
  )), [pulseOxReadings]);
  const displayedFeeds = videoLayout === "multi"
    ? loadedFeeds
    : loadedFeeds.filter((feed) => feed.key === activeFeedKey);
  const fullscreenControlsShown = !fullscreenActive || !isPlaying || fullscreenControlsVisible;
  const quickDictationBusy = quickListening || quickTranscribing;
  const quickDictationLabel = quickListening
    ? "Stop recording and save event"
    : quickTranscribing
      ? "Transcribing voice event"
      : `Dictate event at ${fmtMmSs(playheadS)}`;

  const handleAnnotationOpenChange = (open) => {
          if (!open) {
            dialogDictationEpoch.current++;
            dialogMicrophone.current?.cancel();
            mediaStreamRef.current?.getTracks().forEach(track=>track.stop());
            stopListening();
            setIsListening(false);setInterimText('');setDictationLevel(0);
            setAddingNew(false);annotationAnchorRef.current=null;
            setAutoTagging(false);
            setSavingEvent(false);
            autoTagRequestIdRef.current += 1;
            autoTagPromiseRef.current = null;
            autoTagPromiseNoteRef.current = "";
            setAutoTagSuggestion(null);
            setAutoTagSuggestionNote("");
            setAutoTagError("");
            setNewCatsTouched(false);
          }
        };
  const playbackPhaseVoice = useVideoPhaseAnnouncements({ videoRef, active: fullTelemetryView, sessionId: session?.id, feedKey: activeFeedKey, offset: videoOffset, rows: timelineRows, civetRows: civet.rows, exploration: isExploration, microphoneActive: quickListening || isListening });
  const cameraLayoutControls = (
    <>
      <select aria-label="Second camera angle" value={secondAngleKey === activeFeedKey ? '' : secondAngleKey}
        onChange={e => { setSecondAngleKey(e.target.value); selectView(activeFeedKey); }}
        className="min-w-0 max-w-48 rounded border border-border bg-card px-2 py-1 text-sm">
        <option value="">+ Add second angle</option>
        {loadedFeeds.filter(f => f.key !== activeFeedKey).map(f => <option key={f.key} value={f.key}>{f.label}</option>)}
      </select>
      {secondAngleKey && secondAngleKey !== activeFeedKey && <button type="button"
        aria-label="Side-by-side cameras" aria-pressed={cameraLayout === 'split'}
        onClick={() => setCameraLayout(current => current === 'stacked' ? 'split' : 'stacked')}
        className="shrink-0 rounded border border-border px-2 py-1 text-sm">
        {cameraLayout === 'stacked' ? 'Stacked' : 'Side by side'}
      </button>}
    </>
  );
  const telemetryPanel = (
          <aside className={telemetryWindow.target ? `telemetry-monitor dark ${monitorImmersive?"monitor-immersive":""}` : "single-window-telemetry flex min-h-0 min-w-0 flex-col gap-2 overflow-hidden"}>
            <div className="review-sidebar-tools"><VideoPhaseVoice controller={playbackPhaseVoice} />
            {telemetryWindow.target && <div className="monitor-toolbar">
              <strong className="text-primary">Telemetry | {fmtMmSs(playheadS)}</strong>
              <button onClick={togglePlay}>{(isPlaying || playbackBuffer.waiting) ? "Pause" : "Play"}</button>
              <button onClick={() => toggleSubjective("near_climax")}>{subjective.episodes.some(e => e.end_s == null && e.kind !== "climax") ? "End near climax (N)" : "Start near climax (N)"}</button>
              <button onClick={() => toggleSubjective("climax")}>{subjective.episodes.some(e => e.end_s == null && e.kind === "climax") ? "End climax (C)" : "Start climax (C)"}</button>
              <button onClick={() => telemetryWindow.target.dispatchEvent(new telemetryWindow.target.KeyboardEvent("keydown", {code:"KeyS",bubbles:true}))}>Annotate (S)</button><button onClick={() => telemetryWindow.target.dispatchEvent(new telemetryWindow.target.KeyboardEvent("keydown", {code:"KeyM",bubbles:true}))}>Dictate (M)</button>
              <button onClick={toggleMonitorImmersive}>Fullscreen (F)</button>
              <button onClick={telemetryWindow.close}>Single window</button>
              <span role="status">{subjective.error || (subjective.saving ? "Saving episode..." : "")}</span>
            </div>}
            <div ref={telemetryOverlays.setPickerTarget} className={`${telemetryFocus && !telemetryWindow.target ? 'hidden' : ''} relative z-50 shrink-0`} />
            <TelemetryPickerMenu label="Channels" className={telemetryFocus ? "hidden" : ""} options={[
              hasSpo2 && ["spo2", "SpO2"],
              (howl.rows.length > 0 || howl.error) && ["howl", "Howl"],
              (civet.rows.length > 0 || civet.loading || civet.error) && ["civet", "CIVET"],
              ["respiration", "Resp"], ["motion", "Motion"],
            ].filter(Boolean).map(([id,label])=>({id,label,checked:Boolean(fullTelemetryChannels[id]),onChange:()=>setFullTelemetryChannels(current=>({...current,[id]:!current[id]}))}))} />
            </div><div className={telemetryWindow.target ? "monitor-dashboard" : "min-h-0 flex-1"}>
              <VideoSyncPhysiologySidebar
                timelineRows={timelineRows}
                playheadS={playheadS}
                xDomain={xDomain}
                zoomWindow={zoomWindow}
                onZoomWindowChange={setZoomWindow}
                onSeek={(sessionTime) => handleChartClick({ activeLabel: sessionTime })}
                onPlay={() => { const promise=videoRef.current?.play();promise?.catch(()=>showQuickNotice('Video playback could not start. Use the playback bar to try again.','error')); }}
                bloodPressureReadings={bloodPressureReadings}
                pulseOxReadings={pulseOxReadings}
                compact
                resizable={!telemetryWindow.target}
                dashboard={Boolean(telemetryWindow.target)}
                showWindowControls={false}
                overlays={telemetryOverlays}
                optionalChannels={fullTelemetryChannels}
                howl={howl}
                civet={civet}
                phaseSession={session}
                physiologicalLoad={isExploration}
                subjectiveEpisodes={subjective.episodes}
                onEpisodeEdit={editSubjective} onEpisodeEditStart={pauseReviewVideo}
              />
            </div>
            {telemetryWindow.target && <div className="monitor-events">{[{label:'Current event',entry:fullTelemetryEvents.current},{label:'Upcoming event',entry:fullTelemetryEvents.upcoming}].map(({label,entry})=><VideoEventContextCard key={label} label={label} entry={entry} rows={timelineRows} onSeek={({ev,i})=>seekToEvent(ev,i)} onVisualOpen={openVisualMarkup}/>)}</div>}
          </aside>
  );

  return (
    <div className="video-sync-review bg-card rounded-xl border border-border overflow-hidden">
      {fullTelemetryView&&<ReviewEpisodeStatus episodes={subjective.episodes} time={playheadS} rows={timelineRows} pressure={civet.rows} onFinish={toggleSubjective} saving={subjective.saving} error={subjective.error} onRetry={subjective.retry}/>}
      {playbackBuffer.waiting && createPortal(<div role="status" aria-label="Playback buffering" className="dark fixed bottom-4 left-1/2 z-[11900] flex -translate-x-1/2 items-center gap-3 rounded-lg border border-primary/40 bg-card/95 px-3 py-2 text-sm shadow-lg">
        <span>Buffering for {playbackBuffer.rate}× · {Math.floor(playbackBuffer.ahead || 0)}/{Math.ceil(playbackBuffer.target || 0)} s</span>
        <button type="button" className="rounded border border-border px-2 py-1" onClick={pauseReviewVideo}>Pause</button>
      </div>, document.fullscreenElement || document.body)}
      {fullTelemetryView && typeof document !== "undefined" && createPortal(
        <div ref={fullTelemetryRootRef} data-review-cursor-idle={reviewCursorIdle} className="dark fixed inset-0 z-[11000] grid h-[100svh] w-screen gap-1 overflow-hidden bg-background p-2 text-foreground"
          style={{ padding: videoOnly ? 0 : undefined, gridTemplateColumns: videoOnly || telemetryWindow.target || telemetryViewport < 800 ? "minmax(0,1fr)" : `minmax(0,1fr) 6px ${telemetrySidebarWidth}px`, gridTemplateRows: !videoOnly && !telemetryWindow.target && telemetryViewport < 800 ? "minmax(220px,45%) minmax(0,1fr)" : undefined }}>
          <main className="relative flex min-h-0 min-w-0 flex-col gap-2">
            <header className={`video-full-header ${videoOnly || telemetryFocus || telemetryWindow.target ? "hidden" : "flex"} h-10 shrink-0 items-center justify-between gap-2 rounded-xl border border-white/10 bg-card/95 px-2.5`}>
              <div className="flex min-w-0 items-center gap-2">
                <Activity className="h-4 w-4 shrink-0 text-primary" />
                <span className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.15em] text-primary">Full Telemetry</span>
                <div className="flex min-w-0 gap-1 overflow-x-auto">
                  {loadedFeeds.map((feed) => (
                    <button
                      key={feed.key}
                      type="button"
                      onClick={() => selectMasterFeed(feed.key)}
                      className={`whitespace-nowrap rounded-md px-2 py-1 text-[9px] font-semibold ${activeFeedKey === feed.key ? "bg-primary text-primary-foreground" : "border border-border text-muted-foreground hover:text-foreground"}`}
                    >
                      {feed.key === "main" ? "Main" : feed.key === "lower_body" ? "Feet" : feed.label}
                    </button>
                  ))}
                </div>
              </div>
              {!telemetryWindow.target && cameraLayoutControls}
              <button type="button" onClick={openDualMonitor} className="rounded border border-primary/40 px-2 py-1 text-xs">Dual monitors</button>
              <button type="button" onClick={() => {setPlaybackControlsRevealed(false);setVideoControlsHidden(true);}} title="Video and overlays only; H or Escape restores the display" className="shrink-0 rounded-md border border-border px-2 py-1 text-[10px]">Video only (H)</button>
              <button type="button" onClick={() => setTelemetryFocus(true)} title="Video and sidebar only (F); F or Escape restores controls" className="ml-auto shrink-0 rounded-md border border-border px-2 py-1 text-[10px]">Focus (F)</button>
              <button type="button" onClick={closeFullTelemetryView} className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border px-2 py-1 text-[10px] font-semibold text-muted-foreground hover:text-foreground">
                <X className="h-3.5 w-3.5" /> Exit
              </button>
            </header>

            <div className={`${videoOnly || telemetryFocus || telemetryWindow.target ? 'hidden' : 'grid'} video-event-context-row shrink-0 grid-cols-2 gap-2`}>
              {[{label:'Current Event',entry:fullTelemetryEvents.current},{label:'Upcoming Event',entry:fullTelemetryEvents.upcoming}].map(({label,entry})=><VideoEventContextCard key={label} label={label} entry={entry} rows={timelineRows} onSeek={({ev,i})=>seekToEvent(ev,i)} onVisualOpen={openVisualMarkup}/>)}
            </div>

            <div className={`relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-black ${videoOnly ? "" : "rounded-xl border border-white/10"}`}>
              {videoOnly&&<button type="button" onClick={()=>setPlaybackControlsRevealed(value=>!value)} aria-pressed={playbackControlsRevealed} className="review-playback-reveal absolute bottom-2 right-2 z-50 rounded border border-white/30 bg-black/70 px-3 py-1 text-sm text-white">Playback controls</button>}
              <StackedVideoViews annotation={events[activeEventIdx]?.visual_annotation} frameTimeS={playheadS} onPlaybackClick={event=>{const now=Date.now(),old=reviewTap.current,count=now-old.at<450&&Math.hypot(event.clientX-old.x,event.clientY-old.y)<36?old.count+1:1;reviewTap.current={at:now,count,x:event.clientX,y:event.clientY};if(count>=3){event.preventDefault();event.stopPropagation();reviewTap.current.count=0;setVideoControlsHidden(false);setTelemetryFocus(false);setPlaybackControlsRevealed(true);}else if(videoOnly||telemetryFocus)setPlaybackControlsRevealed(value=>!value);}} cleanVideo={videoOnly} layout={cameraLayout} master={{...videoFeeds[activeFeedKey],key:activeFeedKey,label:videoFeeds[activeFeedKey]?.label || 'Master camera',src:videoFeeds[activeFeedKey]?.src || videoSrc}}
                secondary={secondAngleKey!==activeFeedKey?loadedFeeds.find(f=>f.key===secondAngleKey):null}
                masterRef={videoRef} secondaryRefs={videoFeedRefs} views={feedViews} selected={selectedViewKey}
                onSelect={selectView} onReady={handleSecondaryReady}
                onReset={key=>{selectView(key);updateVideoView('reset');}} />
              <div ref={telemetryOverlays.setTarget} className="video-overlay-layer" />
              {!videoOnly && (subjective.episodes.some((e) => e.end_s == null) || subjective.error || subjective.saving || quickNotice?.tone === "error") && <div className="absolute bottom-2 left-2 rounded bg-black/80 px-2 py-1 text-xs text-violet-300" role="status">
                {quickNotice?.tone === "error" ? quickNotice.message : subjective.error ? <button type="button" onClick={subjective.retry}>Episode save failed — click to retry</button> : subjective.episodes.some((e) => e.end_s == null)
                  ? subjective.episodes.filter((e) => e.end_s == null).map((e) => e.kind === "climax" ? "Climax open · C to end" : "Near climax open · N to end").join(" · ") : "Saving episode…"}
              </div>}

            </div>

            <div aria-label="Video playback controls" className={`${videoOnly ? `video-only-controls ${playbackControlsRevealed?"video-only-controls-revealed":""}` : (telemetryWindow.target ? videoControlsHidden : telemetryFocus) ? `video-only-controls ${playbackControlsRevealed?"video-only-controls-revealed":""}` : ""} shrink-0 rounded-xl border border-white/10 bg-card/95 px-2 py-1.5`}>
              <div
                className="relative h-3 cursor-pointer rounded-full bg-muted"
                onPointerDown={handleTimelinePointerDown}
                onPointerMove={handleTimelinePointerMove}
                onPointerUp={handleTimelinePointerUp}
                onPointerCancel={handleTimelinePointerCancel}
              >
                <div className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: `${videoDuration ? Math.min(100, (displayedVideoTime / videoDuration) * 100) : 0}%` }} />
                <div className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-primary" style={{ left: `${videoDuration ? Math.min(100, (displayedVideoTime / videoDuration) * 100) : 0}%` }} />
              </div>
              {telemetryWindow.target && <div className="monitor-toolbar py-1">
                {loadedFeeds.map(feed => <button key={feed.key} className={feed.key === activeFeedKey ? "text-primary" : ""} onClick={() => selectMasterFeed(feed.key)}>{feed.label}</button>)}
                {cameraLayoutControls}
                <button onClick={() => document.fullscreenElement ? document.exitFullscreen() : fullTelemetryRootRef.current?.requestFullscreen()}>Fullscreen</button>
                <button onClick={() => {setPlaybackControlsRevealed(false);setVideoControlsHidden(true);}}>Hide controls (H)</button>
                <button onClick={closeFullTelemetryView}>Exit review</button>
                <span>N / C: episodes | S: annotation | M: voice | Left / Right: frame</span>
              </div>}
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <span className="w-12 font-mono text-[10px] text-muted-foreground">{fmtMmSs(displayedVideoTime)}</span>
                <button type="button" onClick={() => setSynchronizedVideoTime(0)} className="rounded-md bg-muted p-1.5" title="Start"><SkipBack className="h-3.5 w-3.5" /></button>
                <button type="button" onClick={() => stepFrames(-5)} className="rounded-md bg-muted p-1.5 text-[9px] font-bold" title="Back 5 seconds">-5s</button>
                <button type="button" onClick={() => stepOneFrame(-1)} className="rounded-md border border-primary/25 bg-primary/10 p-1.5 text-primary" title="Previous frame (Left Arrow)"><ChevronLeft className="h-3.5 w-3.5" /></button>
                <button type="button" onClick={togglePlay} className="inline-flex min-w-20 items-center justify-center gap-1 rounded-md bg-primary px-3 py-1.5 text-[10px] font-semibold text-primary-foreground">
                  {(isPlaying || playbackBuffer.waiting) ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />} {(isPlaying || playbackBuffer.waiting) ? "Pause" : "Play"}
                </button>
                <button type="button" onClick={() => stepOneFrame(1)} className="rounded-md border border-primary/25 bg-primary/10 p-1.5 text-primary" title="Next frame (Right Arrow)"><ChevronRight className="h-3.5 w-3.5" /></button>
                <button type="button" onClick={() => stepFrames(5)} className="rounded-md bg-muted p-1.5 text-[9px] font-bold" title="Forward 5 seconds">+5s</button>
                <button type="button" onClick={() => setSynchronizedVideoTime(videoDuration)} className="rounded-md bg-muted p-1.5" title="End"><SkipForward className="h-3.5 w-3.5" /></button>
                <div className="ml-auto flex flex-wrap items-center gap-1">
                  <div className="mr-2 flex items-center gap-1" role="group" aria-label="Telemetry window">
                    <span className="text-[10px] text-muted-foreground">Window</span>
                    {[30, 60, 120, 300].map(seconds => <button key={seconds} type="button" aria-pressed={zoomWindow === seconds} onClick={() => setZoomWindow(seconds)} className={`rounded px-1.5 py-1 text-[10px] ${zoomWindow === seconds ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{seconds < 60 ? `${seconds}s` : `${seconds / 60}m`}</button>)}
                  </div>
                  <span className="font-mono text-[10px] text-primary" title="Playback speed: Number row / Numpad 1–9 = 1×–9×; [ slower / ] faster">{playbackSpeed.toFixed(2)}×</span>
                  {[0.5, 1, 1.5, 2].map((speed) => (
                    <button key={speed} type="button" onClick={() => setSpeed(speed)} className={`rounded px-1.5 py-1 text-[9px] ${playbackSpeed === speed ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{speed}×</button>
                  ))}
                </div>
                <span className="text-right font-mono text-[10px] text-muted-foreground">{fmtMmSs(videoDuration)}{telemetryWindow.target ? ` | -${fmtMmSs(Math.max(0, videoDuration-displayedVideoTime))} remaining` : ""}</span>
              </div>
            </div>
          </main>

          {!videoOnly && !telemetryWindow.target && telemetryViewport >= 800 && <div role="separator" aria-label="Resize telemetry sidebar" aria-orientation="vertical" tabIndex={0}
            aria-valuemin={telemetrySidebarLimits.min} aria-valuemax={telemetrySidebarLimits.max} aria-valuenow={telemetrySidebarWidth}
            title="Drag to resize sidebar; arrow keys adjust width"
            className="min-h-0 cursor-col-resize touch-none select-none rounded bg-border/30 hover:bg-primary/50 focus:bg-primary/50 focus:outline-none"
            onPointerDown={(e) => { if (e.button !== 0) return; e.preventDefault(); e.currentTarget.focus(); e.currentTarget.setPointerCapture(e.pointerId); }}
            onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) resizeTelemetrySidebar(window.innerWidth - e.clientX - 8); }}
            onPointerUp={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); }}
            onPointerCancel={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); }}
            onKeyDown={(e) => {
              if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
              e.preventDefault(); e.stopPropagation();
              resizeTelemetrySidebar(e.key === "Home" ? telemetrySidebarLimits.min : e.key === "End" ? telemetrySidebarLimits.max
                : telemetrySidebarWidth + (e.key === "ArrowLeft" ? 16 : -16));
            }} />}
          <VideoReviewDisplayControls controller={telemetryOverlays} onRestore={()=>{setVideoControlsHidden(false);setTelemetryFocus(false);setPlaybackControlsRevealed(true);if(document.fullscreenElement)document.exitFullscreen?.().catch(()=>{});}} onExit={closeFullTelemetryView}/>
          {telemetryWindow.target&&createPortal(<VideoReviewDisplayControls controller={telemetryOverlays} onRestore={()=>{setMonitorImmersive(false);if(telemetryWindow.target.document.fullscreenElement)telemetryWindow.target.document.exitFullscreen?.().catch(()=>{});}} onExit={telemetryWindow.close}/>,telemetryWindow.target.document.body)}
          {telemetryWindow.target ? createPortal(telemetryPanel, telemetryWindow.target.document.body) : <div className={`${videoOnly ? "hidden" : "contents"}`}>{telemetryPanel}</div>}
        </div>,
        document.body,
      )}
      {showScrollTop && (
        <button
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="fixed bottom-6 right-4 z-50 w-10 h-10 rounded-full bg-primary text-primary-foreground shadow-lg flex items-center justify-center hover:bg-primary/90 transition-all"
          title="Scroll to top"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
      )}
      <Dialog open={Boolean(snapshotComparison)} onOpenChange={(open) => !open && setSnapshotComparison(null)}>
        <DialogContent className="max-h-[92vh] max-w-6xl overflow-y-auto">
          {snapshotComparison && (() => {
            const { snapshot, priorSnapshot } = snapshotComparison;
            const priorTime = Number(snapshot.comparison_frame?.recordTimeSeconds ?? priorSnapshot?.time_s ?? Math.max(0, snapshot.time_s - 10));
            const priorImage = snapshot.comparison_frame?.url || priorSnapshot?.thumbnail_url;
            const focus = (snapshot.significant_changes || []).map((change) => formatAuditLabel(change.anatomical_area)).filter(Boolean);
            return <>
              <DialogHeader>
                <DialogTitle className="text-primary">Checkpoint comparison · {fmtMmSs(snapshot.time_s)}</DialogTitle>
                <DialogDescription>
                  {focus.length ? `Focused review: ${[...new Set(focus)].join(", ")}.` : "Paired frames for direct visual comparison."}
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-3 md:grid-cols-2">
                <button type="button" onClick={() => { setSnapshotComparison(null); openSnapshotInFullTelemetry({ ...snapshot, time_s: priorTime, source_video_role: priorSnapshot?.source_video_role || snapshot.source_video_role }); }} className="rounded-lg border border-border bg-black p-2 text-left">
                  <p className="mb-2 font-mono text-xs font-semibold text-muted-foreground">Before · {fmtMmSs(priorTime)} · click to inspect</p>
                  {priorImage ? <img src={priorImage} alt={`Prior checkpoint at ${fmtMmSs(priorTime)}`} className="max-h-[62vh] w-full object-contain" /> : <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">No paired frame saved</div>}
                </button>
                <button type="button" onClick={() => { setSnapshotComparison(null); openSnapshotInFullTelemetry(snapshot); }} className="rounded-lg border border-primary/40 bg-black p-2 text-left">
                  <p className="mb-2 font-mono text-xs font-semibold text-primary">Current · {fmtMmSs(snapshot.time_s)} · click to inspect</p>
                  {snapshot.thumbnail_url ? <img src={snapshot.thumbnail_url} alt={`Current checkpoint at ${fmtMmSs(snapshot.time_s)}`} className="max-h-[62vh] w-full object-contain" /> : <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">No current frame saved</div>}
                </button>
              </div>
              {focus.length > 0 && <div className="flex flex-wrap gap-1.5">{[...new Set(focus)].map((area) => <span key={area} className="rounded-full border border-primary/30 bg-primary/10 px-2 py-1 text-xs font-semibold text-primary">{area}</span>)}</div>}
            </>;
          })()}
        </DialogContent>
      </Dialog>
      <Dialog
        open={addingNew}
        onOpenChange={handleAnnotationOpenChange}
      >
        <DialogContent
          onEscapeKeyDown={event=>{if(visualMarkupTarget)event.preventDefault();}}
          onKeyDownCapture={event=>{
            if(!addingNew||event.target.closest('[data-anatomy-dialog]')||event.isComposing||event.repeat||event.ctrlKey||event.metaKey||event.altKey)return;
            const code=videoShortcutCode(event),typing=['INPUT','TEXTAREA','SELECT'].includes(event.target.tagName);
            if(code==='KeyM'&&(!typing||['requesting','listening','transcribing'].includes(dialogMicrophone.current?.phase))){event.preventDefault();event.stopPropagation();void toggleListening();}
            if(event.key==='Enter'&&!event.shiftKey&&event.target.tagName==='TEXTAREA'){event.preventDefault();event.stopPropagation();void submitAnnotation();}
          }}
          data-dictation-phase={dictationPhase}
          foreignWindowOpen={addingNew}
          onForeignClose={() => handleAnnotationOpenChange(false)}
          foreignWindowLabel={`New Event at ${fmtMmSs(annotationTime())}`}
          portalContainer={telemetryWindow.target ? telemetryWindow.target.document.body : fullTelemetryView
            ? fullTelemetryRootRef.current
            : fullscreenActive ? fullscreenSurfaceRef.current : undefined}
          overlayClassName="bg-transparent !z-[12000]"
          className="video-event-editor !z-[12001] max-h-[90dvh] overflow-y-auto text-base w-[calc(100vw-2rem)] max-w-lg rounded-xl border-primary/30 bg-card p-4 sm:left-auto sm:right-6 sm:top-auto sm:bottom-6 sm:translate-x-0 sm:translate-y-0"
        >
          <DialogHeader className="pr-8">
            <DialogTitle className="text-sm text-primary">New Event at {fmtMmSs(annotationTime())}</DialogTitle>
            <DialogDescription className="text-xs">
              Capture the current video moment and save it back to this {recordLabel}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <input type="number" min={0} value={newMin} onChange={(e) => setNewMin(e.target.value)}
                placeholder="min" className="w-16 text-xs font-mono text-center bg-background border border-border rounded px-2 py-1.5" />
              <span className="text-muted-foreground font-bold">:</span>
              <input type="number" min={0} max={59.999999} step="any" value={newSec} onChange={(e) => setNewSec(e.target.value)}
                placeholder="sec" className="w-16 text-xs font-mono text-center bg-background border border-border rounded px-2 py-1.5" />
            </div>
            <button type="button" className="visual-event-open" onClick={()=>openVisualMarkup()}>{newVisualAnnotation?.shapes?.length?`Edit frame marks · ${newVisualAnnotation.camera.label} · ${newVisualAnnotation.shapes.length} marks`:'Highlight / measure this frame'}</button>
            {newVisualAnnotation&&Math.abs((newVisualAnnotation.frame.requested_session_time_s??newVisualAnnotation.frame.session_time_s)-annotationTime())>.04&&<div>
              <button type="button" onClick={()=>{const t=newVisualAnnotation.frame.requested_session_time_s??newVisualAnnotation.frame.session_time_s;setNewMin(String(Math.floor(t/60)));setNewSec(String(Number((t%60).toFixed(3))));}}>Restore marked time</button>
              <button type="button" onClick={()=>setNewVisualAnnotation(null)}>Clear marks for new time</button>
            </div>}
            {visualMarkupTarget&&!visualMarkupTarget.event&&renderVisualMarkup()}
            <CategorySelector
              selected={newCats}
              categories={categoryOptions}
              onChange={(cats) => {
                setNewCatsTouched(true);
                setNewCats(cats.length ? cats : ["other"]);
              }}
            />
            <div className="flex gap-2 items-end">
              <textarea
                ref={newNoteRef}
                autoFocus
                value={newNote}
                onChange={(e) => {
                  latestNewNoteRef.current=e.target.value;setNewNote(e.target.value);
                  setAutoTagError("");
                }}
                onKeyDown={event=>{if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();void submitAnnotation();}}}
                placeholder="Describe the event… or tap mic to dictate"
                rows={3}
                className="flex-1 text-sm bg-background border border-border rounded px-3 py-2 resize-none"
              />
              {sttSupported && (
                <button
                  type="button"
                  onClick={toggleListening}
                  aria-label={isListening ? "Stop dictation" : "Dictate"}
                  className={`shrink-0 w-9 h-9 rounded-lg flex items-center justify-center border transition-colors ${isListening ? "bg-destructive/10 border-destructive text-destructive animate-pulse" : "bg-muted border-border text-muted-foreground hover:text-foreground"}`}
                  title={isListening ? "Stop dictation" : "Dictate"}
                >
                  {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
              )}
            </div>
            {isListening&&<div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
              <meter min="0" max="1" value={dictationLevel} aria-label="Microphone input level" className="h-3 w-20"/>
              {dictationPhase==='requesting'?'Opening microphone…':'Listening · M stops · completed sentences appear as they settle'}
            </div>}
            <div className="rounded-lg border border-border bg-muted/25 px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <Sparkles className="h-3 w-3 text-primary" />
                  AI Annotation Tags
                </div>
                {autoTagging && (
                  <span className="inline-flex items-center gap-1 text-[10px] text-primary">
                    <span className="h-3 w-3 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                    Tagging
                  </span>
                )}
                {newCatsTouched && autoTagSuggestion && (
                  <button
                    type="button"
                    onClick={() => {
                      setNewCats(autoTagSuggestion.categories);
                      setNewCatsTouched(false);
                    }}
                    className="text-[10px] font-medium text-primary hover:underline"
                  >
                    Apply AI
                  </button>
                )}
              </div>
              {autoTagSuggestion?.annotation_tags?.length ? (
                <div className="mt-2 flex flex-wrap gap-1">
                  {autoTagSuggestion.annotation_tags.map((tag) => <AnnotationTagPill key={tag} value={tag} />)}
                </div>
              ) : (
                <p className="mt-1 text-[10px] text-muted-foreground/75">
                  Tags are generated once when you save, then added to the event note.
                </p>
              )}
              {autoTagSuggestion?.rationale && autoTagSuggestion.rationale !== "Local keyword fallback" && (
                <p className="mt-1 text-[10px] text-muted-foreground/75">{autoTagSuggestion.rationale}</p>
              )}
              {autoTagError && <p className="mt-1 text-[10px] text-destructive">{autoTagError}</p>}
            </div>
            {isListening && (
              <p className="text-[10px] flex items-center gap-1.5 text-destructive">
                <span className="w-1.5 h-1.5 rounded-full bg-destructive animate-pulse inline-block shrink-0" />
                M or the microphone button stops dictation
              </p>
            )}
            {!isListening && interimText && (
              <p className="text-[10px] flex items-center gap-1.5 text-primary">
                <span className="w-3 h-3 border-2 border-primary border-t-transparent rounded-full animate-spin inline-block shrink-0" />
                {interimText}
              </p>
            )}
            {!isListening && !interimText && (
              <p className="text-[10px] text-muted-foreground/70"><kbd className="px-1 py-0.5 rounded bg-muted border border-border font-mono text-[9px]">Enter</kbd> saves and resumes video</p>
            )}
            <div className="flex flex-col-reverse sm:flex-row gap-2 sm:justify-end">
              <button onClick={() => handleAnnotationOpenChange(false)} className="flex items-center justify-center gap-1 text-xs px-3 py-2 rounded-lg bg-muted text-muted-foreground font-medium">
                <X className="w-3 h-3" /> Cancel
              </button>
              <button
                onClick={()=>void submitAnnotation()}
                disabled={savingEvent||(!newNote.trim()&&!isListening&&!interimText)}
                className="flex items-center justify-center gap-1 text-xs px-3 py-2 rounded-lg bg-primary text-primary-foreground font-medium disabled:opacity-50"
              >
                {savingEvent || autoTagging ? <span className="w-3 h-3 border-2 border-primary-foreground border-t-transparent rounded-full animate-spin" /> : <Check className="w-3 h-3" />}
                {savingEvent ? (autoTagging ? "Tagging & Saving…" : "Saving…") : "Save & Resume"}
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      {/* Header */}
      <div className="flex flex-col gap-2 border-b border-border px-3 py-3 min-[951px]:flex-row min-[951px]:items-center min-[951px]:justify-between min-[951px]:px-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-primary flex items-center gap-1.5">
          <Video className="w-4 h-4" /> Video Sync Player
        </h3>
        <div className="flex w-full flex-wrap items-center gap-2 min-[951px]:w-auto min-[951px]:justify-end">
          {hasSidebarContent && videoSrc && (
            <div className="inline-flex rounded-lg border border-border bg-background p-1">
              <button
                type="button"
                onClick={() => setTelemetryDisplayMode("sidebar")}
                className={`rounded-md px-2.5 py-1 text-[10px] font-semibold ${telemetryDisplayMode === "sidebar" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
              >
                Player + Sidebar
              </button>
              <button
                type="button"
                onClick={() => setTelemetryDisplayMode("overlay")}
                className={`rounded-md px-2.5 py-1 text-[10px] font-semibold ${telemetryDisplayMode === "overlay" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
              >
                Video Overlay
              </button>
            </div>
          )}
          {videoSrc && (
            <button
              type="button"
              onClick={openFullTelemetryView}
              className="inline-flex items-center gap-1.5 rounded-lg border border-teal-400/30 bg-teal-400/10 px-2.5 py-1.5 text-[10px] font-semibold text-teal-400 hover:bg-teal-400/20"
              title="Open the full telemetry theater"
            >
              <Activity className="h-3.5 w-3.5" />
              Full Telemetry
            </button>
          )}
          {videoSrc && (
            <button
              type="button"
              onClick={toggleFullscreenOverlay}
              className="inline-flex items-center gap-1.5 rounded-lg border border-primary/25 bg-primary/10 px-2.5 py-1.5 text-[10px] font-semibold text-primary hover:bg-primary/20"
              title="Open the video with telemetry overlays in fullscreen"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span className="max-[950px]:hidden">Fullscreen Overlay</span>
              <span className="min-[951px]:hidden">Fullscreen Viewer</span>
            </button>
          )}
          <button
            onClick={() => fileInputRef.current?.click()}
            className="text-xs px-3 py-1.5 rounded-lg bg-primary/10 text-primary font-medium hover:bg-primary/20 transition-colors"
          >
            {videoFeeds.composite.src ? "Change Composite Video" : "Load Composite / PiP Video"}
          </button>
        </div>
        <input ref={fileInputRef} type="file" accept="video/*" className="hidden" onChange={(event) => handleFileLoad(event, "composite")} />
      </div>

      <div className="p-4 space-y-4">
        <details className="rounded-lg border border-border p-3"><summary className="cursor-pointer text-xs font-semibold text-primary">Assign original source videos for this session</summary>
          <LinkedLocalVideoManager videos={sourceVideos} onChange={saveSourceVideos} title="Session source videos" helper="Saved originals are used for processing and camera review. Browse Windows recordings from any Chrome device; no SFTP copy or upload is needed." />
        </details>
        {videoSrc && preparingFeeds.map(feed=><PlaybackPreparationStatus key={feed.key} filename={feed.fileName} progress={feed.preparationProgress}/>)}
        {playbackFeedErrors.map(feed=><div key={feed.key} role="alert" className="rounded border border-destructive/30 p-3 text-xs"><p className="font-semibold">{feed.fileName}: preview failed</p><p className="whitespace-pre-wrap break-words text-muted-foreground">{feed.playbackError}</p><button type="button" className="mt-1 text-primary underline" onClick={()=>{const linked=linkedLocalVideos.find(v=>v.path===feed.localPath);if(linked)prepareLinkedVideoForPlayback(linked,feed.key,{activate:feed.key===activeFeedKey,retry:true});}}>Retry / reconnect</button><VideoLinkRecovery video={sourceVideos.find(v=>v.path===feed.localPath)} videos={sourceVideos} onChange={saveSourceVideos}/></div>)}
        <div className="rounded-lg border border-border bg-muted/15 p-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-primary">Local Video Feeds</p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Use one composite picture-in-picture recording, linked original recording, or separate angles. Files remain local to this browser review.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {loadedFeeds.length > 0 && !feedsExpanded && (
                <span className="text-[10px] text-muted-foreground">{loadedFeeds.length} feed{loadedFeeds.length === 1 ? "" : "s"} loaded</span>
              )}
              <button
                type="button"
                onClick={() => setFeedsExpanded((current) => !current)}
                className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[10px] font-medium text-muted-foreground hover:border-primary/40 hover:text-primary"
                aria-expanded={feedsExpanded}
              >
                {feedsExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                {feedsExpanded ? "Collapse" : "Expand"}
              </button>
            </div>
          </div>
          {feedsExpanded && (
          <>


          {loadedFeeds.length > 1 && (
            <div className="inline-flex rounded-lg border border-border bg-background p-1">
              <button
                type="button"
                onClick={() => setVideoLayout("single")}
                className={`rounded-md px-2.5 py-1 text-[10px] font-semibold ${videoLayout === "single" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
              >
                One View
              </button>
              <button
                type="button"
                onClick={() => setVideoLayout("multi")}
                className={`rounded-md px-2.5 py-1 text-[10px] font-semibold ${videoLayout === "multi" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
              >
                Side by Side
              </button>
            </div>
          )}
          <div className="grid gap-2 lg:grid-cols-2 2xl:grid-cols-4">
            {VIDEO_FEED_SLOTS.map((slot) => {
              const feed = videoFeeds[slot.key];
              const isMaster = feed.src && activeFeedKey === slot.key;
              const linkedVideo = sourceVideos.find(v=>v.path===feed.localPath);
              return (
                <div key={slot.key} className={`rounded-lg border p-2.5 ${isMaster ? "border-primary/40 bg-primary/[0.06]" : "border-border bg-card/50"}`}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-foreground">{feed.label || slot.label}</p>
                    {isMaster && <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[9px] font-semibold text-primary">Master</span>}
                  </div>
                  <p className="mt-1 line-clamp-2 text-[10px] text-muted-foreground">{slot.description}</p>
                  {feed.preparing ? (
                    <div className="mt-3 rounded-lg border border-primary/20 bg-primary/[0.06] px-3 py-3">
                      <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                        Preparing MP4 preview
                      </div>
                      <PlaybackPreparationStatus progress={feed.preparationProgress} filename={feed.fileName}/>
                    </div>
                  ) : feed.playbackError ? (
                    <div className="mt-3 rounded-lg border border-destructive/25 bg-destructive/[0.06] px-3 py-3">
                      <p className="text-xs font-semibold text-destructive">Playback preview unavailable</p>
                      <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">{feed.playbackError}</p>
                      <button
                        type="button"
                        onClick={() => {
                          const linked = linkedLocalVideos.find((video) => video.path === feed.localPath);
                          if (linked) prepareLinkedVideoForPlayback(linked, slot.key, {activate: slot.key === activeFeedKey, retry: true});
                        }}
                        className="mt-2 rounded-md border border-destructive/25 px-2 py-1 text-[10px] font-semibold text-destructive"
                      >
                        Retry preview
                      </button>
                    </div>
                  ) : feed.src ? (
                    <>
                      <input
                        value={feed.label}
                        onChange={(event) => renameFeed(slot.key, event.target.value)}
                        className="mt-2 h-7 w-full rounded border border-border bg-background px-2 text-[11px] text-foreground"
                        aria-label={`Rename ${slot.label}`}
                      />
                      <p className="mt-1 truncate text-[10px] text-muted-foreground">{feed.fileName}</p>
                      {feed.localPath && (
                        <p className="mt-1 truncate font-mono text-[9px] text-muted-foreground">{feed.localPath}</p>
                      )}
                      {feed.localPath && (
                        <p className="mt-1 text-[10px] font-medium text-emerald-600">Cached MP4 playback preview</p>
                      )}
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {!isMaster && (
                          <button type="button" onClick={() => selectMasterFeed(slot.key)} className="rounded-md border border-primary/25 px-2 py-1 text-[10px] font-medium text-primary">
                            Use as master
                          </button>
                        )}
                        {!linkedVideo && <label className="cursor-pointer rounded-md border border-border px-2 py-1 text-[10px] font-medium text-muted-foreground hover:text-foreground">
                          Change video
                          <input type="file" accept="video/*" className="hidden" onChange={(event) => handleFileLoad(event, slot.key)} />
                        </label>}
                        {linkedLocalVideos.length > 0 && (
                          <select
                            value=""
                            onChange={(event) => {
                              const selected = linkedLocalVideos.find((video) => video.id === event.target.value || video.path === event.target.value);
                              if (selected) loadLinkedLocalVideo(selected, slot.key);
                            }}
                            className="h-6 rounded-md border border-border bg-background px-1.5 text-[10px] text-muted-foreground"
                            aria-label={`Load linked video into ${slot.label}`}
                          >
                            <option value="">Linked...</option>
                            {linkedLocalVideos.map((video) => (
                              <option key={video.id || video.path} value={video.id || video.path}>{video.label || video.filename || "Linked video"}</option>
                            ))}
                          </select>
                        )}
                        {!linkedVideo && <button type="button" onClick={() => removeFeed(slot.key)} className="rounded-md border border-border px-2 py-1 text-[10px] text-muted-foreground hover:text-destructive">
                          Clear video
                        </button>}
                      </div>
                    </>
                  ) : (
                    <div className="mt-3 grid gap-1.5">
                      {linkedLocalVideos.length > 0 && (
                        <select
                          value=""
                          onChange={(event) => {
                            const selected = linkedLocalVideos.find((video) => video.id === event.target.value || video.path === event.target.value);
                            if (selected) loadLinkedLocalVideo(selected, slot.key);
                          }}
                          className="h-8 rounded-md border border-primary/25 bg-primary/10 px-2 text-[10px] font-medium text-primary"
                          aria-label={`Load linked video into ${slot.label}`}
                        >
                          <option value="">Load linked video...</option>
                          {linkedLocalVideos.map((video) => (
                            <option key={video.id || video.path} value={video.id || video.path}>{video.label || video.filename || "Linked video"}</option>
                          ))}
                        </select>
                      )}
                      <label className="flex cursor-pointer items-center justify-center rounded-md border border-dashed border-border px-2 py-2 text-[10px] font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary">
                        Load local video
                        <input type="file" accept="video/*" className="hidden" onChange={(event) => handleFileLoad(event, slot.key)} />
                      </label>
                    </div>
                  )}
                  {linkedVideo && <VideoLinkRecovery video={{...linkedVideo,cameraRole:linkedVideo.cameraRole||slot.key}} videos={sourceVideos} onChange={saveSourceVideos} cameraCard />}
                </div>
              );
            })}
          </div>
          {loadedFeeds.length > 1 && (
            <p className="text-[10px] leading-relaxed text-muted-foreground">
              The master feed controls playback, seeking, event placement, and telemetry alignment. Other angles follow the same local timestamp and remain muted.
            </p>
          )}
          </>
          )}
        </div>
        <div ref={layoutRef} className="flex flex-col xl:flex-row gap-4 items-start">
          {/* Video player */}
          <div
            className="w-full min-w-0 space-y-3"
            style={{ flex: showSidebar ? `0 1 ${playerWidth}%` : "1 1 100%" }}
          >
        {videoSrc ? (
          <div className="space-y-3">
            {(() => {
              const videoSurface = (
                <div
                  ref={fullscreenSurfaceRef}
                  className={`video-sync-surface relative flex w-full flex-col overflow-hidden bg-black ${
                    fullscreenActive
                      ? `video-sync-fullscreen rounded-none ${shellFullscreenActive ? "fixed inset-0 z-[10000] h-[100svh] w-[100vw]" : "h-screen"}`
                      : "rounded-lg"
                  }`}
                  style={fullscreenActive ? undefined : {
                    height: `${playerHeight}vh`,
                    minHeight: 280,
                    maxHeight: "82vh",
                    "--video-sync-inline-height": `${playerHeight}vh`,
                    "--video-sync-inline-max-height": "82vh",
                  }}
                  onPointerDown={() => {
                    if (fullscreenActive && isPlaying && !fullscreenControlsVisible) {
                      suppressNextFullscreenVideoToggleRef.current = true;
                      showFullscreenControls();
                    }
                  }}
                  onTouchStart={() => {
                    if (fullscreenActive) showFullscreenControls();
                  }}
                >
              {quickNotice && (
                <div
                  className={`pointer-events-none absolute left-1/2 top-3 z-[70] max-w-[calc(100%-1.5rem)] -translate-x-1/2 rounded-xl border px-4 py-2.5 text-center text-xs font-semibold text-white shadow-2xl backdrop-blur-md ${
                    quickNotice.tone === "error"
                      ? "border-red-300/45 bg-red-950/90"
                      : quickNotice.tone === "recording"
                        ? "border-rose-300/45 bg-rose-950/90"
                        : quickNotice.tone === "working"
                          ? "border-sky-300/45 bg-slate-950/90"
                          : "border-emerald-300/45 bg-emerald-950/90"
                  }`}
                  role="status"
                  aria-live="polite"
                >
                  <span className="inline-flex items-center gap-2">
                    {(quickNotice.tone === "recording" || quickNotice.tone === "working") && (
                      <span className={`h-2 w-2 shrink-0 rounded-full ${quickNotice.tone === "recording" ? "animate-pulse bg-rose-300" : "animate-pulse bg-sky-300"}`} />
                    )}
                    {quickNotice.message}
                  </span>
                </div>
              )}
              <div
                className={`video-sync-media relative min-h-0 min-w-0 flex-1 bg-black ${videoLayout === "multi" && displayedFeeds.length > 1 ? "grid gap-px bg-border md:grid-cols-2" : ""}`}
                style={fullscreenActive ? undefined : { height: `${playerHeight}vh` }}
              >
              {!fullTelemetryView && displayedFeeds.map((feed) => {
                const isMaster = feed.key === activeFeedKey;
                return (
                  <div key={feed.key} className="relative flex min-h-0 min-w-0 items-center justify-center overflow-hidden bg-black">
                    <video
                      ref={isMaster
                        ? videoRef
                        : (element) => { videoFeedRefs.current[feed.key] = element; }}
                      src={feed.src}
                      preload="auto"
                      muted={!isMaster}
                      className="h-full w-full object-contain cursor-pointer"
                      style={isMaster ? videoViewStyle : undefined}
                      controls={nativeShell && isMaster}
                      playsInline={!nativeShell}
                      onLoadedMetadata={() => {
                        if (!isMaster) handleSecondaryReady(feed.key);
                      }}
                      onClick={() => {
                        if (isMaster) {
                          if (suppressNextFullscreenVideoToggleRef.current) {
                            suppressNextFullscreenVideoToggleRef.current = false;
                            return;
                          }
                          if (fullscreenActive && isPlaying && !fullscreenControlsVisible) {
                            showFullscreenControls();
                            return;
                          }
                          togglePlay();
                        }
                        else selectMasterFeed(feed.key);
                      }}
                    />
                    <VisualVideoOverlay annotation={events[activeEventIdx]?.visual_annotation} frameTimeS={playheadS} feedKey={feed.key} camera={{key:feed.key,path:feed.localPath,fingerprint:feed.fingerprint,source_name:feed.fileName||feed.label||feed.key}} view={isMaster?videoView:undefined}/>
                    {isMaster && videoView.zoom > 1 && <button type="button" onClick={()=>updateVideoView('reset')} className="absolute right-2 top-2 rounded bg-black/75 px-2 py-1 text-xs text-white">{Math.round(videoView.zoom*100)}% · Arrows pan · Reset zoom</button>}
                    <div className="pointer-events-none absolute left-2 top-2 flex items-center gap-1 rounded bg-black/65 px-2 py-1 text-[10px] font-medium text-white">
                      {feed.label}
                      {isMaster && <span className="text-primary">Master</span>}
                    </div>
                    {!isMaster && (
                      <button
                        type="button"
                        onClick={() => selectMasterFeed(feed.key)}
                        className="absolute bottom-2 right-2 rounded bg-black/70 px-2 py-1 text-[10px] font-medium text-white hover:bg-primary"
                      >
                        Make master
                      </button>
                    )}
                  </div>
                );
              })}
              {telemetryDisplayMode === "overlay" && closestVisibleEvent && !fullscreenActive && (
                <>
                  <div className="pointer-events-none absolute right-3 top-3 z-20 hidden w-[min(18rem,calc(100%-1.5rem))] overflow-hidden rounded-full border border-white/15 bg-black/70 px-3 py-2 text-white shadow-lg min-[951px]:block">
                    <div className="flex items-center justify-between gap-2">
                      <p className="min-w-0 truncate text-[10px] font-semibold text-white">
                        {closestVisibleEventPrimaryMeta.label || "Event"}
                      </p>
                      <span className="shrink-0 font-mono text-xs font-semibold text-primary">
                        {fmtMmSs(closestVisibleEvent.ev.time_s)}
                      </span>
                    </div>
                    {(closestVisibleEventHR != null || currentHR != null) && (
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {closestVisibleEventHR != null && (
                          <span className="font-mono text-[10px] font-bold text-rose-200">
                            HR {closestVisibleEventHR}
                          </span>
                        )}
                        {currentHR != null && closestVisibleEventDeltaSeconds >= 1 && (
                          <span className="font-mono text-[10px] font-semibold text-white/75">
                            → {currentHR}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                </>
              )}
              {telemetryDisplayMode === "overlay" && savedMotionSummary && (
                <div className={`absolute right-3 z-10 w-[min(24rem,calc(100%-1.5rem))] pointer-events-none max-[950px]:hidden ${closestVisibleEvent ? (fullscreenActive ? "bottom-[16rem]" : "bottom-3") : "top-3"}`}>
                  <div className="pointer-events-auto">
                    <MotionPlaybackReadout
                      summary={savedMotionSummary}
                      playbackTime={playheadS}
                      currentHR={currentHR}
                      overlay
                    />
                  </div>
                </div>
              )}
              {telemetryDisplayMode === "overlay" && currentHR != null && !savedMotionSummary && !fullscreenActive && (
                <div className="pointer-events-none absolute right-3 top-3 z-20 rounded-full border border-rose-200/20 bg-black/58 px-2.5 py-1.5 text-white shadow-lg backdrop-blur-md max-[950px]:right-2 max-[950px]:top-2 max-[950px]:px-2 max-[950px]:py-1">
                  <div className="flex items-center gap-1.5">
                    <Heart className="h-3.5 w-3.5 fill-rose-400 text-rose-400 max-[950px]:h-3 max-[950px]:w-3" />
                    <span className="font-mono text-sm font-bold text-rose-200 max-[950px]:text-xs">{currentHR}</span>
                  </div>
                </div>
              )}
              {fullscreenActive && (
                <FullscreenTelemetryBar
                  row={currentTelemetryRow}
                  playheadS={playheadS}
                  session={session}
                  isExploration={isExploration}
                  position={fullscreenTelemetryPosition}
                  barRef={fullscreenTelemetryBarRef}
                  onPointerDown={handleFullscreenTelemetryPointerDown}
                  onPointerMove={handleFullscreenTelemetryPointerMove}
                  onPointerUp={handleFullscreenTelemetryPointerUp}
                  onReset={resetFullscreenTelemetryPosition}
                />
              )}
              {fullscreenActive && (
                <div className="absolute left-3 top-3 z-30 flex items-center gap-2 max-[950px]:left-2 max-[950px]:top-2">
                  <button
                    type="button"
                    onClick={toggleFullscreenOverlay}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-black/65 px-2.5 py-2 text-[10px] font-semibold text-white backdrop-blur-sm hover:bg-black/80 max-[950px]:px-2 max-[950px]:py-1.5"
                  >
                    <Minimize2 className="h-3.5 w-3.5" />
                    <span className="max-[950px]:sr-only">Exit Fullscreen</span>
                  </button>
                  <span className="hidden rounded-lg border border-white/10 bg-black/55 px-2.5 py-2 text-[10px] text-white/70 backdrop-blur-sm lg:inline">
                    Space play/pause | arrows seek | M annotate / dictate | Enter save
                  </span>
                </div>
              )}
              {fullscreenActive && (
                <div className="pointer-events-none absolute inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+5.75rem)] z-40 flex justify-end gap-2 px-3 min-[951px]:hidden">
                  {sttSupported && (
                    <button
                      type="button"
                      onClick={() => {
                        showFullscreenControls(2200);
                        openEventEditorRef.current?.(true);
                      }}
                      disabled={quickTranscribing || isListening}
                      className={`pointer-events-auto inline-flex h-12 w-12 items-center justify-center rounded-full border text-white shadow-xl shadow-black/25 transition-transform active:scale-95 disabled:cursor-wait disabled:opacity-70 ${
                        quickListening
                          ? "animate-pulse border-rose-300/60 bg-rose-600"
                          : "border-white/25 bg-black/75 backdrop-blur-md"
                      }`}
                      aria-label={quickDictationLabel}
                      title={quickDictationLabel}
                    >
                      {quickListening ? <MicOff className="h-5 w-5" /> : <Mic className={`h-5 w-5 ${quickTranscribing ? "animate-pulse" : ""}`} />}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      showFullscreenControls(2200);
                      startAddAtPlayhead();
                    }}
                    disabled={quickDictationBusy || isListening}
                    className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground shadow-xl shadow-black/25 transition-transform hover:scale-[1.02] active:scale-[0.98]"
                    aria-label={`Pause and add event at ${fmtMmSs(playheadS)}`}
                  >
                    <Plus className="h-4 w-4" />
                    <span>Pause + Add</span>
                    <span className="rounded-full bg-primary-foreground/15 px-2 py-0.5 font-mono text-[11px] text-primary-foreground/90">
                      {fmtMmSs(playheadS)}
                    </span>
                  </button>
                </div>
              )}
              {fullscreenActive && fullscreenEventSequence.length > 0 && (
                <div className={`pointer-events-none absolute inset-x-3 z-40 hidden transition-[bottom] duration-300 min-[951px]:block ${fullscreenControlsShown ? "bottom-[8.75rem]" : "bottom-3"}`}>
                  <div className="pointer-events-auto mx-auto max-w-5xl rounded-xl border border-white/30 bg-black/95 p-2 text-white shadow-[0_12px_40px_rgba(0,0,0,0.85)] backdrop-blur-lg">
                    {closestVisibleEvent && (
                      <button
                        type="button"
                        onClick={() => seekToEvent(closestVisibleEvent.ev, closestVisibleEvent.i)}
                        className="mb-2 flex w-full items-center gap-2 rounded-lg border border-white/25 bg-[rgba(12,12,16,0.96)] px-3 py-1.5 text-left text-[11px] text-white/95 hover:bg-[rgba(24,24,30,0.98)]"
                      >
                        <span className="shrink-0 font-mono font-bold text-primary">{fmtMmSs(closestVisibleEvent.ev.time_s)}</span>
                        <span className="shrink-0 font-bold uppercase tracking-[0.12em] text-white/70">Nearest event</span>
                        <span className="min-w-0 flex-1 text-white/95">{closestVisibleEvent.ev.note || "Event note"}</span>
                      </button>
                    )}
                    <div className="grid grid-cols-3 gap-2">
                    {fullscreenEventSequence.map(({ ev, i, position }) => {
                      const categories = normalizeCategoryArray(ev.category);
                      const meta = getCategoryMeta(categories[0] || "other");
                      const delta = Math.round(Number(ev.time_s) - playheadS);
                      const relative = Math.abs(delta) < 1
                        ? "now"
                        : `${Math.abs(delta)}s ${delta < 0 ? "ago" : "ahead"}`;
                      const nearest = position === "Nearest";
                      return (
                        <button
                          key={`${position}-${i}-${ev.time_s}`}
                          type="button"
                          onClick={() => seekToEvent(ev, i)}
                          className={`min-w-0 rounded-lg border px-3 py-2 text-left shadow-inner transition-colors ${nearest ? "border-primary bg-[rgba(45,25,58,0.98)]" : "border-white/25 bg-[rgba(12,12,16,0.96)] hover:bg-[rgba(24,24,30,0.98)]"}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[9px] font-bold uppercase tracking-[0.16em] text-white/80">{position}</span>
                            <span className="font-mono text-[10px] font-semibold text-white/90">{relative}</span>
                          </div>
                          <div className="mt-1 flex min-w-0 items-center gap-2">
                            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: meta.color }} />
                            <span className="shrink-0 font-mono text-xs font-bold" style={{ color: meta.color }}>{fmtMmSs(ev.time_s)}</span>
                            <span className="min-w-0 truncate text-xs font-semibold text-white">{meta.label || "Event"}</span>
                          </div>
                          <p className="mt-1 truncate text-[11px] text-white/90">{ev.note || "Event note"}</p>
                        </button>
                      );
                    })}
                    </div>
                  </div>
                </div>
              )}
              {fullscreenActive && (
                <div className={`absolute inset-x-3 bottom-3 z-30 rounded-xl border border-white/15 bg-black/70 p-3 text-white shadow-xl backdrop-blur-sm transition-all duration-300 max-[950px]:inset-x-2 max-[950px]:bottom-2 max-[950px]:p-2 ${fullscreenControlsShown ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0"}`}>
                  {videoDuration > 0 && (
                    <div className="mb-2 space-y-1 max-[950px]:mb-1.5">
                      <div
                        className="relative h-3 touch-none cursor-pointer rounded-full bg-white/15 max-[950px]:h-2.5"
                        onPointerDown={handleTimelinePointerDown}
                        onPointerMove={handleTimelinePointerMove}
                        onPointerUp={handleTimelinePointerUp}
                        onPointerCancel={handleTimelinePointerCancel}
                        title="Drag to seek video"
                      >
                        <div
                          className="absolute inset-y-0 left-0 rounded-full bg-primary"
                          style={{ width: `${(displayedVideoTime / videoDuration) * 100}%` }}
                        />
                        <div
                          className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-primary bg-white shadow"
                          style={{ left: `${(displayedVideoTime / videoDuration) * 100}%` }}
                        />
                      </div>
                      <div className="flex justify-between px-0.5 font-mono text-[10px] text-white/70">
                        <span>{fmtMmSs(displayedVideoTime)}</span>
                        <span>{fmtMmSs(videoDuration)}</span>
                      </div>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2 max-[950px]:gap-1.5">
                    <button type="button" onClick={() => stepFrames(-5)} className="rounded-lg bg-white/10 p-2 hover:bg-white/20 max-[950px]:p-1.5" title="Back 5 seconds">
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button type="button" onClick={togglePlay} className="inline-flex min-w-28 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 max-[950px]:min-w-20 max-[950px]:px-3 max-[950px]:py-1.5">
                      {(isPlaying || playbackBuffer.waiting) ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                      <span>{(isPlaying || playbackBuffer.waiting) ? "Pause" : "Play"}</span>
                    </button>
                    <button type="button" onClick={() => stepFrames(5)} className="rounded-lg bg-white/10 p-2 hover:bg-white/20 max-[950px]:p-1.5" title="Forward 5 seconds">
                      <ChevronRight className="h-4 w-4" />
                    </button>
                    <div className="ml-1 flex items-center gap-1 max-[950px]:ml-0">
                      <span className="font-mono text-[10px] text-primary" title="Playback speed: Number row / Numpad 1–9 = 1×–9×; [ slower / ] faster">{playbackSpeed.toFixed(2)}×</span>
                      {[0.5, 1, 1.5, 2].map((speed) => (
                        <button
                          key={speed}
                          type="button"
                          onClick={() => setSpeed(speed)}
                          className={`rounded px-2 py-1 text-[10px] font-semibold max-[950px]:px-1.5 max-[950px]:py-1 ${playbackSpeed === speed ? "bg-primary text-primary-foreground" : "bg-white/10 text-white/75 hover:bg-white/20"}`}
                        >
                          {speed}x
                        </button>
                      ))}
                    </div>
                    {sttSupported && (
                      <button
                        type="button"
                        onClick={()=>openEventEditorRef.current?.(true)}
                        disabled={quickTranscribing || isListening}
                        className={`ml-auto inline-flex items-center justify-center rounded-lg border p-2 transition-colors disabled:cursor-wait disabled:opacity-70 max-[950px]:p-1.5 ${
                          quickListening
                            ? "animate-pulse border-rose-300/60 bg-rose-600 text-white"
                            : "border-white/20 bg-white/10 text-white hover:bg-white/20"
                        }`}
                        aria-label={quickDictationLabel}
                        title={quickDictationLabel}
                      >
                        {quickListening ? <MicOff className="h-4 w-4" /> : <Mic className={`h-4 w-4 ${quickTranscribing ? "animate-pulse" : ""}`} />}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={startAddAtPlayhead}
                      disabled={quickDictationBusy || isListening}
                      className={`${sttSupported ? "" : "ml-auto"} inline-flex items-center gap-1.5 rounded-lg border border-primary/35 bg-primary/15 px-3 py-2 text-xs font-semibold text-primary hover:bg-primary/25 disabled:cursor-not-allowed disabled:opacity-50 max-[950px]:px-2 max-[950px]:py-1.5`}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span className="max-[950px]:hidden">Add Event at </span>{fmtMmSs(playheadS)}
                    </button>
                  </div>
                </div>
              )}
              </div>
              {showMobileEventPanel && (
              <div className={`video-sync-event-panel min-[951px]:hidden shrink-0 border-t border-border bg-card text-foreground shadow-2xl ${fullscreenActive ? "max-h-[42vh] pb-[calc(env(safe-area-inset-bottom)+0.5rem)]" : "max-h-[46vh]"} ${mobileEventPanelExpanded ? "overflow-y-auto" : "overflow-hidden"}`}>
                  <button
                    type="button"
                    onClick={() => setMobileEventSheetOpen((value) => !value)}
                    className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left"
                    aria-expanded={mobileEventPanelExpanded}
                  >
                    <div className="min-w-0">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: closestVisibleEventPrimaryMeta.color }}
                        />
                        <p className="truncate text-sm font-semibold leading-none">
                          {closestVisibleEventPrimaryMeta.label || "Event"}
                        </p>
                      </div>
                      <p className="mt-1 truncate font-mono text-[11px] text-muted-foreground">
                        {closestVisibleEventHrText || "Telemetry unavailable"} · {fmtMmSs(closestVisibleEvent.ev.time_s)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="rounded-full bg-muted px-2 py-1 font-mono text-[10px] font-semibold text-muted-foreground">
                        {closestVisibleEventRelativeText}
                      </span>
                      {mobileEventPanelExpanded ? <ChevronDown className="h-4 w-4 text-muted-foreground" /> : <ChevronUp className="h-4 w-4 text-muted-foreground" />}
                    </div>
                  </button>
                  <div className={`px-3 ${mobileEventPanelExpanded ? "pb-3" : "pb-2"}`}>
                    <p className={`${mobileEventPanelExpanded ? "text-base leading-relaxed" : "line-clamp-1 text-xs"} text-foreground`}>
                      {closestVisibleEvent.ev.note || "Event note"}
                    </p>
                    {mobileEventPanelExpanded && (
                      <div className="mt-3 space-y-3">
                        <div className="flex flex-wrap gap-1.5">
                          {closestVisibleEventCategories.map((category) => {
                            const meta = getCategoryMeta(category);
                            return (
                              <span
                                key={category}
                                className="rounded-full border px-2 py-1 text-[10px] font-semibold"
                                style={{ color: meta.color, borderColor: `${meta.color}66`, background: `${meta.color}18` }}
                              >
                                {meta.label}
                              </span>
                            );
                          })}
                          {closestVisibleEvent.ev.source === "motion_derived" && <MotionDerivedBadge event={closestVisibleEvent.ev} />}
                          {isAIGeneratedAnnotation(closestVisibleEvent.ev) && <AIGeneratedBadge />}
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-[11px]">
                          <div className="rounded-lg border border-border bg-muted/35 px-2.5 py-2">
                            <p className="text-muted-foreground">Timestamp</p>
                            <p className="mt-0.5 font-mono font-semibold text-foreground">{fmtMmSs(closestVisibleEvent.ev.time_s)}</p>
                          </div>
                          <div className="rounded-lg border border-border bg-muted/35 px-2.5 py-2">
                            <p className="text-muted-foreground">Position</p>
                            <p className="mt-0.5 font-semibold text-foreground">{closestVisibleEventRelativeText}</p>
                          </div>
                          <div className="rounded-lg border border-border bg-muted/35 px-2.5 py-2">
                            <p className="text-muted-foreground">Marker HR</p>
                            <p className="mt-0.5 font-mono font-semibold text-rose-500">{closestVisibleEventHR != null ? `${closestVisibleEventHR} bpm` : "No data"}</p>
                          </div>
                          <div className="rounded-lg border border-border bg-muted/35 px-2.5 py-2">
                            <p className="text-muted-foreground">Now</p>
                            <p className="mt-0.5 font-mono font-semibold text-rose-500">{currentHR != null ? `${currentHR} bpm` : "No data"}</p>
                          </div>
                        </div>
                        {mobileNearbyEventEntries.length > 1 && (
                          <div className="space-y-1.5">
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Nearby events</p>
                            {mobileNearbyEventEntries.map(({ ev, i, dist }) => {
                              const color = EVENT_COLORS[i % EVENT_COLORS.length];
                              const cats = normalizeCategoryArray(ev.category);
                              const primaryMeta = getCategoryMeta(cats[0] || "other");
                              return (
                                <button
                                  key={`${i}-${ev.time_s}`}
                                  type="button"
                                  onClick={() => seekToEvent(ev, i)}
                                  className="flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors"
                                  style={{ background: `${color}14`, borderLeft: `3px solid ${color}` }}
                                >
                                  <span className="shrink-0 font-mono text-[10px] font-bold" style={{ color }}>
                                    {fmtMmSs(ev.time_s)}
                                  </span>
                                  <span className="min-w-0 flex-1">
                                    <span className="block truncate text-[10px] font-semibold uppercase tracking-wide" style={{ color: primaryMeta.color }}>
                                      {primaryMeta.label}
                                    </span>
                                    <span className="line-clamp-2 text-foreground">{ev.note || "Event note"}</span>
                                  </span>
                                  <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                                    {dist < 1 ? "now" : `${Math.round(dist)}s`}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
              </div>
              );
              return shellFullscreenActive
                ? createPortal(videoSurface, document.body)
                : videoSurface;
            })()}
            <div className="hidden min-[951px]:flex md:flex-row md:items-center gap-2 rounded-lg bg-muted/40 px-3 py-2">
              <label className="flex items-center gap-3 flex-1 min-w-[220px]">
                <span className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider shrink-0">Height</span>
                <Slider
                  value={[playerHeight]}
                  min={38}
                  max={82}
                  step={2}
                  onValueChange={([value]) => setPlayerHeight(value)}
                  className="flex-1"
                />
                <span className="text-[10px] font-mono text-muted-foreground w-10 text-right">{playerHeight}vh</span>
              </label>
              <label className="hidden xl:flex items-center gap-3 flex-1 min-w-[220px]">
                <span className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider shrink-0">Width</span>
                <Slider
                  value={[playerWidth]}
                  min={48}
                  max={78}
                  step={1}
                  onValueChange={([value]) => setPlayerWidth(value)}
                  className="flex-1"
                />
                <span className="text-[10px] font-mono text-muted-foreground w-10 text-right">{playerWidth}%</span>
              </label>
            </div>
            {/* Video timeline scrubber */}
            {videoDuration > 0 && (
              <div className="space-y-1">
                <div
                  className="relative h-3 touch-none bg-muted rounded-full cursor-pointer group"
                  onPointerDown={handleTimelinePointerDown}
                  onPointerMove={handleTimelinePointerMove}
                  onPointerUp={handleTimelinePointerUp}
                  onPointerCancel={handleTimelinePointerCancel}
                >
                  <div
                    className="absolute inset-y-0 left-0 bg-primary rounded-full transition-none"
                    style={{ width: `${(displayedVideoTime / videoDuration) * 100}%` }}
                  />
                  <div
                    className="absolute top-1/2 -translate-y-1/2 w-3 h-3 bg-white border-2 border-primary rounded-full shadow -translate-x-1/2"
                    style={{ left: `${(displayedVideoTime / videoDuration) * 100}%` }}
                  />
                </div>
                <div className="flex justify-between text-[10px] font-mono text-muted-foreground px-0.5">
                  <span>{fmtMmSs(displayedVideoTime)}</span>
                  <span>{fmtMmSs(videoDuration)}</span>
                </div>
              </div>
            )}

            {/* Playback controls */}
            <div className="flex items-center gap-2">
              <button onClick={() => stepFrames(-10)} className="p-1.5 rounded-lg bg-muted hover:bg-muted/70 transition-colors" title="-10s">
                <SkipBack className="w-4 h-4" />
              </button>
              <button onClick={() => stepFrames(-5)} className="p-1.5 rounded-lg bg-muted hover:bg-muted/70 transition-colors" title="-5s">
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button onClick={togglePlay} className="flex-1 flex items-center justify-center gap-2 h-9 rounded-lg bg-primary text-primary-foreground font-medium text-sm transition-colors hover:bg-primary/90">
                {(isPlaying || playbackBuffer.waiting) ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                {(isPlaying || playbackBuffer.waiting) ? "Pause" : "Play"}
              </button>
              <button onClick={() => stepFrames(5)} className="p-1.5 rounded-lg bg-muted hover:bg-muted/70 transition-colors" title="+5s">
                <ChevronRight className="w-4 h-4" />
              </button>
              <button onClick={() => stepFrames(10)} className="p-1.5 rounded-lg bg-muted hover:bg-muted/70 transition-colors" title="+10s">
                <SkipForward className="w-4 h-4" />
              </button>
            </div>

            {/* Playback speed */}
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider shrink-0">Speed:</span>
              <span className="font-mono text-[10px] text-primary" title="Playback speed: Number row / Numpad 1–9 = 1×–9×; [ slower / ] faster">{playbackSpeed.toFixed(2)}×</span>
              {[0.25, 0.5, 0.75, 1, 1.25, 1.5, 2].map((s) => (
                <button
                  key={s}
                  onClick={() => setSpeed(s)}
                  className={`text-[10px] px-1.5 py-0.5 rounded font-medium transition-colors ${playbackSpeed === s ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted/70"}`}
                >
                  {s}×
                </button>
              ))}
            </div>

            <div className="flex items-stretch gap-2">
              <button
                onClick={startAddAtPlayhead}
                disabled={quickDictationBusy || isListening}
                className="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-primary/20 bg-primary/10 text-sm font-semibold text-primary transition-colors hover:bg-primary/20 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Plus className="w-4 h-4" /> Add Event at {fmtMmSs(playheadS)} <span className="text-[9px] font-normal opacity-60 ml-1">(or press S)</span>
              </button>
              {sttSupported && (
                <button
                  type="button"
                  onClick={()=>openEventEditorRef.current?.(true)}
                  disabled={quickTranscribing || isListening}
                  className={`flex h-10 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors disabled:cursor-wait disabled:opacity-70 ${
                    quickListening
                      ? "animate-pulse border-rose-400 bg-rose-500 text-white"
                      : "border-primary/25 bg-primary text-primary-foreground hover:bg-primary/90"
                  }`}
                  aria-label={quickDictationLabel}
                  title={quickDictationLabel}
                >
                  {quickListening ? <MicOff className="h-4 w-4" /> : <Mic className={`h-4 w-4 ${quickTranscribing ? "animate-pulse" : ""}`} />}
                </button>
              )}
            </div>

            {/* Video offset alignment */}
            <div className="flex items-center gap-2 bg-muted/50 rounded-lg px-3 py-2">
              <span className="text-xs text-muted-foreground shrink-0">Video offset ({recordLabel} start align):</span>
              <input
                type="number"
                value={videoOffset}
                onChange={(e) => setVideoOffset(Number(e.target.value) || 0)}
                onBlur={persistVideoOffset}
                className="w-20 text-xs font-mono text-center bg-background border border-border rounded px-2 py-1 h-7"
                step="0.1"
              />
              <span className="text-xs text-muted-foreground">s</span>
              <span className="text-xs text-muted-foreground ml-auto">Video 0:00 = {isExploration ? "Exploration" : "Session"} {fmtSignedMmSs(videoOffset)}</span>
            </div>
          </div>
        ) : preparingFeeds.length > 0 ? (
          <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-xl border border-primary/20 bg-black px-6 text-center text-white">
            <div className="w-full max-w-xl space-y-2 text-left">{preparingFeeds.map(feed=><PlaybackPreparationStatus key={feed.key} filename={feed.fileName} progress={feed.preparationProgress}/>)}</div>
            <div>
              <p className="text-sm font-semibold">Preparing browser playback</p>
              <p className="mt-1 text-xs text-white/70">
                Converting {preparingFeeds.length} linked video feed{preparingFeeds.length === 1 ? "" : "s"} to cached MP4 preview{preparingFeeds.length === 1 ? "" : "s"}.
              </p>
            </div>
          </div>
        ) : playbackFeedErrors.length > 0 ? (
          <div className="flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-xl border border-destructive/25 bg-black px-6 text-center text-white">
            <p className="text-sm font-semibold">Video Sync preview unavailable</p>
            <p className="max-w-md text-xs text-white/70">{playbackFeedErrors[0].playbackError}</p>
          </div>
        ) : (
          <button
            onClick={() => fileInputRef.current?.click()}
            className="w-full h-32 rounded-xl border-2 border-dashed border-border flex flex-col items-center justify-center gap-2 text-muted-foreground hover:border-primary/40 hover:text-primary transition-colors"
          >
            <Video className="w-8 h-8" />
            <span className="text-sm font-medium">Load composite / picture-in-picture video</span>
            <span className="text-xs">Or use the feed slots above for separate synchronized angles</span>
          </button>
        )}
          </div>

          {showSidebar && (
            <div
              onMouseDown={handleWidthDragStart}
              className="hidden xl:flex self-stretch w-3 cursor-ew-resize items-center justify-center group"
              title="Drag to resize player and sidebar"
            >
              <div className="h-24 w-1 rounded-full bg-border group-hover:bg-primary transition-colors" />
            </div>
          )}

          {/* HR Timeline + event context */}
          {showSidebar && (
            <aside
              className="w-full xl:min-w-[320px] xl:max-w-[560px] shrink-0 space-y-4 xl:sticky xl:top-4 xl:self-start xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto"
              style={{ flex: `1 1 ${100 - playerWidth}%` }}
            >
            {events.length > 0 && (
              <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Event Note Filters</p>
                  <button
                    type="button"
                    onClick={() => setSelectedEventFilters([])}
                    className="text-[10px] font-medium text-primary hover:underline"
                  >
                    Clear all
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {EVENT_FILTERS.map((filter) => {
                    const active = selectedEventFilters.includes(filter.key);
                    return (
                      <button
                        key={filter.key}
                        type="button"
                        onClick={() => setSelectedEventFilters((current) => (
                          current.includes(filter.key)
                            ? current.filter((key) => key !== filter.key)
                            : [...current, filter.key]
                        ))}
                        className={`rounded-full border px-2 py-1 text-[10px] font-medium transition-colors ${active ? "border-primary/40 bg-primary/10 text-primary" : "border-border text-muted-foreground"}`}
                      >
                        {filter.label}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[10px] text-muted-foreground">
                  {selectedEventFilters.length || annotationSourceFilter !== "both" ? `${visibleEvents.length} of ${events.length} notes visible. Multiple filters combine.` : `Showing ${events.length} notes.`}
                </p>
              </div>
            )}
            {/* Saved physiology synchronized to the video playhead */}
            {chartData.length > 0 && (
              <VideoSyncPhysiologySidebar
                timelineRows={timelineRows}
                playheadS={playheadS}
                xDomain={xDomain}
                zoomWindow={zoomWindow}
                onZoomWindowChange={setZoomWindow}
                onSeek={(sessionTime) => handleChartClick({ activeLabel: sessionTime })}
                bloodPressureReadings={bloodPressureReadings}
                pulseOxReadings={pulseOxReadings}
                civet={civet}
                subjectiveEpisodes={subjective.episodes}
                onEpisodeEdit={editSubjective} onEpisodeEditStart={pauseReviewVideo}
              />
            )}

            {savedMotionSummary && (
              <>
                {motionEvidence?.hasSavedTelemetry && !motionEvidence?.hasPromotedEvents && (
                  <div className="rounded-lg border border-amber-400/25 bg-amber-400/[0.06] px-3 py-2 text-[11px] leading-relaxed text-amber-200">
                    Motion telemetry is saved for this session, but no reviewed motion candidates have been promoted to timeline events. The Movement and Context filters show promoted event notes only.
                  </div>
                )}
                <MotionPlaybackReadout
                  summary={savedMotionSummary}
                  playbackTime={playheadS}
                  currentHR={currentHR}
                />
                <SavedMotionSummaryCard
                  summary={savedMotionSummary}
                  onSeek={videoSrc ? seekToMotionPeak : undefined}
                  playbackTime={playheadS}
                  chartOnly
                  focus
                />
                <ClimaxMotionSnapshotCard session={session} compact />
              </>
            )}

            {/* Nearby Events */}
            {visibleEvents.length > 0 && (() => {
              const nearby = visibleEventEntries
                .map(({ ev, i }) => ({ ev, i, dist: Math.abs(ev.time_s - playheadS) }))
                .filter(({ dist }) => dist <= 60)
                .sort((a, b) => a.dist - b.dist);
              if (!nearby.length) return null;
              return (
                <div className="space-y-1.5 border-t border-border pt-2">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Nearby (±60s)</p>
                  {nearby.map(({ ev, i, dist }) => {
                    const color = EVENT_COLORS[i % EVENT_COLORS.length];
                    const cats = normalizeCategoryArray(ev.category);
                    const annotationTags = getAnnotationTags(ev);
                    const aiGenerated = isAIGeneratedAnnotation(ev);
                    const isCurrent = dist < 5;
                    return (
                      <div
                        key={i}
                        onClick={() => seekToEvent(ev, i)}
                        className="w-full text-left flex items-start gap-2 rounded-lg px-2 py-1.5 transition-all text-xs"
                        style={{
                          background: isCurrent ? color + "30" : color + "18",
                          borderLeft: `3px solid ${color}`,
                          outline: isCurrent ? `1px solid ${color}66` : "none",
                        }}
                      >
                        <span className="font-mono text-[9px] font-bold shrink-0 mt-0.5" style={{ color }}>
                          {fmtMmSs(ev.time_s)}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap gap-1 mb-0.5">
                            {cats.map((c) => {
                              const meta = getCategoryMeta(c);
                              return (
                                <span key={c} className="text-[7px] px-0.5 rounded-full font-medium"
                                  style={{ background: meta.color + "22", color: meta.color, border: `0.5px solid ${meta.color}44` }}>
                                  {meta.label}
                                </span>
                              );
                            })}
                            {ev.source === "motion_derived" && <MotionDerivedBadge event={ev} />}
                            {aiGenerated && <AIGeneratedBadge />}
                          </div>
                          {annotationTags.length > 0 && (
                            <div className="mb-0.5 flex flex-wrap gap-0.5">
                              {annotationTags.map((tag) => <AnnotationTagPill key={tag} value={tag} />)}
                            </div>
                          )}
                          <span className="text-[10px] text-foreground leading-tight line-clamp-2">{ev.note}</span>
                          <ManualNoteSarahRead
                            review={manualReviewForEvent(ev)}
                            pending={[...pendingManualReviewIds].some(key => key.endsWith(`:${manualReviewEventKey(ev)}`))}
                      cameraLabel={videoFeeds[activeFeedKey]?.label || activeFeedKey}
                      onReview={["manual", "voice"].includes(ev.source) ? () => queueManualAnnotationVisualReview(ev, { quiet: false, forceReview: true }) : undefined}
                            compact
                          />
                        </div>
                        <span className="text-[8px] font-mono text-muted-foreground shrink-0 mt-0.5">
                          {dist < 1 ? "now" : `${Math.round(dist)}s`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              );
            })()}

            {/* Most Recent Events */}
            {visibleEvents.length > 0 && (() => {
              const past = visibleEventEntries
                .map(({ ev, i }) => ({ ev, i, diff: playheadS - ev.time_s }))
                .filter(({ diff }) => diff >= 0)
                .sort((a, b) => a.diff - b.diff)
                .slice(0, 3);
              if (!past.length) return null;
              return (
                <div className="space-y-1.5">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Most Recent</p>
                  {past.map(({ ev, i, diff }) => {
                    const color = EVENT_COLORS[i % EVENT_COLORS.length];
                    const cats = normalizeCategoryArray(ev.category);
                    const annotationTags = getAnnotationTags(ev);
                    const aiGenerated = isAIGeneratedAnnotation(ev);
                    const isCurrent = diff < 5;
                    return (
                      <div
                        key={i}
                        onClick={() => seekToEvent(ev, i)}
                        className="w-full text-left flex flex-col gap-1 rounded-lg px-3 py-2 transition-all text-sm"
                        style={{
                          background: isCurrent ? color + "30" : color + "1a",
                          borderLeft: `3px solid ${color}`,
                          outline: isCurrent ? `1px solid ${color}66` : "none",
                        }}
                      >
                        <span className="font-mono text-[10px] font-bold" style={{ color }}>
                          {fmtMmSs(ev.time_s)}
                        </span>
                        <div className="flex flex-wrap gap-1 mb-0.5">
                          {cats.map((c) => {
                            const meta = getCategoryMeta(c);
                            return (
                              <span key={c} className="text-[8px] px-1 rounded-full font-medium"
                                style={{ background: meta.color + "22", color: meta.color, border: `1px solid ${meta.color}44` }}>
                                {meta.label}
                              </span>
                            );
                          })}
                          {ev.source === "motion_derived" && <MotionDerivedBadge event={ev} />}
                          {aiGenerated && <AIGeneratedBadge />}
                        </div>
                        {annotationTags.length > 0 && (
                          <div className="flex flex-wrap gap-0.5">
                            {annotationTags.map((tag) => <AnnotationTagPill key={tag} value={tag} />)}
                          </div>
                        )}
                        <span className="text-xs text-foreground leading-tight">{ev.note}</span>
                        <ManualNoteSarahRead
                          review={manualReviewForEvent(ev)}
                          pending={[...pendingManualReviewIds].some(key => key.endsWith(`:${manualReviewEventKey(ev)}`))}
                      cameraLabel={videoFeeds[activeFeedKey]?.label || activeFeedKey}
                      onReview={["manual", "voice"].includes(ev.source) ? () => queueManualAnnotationVisualReview(ev, { quiet: false, forceReview: true }) : undefined}
                          compact
                        />
                        <span className="text-[9px] font-mono text-muted-foreground">
                          {diff < 1 ? "now" : `${Math.round(diff)}s ago`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
            </aside>
          )}
        </div>

        {/* Playhead status bar */}
        <div className="flex items-center gap-3 bg-muted/40 rounded-lg px-3 py-2">
          <span className="font-mono text-sm font-bold text-primary">{fmtMmSs(playheadS)}</span>
          <span className="text-xs text-muted-foreground">{recordLabel} time</span>
          {currentHR != null && (
            <>
              <div className="w-px h-4 bg-border" />
              <span className="font-mono text-sm font-bold text-chart-3">{currentHR} bpm</span>
            </>
          )}
        </div>

        <label className="flex items-center gap-2 text-xs text-muted-foreground">Annotation camera
          <select aria-label="Annotation camera filter" value={annotationSourceFilter} onChange={event => setAnnotationSourceFilter(event.target.value)} className="rounded-md border border-border bg-background p-2 text-foreground">
            <option value="both">Both</option><option value="main">Main</option><option value="feet">Feet</option>
          </select>
        </label>
        {/* Review tabs — saved event notes stay separate from visual-audit checkpoints. */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/15 p-2">
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => setReviewTab("events")} className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${reviewTab === "events" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}>
              Visible Events ({events.length})
            </button>
            <button type="button" onClick={() => setReviewTab("snapshots")} className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${reviewTab === "snapshots" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}>
              10-Second Visual Audit ({visualSnapshotReviews.length})
            </button>
            <button type="button" onClick={() => setReviewTab("subjective")} className={`rounded-lg px-3 py-2 text-xs font-semibold ${reviewTab === "subjective" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>
              Near-climax / climax episodes ({subjective.episodes.length})
            </button>
          </div>
          {reviewTab === "events" && (manualBackfillState?.running || missingManualReviewEvents.length > 0) && (
            <button type="button" disabled={manualBackfillState?.running} onClick={backfillMissingManualReviews} className="rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-xs font-semibold text-primary disabled:opacity-50">
              {manualBackfillState?.running
                ? `Filling ±5s reads ${manualBackfillState.current}/${manualBackfillState.total} · ${manualBackfillState.cameraLabel}…`
                : `Fill ${missingManualReviewEvents.length} missing ±5s read${missingManualReviewEvents.length === 1 ? "" : "s"} · ${videoFeeds[activeFeedKey]?.label || activeFeedKey}`}
            </button>
          )}
          {reviewTab === "snapshots" && (
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-[10px] font-medium text-muted-foreground">
                Analyze camera
                <select value={snapshotAuditFeedKey} onChange={(event) => setSnapshotAuditFeedKey(event.target.value)} disabled={snapshotAuditJob?.running}
                  className="rounded-lg border border-border bg-background px-2 py-1.5 text-xs text-foreground disabled:opacity-50">
                  {auditFeeds.map((feed) => <option key={feed.key} value={feed.key}>{feed.label}</option>)}
                </select>
              </label>
              <button type="button" disabled={snapshotAuditJob?.running || !snapshotAuditFeedKey} onClick={startOrResumeVisualSnapshotAudit} className="rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-xs font-semibold text-primary disabled:opacity-50">
                {snapshotAuditJob?.running
                  ? `${snapshotAuditJob.progress?.message || "Reviewing checkpoints…"}`
                  : visualSnapshotReviews.length ? `Resume ${auditFeeds.find((feed) => feed.key === snapshotAuditFeedKey)?.label || "camera"}` : `Start ${auditFeeds.find((feed) => feed.key === snapshotAuditFeedKey)?.label || "camera"} audit`}
              </button>
              {visualSnapshotReviews.length > 0 && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <button type="button" disabled={snapshotAuditJob?.running || clearingVisualSnapshots} className="rounded-lg border border-destructive/35 bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive hover:bg-destructive/15 disabled:opacity-50">
                      {clearingVisualSnapshots ? "Clearing…" : "Clear audit results"}
                    </button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Clear all 10-second visual-audit results?</AlertDialogTitle>
                      <AlertDialogDescription>
                        This permanently removes only the saved 10-second checkpoint audit for this session. It keeps the linked videos, telemetry, timeline notes, and Sarah’s ±5-second manual-note reviews.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Keep results</AlertDialogCancel>
                      <AlertDialogAction onClick={clearVisualSnapshotAudit} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Clear audit results</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
            </div>
          )}
        </div>

        {reviewTab === "subjective" && <SubjectiveNearClimaxEpisodes recordId={session.id} isExploration={isExploration} episodes={subjective.episodes} onSeek={seekSubjective}
          timelineRows={timelineRows} onSeekTime={seekToMotionPeak}
          onToggle={toggleSubjective} onDelete={(id) => subjective.save(subjective.current.current.filter((e) => e.id !== id))}
          error={subjective.error} saving={subjective.saving} onRetry={subjective.retry} />}
        {/* All event notes — full list */}
        {reviewTab === "events" && (
          <div className="space-y-1.5">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
              Visible Events ({visibleEvents.length}/{events.length}) — chronological, nearby highlighted
            </p>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <button type="button" disabled={clearingEventAnnotations || savingEvent || manualBackfillState?.running}
                  className="flex items-center gap-1 rounded border border-destructive/40 px-2 py-1 text-xs text-destructive disabled:opacity-50">
                  <Trash2 className="h-3 w-3" />{clearingEventAnnotations ? "Clearing annotations..." : "Clear all event annotations"}
                </button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Start this session's event annotations fresh?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Permanently clear ALL manual and AI event notes across every camera, including hidden/filtered entries,
                    their Sarah +/-5-second reviews, saved AI video/audio annotation results and annotation job history.
                    Generated evidence files are removed only when no saved record still uses them.
                    Recordings, video links, telemetry, session reports, near-climax/climax episodes and separate visual-audit checkpoints are kept.
                    Stop any running annotation jobs first. This cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Keep annotations</AlertDialogCancel>
                  <AlertDialogAction onClick={clearEventAnnotations} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Clear all annotations and reviews</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            {clearEventError && <p role="alert" className="text-xs text-destructive">{clearEventError}</p>}
            {visibleEventEntries.map(({ ev, i }) => {
              const color = EVENT_COLORS[i % EVENT_COLORS.length];
              const cats = normalizeCategoryArray(ev.category);
              const annotationTags = getAnnotationTags(ev);
              const aiGenerated = isAIGeneratedAnnotation(ev);
              const dist = Math.abs(ev.time_s - playheadS);
              const isNearby = dist <= 30;
              const isCurrent = dist < 5;
              const isActive = activeEventIdx === i;
              const isEditing = editingIdx === i;

              if (isEditing) {
                return (
                  <div key={i} className="rounded-lg px-3 py-2.5 space-y-2"
                    style={{ background: color + "18", borderLeft: `3px solid ${color}` }}>
                    <div className="flex items-center gap-2">
                      <input type="number" min={0} value={editMin} onChange={(e) => setEditMin(e.target.value)}
                        className="w-14 text-xs font-mono text-center bg-background border border-border rounded px-2 py-1" />
                      <span className="text-muted-foreground font-bold">:</span>
                      <input type="number" min={0} max={59} value={editSec} onChange={(e) => setEditSec(e.target.value)}
                        className="w-14 text-xs font-mono text-center bg-background border border-border rounded px-2 py-1" />
                    </div>
                    <CategorySelector selected={editCats} onChange={setEditCats} categories={categoryOptions} />
                    <textarea
                      value={editNote}
                      onChange={(e) => setEditNote(e.target.value)}
                      rows={2}
                      className="w-full text-xs bg-background border border-border rounded px-2 py-1.5 resize-none"
                    />
                    <div className="flex gap-2">
                      <button onClick={commitEdit} className="flex items-center gap-1 text-[10px] px-3 py-1 rounded-lg bg-primary text-primary-foreground font-medium">
                        <Check className="w-3 h-3" /> Save
                      </button>
                      <button onClick={cancelEdit} className="flex items-center gap-1 text-[10px] px-3 py-1 rounded-lg bg-muted text-muted-foreground font-medium">
                        <X className="w-3 h-3" /> Cancel
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={i}
                  className="w-full text-left flex items-start gap-2 rounded-lg px-3 py-2 transition-all"
                  style={{
                    background: isActive || isCurrent ? color + "28" : isNearby ? color + "18" : color + "08",
                    borderLeft: `3px solid ${isNearby ? color : color + "55"}`,
                    outline: isCurrent ? `1px solid ${color}66` : "none",
                    opacity: isNearby ? 1 : 0.55,
                  }}
                >
                  <button onClick={() => seekToEvent(ev, i)} className="font-mono text-[11px] font-bold shrink-0 mt-0.5" style={{ color: isNearby ? color : color + "99" }}>
                    {fmtMmSs(ev.time_s)}
                  </button>
                  <div className="flex-1 min-w-0 text-left">
                    <div className="flex flex-wrap gap-1 mb-0.5">
                      {cats.map((c) => {
                        const meta = getCategoryMeta(c);
                        return (
                          <span key={c} className="text-[9px] px-1.5 rounded-full font-medium"
                            style={{ background: meta.color + "22", color: meta.color, border: `1px solid ${meta.color}44` }}>
                            {meta.label}
                          </span>
                        );
                      })}
                      {ev.source === "motion_derived" && <MotionDerivedBadge event={ev} />}
                      {aiGenerated && <AIGeneratedBadge />}
                    </div>
                    {annotationTags.length > 0 && (
                      <div className="mb-0.5 flex flex-wrap gap-0.5">
                        {annotationTags.map((tag) => <AnnotationTagPill key={tag} value={tag} />)}
                      </div>
                    )}
                    <button type="button" onClick={() => seekToEvent(ev, i)} className="text-left text-xs text-foreground leading-snug">{ev.note}</button>
                    {ev.visual_annotation?.shapes?.length?<button type="button" className="visual-event-open" onClick={()=>openVisualMarkup(ev,i)}>View marks &amp; findings · {ev.visual_annotation.shapes.length} marks · {ev.visual_annotation.camera?.label}</button>:<VisualEventSummary annotation={ev.visual_annotation} onOpen={key=>openVisualMarkup(ev,i,key)}/>}
                    <ManualNoteSarahRead
                      review={manualReviewForEvent(ev)}
                      pending={[...pendingManualReviewIds].some(key => key.endsWith(`:${manualReviewEventKey(ev)}`))}
                      cameraLabel={videoFeeds[activeFeedKey]?.label || activeFeedKey}
                      onReview={["manual", "voice"].includes(ev.source) ? () => queueManualAnnotationVisualReview(ev, { quiet: false, forceReview: true }) : undefined}
                    />
                  </div>
                  <div className="shrink-0 flex flex-col items-end gap-1">
                    <div className="flex items-center gap-1">
                      <button onClick={() => startEdit(ev, i)} className="text-muted-foreground hover:text-primary transition-colors p-0.5">
                        <Pencil className="w-3 h-3" />
                      </button>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <button type="button" className="text-muted-foreground hover:text-destructive transition-colors p-0.5" aria-label={`Delete event annotation at ${fmtMmSs(ev.time_s)}`}>
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Delete this event annotation?</AlertDialogTitle>
                            <AlertDialogDescription>
                              This removes the note at {fmtMmSs(ev.time_s)} from the synchronized timeline. This cannot be undone.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction onClick={() => deleteEvent(i)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                              Delete annotation
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                    <span className="text-[10px] font-mono text-muted-foreground">
                      {dist < 1 ? "now" : isNearby ? `${Math.round(dist)}s ${ev.time_s < playheadS ? "ago" : "ahead"}` : fmtMmSs(ev.time_s)}
                    </span>
                    {nearestHR(chartData, ev.time_s) != null && (
                      <span className="text-[10px] font-mono font-bold text-primary/70">{nearestHR(chartData, ev.time_s)} bpm</span>
                    )}
                  </div>
                </div>
              );
            })}
            {visibleEventEntries.length === 0 && (
              <p className="rounded-lg border border-border bg-muted/20 px-3 py-3 text-sm text-muted-foreground">
                No event notes match the selected filters.
              </p>
            )}
          </div>
        )}
        {reviewTab === "snapshots" && (
          <div className="space-y-3">
            <div className="rounded-xl border border-border bg-muted/15 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-foreground">Chronological body-state checkpoints</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">A high-resolution prior-checkpoint versus current-checkpoint comparison every 10 seconds. These are reference-only and never become main event notes.</p>
                </div>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1.5 text-[10px] font-medium text-muted-foreground">
                    Show camera
                    <select value={snapshotCameraFilter} onChange={(event) => setSnapshotCameraFilter(event.target.value)} className="rounded-md border border-border bg-background px-2 py-1 text-[10px] text-foreground">
                      <option value="all">All cameras</option>
                      {VIDEO_FEED_SLOTS.filter((feed) => auditFeeds.some((candidate) => candidate.key === feed.key) || visualSnapshotReviews.some((snapshot) => snapshotCameraKey(snapshot) === feed.key))
                        .map((feed) => <option key={feed.key} value={feed.key}>{feed.label}</option>)}
                    </select>
                  </label>
                  <button type="button" onClick={() => { setSelectedSnapshotFilters([]); setSnapshotCameraFilter("all"); }} className="text-[10px] font-medium text-primary hover:underline">Clear filters</button>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {VISUAL_SNAPSHOT_FILTERS.map((filter) => {
                  const active = selectedSnapshotFilters.includes(filter.key);
                  return (
                    <button key={filter.key} type="button" onClick={() => setSelectedSnapshotFilters((current) => current.includes(filter.key) ? current.filter((key) => key !== filter.key) : [...current, filter.key])}
                      className={`rounded-full border px-2 py-1 text-[10px] font-medium ${active ? "border-primary/40 bg-primary/10 text-primary" : "border-border text-muted-foreground"}`}>
                      {filter.label}
                    </button>
                  );
                })}
              </div>
            </div>
            {filteredVisualSnapshots.map((snapshot) => {
              const snapshotKey = snapshot.id || `${snapshot.source_video_role}-${snapshot.time_s}`;
              const priorSnapshot = priorSnapshotById.get(snapshotKey) || null;
              return <VisualSnapshotCard
                key={snapshotKey}
                snapshot={snapshot}
                priorSnapshot={priorSnapshot}
                onSeek={() => openSnapshotInFullTelemetry(snapshot)}
                onCompare={() => setSnapshotComparison({ snapshot, priorSnapshot })}
              />;
            })}
            {!visualSnapshotReviews.length && !snapshotAuditJob?.running && (
              <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">No 10-second visual checkpoints have been saved yet. Start the audit when you want Sarah to process this linked video.</p>
            )}
            {visualSnapshotReviews.length > 0 && filteredVisualSnapshots.length === 0 && (
              <p className="rounded-xl border border-border bg-muted/15 px-4 py-5 text-center text-sm text-muted-foreground">No checkpoints match the selected anatomical filters.</p>
            )}
          </div>
        )}
      </div>
      {visualMarkupTarget?.event&&createPortal(renderVisualMarkup(),telemetryWindow.target?.document.fullscreenElement||telemetryWindow.target?.document.body||document.fullscreenElement||document.body)}
    </div>
  );
}
