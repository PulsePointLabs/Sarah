import LiveMonitorTrends from '@/components/LiveMonitorTrends.jsx';
import LiveMonitorMetric from '@/components/LiveMonitorMetric.jsx';
import "./liveCaptureMedia.css";
import { Button } from "@/components/ui/button";
import BloodPressureCuffControls from "@/components/live/BloodPressureCuffControls";
import { cuffReceiptSince, summarizeOmronConnection } from "@/lib/omronCuffStatus";
import CivetLiveCard from "@/components/CivetLiveCard.jsx";
import { PhoneTelemetry, isPhoneAcquisition, isNativeSarah } from "@/lib/phoneTelemetry.js";
import { HOWL_MAX_INTENSITY } from "@/lib/howlIntensity.js";
import CivetLiveAlert from "@/components/CivetLiveAlert.jsx";
import {createPortal} from "react-dom";
import PhaseOverviewCard from "@/components/PhaseOverviewCard.jsx";
import HowlLiveCard from "@/components/HowlLiveCard.jsx";
import LiveSessionConsole from "@/components/LiveSessionConsole.jsx";
import {hasActiveLiveSession} from '@/lib/liveSessionState.js';
import CivetSetup from "@/components/CivetSetup.jsx";
import { useCivetLive } from "@/hooks/useCivet.js";
import { withCivetEvidence } from "@/lib/civet.js";
import { createResumableLiveStream, mergeMonitoringPoints, ownsMonitoringHistory, canUseServerPrediction, preferLiveHrTelemetry, freshTelemetryTimestamp } from "@/lib/resumableLiveStream";
import StableTelemetryText from "@/components/StableTelemetryText";
import { deriveLiveHrTelemetry } from "@/lib/liveHrDerivation";
import EditableTelemetryPanel from "@/components/EditableTelemetryPanel";
import ViewportTelemetryGrid from "@/components/ViewportTelemetryGrid";
import EmgSetup from "@/components/EmgSetup";
import PhaseAnnouncementControls from "@/components/PhaseAnnouncementControls";
import { usePhaseAnnouncements } from "@/hooks/usePhaseAnnouncements";
import LiveEncouragementControls from "@/components/LiveEncouragementControls";
import { liveCuePlaybackMessage } from "@/lib/liveCueAudioReadiness";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { acknowledgeAndroidVoice, connectLiveVoiceWake, liveVoiceWakePlatform, playAndroidWakeCue } from "@/lib/liveVoiceWake";
import { BleClient } from "@capacitor-community/bluetooth-le";
import { NativeH10 } from "@/lib/nativeH10Collector";
import ObsRecordingSync from "@/components/live/ObsRecordingSync";
import { Activity, AlertTriangle, Brain, CheckCircle2, ChevronDown, CircleDot, ExternalLink, FileText, Flag, Footprints, GripVertical, HeartPulse, Maximize2, Mic, MicOff, MoveDown, MoveUp, Pause, Play, Radio, RefreshCw, SlidersHorizontal, Undo2, UploadCloud, Video, Volume2, X, Zap } from "lucide-react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import PageHeader from "@/components/PageHeader";
import LiveFootLandmarkTracker from "@/components/LiveFootLandmarkTracker";
import LiveCaptureLaunchpad from "@/components/LiveCaptureLaunchpad";
import LiveSessionMobileRecorder from "@/components/LiveSessionMobileRecorder";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
import { HR_SOURCE_OPTIONS, PULSOID_MODE_OPTIONS, computeHrvFromRr, maskPulsoidToken, readHrSourceSettings, writeHrSourceSettings } from "@/lib/hrSources";
import { apiUrl, isSarahNativeShell } from "@/lib/mobileApiBase";
import { setLiveCaptureKeepAwake } from "@/lib/liveCaptureKeepAwake";
import { readSttProviderPreference } from "@/lib/sttSettings";
import {
  buildLaunchProfileFromRuntime,
  readLiveCaptureLaunchProfile,
  saveLiveCaptureLaunchProfile,
  summarizeLaunchProfile,
} from "@/lib/liveCaptureLaunchProfile";
import { DEFAULT_LIVE_CUE_SETTINGS, LIVE_CUE_PRESETS, resolveLiveCuePhraseBank } from "@/lib/liveCuePhrases";
import { loadSyncedLiveCueCustomization, readLiveCueCustomization } from "@/lib/liveCueCustomization";
import { useLiveCueAudio } from "@/hooks/useLiveCueAudio";
import { useLiveCueEngine } from "@/hooks/useLiveCueEngine";
import { shouldKeepLiveSessionEvent } from "@/lib/liveSessionEventFilters";
import { toLiveTelemetryNotice } from "@/lib/liveCueDisplay";
import { enemaInstilledAmountFromEvent, formatMilliliters, parseEnemaVolumeEntry, sumEnemaInstilledVolume } from "@/lib/enemaVolume";
import { getTTSMime, getTTSRuntime, prepareTTSInput } from "@/components/TTSButton";
import { computeLiveClimaxPrediction } from "@/utils/liveClimaxPrediction";
import {
  computeHowlPhysiologyAction,
  createHowlPhysiologyControllerState,
  observeHowlIntensity,
} from "@/lib/howlPhysiologyController";
import {
  H10_ACCELEROMETER_STOP_COMMAND,
  H10_ACCELEROMETER_START_COMMAND,
  H10_ECG_STOP_COMMAND,
  H10_ECG_START_COMMAND,
  H10_PMD_CONTROL_UUID,
  H10_PMD_DATA_UUID,
  H10_PMD_SERVICE_UUID,
  appendBoundedSamples,
  commandDataView,
  createH10PmdParserState,
  describeH10PmdStatus,
  deriveH10MultimodalSnapshot,
  detectH10TapGesture,
  isH10PmdStreamActiveResponse,
  parseH10PmdControlResponse,
  parseH10PmdFrame,
} from "@/lib/h10Multimodal";
import {
  buildPerinealEmgCalibration,
  calibrationFromSession,
  createPerinealEmgDetector,
  perinealEventNote,
  processPerinealEmgSample,
  signalQualityFromCalibration,
} from "@/utils/perinealEmgDetector";
import {
  formatBloodPressure,
  formatBloodPressureTime,
  getBloodPressureStatus,
  ingestBloodPressureReadings,
  listRecentBloodPressure,
  openHealthConnectSettings,
  requestBloodPressurePermission,
  syncBloodPressureFromHealthConnect,
} from "@/lib/bloodPressure";
import {
  bloodPressureFallsInSession,
  bloodPressureKey,
  correctOmronFutureDstReading,
  resetBloodPressureCaptureForSession,
  selectTelemetryBloodPressure,
  selectLiveSessionBloodPressure,
} from "@/lib/liveSessionBloodPressure";
import {
  getOmronBloodPressureListenerState,
  getOmronConnectionDiagnostics,
  getRememberedOmronDevice,
  isOmronAutoListenEnabled,
  setOmronAutoListenEnabled,
  startOmronBloodPressureListener,
  stopOmronBloodPressureListener,
} from "@/lib/omronBloodPressureBle";

// One time-bucketed point per second preserves an hour of real detector context
// without feeding Recharts the raw multi-packet-per-second H10 stream.
const MAX_TELEMETRY_POINTS = 3600;
const TELEMETRY_DASHBOARD_STORAGE_KEY = "pulsepoint.telemetryDashboard.v6";
const TELEMETRY_DASHBOARD_PANELS = [
  { id: "notices", label: "Sarah live cue", helper: "Current physiological cue and confidence", cols: 12, rows: 2 },
  { id: "engine", label: "Acquisition health", helper: "Engine, sample rates, buffer, and storage", cols: 12, rows: 1, enabled: false },
  { id: "howl", label: "Howl control", helper: "Current intensity and direct controls", cols: 12, rows: 2 },
  { id: "vitals", label: "Vital cards", helper: "HR, BP, HRV, respiration, motion, and EMG", cols: 12, rows: 5 },
  { id: "phase", label: "Phase watch", helper: "Approach, plateau, recovery, and markers", cols: 4, rows: 6 },
  { id: "threshold", label: "Threshold Load Matrix", helper: "Approach, plateau, confidence, and Howl dose", cols: 6, rows: 3 },
  { id: "respiratory", enabled: false, label: "Respiratory & Somatic Response", helper: "Breathing and chest motion", cols: 6, rows: 3 },
  { id: "cardiac", label: "Cardiac timeline", helper: "HR, baseline, HRV, and approach", cols: 12, rows: 4 },
  { id: "civet", label: "CIVET pelvic response", helper: "Pressure and contraction evidence", cols: 6, rows: 4 },
  { id: "emg", label: "EMG timeline", helper: "Perineal or dual-channel muscle activity", cols: 12, rows: 4, enabled: false },
];

function defaultTelemetryDashboard() {
  return TELEMETRY_DASHBOARD_PANELS.map((panel) => ({
    id: panel.id,
    enabled: panel.enabled !== false,
    cols: panel.cols,
    rows: panel.rows,
  }));
}

function readTelemetryDashboard() {
  try {
    const stored = JSON.parse(localStorage.getItem(TELEMETRY_DASHBOARD_STORAGE_KEY) || "null");
    if (!Array.isArray(stored)) return defaultTelemetryDashboard();
    const known = new Map(stored.map((item) => [item?.id, item]));
    const ordered = stored
      .filter((item) => TELEMETRY_DASHBOARD_PANELS.some((panel) => panel.id === item?.id))
      .map((item) => {
        const definition = TELEMETRY_DASHBOARD_PANELS.find((panel) => panel.id === item.id);
        return {
          id: item.id,
          enabled: item.enabled !== false,
          cols: Math.max(3, Math.min(12, Number(item.cols) || definition.cols)),
          rows: Math.max(1, Math.min(8, Number(item.rows) || definition.rows)),
        };
      });
    TELEMETRY_DASHBOARD_PANELS.forEach((panel) => {
      if (!known.has(panel.id)) {
        ordered.push({ id: panel.id, enabled: panel.enabled !== false, cols: panel.cols, rows: panel.rows });
      }
    });
    return ordered;
  } catch {
    return defaultTelemetryDashboard();
  }
}
const MAX_VOICE_NOTE_MS = 12000;
const VOICE_NOTE_MIN_MS = 900;
const VOICE_NOTE_SILENCE_MS = 1300;
const VOICE_NOTE_SILENCE_RMS = 0.018;
const LIVE_HEALTH_HR_GRACE_MS = 6000;
const LIVE_HEALTH_RR_USABLE_GRACE_MS = 8000;
const LIVE_HEALTH_RR_SEEN_GRACE_MS = 10000;
const LIVE_HEALTH_EMG_GRACE_MS = 6000;
const WHISPER_PROMPT =
  "Sarah live session annotation. Timestamped observation during physiological recording. " +
  "Heart rate, arousal, stimulation, physical finding, penis, glans, meatus, foreskin, shaft, scrotum, testes, perineum, legs tense, feet planted, toe curl, tremor, breathing, " +
  "stroke speed, grip pressure, repositioning, comfort adjustment, nearing climax, ejaculation, climax, recovery. " +
  "Enema, rectal instillation, milliliters, mL, cc, fluid instilled, retained volume, leakage, cramping, contractions, expulsion.";

const HEART_RATE_SERVICE_UUID = "0000180d-0000-1000-8000-00805f9b34fb";
const HEART_RATE_MEASUREMENT_UUID = "00002a37-0000-1000-8000-00805f9b34fb";
const BATTERY_SERVICE_UUID = "0000180f-0000-1000-8000-00805f9b34fb";
const DEVICE_INFORMATION_SERVICE_UUID = "0000180a-0000-1000-8000-00805f9b34fb";
const DIRECT_H10_REMEMBERED_DEVICE_KEY = "pulsepoint.directH10.rememberedDevice";
const DIRECT_H10_RECONNECT_DELAYS_MS = [1000, 2500, 5000, 10000, 15000, 30000];
const SHARED_HR_PACKET_STALE_MS = 30000;

function emptyH10MultimodalSnapshot() {
  return {
    signalConfidence: { score: 0, level: "unavailable", ecg: "unavailable", accelerometer: "unavailable", respiration: "unavailable", motionGate: "closed" },
    motion: { available: false, class: "unavailable" },
    position: { state: "unavailable" },
    respiration: { available: false, reason: "sensor_unavailable" },
    recovery: { available: false },
    responseLatency: { available: false, sampleCount: 0 },
    state: { key: "waiting", label: "WAITING", tone: "neutral" },
    streams: { ecg: { sampleCount: 0 }, accelerometer: { sampleCount: 0 } },
  };
}

function createH10PmdStore() {
  return {
    parserStates: {
      ecg: createH10PmdParserState(130),
      accelerometer: createH10PmdParserState(25),
    },
    ecgSamples: [],
    accelerometerSamples: [],
    pendingEcgSamples: [],
    pendingAccelerometerSamples: [],
    tapState: {},
    baselineOrientation: null,
    lastDerivedAt: 0,
    diagnostics: {
      startedAt: null,
      controlResponses: [],
      frameErrors: [],
      ecgAttempts: 0,
      accelerometerAttempts: 0,
    },
  };
}

function readRememberedDirectH10Device() {
  try {
    const parsed = JSON.parse(localStorage.getItem(DIRECT_H10_REMEMBERED_DEVICE_KEY) || "null");
    const deviceId = String(parsed?.deviceId || "").trim();
    if (!deviceId) return null;
    return {
      deviceId,
      name: String(parsed?.name || "Polar H10").trim() || "Polar H10",
    };
  } catch {
    return null;
  }
}

function rememberDirectH10Device(device) {
  const deviceId = String(device?.deviceId || "").trim();
  if (!deviceId) return null;
  const remembered = {
    deviceId,
    name: String(device?.name || "Polar H10").trim() || "Polar H10",
  };
  try {
    localStorage.setItem(DIRECT_H10_REMEMBERED_DEVICE_KEY, JSON.stringify(remembered));
  } catch {
    // A storage failure should not prevent the current BLE connection.
  }
  return remembered;
}

function forgetRememberedDirectH10Device() {
  try {
    localStorage.removeItem(DIRECT_H10_REMEMBERED_DEVICE_KEY);
  } catch {
    // Nothing else is required when local storage is unavailable.
  }
}
const CAPTURE_MODES = [
  { value: "full", label: "Full telemetry", helper: "HR, EMG, OBS, and voice notes" },
  { value: "media", label: "Media", helper: "Video-first live review" },
  { value: "hr_emg", label: "HR + EMG", helper: "Telemetry-focused capture" },
  { value: "hr", label: "HR Only / Main Telemetry", helper: "Distance-readable HR and EMG dashboard" },
  { value: "video", label: "Video sync", helper: "OBS-first review workflow" },
];
const CAPTURE_KINDS = [
  { value: "session", label: "Session", helper: "Climax/build/recovery workflow with phase markers and Sarah session analysis." },
  { value: "body_exploration", label: "Body Exploration", helper: "Instrumentation/body observation workflow; suppresses climax and pre-climax prompts." },
];
const EMG_SENSOR_CONFIGS = [
  {
    value: "generic",
    label: "Generic EMG",
    helper: "Use the running single or dual EMG helper without placement-specific session defaults.",
    targetArea: "",
    sensorType: "MyoWare 2.0",
    channels: null,
    leftLabel: "Left EMG",
    rightLabel: "Right EMG",
    leftHelper: "normalized activation",
    rightHelper: "side-to-side comparison",
    trendTitle: "EMG Activation",
    trendSubtitle: "Left, right, and side-to-side differential",
    calibrationIntro: "These controls send calibration actions to the running local EMG helper and record each intentional maneuver for review and AI grounding. Confirm an applied acknowledgement below before relying on the new scale.",
    placementPatch: {},
  },
  {
    value: "perineal_body_small_electrodes",
    label: "Perineal Body EMG",
    helper: "Small surface electrodes over the perineal body; displays normalized contraction estimate from the local EMG feed.",
    targetArea: "Perineal body / pelvic floor",
    sensorType: "Small surface EMG electrodes (perineal body)",
    channels: "single",
    leftLabel: "Perineal EMG",
    rightLabel: "Aux EMG",
    leftHelper: "normalized contraction estimate",
    rightHelper: "optional second channel",
    trendTitle: "Perineal Body EMG",
    trendSubtitle: "Normalized contraction estimate from small-electrode perineal-body placement",
    calibrationIntro: "This preset treats the EMG feed as a best-effort perineal-body contraction estimate, not absolute force. Calibrate a quiet relaxed baseline first, then a brief comfortable contraction, and confirm the helper acknowledgement before relying on the scale.",
    placementPatch: {
      emg_enabled: true,
      emg_target_area: "Perineal body / pelvic floor",
      emg_sensor_type: "Small surface EMG electrodes (perineal body)",
      emg_channels: "single",
      emg_left_placement_notes: "Small surface electrode pair centered over the perineal body. Use normalized activation as a best-effort contraction estimate; expect movement/contact artifact and confirm with calibration.",
      emg_right_placement_notes: "Optional second channel only if using dual electrodes for lateral comparison or adjacent pelvic-floor reference.",
      emg_general_notes: "Live Capture preset: perineal-body small-electrode EMG. Interpret as normalized relative activation, not direct force. Best signal comes from a clean relaxed baseline, a brief comfortable contraction reference, stable electrode contact, and event notes for movement/contact changes.",
    },
  },
];
const MEDIA_VIDEO_EXTENSIONS = [".mp4", ".webm", ".mov", ".mkv", ".m4v", ".avi", ".wmv"];
const MEDIA_TRANSCODE_EXTENSIONS = [".wmv"];
const EMG_CALIBRATION_STEPS = [
  {
    key: "neutral",
    label: "Both neutral",
    instruction: "Relax both monitored sides and capture a quiet reference.",
  },
  {
    key: "both_max",
    label: "Both max tension",
    instruction: "Briefly contract both monitored sides as strongly as is comfortable.",
  },
  {
    key: "left_max",
    label: "Left max only",
    instruction: "Contract the left monitored side while keeping the right as relaxed as possible.",
  },
  {
    key: "right_max",
    label: "Right max only",
    instruction: "Contract the right monitored side while keeping the left as relaxed as possible.",
  },
];
const EMG_CALIBRATION_ACTIONS = {
  neutral: "set_both_rest",
  both_max: "set_both_max",
  left_max: "set_left_max",
  right_max: "set_right_max",
};
const PERINEAL_EMG_PROTOCOL_PHASES = [
  {
    key: "baseline_initial",
    label: "Relaxed baseline",
    instruction: "Relax pelvic floor/perineum, stay still, breathe normally.",
    durationS: 10,
    captureKey: "baseline",
  },
  {
    key: "light_kegels",
    label: "Light Kegels",
    instruction: "Perform 5 gentle Kegels, each about 1 second, separated by 2–3 seconds of relaxation.",
    durationS: 18,
    captureKey: "light",
  },
  {
    key: "strong_kegels",
    label: "Strong Kegels",
    instruction: "Perform 5 clear but comfortable strong Kegels, each about 1 second, separated by 2–3 seconds of relaxation.",
    durationS: 18,
    captureKey: "strong",
  },
  {
    key: "long_hold",
    label: "Long hold",
    instruction: "Perform one comfortable sustained Kegel hold for 5–10 seconds, then relax.",
    durationS: 12,
    captureKey: "hold",
  },
  {
    key: "cough_artifact",
    label: "Artifact check: cough",
    instruction: "Perform one cough, then relax.",
    durationS: 5,
    captureKey: "cough",
  },
  {
    key: "glute_artifact",
    label: "Artifact check: glute squeeze",
    instruction: "Perform one glute squeeze, then relax.",
    durationS: 5,
    captureKey: "glute",
  },
  {
    key: "adductor_artifact",
    label: "Artifact check: thigh/adductor squeeze",
    instruction: "Perform one thigh/adductor squeeze, then relax.",
    durationS: 5,
    captureKey: "adductor",
  },
  {
    key: "baseline_final",
    label: "Final relaxed baseline",
    instruction: "Relax pelvic floor/perineum again for a final quiet reference.",
    durationS: 10,
    captureKey: "baseline",
  },
];
const HOWL_TELEMETRY_POLL_MS = 1000;
const BLOOD_PRESSURE_SYNC_POLL_MS = 10000;
const ACTIVE_SESSION_REFRESH_MS = 5000;
const HEARTBEAT_PREDICTION_STALE_MS = 2600;
const HOWL_DEFAULT_CONTROL_FORM = {
  controlEnabled: false,
  sarahAutoEnabled: false,
  dispatchMode: "direct_http",
  controlUrl: "",
  remoteAccessKey: "",
  intensityFloor: 0,
  intensityCeiling: HOWL_MAX_INTENSITY,
  rampRateLimitPerSecond: 2,
  buildRampEnabled: true,
  nearClimaxReductionEnabled: true,
  recoveryReductionEnabled: true,
  finalApproachEnabled: true,
  buildStep: 1,
  finalApproachStep: 1,
  reduceStep: 2,
  maxRecoveryRetreat: 3,
  nearClimaxThreshold: 72,
  plateauThreshold: 60,
  buildThreshold: 32,
  recoveryThreshold: 55,
  autoCooldownSeconds: 8,
};
const HOWL_DEFAULT_COMMAND_FORM = {
  channel: "a",
  intensity: 0,
  frequency_hz: 20,
  mode: "",
  waveform: "",
  enabled: true,
};
const HOWL_ACTIVITY_MODES = [
  { name: "LICKS", displayName: "Infinite licks", aliases: ["licks", "infinite licks", "lick"], description: "Repeating tongue-like pulse patterns with bidirectional, unidirectional, consistent, dip, ramp, and flick variations." },
  { name: "PENETRATION", displayName: "Penetration", aliases: ["penetration", "penetrate"], description: "Rhythmic penetration-style in/out pulse movement." },
  { name: "VIBRATOR", displayName: "Sliding vibrator", aliases: ["vibrator", "sliding vibrator", "vibe", "vibes"], description: "Vibration-focused sliding stimulation with pulse/hold behavior." },
  { name: "MILKMASTER", displayName: "Milkmaster 3000", aliases: ["milkmaster", "milk master", "milkmaster 3000", "milk master 3000"], description: "Milking-style waves with womp and buzz components." },
  { name: "CHAOS", displayName: "Chaos", aliases: ["chaos", "random"], description: "Unpredictable changing stimulation driven by short random cycles." },
  { name: "HJ", displayName: "Luxury HJ", aliases: ["hj", "handjob", "hand job", "luxury hj", "luxury handjob", "luxury hand job"], description: "Hand-stimulation style pattern with jitter and optional bonus pulses." },
  { name: "OPPOSITES", displayName: "Opposites", aliases: ["opposites", "opposite"], description: "A/B channels move in contrasting or opposing patterns." },
  { name: "CALIBRATION1", displayName: "Calibration 1", aliases: ["calibration one", "calibration 1", "cal one"], description: "Calibration pattern for checking channel behavior and range." },
  { name: "CALIBRATION2", displayName: "Calibration 2", aliases: ["calibration two", "calibration 2", "cal two"], description: "Second calibration pattern for checking output response." },
  { name: "BJ", displayName: "BJ Megamix", aliases: ["bj", "bj megamix", "blowjob", "blow job"], description: "Mixed mouth-stimulation style patterns with position and direction components." },
  { name: "FASTSLOW", displayName: "Fast/slow", aliases: ["fast slow", "fastslow", "fast and slow"], description: "Alternates speed using sawtooth-style ramp patterns." },
  { name: "SIMPLEX", displayName: "Simplex", aliases: ["simplex"], description: "Preset-driven waveform mode for clean, regular stimulation shapes." },
  { name: "RELENTLESS", displayName: "Relentless", aliases: ["relentless"], description: "Persistent long/short wave pattern with random-wave options." },
  { name: "OVERFLOWING", displayName: "Overflowing", aliases: ["overflowing", "overflow"], description: "Layered long and short waves with swelling/overflowing motion." },
  { name: "SUCCUBUS", displayName: "Succubus", aliases: ["succubus"], description: "Patterned wave mode with randomized wave behavior." },
  { name: "SINETIME", displayName: "Sine time", aliases: ["sine time", "sinetime", "sine"], description: "Smooth sine-wave timing pattern." },
];

function playToneSequence(audioContext, frequencies) {
  if (!audioContext || audioContext.state === "closed") return;
  const startedAt = audioContext.currentTime + 0.02;
  frequencies.forEach((frequency, index) => {
    const osc = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const t = startedAt + index * 0.13;
    osc.type = "sine";
    osc.frequency.setValueAtTime(frequency, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.08, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    osc.connect(gain);
    gain.connect(audioContext.destination);
    osc.start(t);
    osc.stop(t + 0.12);
  });
}

function fmtTime(value) {
  if (!value) return "—";
  try {
    return new Date(value).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" });
  } catch {
    return "—";
  }
}

function fmtMmSs(value) {
  const total = Math.max(0, Math.round(Number(value) || 0));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function fmtNumber(value, digits = 1) {
  if(value==null||value==='')return '—';
  const n = Number(value);
  return Number.isFinite(n) ? n.toFixed(digits) : "—";
}

function fmtAgeMs(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  if (n < 1000) return `${Math.round(n)} ms`;
  return `${(n / 1000).toFixed(n < 10000 ? 1 : 0)} s`;
}

function timestampMs(value) {
  if (!value) return NaN;
  if (typeof value === "number") return value;
  const direct = Number(value);
  if (Number.isFinite(direct) && direct > 100000000000) return direct;
  return new Date(value).getTime();
}

function isRecent(value, maxAgeMs = 5000) {
  if (!value) return false;
  const t = timestampMs(value);
  return Number.isFinite(t) && Date.now() - t <= maxAgeMs;
}

function readNumber(...values) {
  for (const value of values) {
    if(value==null||value==='')continue;
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function readHowlChannelIntensity(telemetry, channel) {
  const normalized = String(channel || "").toLowerCase();
  const channelState = telemetry?.channel_state || telemetry?.channelState || telemetry?.channels || null;
  if (channelState && typeof channelState === "object") {
    const direct = channelState[normalized] || channelState[normalized.toUpperCase()];
    const value = [direct?.intensity, direct?.level, direct?.power].map(finiteTelemetryNumber).find((candidate) => candidate != null);
    if (value != null) return value;
  }
  if (normalized === "b" || normalized === "1") {
    const value = [telemetry?.power_b, telemetry?.raw?.options?.power_b].map(finiteTelemetryNumber).find((candidate) => candidate != null);
    if (value != null) return value;
  }
  const channelAValue = [telemetry?.power_a, telemetry?.raw?.options?.power_a].map(finiteTelemetryNumber).find((candidate) => candidate != null);
  if (channelAValue != null) return channelAValue;
  return [telemetry?.intensity, telemetry?.power_level].map(finiteTelemetryNumber).find((candidate) => candidate != null) ?? null;
}

function readHowlChannelText(telemetry, channel, field) {
  const normalized = String(channel || "").toLowerCase();
  const channelState = telemetry?.channel_state || telemetry?.channelState || telemetry?.channels || null;
  if (channelState && typeof channelState === "object") {
    const direct = channelState[normalized] || channelState[normalized.toUpperCase()];
    const text = direct?.[field] == null ? "" : String(direct[field]).trim();
    if (text) return text;
  }
  const directText = telemetry?.[field] == null ? "" : String(telemetry[field]).trim();
  return directText || "";
}

function latestHowlCommandState(commands = []) {
  return (Array.isArray(commands) ? commands : []).find((command) => command?.dispatch?.howl) || null;
}

function readHowlActivityDisplayName(activityName) {
  const normalized = String(activityName || "").trim().toUpperCase();
  if (!normalized) return "";
  const match = HOWL_ACTIVITY_MODES.find((mode) => mode.name === normalized);
  return match?.displayName || normalized;
}

function buildHowlSessionEvent({
  action = "",
  timeS = 0,
  channel = "a",
  intensity = null,
  requestedIntensity = null,
  intensityA = null,
  intensityB = null,
  activityName = "",
  activityDisplayName = "",
  waveform = "",
  frequencyHz = null,
  source = "howl_manual_control",
  reason = "",
  controller = null,
} = {}) {
  const normalizedAction = String(action || "").trim().toLowerCase();
  const normalizedChannel = String(channel || "a").trim().toLowerCase() || "a";
  const modeLabel = String(activityDisplayName || readHowlActivityDisplayName(activityName) || activityName || waveform || "").trim();
  const intensityValue = finiteTelemetryNumber(intensity);
  const requestedValue = finiteTelemetryNumber(requestedIntensity);
  const intensityAValue = finiteTelemetryNumber(intensityA);
  const intensityBValue = finiteTelemetryNumber(intensityB);
  const frequencyValue = finiteTelemetryNumber(frequencyHz);
  const roundedIntensity = intensityValue == null ? null : Math.round(intensityValue);
  const roundedRequested = requestedValue == null ? null : Math.round(requestedValue);
  const roundedIntensityA = intensityAValue == null ? null : Math.round(intensityAValue);
  const roundedIntensityB = intensityBValue == null ? null : Math.round(intensityBValue);
  const roundedFrequency = frequencyValue == null ? null : Number(frequencyValue.toFixed(2));

  let note = "";
  let label = "Howl command";
  let tags = ["howl", "device_control"];
  if (["load_activity", "set_mode"].includes(normalizedAction)) {
    note = `Howl mode changed to ${modeLabel || "new activity"}${roundedFrequency != null ? ` at ${roundedFrequency} Hz` : ""}.`;
    label = "Howl mode changed";
    tags = [...tags, "mode_change"];
  } else if (normalizedAction === "set_frequency") {
    note = `Howl frequency changed${roundedFrequency != null ? ` to ${roundedFrequency} Hz` : ""} on ${normalizedChannel === "all" ? "all channels" : `channel ${normalizedChannel.toUpperCase()}`}.`;
    label = "Howl frequency changed";
    tags = [...tags, "frequency_change"];
  } else if (["set_power", "set_intensity", "increment_power", "decrement_power"].includes(normalizedAction)) {
    const channelLabel = normalizedChannel === "all" ? "all channels" : `channel ${normalizedChannel.toUpperCase()}`;
    if (roundedIntensity != null && roundedRequested != null && roundedRequested !== roundedIntensity) {
      note = `Howl intensity set to ${roundedIntensity} on ${channelLabel} (requested ${roundedRequested}).`;
    } else if (roundedIntensity != null) {
      note = `Howl intensity set to ${roundedIntensity} on ${channelLabel}.`;
    } else {
      note = `Howl intensity adjusted on ${channelLabel}.`;
    }
    if (modeLabel) note = `${note.slice(0, -1)} while ${modeLabel} was loaded.`;
    label = "Howl intensity adjusted";
    tags = [...tags, "intensity_change"];
  } else if (["emergency_stop", "stop", "mute"].includes(normalizedAction)) {
    note = "Howl output stopped and intensity set to 0 on all channels.";
    label = "Howl stopped";
    tags = [...tags, "intensity_change", "emergency_stop"];
  } else {
    return null;
  }

  return {
    id: `howl_${normalizedAction}_${Math.round(Number(timeS || 0) * 10)}_${Math.random().toString(36).slice(2, 7)}`,
    time_s: Math.max(0, Math.round(Number(timeS) || 0)),
    note,
    label,
    category: ["stimulation", "device_control"],
    annotation_tags: tags,
    source,
    created_at: new Date().toISOString(),
    howl_control: {
      action: normalizedAction,
      channel: normalizedChannel,
      intensity: roundedIntensity,
      intensity_a: roundedIntensityA,
      intensity_b: roundedIntensityB,
      requested_intensity: roundedRequested,
      activity_name: activityName || null,
      activity_display_name: modeLabel || null,
      waveform: waveform || null,
      frequency_hz: roundedFrequency,
      reason: reason || null,
      controller: controller || null,
    },
  };
}

function readHowlChannelNumber(telemetry, channel, field) {
  const normalized = String(channel || "a").toLowerCase();
  const channelState = telemetry?.channel_state || telemetry?.channelState || telemetry?.channels || null;
  if (channelState && typeof channelState === "object") {
    const direct = channelState[normalized] || channelState[normalized.toUpperCase()];
    const value = finiteTelemetryNumber(direct?.[field]);
    if (value != null) return value;
  }
  return finiteTelemetryNumber(telemetry?.[field]);
}

function finiteTelemetryNumber(value) {
  if (value == null || value === "") return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function heldTelemetryValue(history = [], key, current = null) {
  const currentValue = finiteTelemetryNumber(current);
  if (currentValue != null) return currentValue;
  for (let index = history.length - 1; index >= 0; index -= 1) {
    const value = finiteTelemetryNumber(history[index]?.[key]);
    if (value != null) return value;
  }
  return null;
}

function telemetryTrendValues(history = [], key, current = null, limit = 42) {
  const values = history.slice(-limit).map((point) => finiteTelemetryNumber(point?.[key])).filter((value) => value != null);
  const currentValue = finiteTelemetryNumber(current);
  if (currentValue != null && values[values.length - 1] !== currentValue) values.push(currentValue);
  return values.slice(-limit);
}

function appliedHowlIntensity(data, channel, fallback = null) {
  const normalizedChannel = String(channel || "a").toLowerCase();
  const commandChannel = String(data?.command?.channel || "a").toLowerCase();
  const target = data?.dispatch?.targetPower;
  if (target && typeof target === "object") {
    if (normalizedChannel === "all") {
      const levels = [finiteTelemetryNumber(target.a), finiteTelemetryNumber(target.b)].filter((value) => value != null);
      return levels.length ? Math.max(...levels) : finiteTelemetryNumber(fallback);
    }
    return [target[normalizedChannel], target[normalizedChannel.toUpperCase()], fallback]
      .map(finiteTelemetryNumber)
      .find((value) => value != null) ?? null;
  }
  const channelTarget = commandChannel === "all" || commandChannel === normalizedChannel ? target : null;
  return [
    channelTarget,
    normalizedChannel === "b" ? data?.dispatch?.howl?.power_b : data?.dispatch?.howl?.power_a,
    data?.command?.intensity,
    fallback,
  ].map(finiteTelemetryNumber).find((value) => value != null) ?? null;
}

function buildHowlWavePoints(type = "", amplitude = 50) {
  const normalized = String(type || "").toLowerCase();
  const amp = Math.max(8, Math.min(44, Number(amplitude) || 20));
  const mid = 50;
  const points = [];
  for (let i = 0; i <= 48; i += 1) {
    const x = (i / 48) * 100;
    let y;
    if (/square|pulse|step/.test(normalized)) {
      y = i % 8 < 4 ? mid - amp : mid + amp;
    } else if (/triangle|saw|ramp/.test(normalized)) {
      const phase = (i % 12) / 12;
      y = mid + (phase < 0.5 ? (phase * 4 - 1) : (3 - phase * 4)) * amp;
    } else {
      y = mid + Math.sin((i / 48) * Math.PI * 6) * amp;
    }
    points.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return points.join(" ");
}

function HowlWaveformPreview({ label = "", intensity = 0, live = false }) {
  const amplitude = Math.max(0, Math.min(100, Number(intensity) || 0)) / 100 * 44;
  const points = buildHowlWavePoints(label, amplitude);

  return (
    <div className="rounded-lg border border-border bg-background/70 p-2">
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="truncate text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          {label || "Waveform preview"}
        </span>
        <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider ${live ? "bg-emerald-500/10 text-emerald-400" : "bg-muted text-muted-foreground"}`}>
          {live ? "live" : "preview"}
        </span>
      </div>
      <svg viewBox="0 0 100 100" className="h-16 w-full overflow-visible" role="img" aria-label="Howl waveform preview">
        <line x1="0" y1="50" x2="100" y2="50" stroke="hsl(var(--border))" strokeWidth="1" strokeDasharray="4 4" />
        <polyline points={points} fill="none" stroke="hsl(var(--primary))" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

function previewHowlControlUrl(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  const withProtocol = /^https?:\/\//i.test(text) ? text : `http://${text}`;
  try {
    const parsed = new URL(withProtocol);
    const port = parsed.port || "4695";
    return `${parsed.protocol}//${parsed.hostname}${port ? `:${port}` : ""}`;
  } catch {
    return withProtocol;
  }
}

function maskHowlKey(value) {
  const text = String(value || "").trim();
  if (!text) return "not saved";
  if (text.length <= 4) return "saved";
  return `saved (${text.slice(0, 2)}...${text.slice(-2)})`;
}

function summarizeEmgCalibrationReading(history, telemetry) {
  const recent = history
    .slice(-12)
    .map((point) => ({ left: readNumber(point.left), right: readNumber(point.right) }))
    .filter((point) => point.left != null || point.right != null);
  const fallback = {
    left: readNumber(telemetry?.left_pct, telemetry?.level_pct),
    right: readNumber(telemetry?.right_pct),
  };
  const readings = recent.length ? recent : [fallback].filter((point) => point.left != null || point.right != null);
  const summary = (side) => {
    const values = readings.map((point) => point[side]).filter((value) => value != null);
    if (!values.length) return null;
    const average = values.reduce((total, value) => total + value, 0) / values.length;
    return {
      value: Math.round(average * 10) / 10,
      spread: Math.round((Math.max(...values) - Math.min(...values)) * 10) / 10,
    };
  };
  const left = summary("left");
  const right = summary("right");
  return {
    left,
    right,
    sampleCount: readings.length,
    diff: left && right ? Math.round((left.value - right.value) * 10) / 10 : null,
  };
}

function asArray(value) {
  if (Array.isArray(value)) return value;
  if (value == null || value === "") return [];
  return [value];
}

function getFileExtension(file) {
  const name = String(file?.name || "").toLowerCase();
  const dotIndex = name.lastIndexOf(".");
  return dotIndex >= 0 ? name.slice(dotIndex) : "";
}

function isMediaVideoFile(file) {
  if (!file) return false;
  if (file.type?.startsWith("video/")) return true;
  return MEDIA_VIDEO_EXTENSIONS.includes(getFileExtension(file));
}

function needsMediaTranscode(file) {
  return MEDIA_TRANSCODE_EXTENSIONS.includes(getFileExtension(file));
}

function parseHeartRateMeasurement(value) {
  if (!value || value.byteLength < 2) return { heartRate: null, rrIntervalsMs: [] };
  const flags = value.getUint8(0);
  let offset = 1;
  const heartRate = (flags & 0x01)
    ? value.getUint16(offset, true)
    : value.getUint8(offset);
  offset += (flags & 0x01) ? 2 : 1;

  if (flags & 0x08) offset += 2; // Energy Expended field.

  const rrIntervalsMs = [];
  if (flags & 0x10) {
    while (offset + 1 < value.byteLength) {
      const raw = value.getUint16(offset, true);
      const ms = (raw / 1024) * 1000;
      if (Number.isFinite(ms)) rrIntervalsMs.push(Math.round(ms * 10) / 10);
      offset += 2;
    }
  }

  return { heartRate, rrIntervalsMs };
}

function appendRollingRrIntervals(current, next, maxSamples = 180) {
  const combined = [...(Array.isArray(current) ? current : []), ...(Array.isArray(next) ? next : [])]
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value) && value >= 300 && value <= 2000);
  return combined.slice(-maxSamples);
}

function readHeartbeatIntervalMs(telemetry) {
  const rr = [
    ...(Array.isArray(telemetry?.rrIntervalsMs) ? telemetry.rrIntervalsMs : []),
    ...(Array.isArray(telemetry?.rr_intervals_ms) ? telemetry.rr_intervals_ms : []),
  ]
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value) && value >= 300 && value <= 2000);
  if (rr.length) {
    const recent = rr.slice(-3);
    const average = recent.reduce((total, value) => total + value, 0) / recent.length;
    return Math.max(280, Math.min(1500, average));
  }
  const hr = readNumber(telemetry?.currentHr, telemetry?.hr, telemetry?.heartRate);
  if (!Number.isFinite(hr) || hr <= 0) return null;
  return Math.max(280, Math.min(1500, 60000 / Math.max(35, hr)));
}

function wait(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function withTimeout(promise, ms, message) {
  let timer = null;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = window.setTimeout(() => reject(new Error(message)), ms);
    }),
  ]).finally(() => {
    if (timer) window.clearTimeout(timer);
  });
}

function isCapacitorAndroidShell() {
  return Boolean(
    window.Capacitor?.isNativePlatform?.()
    && /android/i.test(window.Capacitor?.getPlatform?.() || "")
  );
}

function canUseNativeAndroidBle() {
  return isCapacitorAndroidShell();
}

function isAndroidRuntime() {
  return isCapacitorAndroidShell() || /android/i.test(window.navigator?.userAgent || "");
}

function isSarahDesktopRuntime() {
  return typeof window !== "undefined" && Boolean(window.sarahDesktop?.isDesktop);
}

const H10_COLLECTOR_ID_KEY = "pulsepoint.directH10.collectorId";

function getH10CollectorIdentity() {
  let id = "";
  try {
    id = String(window.localStorage.getItem(H10_COLLECTOR_ID_KEY) || "");
    if (!id) {
      id = globalThis.crypto?.randomUUID?.() || `sarah-${Date.now()}-${Math.random().toString(16).slice(2)}`;
      window.localStorage.setItem(H10_COLLECTOR_ID_KEY, id);
    }
  } catch {
    id = `sarah-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }
  return {
    id,
    kind: isCapacitorAndroidShell()
      ? "Sarah Android APK"
      : isSarahDesktopRuntime()
        ? "Sarah Windows EXE"
        : "Sarah browser",
  };
}

async function claimH10Collector() {
  const collector = getH10CollectorIdentity();
  if (isPhoneAcquisition()) return collector;
  const response = await fetch(apiUrl("/live-capture/hr-direct-h10/claim"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ collectorId: collector.id, collectorKind: collector.kind }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload?.error || "Another Sarah client owns the Polar H10.");
  return collector;
}

function releaseH10Collector() {
  const collector = getH10CollectorIdentity();
  fetch(apiUrl("/live-capture/hr-direct-h10/release"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ collectorId: collector.id }),
    keepalive: true,
  }).catch(() => {});
}

function getLiveCaptureRelayUrl() {
  const base = new URL(apiUrl("/live-capture/status"), window.location.href);
  const apiUsesTls = base.protocol === "https:";
  base.protocol = apiUsesTls ? "wss:" : "ws:";
  if (apiUsesTls) {
    // Tailscale Serve exposes the local 8765 relay at this path on the same
    // trusted HTTPS origin. Port 8765 itself is intentionally not public.
    base.pathname = "/hr-relay";
  } else {
    base.port = "8765";
    base.pathname = "/";
  }
  base.search = "";
  base.hash = "";
  return base.toString();
}

async function getDirectH10Device({ preferSaved = false, silent = false } = {}) {
  const bluetooth = typeof navigator !== "undefined" ? navigator.bluetooth : undefined;
  if (!bluetooth) {
    throw new Error("This browser does not expose Web Bluetooth.");
  }
  const grantedDevices = typeof bluetooth.getDevices === "function"
    ? await bluetooth.getDevices().catch(() => [])
    : [];
  const pairedH10 = grantedDevices.find((device) => /polar\s+h10/i.test(device?.name || ""));
  if (preferSaved && pairedH10) return pairedH10;
  if (silent) {
    throw new Error("No saved H10 Bluetooth permission is available for automatic reconnect.");
  }

  try {
    return await bluetooth.requestDevice({
      filters: [{ namePrefix: "Polar H10" }],
      optionalServices: ["heart_rate", "battery_service", "device_information", H10_PMD_SERVICE_UUID],
    });
  } catch (error) {
    if (/user cancelled|user canceled|cancelled|canceled/i.test(error?.message || "")) throw error;
  }

  if (pairedH10) return pairedH10;
  return bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: ["heart_rate", "battery_service", "device_information", H10_PMD_SERVICE_UUID],
  });
}

async function getNativeDirectH10Device({ preferSaved = true, forcePicker = false, silent = false } = {}) {
  await BleClient.initialize({ androidNeverForLocation: true });
  if (typeof BleClient.isLocationEnabled === "function") {
    const enabled = await BleClient.isLocationEnabled().catch(() => true);
    if (!enabled) {
      throw new Error("Android Location services are off. Turn Location on, then try Connect H10 again so Android can scan for BLE devices.");
    }
  }
  const remembered = readRememberedDirectH10Device();
  if (preferSaved && !forcePicker && remembered) return remembered;
  if (silent) throw new Error("No remembered Polar H10 is available for automatic reconnect.");
  const selected = await BleClient.requestDevice({
    services: [HEART_RATE_SERVICE_UUID],
    optionalServices: [
      HEART_RATE_SERVICE_UUID,
      BATTERY_SERVICE_UUID,
      DEVICE_INFORMATION_SERVICE_UUID,
      H10_PMD_SERVICE_UUID,
    ],
    namePrefix: "Polar H10",
  });
  rememberDirectH10Device(selected);
  return selected;
}

async function getHeartRateMeasurementCharacteristic(device) {
  let lastError = null;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      await wait(attempt === 0 ? 400 : 900);
      const server = device.gatt.connected
        ? device.gatt
        : await withTimeout(
          device.gatt.connect(),
          12000,
          "Timed out connecting to the H10 GATT server.",
        );
      if (!server.connected) throw new Error("H10 GATT connection did not stay open.");
      const service = await withTimeout(
        server.getPrimaryService("heart_rate"),
        12000,
        "Timed out opening the H10 heart-rate service.",
      );
      return withTimeout(
        service.getCharacteristic("heart_rate_measurement"),
        12000,
        "Timed out opening the H10 heart-rate measurement stream.",
      );
    } catch (error) {
      lastError = error;
      try {
        if (device.gatt?.connected) device.gatt.disconnect();
      } catch {
        // Best-effort cleanup before retrying the H10 GATT session.
      }
      await wait(900 + attempt * 500);
    }
  }
  throw lastError || new Error("Could not open the H10 heart-rate service.");
}

function friendlyDirectH10Error(error) {
  const message = error?.message || String(error || "");
  if (/timed out/i.test(message)) {
    return isAndroidRuntime()
      ? `${message} Android browser Bluetooth is unstable with this H10 path on this device. Use Pulsoid for phone capture until native BLE support is added.`
      : `${message} Wake the strap, make sure no other app is holding the H10, then tap Connect H10 again.`;
  }
  if (/gatt server is disconnected|cannot retrieve services|networkerror/i.test(message)) {
    return isAndroidRuntime()
      ? "The phone paired with the H10 but the live BLE session dropped before services opened. Use Pulsoid for phone capture until native Direct H10 support is added."
      : "The browser paired with the H10 but the live BLE session dropped before services opened. Wake the strap, make sure Pulsoid/phone apps are not holding it, then tap Connect H10 again.";
  }
  if (/user cancelled|user canceled|cancelled|canceled/i.test(message)) {
    if (isSarahDesktopRuntime()) {
      return "Sarah desktop did not find a Polar H10 during the Bluetooth scan. Wet/wear the strap, make sure another app is not holding it, then tap Connect H10 again.";
    }
    return "H10 pairing was cancelled.";
  }
  if (/no device selected|no device found|notfounderror/i.test(message)) {
    return isSarahDesktopRuntime()
      ? "Sarah desktop could not find the Polar H10. Wake the strap, keep it close to the PC, and make sure Windows Bluetooth is on."
      : "No Polar H10 was selected.";
  }
  return message || "Could not connect to the Direct H10 source.";
}

function ReadinessItem({ label, value, helper, ready, optional = false }) {
  return (
    <div className={`rounded-lg border px-3 py-2.5 ${
      ready
        ? "border-primary/35 bg-primary/10"
        : optional
          ? "border-border bg-muted/20"
          : "border-border bg-card"
    }`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
          <p className="mt-1 text-sm font-semibold text-foreground">{value}</p>
          <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{helper}</p>
        </div>
        <CheckCircle2 className={`mt-0.5 h-4 w-4 shrink-0 ${ready ? "text-primary" : "text-muted-foreground/45"}`} />
      </div>
    </div>
  );
}

function CollapsibleControlSection({
  icon: Icon,
  title,
  helper,
  status,
  defaultOpen = false,
  children,
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <details
      className="group rounded-xl border border-border bg-card"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="grid cursor-pointer list-none grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 p-4 [&::-webkit-details-marker]:hidden">
        {Icon && <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />}
        <div className="min-w-0 flex-1">
          <p className="break-normal text-xs font-semibold uppercase tracking-wider text-primary">{title}</p>
          {helper && <p className="mt-1 text-sm text-muted-foreground">{helper}</p>}
        </div>
        <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
        {status && (
          <span className="col-start-2 max-w-full justify-self-start truncate rounded-full border border-border bg-muted/30 px-2.5 py-1 text-[10px] font-semibold text-muted-foreground">
            {status}
          </span>
        )}
      </summary>
      <div className="border-t border-border p-4">{children}</div>
    </details>
  );
}

function HrSourceSelector({
  settings,
  status,
  recordingActive,
  saving,
  error,
  directStatus,
  onChange,
  onApply,
  onConnectDirectH10,
  onDisconnectDirectH10,
  onForgetDirectH10,
}) {
  const source = HR_SOURCE_OPTIONS.find((option) => option.value === settings.source) || HR_SOURCE_OPTIONS[0];
  const selectedSource = status?.hr?.selectedSource || settings.source;
  const sourceStatus = status?.hr?.sourceStatus || {};
  const pulsoidStatus = status?.hr?.pulsoid || {};
  const directH10Status = status?.hr?.directH10 || {};
  const isPulsoid = settings.source === "pulsoid";
  const isDirectH10 = settings.source === "direct_h10";
  const nativeAndroidBleAvailable = canUseNativeAndroidBle();
  const directH10BlockedOnAndroid = isDirectH10 && isAndroidRuntime() && !nativeAndroidBleAvailable;
  const connected = Boolean(sourceStatus.connected);
  let tokenSummary = "Token stays local to this browser and server session.";
  if (isPulsoid && settings.pulsoidToken) {
    tokenSummary = `Token ${maskPulsoidToken(settings.pulsoidToken)}`;
  } else if (isDirectH10 && directH10BlockedOnAndroid) {
    tokenSummary = "Direct H10 browser Bluetooth is blocked on Android because it can crash during H10 BLE connect.";
  } else if (isDirectH10 && nativeAndroidBleAvailable) {
    tokenSummary = "Uses native Android BLE for Polar H10 HR + RR intervals.";
  } else if (isDirectH10) {
    tokenSummary = "Pairs locally through this browser. RR intervals feed HRV when available.";
  }

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">Heart-rate source</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Select one live HR source for capture. OBS recording sync still comes from the local relay.
          </p>
        </div>
        <div className={`rounded-full border px-3 py-1 text-xs font-semibold ${
          connected ? "border-primary/40 bg-primary/10 text-primary" : "border-border bg-muted/30 text-muted-foreground"
        }`}>
          {sourceStatus.label || source.label}: {connected ? "Live" : sourceStatus.message || "Waiting"}
        </div>
      </div>

      <div className="mt-3 grid gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
        <label className="space-y-1">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Provider</span>
          <select
            className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
            value={settings.source}
            disabled={recordingActive}
            onChange={(event) => onChange({ source: event.target.value })}
          >
            {HR_SOURCE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
        {isDirectH10 ? (
          <div className="space-y-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Direct H10</span>
            <div className="flex h-10 items-center rounded-lg border border-border bg-background px-3 text-sm">
              {directStatus?.connected || directH10Status.connected
                ? directStatus?.deviceName || directH10Status.deviceName || "Polar H10 connected"
                : directStatus?.message || "Use Connect H10 after applying this source."}
            </div>
          </div>
        ) : (
          <label className="space-y-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Pulsoid token</span>
            <input
              className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
              value={settings.pulsoidToken}
              disabled={recordingActive || !isPulsoid}
              type="password"
              placeholder="Pulsoid access token"
              onChange={(event) => onChange({ pulsoidToken: event.target.value })}
            />
          </label>
        )}
        <div className="flex items-end gap-2">
          {isDirectH10 ? (
            <>
              <button
                type="button"
                className="h-10 rounded-lg border border-border bg-background px-4 text-sm font-semibold text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                disabled={selectedSource !== "direct_h10" || directStatus?.connecting || directH10BlockedOnAndroid}
                onClick={directStatus?.connected ? onDisconnectDirectH10 : onConnectDirectH10}
              >
                {directStatus?.connecting ? "Connecting" : directStatus?.connected ? "Disconnect" : directH10BlockedOnAndroid ? "Native BLE needed" : "Connect H10"}
              </button>
              <button
                type="button"
                className="h-10 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-muted-foreground hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                disabled={directStatus?.connecting}
                onClick={onForgetDirectH10}
              >
                Forget
              </button>
            </>
          ) : (
            <label className="min-w-32 flex-1 space-y-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Mode</span>
              <select
                className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
                value={settings.pulsoidMode}
                disabled={recordingActive || !isPulsoid}
                onChange={(event) => onChange({ pulsoidMode: event.target.value })}
              >
                {PULSOID_MODE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
          )}
          <button
            type="button"
            className="h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"
            disabled={recordingActive || saving || (isPulsoid && !settings.pulsoidToken.trim())}
            onClick={onApply}
          >
            {saving ? "Applying" : selectedSource === settings.source ? "Apply" : "Switch"}
          </button>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span>{source.helper}</span>
        <span>{tokenSummary}</span>
        {isPulsoid && pulsoidStatus.lastMessageAt && <span>Last Pulsoid HR {fmtTime(pulsoidStatus.lastMessageAt)}</span>}
        {isPulsoid && pulsoidStatus.error && <span className="text-destructive">{pulsoidStatus.error}</span>}
        {(directStatus?.lastMessageAt || directH10Status.lastMessageAt) && <span>Last H10 HR {fmtTime(directStatus?.lastMessageAt || directH10Status.lastMessageAt)}</span>}
        {isDirectH10 && <span>{directStatus?.pmdMessage || "Raw ECG and chest motion start after HR/RR connects; failures fall back to HR/RR without stopping capture."}</span>}
        {isDirectH10 && directStatus?.pmdActive && <span className="text-primary">Triple-tap the H10 for a hands-free timeline/sync marker.</span>}
        {nativeAndroidBleAvailable && isDirectH10 && <span className="text-primary">Android native BLE bridge enabled for Direct H10.</span>}
        {directH10BlockedOnAndroid && <span className="text-amber-300">Use Pulsoid on Android browser for now. Install/open Sarah for native Direct H10; browser Bluetooth stays disabled on phones to avoid crashes.</span>}
        {(directStatus?.error || directH10Status.error) && <span className="text-destructive">{directStatus?.error || directH10Status.error}</span>}
        {error && <span className="text-destructive">{error}</span>}
        {recordingActive && <span>Stop recording before switching HR sources.</span>}
      </div>
    </div>
  );
}

function levelColor(percent) {
  const p = Math.max(0, Math.min(100, Number(percent) || 0));
  const hue = Math.round(142 - (142 * p) / 100);
  return `hsl(${hue} 74% 45%)`;
}

function phaseMarkerColor(label = "") {
  const normalized = String(label).toLowerCase();
  if (normalized.includes("recovery")) return "hsl(var(--chart-2))";
  if (normalized.includes("climax")) return "hsl(var(--destructive))";
  if (normalized.includes("build")) return "hsl(var(--primary))";
  return "hsl(var(--chart-4))";
}

function hrLevelPercent(value, baseline) {
  const hr = Number(value);
  if (!Number.isFinite(hr)) return null;
  const base = Number(baseline);
  if (Number.isFinite(base)) return Math.max(0, Math.min(100, ((hr - base) / 45) * 100));
  return Math.max(0, Math.min(100, ((hr - 70) / 70) * 100));
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || "").split(",")[1] || "");
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function normalizeVoiceAnnotationText(value) {
  let text = String(value || "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();
  text = text.replace(/^(sarah|pulse\s*point|pulsepoint)[,:\-\s]+/i, "").trim();
  text = text.replace(/\b(?:stop|end|done|save|stop recording|end recording)\b[\s.!?]*$/i, "").trim();
  text = text.replace(/\s+([,.!?;:])/g, "$1").trim();
  return text;
}

function categorizeVoiceNote(note) {
  const text = String(note || "").toLowerCase();
  const categories = new Set();
  if (/\b(stroke|stroking|grip|squeeze|speed|pressure|manual|sleeve|vibrat|estim|e-stim|foley|catheter|perine|glans|shaft|stimulation)\b/.test(text)) {
    categories.add("stimulation");
  }
  if (/\b(start|started|begin|began|first contact)\b/.test(text)) categories.add("stimulation_started");
  if (/\b(pause|paused|break|stop touching|stopped touching)\b/.test(text)) categories.add("stimulation_paused");
  if (/\b(resume|resumed|restart|restarted)\b/.test(text)) categories.add("stimulation_resumed");
  if (/\b(stopped|stop stimulation|ended stimulation|stimulation stopped)\b/.test(text)) categories.add("stimulation_stopped");
  if (/\b(leg|legs|feet|foot|toe|curl|plant|planted|tense|tensing|relax|shudder|tremor|spasm|pelvic|breath|erection|foreskin|scrot|body)\b/.test(text)) {
    categories.add("physical");
  }
  if (/\b(feel|felt|sensation|pleasure|pressure|tingle|urge|near|climax|release|recovery|sensitive|discomfort|pain)\b/.test(text)) {
    categories.add("sensation");
  }
  if (/\b(enema|rectal|anal|anus|nozzle|tube|instill|infus|millilit|\bml\b|\bcc\b|leak|cramp|contract|expel|expulsion|retention)\b/.test(text)) {
    categories.add("instrumentation");
  }
  return categories.size ? [...categories] : ["other"];
}

function tagVoiceNote(note) {
  const text = String(note || "").toLowerCase();
  const tags = new Set();
  if (/\b(leg|legs|feet|foot|toe|curl|plant|planted|tense|tensing|shudder|tremor|spasm|breath|erection|foreskin|scrot|body)\b/.test(text)) tags.add("physical_finding");
  if (/\b(hr|heart rate|bpm|sympathetic|parasympathetic|arousal|climax|ejaculat|release|recovery|autonomic)\b/.test(text)) tags.add("physiological_observation");
  if (/\b(stroke|stroking|grip|squeeze|speed|pressure|manual|sleeve|vibrat|estim|e-stim|foley|catheter|perine|glans|shaft|stimulation)\b/.test(text)) tags.add("stimulation_action");
  if (/\b(increase|increasing|decrease|decreasing|faster|slower|firmer|lighter|pause|resume|stop|start|switch|adjust)\b/.test(text)) tags.add("stimulation_change");
  if (/\b(feel|felt|sensation|pleasure|pressure|tingle|urge|near|sensitive|discomfort|pain)\b/.test(text)) tags.add("sensation_report");
  if (/\b(position|reposition|moved|shifted|table|comfort|pillow|supine|lithotomy)\b/.test(text)) tags.add("position_or_comfort");
  if (/\b(enema|rectal|anal|anus|nozzle|tube|instill|infus|millilit|\bml\b|\bcc\b|leak|cramp|contract|expel|expulsion|retention)\b/.test(text)) tags.add("enema_procedure");
  return tags.size ? [...tags] : ["other_context"];
}

function isEndListeningCommand(text) {
  const words = String(text || "").toLowerCase().replace(/[^a-z]+/g, " ").trim().split(/\s+/).filter(Boolean);
  const phrase = words.join(" ");
  if (!phrase) return false;
  if (phrase === "end" || phrase === "stop") return true;
  if (phrase.includes("end listening") || phrase.includes("stop listening")) return true;
  if (phrase.includes("sarah end")) return true;
  if (phrase.includes("pulse point end") || phrase.includes("pulsepoint end")) return true;
  return words.includes("end") && words.length <= 3;
}

function normalizeHowlVoicePhrase(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function getHowlActivityByVoicePhrase(phrase) {
  const normalized = normalizeHowlVoicePhrase(phrase);
  if (!normalized) return null;
  return HOWL_ACTIVITY_MODES.find((mode) => {
    const names = [mode.name, mode.displayName, ...(mode.aliases || [])].map(normalizeHowlVoicePhrase);
    return names.some((alias) => alias && new RegExp(`\\b${alias.replace(/\s+/g, "\\s+")}\\b`).test(normalized));
  }) || null;
}

function parseHowlVoiceCommand(text, { ceiling = HOWL_MAX_INTENSITY } = {}) {
  const phrase = normalizeHowlVoicePhrase(text);
  if (!phrase || !/\bsarah\b/.test(phrase)) return null;

  if (/\b(emergency stop|panic|kill|mute|stop howl|howl stop)\b/.test(phrase)) {
    return {
      action: "emergency_stop",
      extra: { reason: "voice_howl_emergency_stop" },
      status: "Sarah heard emergency stop.",
      requiresConnection: false,
    };
  }

  const activity = getHowlActivityByVoicePhrase(phrase);
  if (activity && /\b(switch|change|load|select|start|play|mode)\b/.test(phrase)) {
    return {
      action: "load_activity",
      extra: { activityName: activity.name, activityDisplayName: activity.displayName, play: /\b(start|play|run)\b/.test(phrase), reason: "voice_howl_activity" },
      status: `Sarah switching Howl to ${activity.displayName}.`,
      requiresConnection: true,
    };
  }

  const numberMatch = phrase.match(/\b(?:to|level|intensity|power)?\s*(\d{1,3})\b/);
  if (numberMatch && /\b(howl|intensity|power|level)\b/.test(phrase)) {
    const requested = Number(numberMatch[1]);
    const capped = Math.max(0, Math.min(Number.isFinite(Number(ceiling)) ? Number(ceiling) : 20, requested));
    const channel = /\b(channel )?b\b/.test(phrase) ? "b" : /\b(channel )?a\b/.test(phrase) ? "a" : "all";
    return {
      action: "set_power",
      extra: { channel, intensity: capped, requestedIntensity: requested, reason: "voice_howl_intensity" },
      status: requested === capped ? `Sarah setting Howl to ${capped}.` : `Sarah capped Howl at ${capped}.`,
      requiresConnection: true,
    };
  }

  if (/\b(power|turn|bump|step|increase|raise|up|decrease|lower|down)\b/.test(phrase)) {
    const channel = /\b(channel )?b\b/.test(phrase) ? "b" : "a";
    if (/\b(up|increase|raise|bump)\b/.test(phrase)) {
      return {
        action: "increment_power",
        extra: { channel, step: 1, reason: "voice_howl_power_up" },
        status: `Sarah powering up channel ${channel.toUpperCase()}.`,
        requiresConnection: true,
      };
    }
    if (/\b(down|decrease|lower|reduce)\b/.test(phrase)) {
      return {
        action: "decrement_power",
        extra: { channel, step: 1, reason: "voice_howl_power_down" },
        status: `Sarah powering down channel ${channel.toUpperCase()}.`,
        requiresConnection: true,
      };
    }
  }

  return null;
}

function parseLiveCommand(text) {
  const phrase = String(text || "").toLowerCase().replace(/[^a-z]+/g, " ").trim();
  if (!phrase) return null;
  if (/\b(undo last|delete last|remove last)\b/.test(phrase)) return { type: "undo_last" };
  if (/\b(mark pre climax|mark preclimax|pre climax)\b/.test(phrase)) return { type: "mark_phase", key: "pre_climax_offset_s", label: "Pre-climax" };
  if (/\b(mark climax|climax now)\b/.test(phrase)) return { type: "mark_phase", key: "climax_offset_s", label: "Climax" };
  if (/\b(mark recovery|recovery now)\b/.test(phrase)) return { type: "mark_phase", key: "recovery_offset_s", label: "Recovery" };
  if (/\b(pause annotation|pause annotations)\b/.test(phrase)) return { type: "stop_listening" };
  return null;
}

function makeTelemetryPoint(hrTelemetry, emgTelemetry, options = {}) {
  const now = options.sampleAt ?? Date.now();
  const hrv = hrTelemetry?.hrv || {};
  const multimodal = hrTelemetry?.multimodal || {};
  return {
    ts: now,
    time: new Date(now).toLocaleTimeString([], { minute: "2-digit", second: "2-digit" }),
    hr: readNumber(hrTelemetry?.currentHr, hrTelemetry?.hr, hrTelemetry?.heartRate),
    hrSmoothed: readNumber(hrTelemetry?.hrSmoothed, hrTelemetry?.smoothedHr, hrTelemetry?.hr_smoothed),
    baseline: readNumber(hrTelemetry?.baselineHr, hrTelemetry?.baseline_hr),
    build: readNumber(hrTelemetry?.buildConfidence, hrTelemetry?.build_confidence),
    phase: hrTelemetry?.phase || null,
    sessionTimeSec: readNumber(options?.sessionTimeSec),
    hrSource: hrTelemetry?.source || hrTelemetry?.hr_source || null,
    hrvRmssd: readNumber(hrv.rmssdMs, hrTelemetry?.hrv_rmssd_ms),
    hrvSdnn: readNumber(hrv.sdnnMs, hrTelemetry?.hrv_sdnn_ms),
    hrvPnn50: readNumber(hrv.pnn50, hrTelemetry?.hrv_pnn50),
    hrvQuality: hrv.quality || hrTelemetry?.hrv_quality || null,
    rrCount: readNumber(hrTelemetry?.quality?.rrCount, hrv.sampleCount),
    motionClass: multimodal.motion?.class || null,
    motionRms: readNumber(multimodal.motion?.dynamicRmsMilliG),
    respirationBpm: readNumber(multimodal.respiration?.bpm),
    respirationConfidence: multimodal.respiration?.confidence || null,
    possibleBreathHold: Boolean(multimodal.respiration?.possibleBreathHold),
    breathHoldDurationSeconds: readNumber(multimodal.respiration?.holdDurationSeconds),
    signalConfidence: readNumber(multimodal.signalConfidence?.score),
    autonomicState: multimodal.state?.key || null,
    recoveryDropBpm: readNumber(multimodal.recovery?.currentDropBpm),
    howlIntensity: readNumber(options?.howlIntensity),
    left: readNumber(emgTelemetry?.left_pct, emgTelemetry?.level_pct),
    right: readNumber(emgTelemetry?.right_pct),
    diff: readNumber(emgTelemetry?.diff_pct),
  };
}

function StatusDot({ active }) {
  return (
    <span className={`h-2.5 w-2.5 rounded-full ${active ? "bg-primary shadow-[0_0_12px_hsl(var(--primary))]" : "bg-muted-foreground/40"}`} />
  );
}

function MetricSparkline({ values = [], color = "hsl(var(--primary))" }) {
  const clean = values.map(finiteTelemetryNumber).filter((value) => value != null);
  if (clean.length < 2) return null;
  const min = Math.min(...clean);
  const max = Math.max(...clean);
  const spread = Math.max(1, max - min);
  const points = clean.map((value, index) => {
    const x = (index / Math.max(1, clean.length - 1)) * 100;
    const y = 31 - ((value - min) / spread) * 27;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  return (
    <svg viewBox="0 0 100 34" preserveAspectRatio="none" className="h-9 w-24 shrink-0 opacity-90" aria-hidden="true">
      <line x1="0" y1="31" x2="100" y2="31" stroke="hsl(var(--border))" strokeWidth="1" />
      <polyline points={points} fill="none" stroke={color} strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function MetricCard({ icon, label, value, helper, active, level, trendValues = [], trendRows = [], reading, large = false, display = false, beatPulse = 0, valueClassName = "" }) {
  const hasLevel = Number.isFinite(Number(level));
  const color = hasLevel ? levelColor(level) : null;
  if(display)return <LiveMonitorMetric label={label} value={value} helper={helper} active={active} trendRows={trendRows} reading={reading}/>;
  return (
    <div
      className={`telemetry-metric-card relative min-w-0 overflow-hidden rounded-xl border transition-shadow ${display ? "flex h-full min-h-0 flex-col justify-center p-2.5 pb-4" : large ? "min-h-[10.5rem] p-5 pb-6" : "min-h-[8rem] p-4 pb-5"} ${active ? "border-primary/40 bg-primary/8" : "border-border bg-card"} ${beatPulse ? "shadow-[0_0_30px_rgba(244,63,94,0.55)] ring-2 ring-rose-400/70" : ""}`}
      title={`${label}: ${value}. ${helper||''}`}
      style={{'--value-chars':String(value??'—').length,...(hasLevel ? { borderColor: `${color}9a`, background: `linear-gradient(135deg, ${color}38, ${color}10 55%, hsl(var(--card)) 100%)` } : {})}}
    >
      {beatPulse ? <span key={`metric-beat-${label}-${beatPulse}`} className="pointer-events-none absolute right-4 top-4 h-5 w-5 rounded-full bg-rose-400/45 animate-ping" /> : null}
      {hasLevel && (
        <div
          className="absolute inset-x-0 bottom-0 h-1 transition-all"
          style={{ width: `${Math.max(4, Math.min(100, Number(level)))}%`, background: color }}
        />
      )}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {icon}
          {label}
        </div>
        <StatusDot active={active || hasLevel} />
      </div>
      <div className="telemetry-metric-main mt-1.5 flex min-w-0 items-end justify-between gap-3">
        <StableTelemetryText enabled={display} center className={`telemetry-metric-value min-h-[1em] min-w-0 whitespace-nowrap font-bold leading-none tracking-normal text-foreground tabular-nums ${display ? "text-[clamp(2rem,18cqw,6rem)]" : large ? "text-5xl" : "text-3xl"} ${valueClassName}`}>{value}</StableTelemetryText>
        {display && <MetricSparkline values={trendValues} color={color || "hsl(var(--primary))"} />}
      </div>
      <StableTelemetryText enabled={display} className={`telemetry-metric-helper mt-1 text-muted-foreground ${display ? "text-xs" : large ? "min-h-[2.5rem] text-sm" : "min-h-[2.5rem] text-xs"}`}>{helper || " "}</StableTelemetryText>
    </div>
  );
}

function CompactStat({ label, value, helper, level, emphasis = false, beatPulse = 0, compact = false }) {
  const hasLevel = Number.isFinite(Number(level));
  const color = hasLevel ? levelColor(level) : null;
  return (
    <div
      className={`relative flex overflow-hidden rounded-xl border px-4 py-3 transition-shadow ${compact ? "!h-[5.5rem] !px-3 !py-2" : emphasis ? "h-[7.5rem]" : "h-[6.75rem]"} ${hasLevel ? "" : "border-border bg-muted/25"} ${beatPulse ? "shadow-[0_0_26px_rgba(244,63,94,0.55)] ring-2 ring-rose-400/70" : ""}`}
      style={hasLevel ? { borderColor: `${color}9a`, background: `linear-gradient(135deg, ${color}42, ${color}12 54%, hsl(var(--card)) 100%)` } : undefined}
    >
      {beatPulse ? <span key={`compact-beat-${label}-${beatPulse}`} className="pointer-events-none absolute right-4 top-4 h-4 w-4 rounded-full bg-rose-400/45 animate-ping" /> : null}
      {hasLevel && <div className="absolute inset-x-0 bottom-0 h-1.5" style={{ backgroundColor: color }} />}
      <div className="flex min-w-0 flex-1 flex-col justify-between">
        <p className="truncate text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
        <p className={`mt-2 truncate font-bold tabular-nums leading-none tracking-tight text-foreground ${compact ? "!mt-0 text-3xl" : emphasis ? "text-5xl" : "text-4xl"}`}>{value}</p>
        <p className="mt-1 h-5 truncate text-sm font-medium leading-5 text-foreground/75">{helper || "\u00a0"}</p>
      </div>
    </div>
  );
}

function FileCard({ title, file }) {
  return (
    <div className="rounded-lg border border-border bg-muted/30 px-3 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{title}</p>
      <p className="mt-1 truncate text-sm font-medium text-foreground">{file?.name || "No file detected"}</p>
      <p className="mt-0.5 text-[10px] text-muted-foreground">{file?.modifiedAt ? `Updated ${fmtTime(file.modifiedAt)}` : "Waiting for finalized capture"}</p>
    </div>
  );
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-semibold text-foreground">{label}</p>
      {payload.map((entry) => (
        <div key={entry.dataKey} className="flex items-center justify-between gap-4">
          <span style={{ color: entry.color }}>{entry.name}</span>
          <span className="font-mono text-foreground">{fmtNumber(entry.value, 0)}</span>
        </div>
      ))}
    </div>
  );
}

function EmptyChartState() {
  return (
    <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-border bg-muted/20 text-sm text-muted-foreground">
      Waiting for live samples
    </div>
  );
}

function TrendPanel({ title, subtitle, children, empty, heightClass = "h-56", distanceView = false, fill = false, compactHeading = false, nativeRows, nativeGroups, nativeMarkers }) {
  if(fill&&nativeRows)return <LiveMonitorTrends title={title} rows={nativeRows} groups={nativeGroups} markers={nativeMarkers}/>;
  return (
    <div className={`rounded-xl border border-border bg-muted/20 p-3 ${fill ? "flex h-full min-h-0 flex-col overflow-hidden" : ""}`}>
      <div className={fill ? "telemetry-trend-heading mb-1.5 shrink-0" : "mb-3"}>
        <StableTelemetryText enabled={fill} className={`${fill ? "h-8" : ""} ${distanceView ? "text-sm" : "text-xs"} font-semibold uppercase tracking-wider text-primary`}>{title}</StableTelemetryText>
        {!compactHeading && <StableTelemetryText enabled={fill} className={`${fill ? "h-11 text-xs" : distanceView ? "text-sm" : "text-[11px]"} text-muted-foreground`}>{subtitle || ' '}</StableTelemetryText>}
      </div>
      <div className={fill ? "telemetry-trend-plot min-h-0 flex-1" : heightClass}>
        {empty ? <EmptyChartState /> : children}
      </div>
    </div>
  );
}

function SetupTile({ icon, label, value, helper, active, tone = "default", children }) {
  const toneClass = active
    ? "border-primary/35 bg-primary/10"
    : tone === "warn"
      ? "border-amber-400/35 bg-amber-400/10"
      : "border-border bg-card/80";
  return (
    <div className={`rounded-xl border p-3 ${toneClass}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            {icon}
            <span>{label}</span>
          </div>
          <p className="mt-2 text-lg font-bold tracking-tight text-foreground">{value}</p>
          {helper && <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{helper}</p>}
        </div>
        <StatusDot active={active} />
      </div>
      {children && <div className="mt-3 flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

function liveHealthToneClasses(tone = "neutral") {
  if (tone === "good") return "border-emerald-400/30 bg-emerald-500/10 text-emerald-200";
  if (tone === "warn") return "border-amber-400/30 bg-amber-400/10 text-amber-200";
  if (tone === "bad") return "border-destructive/30 bg-destructive/10 text-destructive";
  return "border-border bg-muted/30 text-muted-foreground";
}

function LiveHealthPill({ label, value, helper, tone = "neutral" }) {
  return (
    <div className={`rounded-xl border px-3 py-2 ${liveHealthToneClasses(tone)}`}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[10px] font-semibold uppercase tracking-wider">{label}</p>
        <span className="text-xs font-bold">{value}</span>
      </div>
      <p className="mt-1 text-[11px] leading-relaxed opacity-90">{helper}</p>
    </div>
  );
}

export default function LiveCapture({ phoneOnly = false, onExitPhoneCapture } = {}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const displayViewMode = searchParams.get("display");
  const mediaFocusView = displayViewMode === "media";
  const telemetryFocusView = displayViewMode === "focus" || displayViewMode === "telemetry";
  const detachedTelemetry = telemetryFocusView && searchParams.get("standalone") === "1";
  const focusView = mediaFocusView || telemetryFocusView;
  const { toast } = useToast();
  const liveCaptureWakeLockRef = useRef(null);
  const [status, setStatus] = useState(null);
  const [hrTelemetry, setHrTelemetry] = useState(null);
  const [emgTelemetry, setEmgTelemetry] = useState(null);
  const [recording, setRecording] = useState(null);
  const [files, setFiles] = useState(null);
  const [liveSession, setLiveSession] = useState(null);
  const [activeSessionDoc, setActiveSessionDoc] = useState(null);
  const [connected, setConnected] = useState(false);
  const [sessionSyncedAt,setSessionSyncedAt]=useState(0);
  const sessionDetailsDirty=useRef(false);
  const sessionStartInFlight=useRef(false);
  const [telemetryHistory, setTelemetryHistory] = useState([]);
  const localObservationRef = useRef({ key: null, startedAt: null, lastAt: null });
  const localHrDerivationRef = useRef(new Map());
  const serverMonitoringRef = useRef(false);
  const serverMonitoringSnapshotRef = useRef(null);
  const serverMonitoringSessionRef = useRef(null);
  const [liveEvents, setLiveEvents] = useState([]);
  const [phaseMarkers, setPhaseMarkers] = useState([]);
  const [nearClimaxEpisodeCount, setNearClimaxEpisodeCount] = useState(0);
  const [hrSourceSettings, setHrSourceSettings] = useState(() => {
    const settings=readHrSourceSettings();
    if(isPhoneAcquisition())settings.source='direct_h10';
    return settings;
  });
  const [hrSourceSaving, setHrSourceSaving] = useState(false);
  const [hrSourceError, setHrSourceError] = useState("");
  const [directH10Status, setDirectH10Status] = useState(() => {
    const remembered = readRememberedDirectH10Device();
    return {
      connected: false,
      connecting: false,
      deviceName: remembered?.name || "",
      message: remembered ? `Saved ${remembered.name} ready to reconnect` : "Direct H10 not connected",
      error: "",
      lastMessageAt: null,
      rrCount: 0,
    };
  });
  const [hrLossDialog, setHrLossDialog] = useState(null);
  const [h10Multimodal, setH10Multimodal] = useState(() => emptyH10MultimodalSnapshot());
  const [captureKind, setCaptureKind] = useState(() =>
    searchParams.get("captureKind") || localStorage.getItem("pulsepoint.captureKind") || readLiveCaptureLaunchProfile().captureKind || "session");
  const [captureKindError, setCaptureKindError] = useState("");
  const [captureMode, setCaptureMode] = useState(() => localStorage.getItem("pulsepoint.captureMode") || "full");
  const [emgSensorConfig, setEmgSensorConfig] = useState(() => localStorage.getItem("pulsepoint.emgSensorConfig") || "generic");
  const [telemetryNoticesEnabled, setTelemetryNoticesEnabled] = useState(() => localStorage.getItem("pulsepoint.telemetryNotices") !== "off");
  const [latestTelemetryNotice, setLatestTelemetryNotice] = useState(null);
  const [heartbeatAudioEnabled, setHeartbeatAudioEnabled] = useState(() => localStorage.getItem("pulsepoint.heartbeatAudio") === "on");
  const [heartbeatPulseId, setHeartbeatPulseId] = useState(0);
  const [voiceWakeEnabled, setVoiceWakeEnabled] = useState(false);
  const [wakeListening, setWakeListening] = useState(false);
  const [annotationRecording, setAnnotationRecording] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState("Say “Sarah” to start a voice annotation. Say “end” to stop listening.");
  const [voiceError, setVoiceError] = useState("");
  const [lastVoiceNote, setLastVoiceNote] = useState("");
  const [mediaVideo, setMediaVideo] = useState(null);
  const [mediaDragging, setMediaDragging] = useState(false);
  const [mediaFullscreen, setMediaFullscreen] = useState(false);
  const [mediaPlayerControls,setMediaPlayerControls]=useState(false);
  const [mediaPlaying, setMediaPlaying] = useState(false);
  const [mediaProcessing, setMediaProcessing] = useState("");
  const [mediaError, setMediaError] = useState("");
  const [presetModalOpen, setPresetModalOpen] = useState(false);
  const [hiddenTelemetryItems, setHiddenTelemetryItems] = useState(() => { try { const stored = JSON.parse(localStorage.getItem("pulsepoint.telemetryHidden.v2")); return Array.isArray(stored) ? stored : ["metric:Respiration","metric:Chest Motion"]; } catch { return ["metric:Respiration","metric:Chest Motion"]; } });
  useEffect(() => { localStorage.setItem("pulsepoint.telemetryHidden.v2", JSON.stringify(hiddenTelemetryItems)); }, [hiddenTelemetryItems]);
  const setTelemetryItemVisible = (id, visible) => setHiddenTelemetryItems(old => visible ? old.filter(item => item !== id) : [...new Set([...old, id])]);
  const [telemetryControlsOpen, setTelemetryControlsOpen] = useState(false);
  const [civetEnabled,setCivetEnabled]=useState(()=>localStorage.getItem('sarah.session.civetEnabled')==='true');
  useEffect(()=>{localStorage.setItem('sarah.session.civetEnabled',String(civetEnabled));},[civetEnabled]);
  const civet = useCivetLive(civetEnabled);
  const [sessionTitle,setSessionTitle]=useState('');
  const [sessionNotes,setSessionNotes]=useState('');
  const [sessionDetailsStatus,setSessionDetailsStatus]=useState('');
  const pendingSessionDetails=useRef(null);
  const [civetSetupOpen, setCivetSetupOpen] = useState(false);
  const [emgSetupOpen, setEmgSetupOpen] = useState(false);
  const [emgNames, setEmgNames] = useState(() => { try { return JSON.parse(localStorage.getItem("pulsepoint.emgNames")) || []; } catch { return []; } });
  const [emgSetupStatus, setEmgSetupStatus] = useState(null);
  useEffect(() => {
    let cancelled = false, timer;
    const poll = async () => {
      try { const response = await fetch(apiUrl('/live-capture/emg/helper')); if (!response.ok) throw new Error('EMG status unavailable'); const data = await response.json();
        if (data.profile?.configured === false) {
          try { const legacy = JSON.parse(localStorage.getItem('pulsepoint.emgNames')); if (Array.isArray(legacy) && legacy.length === 2 && legacy.some((name,i) => name && name !== `Sensor ${i+1}`)) {
            const migrated = await fetch(apiUrl('/live-capture/emg/profile'), {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({names:legacy})});
            if(migrated.ok)data.profile=await migrated.json();
          } } catch { /* Keep usable defaults if local preferences cannot be read. */ }
        }
        if (!cancelled) { setEmgSetupStatus(data); if (data.profile?.names) setEmgNames(data.profile.names); }
      } catch { if (!cancelled) setEmgSetupStatus(null); }
      if (!cancelled) timer = setTimeout(poll, 3000);
    };
    poll(); return () => { cancelled = true; clearTimeout(timer); };
  }, []);
  const [telemetryDashboardOpen, setTelemetryDashboardOpen] = useState(false);
  const [telemetryDashboard, setTelemetryDashboard] = useState(() => readTelemetryDashboard());
  const [selectedTelemetryPanel, setSelectedTelemetryPanel] = useState("");
  const telemetryDisplayRef = useRef(null);
  const [telemetryFullscreen,setTelemetryFullscreen] = useState(false);
  const [telemetryChromeVisible,setTelemetryChromeVisible]=useState(false);
  const telemetryCleanFullscreen=telemetryFullscreen&&!telemetryChromeVisible;
  useEffect(()=>{if(telemetryFullscreen)setTelemetryChromeVisible(false);},[telemetryFullscreen]);
  const toggleTelemetryFullscreen = useCallback(async()=>{
    try {
      if(isNativeSarah()) {
        const next=!telemetryFullscreen;
        await PhoneTelemetry.fullscreen({enabled:next});
        setTelemetryFullscreen(next);setSelectedTelemetryPanel('');setTelemetryControlsOpen(false);
        return;
      }
      if(document.fullscreenElement)await document.exitFullscreen();
      else {setSelectedTelemetryPanel('');setTelemetryControlsOpen(false);document.activeElement?.blur?.();await telemetryDisplayRef.current?.requestFullscreen();}
    } catch(error) {toast({title:'Could not open full screen',description:error.message});}
  },[toast,telemetryFullscreen]);
  const openTelemetryScreen = useCallback(()=>{
    const url=new URL(window.location.href);url.searchParams.set('display','telemetry');url.searchParams.set('standalone','1');url.searchParams.set('captureKind',captureKind);
    const screen=window.open(url.href,'sarah-live-telemetry','popup,width=1440,height=900');
    if(!screen)toast({title:'Allow popups for Sarah to open the telemetry screen'});
  },[captureKind,toast]);
  useEffect(()=>{
    const changed=()=>setTelemetryFullscreen(document.fullscreenElement===telemetryDisplayRef.current && Boolean(document.fullscreenElement));
    const key=event=>{if(telemetryFocusView && event.key.toLowerCase()==='f' && !event.ctrlKey && !event.metaKey && !event.altKey && !event.target.closest('input,textarea,select,[role=menu],[contenteditable=true]')){event.preventDefault();void toggleTelemetryFullscreen();}};
    document.addEventListener('fullscreenchange',changed);window.addEventListener('keydown',key);
    return()=>{document.removeEventListener('fullscreenchange',changed);window.removeEventListener('keydown',key);};
  },[telemetryFocusView,toggleTelemetryFullscreen]);
  useEffect(()=>{
    if(!telemetryFocusView&&telemetryFullscreen&&isNativeSarah()){
      setTelemetryFullscreen(false);PhoneTelemetry.fullscreen({enabled:false}).catch(()=>{});
    }
  },[telemetryFocusView,telemetryFullscreen]);
  useEffect(()=>{
    const exited=()=>setTelemetryFullscreen(false);
    window.addEventListener('sarah-native-fullscreen-exit',exited);
    return()=>{window.removeEventListener('sarah-native-fullscreen-exit',exited);if(isNativeSarah())PhoneTelemetry.fullscreen({enabled:false}).catch(()=>{});};
  },[]);

  const [detailedTelemetryOpen, setDetailedTelemetryOpen] = useState(false);
  const [draggedTelemetryPanelId, setDraggedTelemetryPanelId] = useState("");
  const [calibrationOpen, setCalibrationOpen] = useState(false);
  const [calibrationSaving, setCalibrationSaving] = useState("");
  const [calibrationStatus, setCalibrationStatus] = useState("");
  const [calibrationError, setCalibrationError] = useState("");
  const [calibrationCommandStatus, setCalibrationCommandStatus] = useState(null);
  const [perinealDetectorSnapshot, setPerinealDetectorSnapshot] = useState(() => createPerinealEmgDetector());
  const [perinealProtocol, setPerinealProtocol] = useState({
    running: false,
    phaseIndex: -1,
    phaseStartedAtMs: null,
    phaseEndsAtMs: null,
    captures: {},
    message: "Ready",
  });
  const [howlTelemetry, setHowlTelemetry] = useState(null);
  const [howlCapabilities, setHowlCapabilities] = useState(null);
  const [howlError, setHowlError] = useState("");
  const [howlRefreshing, setHowlRefreshing] = useState(false);
  const [howlControlOpen, setHowlControlOpen] = useState(false);
  const [howlControlForm, setHowlControlForm] = useState(HOWL_DEFAULT_CONTROL_FORM);
  const [howlCommandForm, setHowlCommandForm] = useState(HOWL_DEFAULT_COMMAND_FORM);
  const [howlControlBusy, setHowlControlBusy] = useState("");
  const [howlControlStatus, setHowlControlStatus] = useState("");
  const [howlCommandHistory, setHowlCommandHistory] = useState([]);
  const [howlAutoStatus, setHowlAutoStatus] = useState("Sarah auto-control is off.");
  const [howlSettingsDirty, setHowlSettingsDirty] = useState(false);
  const [howlConnectionTest, setHowlConnectionTest] = useState({ status: "idle", message: "" });
  const [howlActivitySync, setHowlActivitySync] = useState({ status: "unknown", name: "", message: "Howl has not reported its loaded activity yet." });
  const [howlAdvancedOpen, setHowlAdvancedOpen] = useState(false);
  const [howlQuickModalOpen, setHowlQuickModalOpen] = useState(false);
  const [bpCapture, setBpCapture] = useState({
    sessionId: null,
    status: "idle",
    message: "Blood pressure sync is watching the local PulsePoint database.",
    lastReading: null,
    lastCapturedAt: null,
    capturedCount: 0,
    permissionGranted: false,
    native: null,
    syncing: false,
    error: "",
  });
  const [bpOmronListening, setBpOmronListening] = useState(false);
  const [launchProfile, setLaunchProfile] = useState(() => readLiveCaptureLaunchProfile());
  const [captureTab, setCaptureTab] = useState(() => phoneOnly ? "telemetry" : "session");
  const [obsWorkflow, setObsWorkflow] = useState(true);
  const [cameraAudioActive, setCameraAudioActive] = useState(false);
  const [cameraCapture, setCameraCapture] = useState({ phase: "idle", startedAt: null });
  const phoneCaptureRef = useRef(null);
  const stopCameraCaptureRef = useRef(null);
  const [storedTelemetryBp, setStoredTelemetryBp] = useState(null);
  const [sharedTelemetryBp, setSharedTelemetryBp] = useState(null);
  const [sharedCameraCapture, setSharedCameraCapture] = useState(null);
  const bpBroadcastRef = useRef(null);
  const bpReceiptRef = useRef(null);
  const cameraCaptureStatusRef = useRef(cameraCapture);
  const cameraRecording = cameraCapture.phase === "recording";
  const displayCameraRecording = cameraRecording || sharedCameraCapture?.phase === "recording";
  const phoneCaptureBusy = ["starting", "recording", "saving"].includes(cameraCapture.phase);
  const reportCameraCapture = useCallback((capture) => {
    cameraCaptureStatusRef.current = capture;
    setCameraCapture(capture);
    bpBroadcastRef.current?.postMessage({ type: "camera", capture });
  }, []);
  const setAdvancedSetupOpen = (open) => setCaptureTab((tab) =>
    (typeof open === "function" ? open(tab === "devices") : open) ? "devices" : "session");
  const [launchState, setLaunchState] = useState({ phase: "idle", message: "", steps: [], busy: false, error: "" });
  const [captureArmed, setCaptureArmed] = useState(false);
  const [endingSession, setEndingSession] = useState(false);
  const [liveCueSettings, setLiveCueSettings] = useState(() => ({
    ...DEFAULT_LIVE_CUE_SETTINGS,
    generationMode: localStorage.getItem("sarah.encouragement.mode") || "generated",
    customPhrases: readLiveCueCustomization().phrases,
    customInstructions: readLiveCueCustomization().instructions,
    enabled: readLiveCaptureLaunchProfile().livePhysiologyCuesEnabled,
    style: readLiveCaptureLaunchProfile().cueStyle,
    volume: readLiveCaptureLaunchProfile().cueVolume,
    pan: readLiveCaptureLaunchProfile().cuePan,
    mediaDucking: readLiveCaptureLaunchProfile().mediaDucking,
  }));
  const latestHrRef = useRef(null);
  const latestEmgRef = useRef(null);
  const perinealDetectorRef = useRef(createPerinealEmgDetector());
  const perinealProtocolRef = useRef(perinealProtocol);
  const perinealSaveQueueRef = useRef(Promise.resolve());
  const lastPerinealSampleSignatureRef = useRef("");
  const wakeConnectionRef = useRef(null);
  const wakeActionsRef = useRef(null);
  const voiceWakeEnabledRef = useRef(false);
  const manualVoiceBusyRef = useRef(false);
  const voicePageMountedRef = useRef(false);
  const [manualVoiceBusy, setManualVoiceBusy] = useState(false);
  const mediaRecorderRef = useRef(null);
  const voiceChunksRef = useRef([]);
  const voiceNoteTimeRef = useRef(0);
  const voiceNotePhysiologyRef = useRef(null);
  const voiceNoteTimeoutRef = useRef(null);
  const voiceSilenceRafRef = useRef(null);
  const voiceAudioSourceRef = useRef(null);
  const voiceSilenceStartedRef = useRef(null);
  const audioContextRef = useRef(null);
  const heartbeatAudioContextRef = useRef(null);
  const heartbeatAudioBusRef = useRef(null);
  const heartbeatAudioEnabledRef = useRef(heartbeatAudioEnabled);
  const lastHeartbeatAtRef = useRef(0);
  const lastHeartbeatTelemetryKeyRef = useRef("");
  const lastHeartbeatSampleAtRef = useRef(0);
  const lastHeartbeatIntervalMsRef = useRef(0);
  const heartbeatPredictionTimerRef = useRef(null);
  const lastPhaseMarkerRef = useRef({ label: "", ts: 0 });
  const nearClimaxEpisodeRef = useRef({ active: false, candidateSince: 0, belowSince: 0, count: 0 });
  const ensureSessionRef = useRef(null);
  const capturePreflightSyncKeyRef = useRef("");
  const mediaVideoRef = useRef(null);
  const mediaPlayerRef = useRef(null);
  const mediaInputRef = useRef(null);
  const mediaObjectUrlRef = useRef(null);
  const appliedCalibrationCommandRef = useRef("");
  const pendingCalibrationCommandRef = useRef("");
  const directH10DeviceRef = useRef(null);
  const directH10NativeDeviceIdRef = useRef("");
  const directH10TransportRef = useRef("");
  const directH10CharacteristicRef = useRef(null);
  const directH10NotificationHandlerRef = useRef(null);
  const directH10RrRef = useRef([]);
  const directH10PmdStoreRef = useRef(createH10PmdStore());
  const directH10PmdNativeActiveRef = useRef(false);
  const directH10PmdBrowserRef = useRef(null);
  const directH10PmdControlWaitersRef = useRef(new Map());
  const directH10PmdVerificationRef = useRef(null);
  const h10MultimodalRef = useRef(h10Multimodal);
  const telemetryHistoryRef = useRef(telemetryHistory);
  const appendTelemetryPointRef = useRef(() => {});
  const liveEventsRef = useRef(liveEvents);
  const liveEventSaveQueueRef = useRef(Promise.resolve());
  const directH10StatusRef = useRef(directH10Status);
  const directH10RelaySocketRef = useRef(null);
  const directH10IntentionalDisconnectRef = useRef(false);
  const directH10ReconnectAttemptRef = useRef(0);
  const directH10ReconnectTimerRef = useRef(null);
  const directH10ForegroundReconnectCooldownRef = useRef(0);
  const directH10ReconnectEnabledRef = useRef(false);
  const directH10ConnectRef = useRef(null);
  const directH10AutoConnectStartedRef = useRef(false);
  const howlAutoLastActionRef = useRef({ at: 0, intensity: null, reason: "" });
  const howlAutoCandidateRef = useRef({ key: "", since: 0, target: null });
  const howlPhysiologyControllerRef = useRef(createHowlPhysiologyControllerState());
  const howlChannelControllerRef = useRef({});
  const appendLiveSessionEventsRef = useRef(null);
  const bpSyncInFlightRef = useRef(false);
  const bpOmronActionInFlightRef = useRef(false);
  const bpForegroundRefreshCooldownRef = useRef(0);
  const [heldBpReadings, setHeldBpReadings] = useState({});
  const bpCaptureOpenedAtRef = useRef(Date.now());
  const [phoneJournalCount,setPhoneJournalCount]=useState(0);
  const [phoneJournalError,setPhoneJournalError]=useState('');
  useEffect(()=>{
    if(!isPhoneAcquisition())return;
    let active=true,timer;
    const read=async()=>{
      try {
        const data=await PhoneTelemetry.status();
        if(active){
          setPhoneJournalCount(data.localCount||0);setPhoneJournalError('');
          if(data.cuff){
            setBpOmronListening(Boolean(data.cuff.listening));
            setBpCapture(previous=>({...previous,cuffConnected:Boolean(data.cuff.connected),cuffConnectionMessage:summarizeOmronConnection(data.cuff),
              cuffDeliveryPending:Boolean(data.cuff.pendingReadings?.length),}));
            for(const reading of data.cuff.pendingReadings||[])noteCuffReceipt(reading);
            if(data.cuff.lastDeliveredReading?.external_id)noteCuffReceipt(data.cuff.lastDeliveredReading);
          }
          const readings=(data.bloodPressure||[]).map(r=>correctOmronFutureDstReading(r))
            .filter(r=>Number.isFinite(Date.parse(r.measured_at))).sort((a,b)=>Date.parse(b.measured_at)-Date.parse(a.measured_at));
          if(readings[0])setStoredTelemetryBp(previous=>!previous||Date.parse(readings[0].measured_at)>=Date.parse(previous.measured_at)?readings[0]:previous);
        }
      } catch(error){if(active)setPhoneJournalError(error.message||'Local telemetry history is unavailable.');}
      finally{if(active)timer=setTimeout(read,2000);}
    };read();return()=>{active=false;clearTimeout(timer);};
  },[]);
  const noteCuffReceipt = useCallback((reading) => {
    reading = correctOmronFutureDstReading(reading);
    const receipt = cuffReceiptSince(reading, bpCaptureOpenedAtRef.current - 30 * 60 * 1000);
    if (!receipt) return;
    const stamp = Date.parse(receipt.received_at || receipt.raw?.received_at || "");
    if (stamp >= (Date.parse(bpReceiptRef.current?.received_at || "") || 0)) {
      const next = { ...receipt, received_at: new Date(stamp).toISOString() };
      bpReceiptRef.current = next;
      setBpCapture(prev => ({ ...prev, lastCuffReceipt: next }));
      bpBroadcastRef.current?.postMessage({ type: "receipt", reading: next });
    }
    const camera = phoneCaptureRef.current;
    if (camera && stamp >= Date.parse(camera.startedAt)) camera.bloodPressure.set(bloodPressureKey(receipt), receipt);
  }, []);

  useEffect(() => {
    if (typeof BroadcastChannel !== "function") return undefined;
    const channel = new BroadcastChannel("sarah-live-capture");
    bpBroadcastRef.current = channel;
    channel.onmessage = ({ data }) => {
      if (data?.type === "request") {
        if (bpReceiptRef.current) channel.postMessage({ type: "receipt", reading: bpReceiptRef.current });
        if (cameraCaptureStatusRef.current.startedAt) {
          channel.postMessage({ type: "camera", capture: cameraCaptureStatusRef.current });
        }
      } else if (data?.type === "camera" && detachedTelemetry) {
        setSharedCameraCapture(data.capture || null);
      } else if (data?.type === "receipt" && data.reading) {
        setSharedTelemetryBp(previous => !previous || Date.parse(data.reading.received_at) >= Date.parse(previous.received_at)
          ? data.reading : previous);
        if (phoneCaptureRef.current && Date.parse(data.reading.received_at) >= Date.parse(phoneCaptureRef.current.startedAt)) {
          phoneCaptureRef.current.bloodPressure.set(bloodPressureKey(data.reading), data.reading);
        }
      }
    };
    channel.postMessage({ type: "request" });
    return () => {
      if (cameraCaptureStatusRef.current.startedAt) channel.postMessage({ type: "camera", capture: null });
      bpBroadcastRef.current = null;
      channel.close();
    };
  }, [detachedTelemetry]);
  const bpOmronSeenRef = useRef(new Set());
  const bpSessionKeyRef = useRef(null);
  bpSessionKeyRef.current = liveSession?.active ? liveSession.activeSessionId || null : null;
  const bpSessionIdRef = useRef(null);
  const howlSettingsDirtyRef = useRef(false);
  const howlFocusedFieldRef = useRef("");
  const launchInFlightRef = useRef(null);
  const restoredLaunchProfileRef = useRef(false);
  const liveRecordEntity = (liveSession?.active ? liveSession.entity : null) || (captureKind === "body_exploration" ? "BodyExploration" : "Session");
  const liveRecordApi = base44.entities[liveRecordEntity] || base44.entities.Session;
  const captureIsBodyExploration = liveRecordEntity === "BodyExploration" || captureKind === "body_exploration";
  const telemetryDefinitions = TELEMETRY_DASHBOARD_PANELS.map(panel => {
    if (!captureIsBodyExploration) return panel;
    if (panel.id === "phase") return { ...panel, label: "Procedure response", helper: "Observed HR response, logged fluid and procedure notes" };
    if (panel.id === "threshold") return { ...panel, label: "Procedure Response Trend", helper: "HR change and measured RMSSD" };
    if (panel.id === "cardiac") return { ...panel, helper: "HR, baseline and HRV during procedures" };
    return panel;
  });


  useEffect(() => {
    directH10StatusRef.current = directH10Status;
  }, [directH10Status]);

  useEffect(() => {
    h10MultimodalRef.current = h10Multimodal;
  }, [h10Multimodal]);

  useEffect(() => {
    telemetryHistoryRef.current = telemetryHistory;
  }, [telemetryHistory]);

  useEffect(() => {
    liveEventsRef.current = liveEvents;
  }, [liveEvents]);

  useEffect(() => {
    const activeSessionId = liveSession?.active ? liveSession.activeSessionId || null : null;
    if (bpSessionIdRef.current === activeSessionId) return;
    bpSessionIdRef.current = activeSessionId;
    setBpCapture((previous) => resetBloodPressureCaptureForSession(previous, activeSessionId));
  }, [liveSession?.active, liveSession?.activeSessionId]);

  useEffect(() => {
    if (restoredLaunchProfileRef.current) return;
    restoredLaunchProfileRef.current = true;
    const profile = readLiveCaptureLaunchProfile();
    setLaunchProfile(profile);
    setCaptureKind(searchParams.get("captureKind") || localStorage.getItem("pulsepoint.captureKind") || profile.captureKind || "session");
    setCaptureMode(profile.captureMode || "full");
    setEmgSensorConfig(profile.emgSensorConfig || "generic");
    setTelemetryNoticesEnabled(profile.telemetryNoticesEnabled !== false);
    setHeartbeatAudioEnabled(Boolean(profile.heartbeatAudioEnabled));
    setHrSourceSettings((prev) => ({
      ...prev,
      source: profile.hrSource || prev.source,
      pulsoidMode: profile.pulsoidMode || prev.pulsoidMode,
    }));
    setLiveCueSettings((prev) => ({
      ...prev,
      enabled: profile.livePhysiologyCuesEnabled !== false,
      style: profile.cueStyle || prev.style,
      volume: profile.cueVolume ?? prev.volume,
      pan: profile.cuePan || prev.pan,
      mediaDucking: profile.mediaDucking !== false,
    }));
  }, []);

  const getHeartbeatAudioContext = useCallback(async () => {
    if (!heartbeatAudioContextRef.current || heartbeatAudioContextRef.current.state === "closed") {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return null;
      heartbeatAudioContextRef.current = new AudioCtor();
      heartbeatAudioBusRef.current = null;
    }
    if (heartbeatAudioContextRef.current.state === "suspended") {
      await heartbeatAudioContextRef.current.resume();
    }
    if (!heartbeatAudioBusRef.current) {
      const ctx = heartbeatAudioContextRef.current;
      const master = ctx.createGain();
      const compressor = ctx.createDynamicsCompressor();
      master.gain.value = 0.82;
      compressor.threshold.value = -22;
      compressor.knee.value = 18;
      compressor.ratio.value = 3.5;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.11;
      master.connect(compressor);
      compressor.connect(ctx.destination);
      heartbeatAudioBusRef.current = { master, compressor };
    }
    return heartbeatAudioContextRef.current;
  }, []);

  const playHeartbeatBeep = useCallback(async () => {
    if (!heartbeatAudioEnabledRef.current) return;
    try {
      const ctx = await getHeartbeatAudioContext();
      if (!ctx || ctx.state === "closed") return;
      const t = ctx.currentTime + 0.004;
      const bus = heartbeatAudioBusRef.current?.master || ctx.destination;
      const bodyOsc = ctx.createOscillator();
      const bodyGain = ctx.createGain();
      const clickOsc = ctx.createOscillator();
      const clickGain = ctx.createGain();

      bodyOsc.type = "triangle";
      bodyOsc.frequency.setValueAtTime(980, t);
      bodyOsc.frequency.exponentialRampToValueAtTime(820, t + 0.042);
      bodyGain.gain.setValueAtTime(0.0001, t);
      bodyGain.gain.exponentialRampToValueAtTime(0.022, t + 0.0075);
      bodyGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);

      clickOsc.type = "sine";
      clickOsc.frequency.setValueAtTime(1320, t);
      clickOsc.frequency.exponentialRampToValueAtTime(1120, t + 0.018);
      clickGain.gain.setValueAtTime(0.0001, t);
      clickGain.gain.exponentialRampToValueAtTime(0.014, t + 0.0045);
      clickGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.018);

      bodyOsc.connect(bodyGain);
      clickOsc.connect(clickGain);
      bodyGain.connect(bus);
      clickGain.connect(bus);

      bodyOsc.start(t);
      bodyOsc.stop(t + 0.06);
      clickOsc.start(t);
      clickOsc.stop(t + 0.024);
    } catch {}
  }, [getHeartbeatAudioContext]);

  const clearHeartbeatPrediction = useCallback(() => {
    if (heartbeatPredictionTimerRef.current) {
      window.clearTimeout(heartbeatPredictionTimerRef.current);
      heartbeatPredictionTimerRef.current = null;
    }
  }, []);

  const emitHeartbeatPulse = useCallback((telemetry = latestHrRef.current, { eventTimeMs = Date.now(), mode = "actual" } = {}) => {
    if (!heartbeatAudioEnabledRef.current) return;
    const hr = readNumber(telemetry?.currentHr, telemetry?.hr, telemetry?.heartRate);
    if (hr == null) return false;
    const baseIntervalMs = 60000 / Math.max(40, hr);
    const minInterval = Math.max(280, Math.min(1100, baseIntervalMs * 0.72));
    if (eventTimeMs - lastHeartbeatAtRef.current < minInterval) return false;
    lastHeartbeatAtRef.current = eventTimeMs;
    setHeartbeatPulseId((value) => value + 1);
    playHeartbeatBeep();
    return true;
  }, [playHeartbeatBeep]);

  const schedulePredictedHeartbeat = useCallback((intervalMs) => {
    clearHeartbeatPrediction();
    const safeIntervalMs = Math.max(280, Math.min(1500, Number(intervalMs) || 0));
    if (!safeIntervalMs) return;
    lastHeartbeatIntervalMsRef.current = safeIntervalMs;
    const targetMs = lastHeartbeatAtRef.current + safeIntervalMs;
    const delayMs = Math.max(0, targetMs - Date.now());
    heartbeatPredictionTimerRef.current = window.setTimeout(() => {
      heartbeatPredictionTimerRef.current = null;
      if (!heartbeatAudioEnabledRef.current) return;
      if (Date.now() - lastHeartbeatSampleAtRef.current > HEARTBEAT_PREDICTION_STALE_MS) return;
      const fired = emitHeartbeatPulse(latestHrRef.current, { eventTimeMs: targetMs, mode: "predicted" });
      if (fired) schedulePredictedHeartbeat(lastHeartbeatIntervalMsRef.current || safeIntervalMs);
    }, delayMs);
  }, [clearHeartbeatPrediction, emitHeartbeatPulse]);

  const maybeTriggerHeartbeatFromTelemetry = useCallback((telemetry) => {
    const hr = readNumber(telemetry?.currentHr, telemetry?.hr, telemetry?.heartRate);
    if (hr == null) return;
    const now = Date.now();
    const key = [
      telemetry?.source || "",
      telemetry?.measuredAt || telemetry?.source_at || telemetry?.receivedAt || telemetry?.lastMessageAt || "",
      telemetry?.rrIntervalsMs?.join?.(":") || telemetry?.rr_intervals_ms?.join?.(":") || "",
      hr,
    ].join("|");
    if (key && key === lastHeartbeatTelemetryKeyRef.current) return;
    lastHeartbeatTelemetryKeyRef.current = key;
    lastHeartbeatSampleAtRef.current = now;
    emitHeartbeatPulse(telemetry, { eventTimeMs: now, mode: "actual" });
    const intervalMs = readHeartbeatIntervalMs(telemetry);
    if (intervalMs) schedulePredictedHeartbeat(intervalMs);
  }, [emitHeartbeatPulse, schedulePredictedHeartbeat]);

  const markHowlSettingsDirty = useCallback((dirty) => {
    howlSettingsDirtyRef.current = Boolean(dirty);
    setHowlSettingsDirty(Boolean(dirty));
  }, []);

  const updateHowlControlForm = useCallback((patch = {}, { resetConnection = true } = {}) => {
    setHowlControlForm((prev) => ({ ...prev, ...patch }));
    markHowlSettingsDirty(true);
    if (resetConnection) {
      setHowlConnectionTest({ status: "idle", message: "Connection needs a fresh test after these edits." });
    }
  }, [markHowlSettingsDirty]);

  const refreshHowlTelemetry = useCallback(async ({ quiet = false, forceSettings = false } = {}) => {
    if (!quiet) setHowlRefreshing(true);
    try {
      const [recentResponse, statusResponse, capabilitiesResponse, settingsResponse, commandsResponse] = await Promise.all([
        fetch(apiUrl("/howl/telemetry/recent?limit=1")),
        fetch(apiUrl("/howl/control/status")),
        fetch(apiUrl("/howl/control-capabilities")),
        fetch(apiUrl("/howl/control/settings")),
        fetch(apiUrl("/howl/control/commands?limit=5")),
      ]);
      if (!recentResponse.ok) throw new Error("Howl telemetry route is not responding.");
      const recent = await recentResponse.json();
      const liveStatus = statusResponse.ok ? await statusResponse.json() : null;
      const capabilities = capabilitiesResponse.ok ? await capabilitiesResponse.json() : null;
      const settingsPayload = settingsResponse.ok ? await settingsResponse.json() : null;
      const commandsPayload = commandsResponse.ok ? await commandsResponse.json() : null;
      const liveHowlTelemetry = liveStatus?.ok && liveStatus?.howl ? {
        ...liveStatus.howl,
        source: "howl_status",
        measured_at: liveStatus.measured_at || new Date().toISOString(),
        received_at: new Date().toISOString(),
        mode: liveStatus.howl?.activity_name || liveStatus.howl?.player?.filename || liveStatus.howl?.player?.title || null,
        raw: liveStatus.raw || null,
      } : null;
      const resolvedTelemetry = liveHowlTelemetry || recent?.samples?.[0] || null;
      // Only live status can establish a new baseline; cached history is not a new adjustment.
      if (liveHowlTelemetry) {
        for (const channel of ['a', 'b']) {
          howlChannelControllerRef.current[channel] = observeHowlIntensity(
            howlChannelControllerRef.current[channel], readHowlChannelIntensity(liveHowlTelemetry, channel),
          );
        }
      }
      setHowlTelemetry(previous=>!resolvedTelemetry||Date.parse(previous?.measured_at||'')>Date.parse(resolvedTelemetry.measured_at||'')?previous:resolvedTelemetry);
      setHowlCapabilities(capabilities);
      if (liveStatus?.ok) {
        const reportedActivity = HOWL_ACTIVITY_MODES.find((mode) => mode.name === liveStatus.howl?.activity_name);
        if (reportedActivity) {
          setHowlCommandForm((prev) => ({ ...prev, mode: reportedActivity.name }));
          setHowlActivitySync({ status: "verified", name: reportedActivity.name, message: `Howl confirms ${reportedActivity.displayName} is loaded.` });
          setHowlConnectionTest({ status: "ok", message: `Howl /status is live. Power and activity (${reportedActivity.displayName}) are synchronized.` });
        } else {
          setHowlActivitySync({ status: "unknown", name: "", message: "Power is synchronized, but Howl /status did not report which activity is loaded." });
          setHowlConnectionTest({ status: "ok", message: "Howl /status is live and power is synchronized. Loaded activity is not currently reported by Howl." });
        }
      }
      if (settingsPayload?.settings) {
        const canApplySettings = forceSettings || (!howlSettingsDirtyRef.current && !howlFocusedFieldRef.current);
        if (canApplySettings) {
          setHowlControlForm((prev) => ({ ...prev, ...settingsPayload.settings }));
          markHowlSettingsDirty(false);
          if (forceSettings) {
            setHowlConnectionTest((prev) => prev.status === "ok"
              ? prev
              : { status: "idle", message: "Saved Howl settings reloaded. Test the connection before manual control." });
          }
        }
      }
      if (commandsPayload?.commands) {
        setHowlCommandHistory(commandsPayload.commands);
      }
      setHowlError("");
      return resolvedTelemetry;
    } catch (error) {
      setHowlError(error?.message || "Howl telemetry is unavailable.");
      return null;
    } finally {
      if (!quiet) setHowlRefreshing(false);
    }
  }, [markHowlSettingsDirty]);

  const handleH10PmdData = useCallback((value) => {
    const store = directH10PmdStoreRef.current;
    try {
      const parsed = parseH10PmdFrame(value, store.parserStates);
      if (parsed.type === "ecg") {
        store.ecgSamples = appendBoundedSamples(store.ecgSamples, parsed.samples, {
          maxAgeMs: 70_000,
          maxSamples: 9_500,
        });
        store.pendingEcgSamples.push(...parsed.samples);
        if (store.pendingEcgSamples.length > 520) store.pendingEcgSamples.splice(0, store.pendingEcgSamples.length - 520);
        return;
      }

      store.accelerometerSamples = appendBoundedSamples(store.accelerometerSamples, parsed.samples, {
        maxAgeMs: 70_000,
        maxSamples: 1_900,
      });
      store.pendingAccelerometerSamples.push(...parsed.samples);
      if (store.pendingAccelerometerSamples.length > 100) {
        store.pendingAccelerometerSamples.splice(0, store.pendingAccelerometerSamples.length - 100);
      }
      const tapResult = detectH10TapGesture(parsed.samples, store.tapState);
      store.tapState = tapResult.state;
      if (tapResult.gesture && !canUseNativeAndroidBle() && !recording?.paused && appendLiveSessionEventsRef.current) {
        const sessionStartMs = Number(recording?.startedAtMs || recording?.startEpochMs || 0);
        const timeS = sessionStartMs > 0
          ? Math.max(0, (tapResult.gesture.timestampMs - sessionStartMs) / 1000)
          : 0;
        appendLiveSessionEventsRef.current({
          id: `h10_tap_${Math.round(tapResult.gesture.timestampMs)}`,
          time_s: Math.round(timeS * 10) / 10,
          label: "H10 tap marker",
          note: "Hands-free triple-tap marker detected on the Polar H10 chest sensor.",
          category: ["physical", "manual_marker"],
          annotation_tags: ["h10", "accelerometer", "triple_tap", "sync_anchor"],
          source: "h10_accelerometer_gesture",
          created_at: new Date(tapResult.gesture.timestampMs).toISOString(),
        }).catch(() => {});
      }
    } catch (error) {
      const detail = {
        at: new Date().toISOString(),
        message: error?.message || String(error),
        byteLength: value?.byteLength ?? value?.length ?? null,
      };
      store.diagnostics.frameErrors = [...store.diagnostics.frameErrors, detail].slice(-12);
      setDirectH10Status((previous) => ({
        ...previous,
        pmdMessage: `Raw sensor frame rejected: ${error?.message || error}`,
      }));
    }
  }, [recording?.paused, recording?.startEpochMs, recording?.startedAtMs]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const store = directH10PmdStoreRef.current;
      const telemetry = latestHrRef.current || {};
      if (canUseNativeAndroidBle() && telemetry.multimodal) {
        h10MultimodalRef.current = telemetry.multimodal;
        setH10Multimodal(telemetry.multimodal);
        return;
      }
      const recordingStartMs = Number(recording?.startedAtMs || recording?.startEpochMs || 0);
      const eventHistory = liveEventsRef.current.map((event) => ({
        ...event,
        timestampMs: recordingStartMs > 0 && Number.isFinite(Number(event?.time_s))
          ? recordingStartMs + Number(event.time_s) * 1000
          : Date.parse(event?.created_at || ""),
      }));
      const snapshot = deriveH10MultimodalSnapshot({
        accelerometerSamples: store.accelerometerSamples,
        ecgSamples: store.ecgSamples,
        rrIntervalsMs: directH10RrRef.current,
        rrQuality: telemetry?.hrv?.quality || telemetry?.hrv_quality || "unavailable",
        hrHistory: telemetryHistoryRef.current,
        eventHistory,
        currentHr: telemetry?.currentHr ?? telemetry?.heartRate ?? telemetry?.hr,
        baselineHr: telemetry?.baselineHr ?? telemetry?.baseline_hr,
        baselineOrientation: store.baselineOrientation,
      });
      if (!store.baselineOrientation && snapshot.motion?.class === "low_motion" && snapshot.position?.currentOrientation) {
        store.baselineOrientation = snapshot.position.currentOrientation;
      }
      store.lastDerivedAt = Date.now();
      h10MultimodalRef.current = snapshot;
      setH10Multimodal(snapshot);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [recording?.startEpochMs, recording?.startedAtMs]);

  const publishDirectH10Measurement = useCallback((parsed, deviceName = "Polar H10") => {
    if (!parsed?.heartRate) return;
    const receivedAt = parsed.receivedAt || Date.now();
    directH10ReconnectAttemptRef.current = 0;
    setHrLossDialog(null);
    directH10RrRef.current = appendRollingRrIntervals(directH10RrRef.current, parsed.rrIntervalsMs);
    const hrv = computeHrvFromRr(directH10RrRef.current);
    const pmdStore = directH10PmdStoreRef.current;
    const sensorBatch = {
      ecg: pmdStore.pendingEcgSamples.splice(0),
      accelerometer: pmdStore.pendingAccelerometerSamples.splice(0),
    };
    const telemetry = {
      source: "direct_h10",
      sourceLabel: "Direct Polar H10",
      deviceName,
      measuredAt: receivedAt,
      receivedAt,
      heartRate: parsed.heartRate,
      currentHr: parsed.heartRate,
      hr: parsed.heartRate,
      rrIntervalsMs: parsed.rrIntervalsMs,
      hrv,
      multimodal: h10MultimodalRef.current,
      quality: {
        stale: false,
        ageMs: 0,
        rrCount: directH10RrRef.current.length,
        hrvQuality: hrv?.quality || "unavailable",
      },
    };

    const localTelemetry = deriveLiveHrTelemetry(telemetry, localHrDerivationRef.current);
    const latestAt = freshTelemetryTimestamp(latestHrRef.current, null) || 0;
    if (receivedAt >= latestAt) {
      latestHrRef.current = localTelemetry;
      setHrTelemetry(localTelemetry);
      if (isPhoneAcquisition() || phoneCaptureRef.current || !canUseServerPrediction(serverMonitoringSnapshotRef.current, localTelemetry)) {
        appendTelemetryPointRef.current(localTelemetry, latestEmgRef.current);
      }
    }

    setDirectH10Status((prev) => ({
      ...prev,
      connected: true,
      connecting: false,
      deviceName: telemetry.deviceName,
      message: parsed.rrIntervalsMs.length ? "Direct H10 HR + RR live" : "Direct H10 HR live; waiting for RR intervals",
      error: "",
      lastMessageAt: new Date(receivedAt).toISOString(),
      rrCount: directH10RrRef.current.length,
    }));

    // Android saves and sends the original packets natively, even while this screen is suspended.
    // Never send a second JS copy or replace the native receipt timestamp with screen wake-up time.
    if (canUseNativeAndroidBle()) return;
    const collector = getH10CollectorIdentity();
    fetch(apiUrl("/live-capture/hr-direct-h10/telemetry"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...telemetry,
        sensorBatch,
        collectorId: collector.id,
        collectorKind: collector.kind,
      }),
    })
      .then(async (response) => {
        if (!response.ok) {
          const text = await response.text();
          if (response.status === 404 && text.includes("Cannot POST /api/live-capture/hr-direct-h10/telemetry")) {
            throw new Error("Sarah server needs a restart to receive Direct H10 telemetry.");
          }
          throw new Error(text?.startsWith("<!DOCTYPE") ? "Direct H10 telemetry was rejected by the server." : text || "Direct H10 telemetry was rejected.");
        }
        const payload = await response.json();
        const enriched = payload?.hr?.latestTelemetry;
        if (!enriched) return;
        const incomingMeasuredAt = Number(enriched.measuredAt || 0);
        const currentMeasuredAt = Number(latestHrRef.current?.measuredAt || 0);
        if (incomingMeasuredAt < currentMeasuredAt) return;
        latestHrRef.current = enriched;
        setHrTelemetry(enriched);
      })
      .catch((error) => {
        setDirectH10Status((prev) => ({
          ...prev,
          error: error.message || String(error),
        }));
      });
  }, []);

  const appendTelemetryPoint = (nextHr = latestHrRef.current, nextEmg = latestEmgRef.current) => {
    const sampleAt = freshTelemetryTimestamp(nextHr, nextEmg);
    if (sampleAt == null) return;
    const key = phoneCaptureRef.current?.id || (liveSession?.active ? liveSession.activeSessionId : "passive");
    const observation = localObservationRef.current;
    const reset = observation.key !== key || sampleAt - observation.lastAt > 60000;
    if (reset || observation.startedAt == null) {
      localObservationRef.current = { key, startedAt: sampleAt, lastAt: sampleAt };
    } else {
      observation.lastAt = Math.max(observation.lastAt || 0, sampleAt);
    }
    setTelemetryHistory((previousHistory) => {
      const prev = reset ? [] : previousHistory;
      if (prev.at(-1)?.ts >= sampleAt) return prev;
      const point = makeTelemetryPoint(nextHr, nextEmg, {
        sampleAt,
        sessionTimeSec: key === "passive" ? Math.max(0, (sampleAt - localObservationRef.current.startedAt) / 1000) : getCurrentSessionTime(),
        howlIntensity: readHowlChannelIntensity(howlTelemetry, howlCommandForm.channel),
      });
      const previous = prev[prev.length - 1];
      const replaceCurrentBucket = Boolean(previous && Math.floor(point.ts / 1000) === Math.floor(previous.ts / 1000));
      const historyForPrediction = replaceCurrentBucket ? [...prev.slice(0, -1), point] : [...prev, point];
      const pointPrediction = computeLiveClimaxPrediction(nextHr, nextEmg, historyForPrediction, {
        sessionTimeSec: point.sessionTimeSec,
      });
      point.nearClimax = pointPrediction.nearClimax;
      point.recovery = pointPrediction.recovery;
      point.hrvSignal = pointPrediction.hrvSignal;
      point.plateau = pointPrediction.plateauScore;
      point.controllerConfidence = pointPrediction.controllerConfidence;
      point.physiologicalIntensity = pointPrediction.physiologicalIntensity;
      return historyForPrediction.slice(-MAX_TELEMETRY_POINTS);
    });
  };
  appendTelemetryPointRef.current = appendTelemetryPoint;

  const updateHrSourceSettings = useCallback((patch) => {
    setHrSourceSettings((prev) => {
      const next = { ...prev, ...patch };
      writeHrSourceSettings(next);
      return next;
    });
    setHrSourceError("");
  }, []);

  const applyHrSourceSettings = useCallback(async (settings) => {
    const resolvedSettings = settings || readHrSourceSettings();
    setHrSourceSaving(true);
    setHrSourceError("");
    if(isPhoneAcquisition()){setHrSourceSaving(false);return;}
    writeHrSourceSettings(resolvedSettings);
    try {
      const response = await fetch(apiUrl("/live-capture/hr-source"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: resolvedSettings.source,
          pulsoidToken: resolvedSettings.pulsoidToken,
          pulsoidMode: resolvedSettings.pulsoidMode,
        }),
      });
      const responseText = await response.text();
      const data = responseText ? JSON.parse(responseText) : {};
      if (!response.ok) {
        if (response.status === 404 && responseText.includes("Cannot POST /api/live-capture/hr-source")) {
          throw new Error("Sarah server needs a restart to load the new heart-rate source route.");
        }
        throw new Error(data.error || "Could not apply HR source.");
      }
      setStatus((prev) => ({ ...(prev || {}), hr: { ...(prev?.hr || {}), ...(data.hr || {}) } }));
    } catch (error) {
      const message = error instanceof SyntaxError
        ? "Sarah server returned an unexpected response. Restart the server and try again."
        : error.message || String(error);
      setHrSourceError(message);
    } finally {
      setHrSourceSaving(false);
    }
  }, []);

  const saveHowlControlSettings = useCallback(async (patch = {}) => {
    const nextSettings = { ...howlControlForm, ...patch };
    setHowlControlBusy("settings");
    setHowlError("");
    try {
      const response = await fetch(apiUrl("/howl/control/settings"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nextSettings),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not save Howl control settings.");
      setHowlControlForm((prev) => ({ ...prev, ...(data.settings || nextSettings) }));
      markHowlSettingsDirty(false);
      setHowlControlStatus(data.settings?.controlEnabled ? "Howl manual control enabled." : "Howl manual control disabled.");
      await refreshHowlTelemetry({ quiet: true, forceSettings: true });
      return data.settings;
    } catch (error) {
      setHowlError(error?.message || "Unable to save Howl control settings.");
      return null;
    } finally {
      setHowlControlBusy("");
    }
  }, [howlControlForm, markHowlSettingsDirty, refreshHowlTelemetry]);

  const testHowlConnection = useCallback(async () => {
    setHowlControlBusy("test");
    setHowlError("");
    setHowlControlStatus("");
    setHowlConnectionTest({ status: "testing", message: "Testing Howl /status..." });
    try {
      const response = await fetch(apiUrl("/howl/control/test"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(howlControlForm),
      });
      const responseText = await response.text();
      let data = {};
      try {
        data = responseText ? JSON.parse(responseText) : {};
      } catch {
        if (response.status === 404 || responseText.includes("Cannot POST /api/howl/control/test")) {
          throw new Error("Sarah server needs a restart to load the new Howl connection test route.");
        }
        throw new Error(responseText?.startsWith("<!DOCTYPE")
          ? "Sarah server returned an unexpected page instead of a Howl test result. Restart the server and try again."
          : responseText || "Howl connection test returned an unreadable response.");
      }
      if (!response.ok || data.ok === false) {
        throw new Error(data.message || data.error || "Howl connection test failed.");
      }
      setHowlConnectionTest({ status: "ok", message: "Howl connection works. Manual control can be enabled." });
      setHowlControlStatus("Howl /status responded successfully.");
      return data;
    } catch (error) {
      setHowlConnectionTest({ status: "error", message: error?.message || "Howl connection test failed." });
      setHowlError(error?.message || "Howl connection test failed.");
      return null;
    } finally {
      setHowlControlBusy("");
    }
  }, [howlControlForm]);

  const getCurrentSessionTime = useCallback(() => {
    const camera = phoneCaptureRef.current;
    if (camera) return Math.max(0, Math.floor((performance.now() - camera.startedPerfMs) / 1000));
    const startMs = Number(recording?.startedAtMs) || (liveSession?.startedAt ? new Date(liveSession.startedAt).getTime() : 0);
    if (!startMs || Number.isNaN(startMs)) return 0;
    return Math.max(0, Math.round((Date.now() - startMs) / 1000));
  }, [liveSession?.startedAt, recording?.startedAtMs]);

  const sendHowlControlCommand = useCallback(async (action = "set_state", extra = {}) => {
    setHowlControlBusy(action);
    setHowlError("");
    try {
      const payload = {
        action,
        ...howlCommandForm,
        ...extra,
        session: liveSession?.activeSessionId || activeSessionDoc?.id || null,
      };
      const response = await fetch(apiUrl("/howl/control"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Howl command was rejected.");
      setHowlControlStatus(data.dispatch?.message || "Howl command queued.");
      const refreshedHowlTelemetry = await refreshHowlTelemetry({ quiet: true });
      if (data.dispatch?.sent && !String(extra.reason || '').startsWith('sarah_auto_')
        && ['set_intensity', 'set_state', 'increment_power', 'decrement_power'].includes(action)) {
        const channels = payload.channel === 'all' ? ['a', 'b'] : [payload.channel || 'a'];
        for (const channel of channels) {
          const intensity = appliedHowlIntensity(data, channel);
          if (intensity != null) {
            howlChannelControllerRef.current[channel] = {
              ...createHowlPhysiologyControllerState(intensity),
              observedIntensity: intensity, manualFloor: intensity, expectedIntensity: intensity,
            };
          }
        }
        howlAutoCandidateRef.current = { key: '', since: 0, target: null };
      }
      if (action === "load_activity") {
        const requestedActivity = String(data?.command?.activity_name || extra.activityName || howlCommandForm.mode || "").toUpperCase();
        const confirmedActivity = String(
          data?.dispatch?.howl?.activity_name
          || refreshedHowlTelemetry?.activity_name
          || "",
        ).toUpperCase();
        if (!confirmedActivity || confirmedActivity !== requestedActivity) {
          setHowlActivitySync({
            status: "mismatch",
            name: confirmedActivity,
            message: confirmedActivity
              ? `Howl reports ${confirmedActivity}, not ${requestedActivity}.`
              : `Howl accepted the request but did not confirm ${requestedActivity} as loaded.`,
          });
          setHowlError("Howl activity could not be verified. Power readings may still be synchronized.");
        }
      }
      const eventSource = String(extra.reason || "").startsWith("voice_")
        ? "howl_voice_control"
        : String(extra.reason || "").startsWith("sarah_auto_")
          ? "howl_auto_control"
          : "howl_manual_control";
      const eventChannel = data?.command?.channel ?? extra.channel ?? howlCommandForm.channel;
      const appliedIntensityA = appliedHowlIntensity(data, "a", readHowlChannelIntensity(refreshedHowlTelemetry, "a"));
      const appliedIntensityB = appliedHowlIntensity(data, "b", readHowlChannelIntensity(refreshedHowlTelemetry, "b"));
      const sessionEvent = buildHowlSessionEvent({
          action,
          timeS: getCurrentSessionTime(),
          channel: eventChannel,
          intensity: appliedHowlIntensity(
            data,
            eventChannel,
            readHowlChannelIntensity(refreshedHowlTelemetry, eventChannel) ?? extra.intensity,
          ),
          intensityA: appliedIntensityA,
          intensityB: appliedIntensityB,
          requestedIntensity: data?.command?.intensity ?? extra.requestedIntensity ?? extra.intensity,
          activityName: data?.command?.activity_name ?? data?.command?.mode ?? extra.activityName ?? extra.mode ?? howlCommandForm.mode,
          activityDisplayName: data?.command?.activity_display_name ?? extra.activityDisplayName,
          waveform: data?.command?.waveform ?? extra.waveform ?? readHowlChannelText(refreshedHowlTelemetry, eventChannel, "waveform"),
          frequencyHz: data?.command?.frequency_hz ?? extra.frequency_hz ?? extra.frequencyHz ?? readHowlChannelNumber(refreshedHowlTelemetry, eventChannel, "frequency_hz"),
          source: eventSource,
          reason: extra.reason,
          controller: extra.controller,
        });
      if (sessionEvent) {
        appendLiveSessionEventsRef.current?.(sessionEvent)?.catch?.(() => {});
      }
      return data;
    } catch (error) {
      setHowlError(error?.message || "Unable to send Howl command.");
      return null;
    } finally {
      setHowlControlBusy("");
    }
  }, [
    activeSessionDoc?.id,
    getCurrentSessionTime,
    howlCommandForm,
    liveSession?.activeSessionId,
    refreshHowlTelemetry,
  ]);

  const sendHowlEmergencyStop = useCallback(async () => {
    setHowlControlBusy("emergency_stop");
    setHowlError("");
    try {
      const response = await fetch(apiUrl("/howl/control/emergency-stop"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: "all",
          session: liveSession?.activeSessionId || activeSessionDoc?.id || null,
          reason: "manual_live_capture_emergency_stop",
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Emergency stop was rejected.");
      setHowlCommandForm((prev) => ({ ...prev, intensity: 0, enabled: false }));
      setHowlControlForm((prev) => ({ ...prev, sarahAutoEnabled: false }));
      howlAutoCandidateRef.current = { key: "", since: 0, target: null };
      howlAutoLastActionRef.current = { at: Date.now(), intensity: 0, reason: "emergency_stop" };
      setHowlAutoStatus("Emergency stop sent. Automatic control is disarmed.");
      setHowlControlStatus(data.dispatch?.message || "Emergency stop queued.");
      await refreshHowlTelemetry({ quiet: true });
      const sessionEvent = buildHowlSessionEvent({
        action: "emergency_stop",
        timeS: getCurrentSessionTime(),
        channel: "all",
        intensity: 0,
        requestedIntensity: 0,
        intensityA: 0,
        intensityB: 0,
        source: "howl_emergency_stop",
        reason: "manual_live_capture_emergency_stop",
      });
      if (sessionEvent) appendLiveSessionEventsRef.current?.(sessionEvent)?.catch?.(() => {});
      return data;
    } catch (error) {
      setHowlError(error?.message || "Unable to send emergency stop.");
      return null;
    } finally {
      setHowlControlBusy("");
    }
  }, [activeSessionDoc?.id, getCurrentSessionTime, liveSession?.activeSessionId, refreshHowlTelemetry]);

  const runHowlVoiceCommand = useCallback(async (voiceCommand) => {
    if (!voiceCommand) return false;
    const manualControlEnabled = Boolean(howlControlForm.controlEnabled);
    const manualControlsUnlocked = manualControlEnabled && howlConnectionTest.status === "ok";
    if (voiceCommand.action === "emergency_stop") {
      setVoiceStatus(voiceCommand.status);
      await sendHowlEmergencyStop();
      setVoiceStatus("Sarah sent STOP HOWL NOW and disarmed automatic control.");
      return true;
    }

    if (!manualControlsUnlocked) {
      setVoiceStatus("Sarah heard the Howl command, but manual control is locked.");
      setVoiceError("Test the Howl connection, then enable manual control before using voice Howl commands.");
      return true;
    }

    setVoiceStatus(voiceCommand.status);
    const result = await sendHowlControlCommand(voiceCommand.action, voiceCommand.extra);
    if (result) {
      setVoiceStatus(voiceCommand.status || "Sarah sent the Howl command.");
      setVoiceError("");
    }
    return true;
  }, [howlConnectionTest.status, howlControlForm.controlEnabled, sendHowlControlCommand, sendHowlEmergencyStop]);

  const scheduleNativeH10Reconnect = useCallback(({ reason = "The H10 connection dropped." } = {}) => {
    if (!canUseNativeAndroidBle() || !directH10ReconnectEnabledRef.current || !readRememberedDirectH10Device()) return false;
    if (directH10ReconnectTimerRef.current) return true;

    const attempt = directH10ReconnectAttemptRef.current;
    if (attempt >= DIRECT_H10_RECONNECT_DELAYS_MS.length) {
      setDirectH10Status((prev) => ({
        ...prev,
        connected: false,
        connecting: false,
        message: "Automatic H10 reconnect paused",
        error: reason,
      }));
      setHrLossDialog({
        title: "H10 needs attention",
        message: `${reason} Automatic reconnect was unable to restore the saved strap. Wake or moisten the strap, then tap Reconnect H10.`,
        reconnecting: false,
      });
      return false;
    }

    const delayMs = DIRECT_H10_RECONNECT_DELAYS_MS[attempt];
    directH10ReconnectAttemptRef.current = attempt + 1;
    setHrLossDialog(null);
    setDirectH10Status((prev) => ({
      ...prev,
      connected: false,
      connecting: false,
      message: `Reconnecting saved H10 (attempt ${attempt + 1})`,
      error: "",
    }));
    directH10ReconnectTimerRef.current = window.setTimeout(async () => {
      directH10ReconnectTimerRef.current = null;
      if (!directH10ReconnectEnabledRef.current) return;
      if ((await NativeH10.status().catch(() => null))?.enabled) return;
      const current = directH10StatusRef.current || {};
      const lastPacketMs = timestampMs(current.lastMessageAt);
      const hasFreshPacket = current.connected && Number.isFinite(lastPacketMs) && Date.now() - lastPacketMs <= 9000;
      if (current.connecting || hasFreshPacket) return;
      directH10ConnectRef.current?.({ autoReconnect: true }).catch(() => {
        // connectDirectH10 records the specific error and schedules the next attempt.
      });
    }, delayMs);
    return true;
  }, []);

  const handleH10PmdControl = useCallback((value) => {
    const response = parseH10PmdControlResponse(value);
    if (!response) return;
    const store = directH10PmdStoreRef.current;
    store.diagnostics.controlResponses = [
      ...store.diagnostics.controlResponses,
      { ...response, at: new Date().toISOString() },
    ].slice(-16);
    const streamActive = isH10PmdStreamActiveResponse(response);
    const waiterKey = `${response.command}:${response.measurement}`;
    const waiter = directH10PmdControlWaitersRef.current.get(waiterKey);
    if (waiter) {
      directH10PmdControlWaitersRef.current.delete(waiterKey);
      window.clearTimeout(waiter.timerId);
      waiter.resolve(response);
    }
    const streamName = response.measurement === 0 ? "ECG" : response.measurement === 2 ? "accelerometer" : "PMD";
    setDirectH10Status((previous) => ({
      ...previous,
      pmdActive: previous.pmdActive,
      pmdMessage: streamActive
        ? `${streamName} start accepted; awaiting sensor samples${response.status === 6 ? " (stream was already active)" : ""}`
        : `${streamName} raw stream unavailable (PMD status ${response.status})`,
    }));
  }, []);

  useEffect(() => {
    let active = true;
    loadSyncedLiveCueCustomization().then((customization) => {
      if (!active) return;
      setLiveCueSettings((previous) => ({
        ...previous,
        customPhrases: customization.phrases,
        customInstructions: customization.instructions,
      }));
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!restoredLaunchProfileRef.current) return;
    const saved = saveLiveCaptureLaunchProfile({
      ...readLiveCaptureLaunchProfile(),
      livePhysiologyCuesEnabled: liveCueSettings.enabled,
      cueStyle: liveCueSettings.style,
      cueVolume: liveCueSettings.volume,
      cuePan: liveCueSettings.pan,
      mediaDucking: liveCueSettings.mediaDucking,
    });
    setLaunchProfile(saved);
  }, [liveCueSettings.enabled, liveCueSettings.mediaDucking, liveCueSettings.pan, liveCueSettings.style, liveCueSettings.volume]);

  const waitForH10PmdControlResponse = useCallback((measurement, command = 2, timeoutMs = 5000) => new Promise((resolve, reject) => {
    const waiterKey = `${command}:${measurement}`;
    const previous = directH10PmdControlWaitersRef.current.get(waiterKey);
    if (previous) {
      window.clearTimeout(previous.timerId);
      previous.reject(new Error("H10 PMD command superseded"));
    }
    const timerId = window.setTimeout(() => {
      directH10PmdControlWaitersRef.current.delete(waiterKey);
      reject(new Error(`H10 PMD ${measurement === 0 ? "ECG" : "accelerometer"} ${command === 3 ? "stop" : "start"} response timed out`));
    }, timeoutMs);
    directH10PmdControlWaitersRef.current.set(waiterKey, { resolve, reject, timerId });
  }), []);

  const waitForH10PmdStreamSamples = useCallback(async (stream, timeoutMs = 7000) => {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const store = directH10PmdStoreRef.current;
      const samples = stream === "ecg" ? store.ecgSamples : store.accelerometerSamples;
      if (samples.length > 0) return true;
      await wait(200);
    }
    const store = directH10PmdStoreRef.current;
    throw new Error(`H10 PMD ${stream} start was accepted but delivered no samples (ECG ${store.ecgSamples.length}, accelerometer ${store.accelerometerSamples.length})`);
  }, []);

  const waitForH10PmdSamples = useCallback(async (timeoutMs = 7000) => {
    await Promise.all([
      waitForH10PmdStreamSamples("ecg", timeoutMs),
      waitForH10PmdStreamSamples("accelerometer", timeoutMs),
    ]);
    return true;
  }, [waitForH10PmdStreamSamples]);

  const startNativeH10Pmd = useCallback(async (deviceId) => {
    await NativeH10.stopNotifications(deviceId, H10_PMD_SERVICE_UUID, H10_PMD_DATA_UUID).catch(() => {});
    await NativeH10.stopNotifications(deviceId, H10_PMD_SERVICE_UUID, H10_PMD_CONTROL_UUID).catch(() => {});
    directH10PmdNativeActiveRef.current = false;
    directH10PmdStoreRef.current = createH10PmdStore();
    await NativeH10.startNotifications(
      deviceId,
      H10_PMD_SERVICE_UUID,
      H10_PMD_CONTROL_UUID,
      handleH10PmdControl,
      { timeout: 12000 },
    );
    await NativeH10.startNotifications(
      deviceId,
      H10_PMD_SERVICE_UUID,
      H10_PMD_DATA_UUID,
      handleH10PmdData,
      { timeout: 12000 },
    );
    await wait(300);
    directH10PmdStoreRef.current.diagnostics.startedAt = new Date().toISOString();
    const resetMeasurement = async (measurement, command) => {
      const responsePromise = waitForH10PmdControlResponse(measurement, 3, 2500);
      await Promise.all([
        NativeH10.write(deviceId, H10_PMD_SERVICE_UUID, H10_PMD_CONTROL_UUID, commandDataView(command), { timeout: 5000 }),
        responsePromise,
      ]).catch(() => {});
    };
    await resetMeasurement(0, H10_ECG_STOP_COMMAND);
    await resetMeasurement(2, H10_ACCELEROMETER_STOP_COMMAND);
    // The H10 can acknowledge STOP before its PMD state transition has settled.
    await wait(350);
    const startMeasurement = async ({ measurement, name, command, stopCommand, stream }) => {
      let lastError = null;
      for (let attempt = 1; attempt <= 2; attempt += 1) {
        directH10PmdStoreRef.current.diagnostics[`${stream}Attempts`] = attempt;
        try {
          const responsePromise = waitForH10PmdControlResponse(measurement, 2, 7000);
          const [, response] = await Promise.all([
            NativeH10.write(deviceId, H10_PMD_SERVICE_UUID, H10_PMD_CONTROL_UUID, commandDataView(command), { timeout: 12000 }),
            responsePromise,
          ]);
          if (!isH10PmdStreamActiveResponse(response)) {
            throw new Error(`H10 rejected ${name}: ${describeH10PmdStatus(response.status)} (status ${response.status})`);
          }
          await waitForH10PmdStreamSamples(stream, 6000);
          return { ok: true, attempts: attempt };
        } catch (error) {
          lastError = error;
          if (attempt < 2) {
            await NativeH10.write(deviceId, H10_PMD_SERVICE_UUID, H10_PMD_CONTROL_UUID, commandDataView(stopCommand), { timeout: 5000 }).catch(() => {});
            await wait(500);
          }
        }
      }
      return { ok: false, attempts: 2, error: lastError?.message || String(lastError) };
    };
    // Motion is the most important raw stream for live interpretation, so bring
    // it up and prove samples first. ECG is then added independently; failure
    // of one stream must not tear down the other.
    setDirectH10Status((previous) => ({ ...previous, pmdActive: false, pmdMessage: "Starting and verifying H10 chest motion" }));
    const accelerometerResult = await startMeasurement({
      measurement: 2,
      name: "accelerometer stream",
      command: H10_ACCELEROMETER_START_COMMAND,
      stopCommand: H10_ACCELEROMETER_STOP_COMMAND,
      stream: "accelerometer",
    });
    setDirectH10Status((previous) => ({
      ...previous,
      pmdActive: accelerometerResult.ok,
      pmdMessage: accelerometerResult.ok ? "Chest motion verified; starting ECG" : `Chest motion failed after retry: ${accelerometerResult.error}`,
    }));
    const ecgResult = await startMeasurement({
      measurement: 0,
      name: "ECG stream",
      command: H10_ECG_START_COMMAND,
      stopCommand: H10_ECG_STOP_COMMAND,
      stream: "ecg",
    });
    const anyStreamActive = accelerometerResult.ok || ecgResult.ok;
    directH10PmdNativeActiveRef.current = anyStreamActive;
    if (!anyStreamActive) {
      throw new Error(`H10 raw streams failed after independent retries. Motion: ${accelerometerResult.error}. ECG: ${ecgResult.error}`);
    }
    const pmdMessage = accelerometerResult.ok && ecgResult.ok
      ? "ECG + chest motion verified with real samples"
      : accelerometerResult.ok
        ? `Chest motion verified; ECG unavailable after retry: ${ecgResult.error}`
        : `ECG verified; chest motion unavailable after retry: ${accelerometerResult.error}`;
    setDirectH10Status((previous) => ({ ...previous, pmdActive: true, pmdMessage }));
    return { accelerometer: accelerometerResult, ecg: ecgResult };
  }, [handleH10PmdControl, handleH10PmdData, waitForH10PmdControlResponse, waitForH10PmdStreamSamples]);

  const startBrowserH10Pmd = useCallback(async (device) => {
    const server = device?.gatt;
    if (!server?.connected) throw new Error("H10 GATT disconnected before PMD setup");
    const previous = directH10PmdBrowserRef.current;
    if (previous) {
      await previous.control?.writeValueWithResponse?.(H10_ECG_STOP_COMMAND).catch?.(() => {});
      await previous.control?.writeValueWithResponse?.(H10_ACCELEROMETER_STOP_COMMAND).catch?.(() => {});
      previous.control?.removeEventListener?.("characteristicvaluechanged", previous.controlHandler);
      previous.data?.removeEventListener?.("characteristicvaluechanged", previous.dataHandler);
      await previous.data?.stopNotifications?.().catch?.(() => {});
      await previous.control?.stopNotifications?.().catch?.(() => {});
      directH10PmdBrowserRef.current = null;
    }
    directH10PmdStoreRef.current = createH10PmdStore();
    const service = await withTimeout(server.getPrimaryService(H10_PMD_SERVICE_UUID), 12000, "Timed out opening H10 PMD service.");
    const control = await withTimeout(service.getCharacteristic(H10_PMD_CONTROL_UUID), 12000, "Timed out opening H10 PMD control.");
    const data = await withTimeout(service.getCharacteristic(H10_PMD_DATA_UUID), 12000, "Timed out opening H10 PMD data.");
    const controlHandler = (event) => handleH10PmdControl(event.target.value);
    const dataHandler = (event) => handleH10PmdData(event.target.value);
    control.addEventListener("characteristicvaluechanged", controlHandler);
    data.addEventListener("characteristicvaluechanged", dataHandler);
    await withTimeout(control.startNotifications(), 12000, "Timed out starting H10 PMD control notifications.");
    await withTimeout(data.startNotifications(), 12000, "Timed out starting H10 PMD data notifications.");
    directH10PmdBrowserRef.current = { control, data, controlHandler, dataHandler };
    await wait(300);
    directH10PmdStoreRef.current.diagnostics.startedAt = new Date().toISOString();
    const resetMeasurement = async (measurement, command) => {
      const responsePromise = waitForH10PmdControlResponse(measurement, 3, 2500);
      await Promise.all([
        control.writeValueWithResponse(command),
        responsePromise,
      ]).catch(() => {});
    };
    await resetMeasurement(0, H10_ECG_STOP_COMMAND);
    await resetMeasurement(2, H10_ACCELEROMETER_STOP_COMMAND);
    await wait(350);
    const startMeasurement = async ({ measurement, name, command, stopCommand, stream }) => {
      let lastError = null;
      for (let attempt = 1; attempt <= 2; attempt += 1) {
        directH10PmdStoreRef.current.diagnostics[`${stream}Attempts`] = attempt;
        try {
          const responsePromise = waitForH10PmdControlResponse(measurement, 2, 7000);
          const [, response] = await Promise.all([
            control.writeValueWithResponse(command),
            responsePromise,
          ]);
          if (!isH10PmdStreamActiveResponse(response)) {
            throw new Error(`H10 rejected ${name}: ${describeH10PmdStatus(response.status)} (status ${response.status})`);
          }
          await waitForH10PmdStreamSamples(stream, 6000);
          return { ok: true, attempts: attempt };
        } catch (error) {
          lastError = error;
          if (attempt < 2) {
            await control.writeValueWithResponse(stopCommand).catch(() => {});
            await wait(500);
          }
        }
      }
      return { ok: false, attempts: 2, error: lastError?.message || String(lastError) };
    };
    setDirectH10Status((previous) => ({ ...previous, pmdActive: false, pmdMessage: "Starting and verifying H10 chest motion" }));
    const accelerometerResult = await startMeasurement({
      measurement: 2,
      name: "accelerometer stream",
      command: H10_ACCELEROMETER_START_COMMAND,
      stopCommand: H10_ACCELEROMETER_STOP_COMMAND,
      stream: "accelerometer",
    });
    setDirectH10Status((previous) => ({
      ...previous,
      pmdActive: accelerometerResult.ok,
      pmdMessage: accelerometerResult.ok ? "Chest motion verified; starting ECG" : `Chest motion failed after retry: ${accelerometerResult.error}`,
    }));
    const ecgResult = await startMeasurement({
      measurement: 0,
      name: "ECG stream",
      command: H10_ECG_START_COMMAND,
      stopCommand: H10_ECG_STOP_COMMAND,
      stream: "ecg",
    });
    const anyStreamActive = accelerometerResult.ok || ecgResult.ok;
    if (!anyStreamActive) {
      throw new Error(`H10 raw streams failed after independent retries. Motion: ${accelerometerResult.error}. ECG: ${ecgResult.error}`);
    }
    const pmdMessage = accelerometerResult.ok && ecgResult.ok
      ? "ECG + chest motion verified with real samples"
      : accelerometerResult.ok
        ? `Chest motion verified; ECG unavailable after retry: ${ecgResult.error}`
        : `ECG verified; chest motion unavailable after retry: ${accelerometerResult.error}`;
    setDirectH10Status((previous) => ({ ...previous, pmdActive: true, pmdMessage }));
    return { accelerometer: accelerometerResult, ecg: ecgResult };
  }, [handleH10PmdControl, handleH10PmdData, waitForH10PmdControlResponse, waitForH10PmdStreamSamples]);

  const verifyDirectH10Pmd = useCallback(async () => {
    const store = directH10PmdStoreRef.current;
    if (store.ecgSamples.length > 0 && store.accelerometerSamples.length > 0) return true;
    if (directH10PmdVerificationRef.current) return directH10PmdVerificationRef.current;

    const verification = (async () => {
      const updatePmdStatus = (patch) => {
        const next = { ...(directH10StatusRef.current || {}), ...patch };
        directH10StatusRef.current = next;
        setDirectH10Status(next);
      };
      updatePmdStatus({
        pmdActive: false,
        pmdMessage: "Retrying raw H10 ECG and accelerometer streams before capture",
      });
      try {
        const nativeDeviceId = directH10NativeDeviceIdRef.current;
        const browserDevice = directH10DeviceRef.current;
        let result;
        if (nativeDeviceId) {
          result = await startNativeH10Pmd(nativeDeviceId);
        } else if (browserDevice?.gatt?.connected) {
          result = await startBrowserH10Pmd(browserDevice);
        } else {
          throw new Error("H10 heart-rate link exists without an active PMD-capable GATT connection");
        }
        return Boolean(result?.accelerometer?.ok || result?.ecg?.ok);
      } catch (error) {
        const message = `HR/RR live; raw ECG/motion unavailable after retry: ${error?.message || error}`;
        updatePmdStatus({
          pmdActive: false,
          pmdMessage: message,
        });
        throw new Error(message);
      } finally {
        directH10PmdVerificationRef.current = null;
      }
    })();
    directH10PmdVerificationRef.current = verification;
    return verification;
  }, [startBrowserH10Pmd, startNativeH10Pmd]);

  const disconnectDirectH10 = useCallback(async ({ updateStatus = true, preserveAutoReconnect = false, releaseOwnership = true } = {}) => {
    if (!preserveAutoReconnect) {
      directH10ReconnectEnabledRef.current = false;
      if (directH10ReconnectTimerRef.current) {
        window.clearTimeout(directH10ReconnectTimerRef.current);
        directH10ReconnectTimerRef.current = null;
      }
    }
    directH10IntentionalDisconnectRef.current = true;
    const nativeDeviceId = directH10NativeDeviceIdRef.current;
    if (canUseNativeAndroidBle() && !nativeDeviceId) await NativeH10.disconnect();
    if (nativeDeviceId) {
      if (directH10PmdNativeActiveRef.current) {
        await NativeH10.write(nativeDeviceId, H10_PMD_SERVICE_UUID, H10_PMD_CONTROL_UUID, commandDataView(H10_ECG_STOP_COMMAND), { timeout: 3000 }).catch(() => {});
        await NativeH10.write(nativeDeviceId, H10_PMD_SERVICE_UUID, H10_PMD_CONTROL_UUID, commandDataView(H10_ACCELEROMETER_STOP_COMMAND), { timeout: 3000 }).catch(() => {});
        await NativeH10.stopNotifications(nativeDeviceId, H10_PMD_SERVICE_UUID, H10_PMD_DATA_UUID).catch(() => {});
        await NativeH10.stopNotifications(nativeDeviceId, H10_PMD_SERVICE_UUID, H10_PMD_CONTROL_UUID).catch(() => {});
      }
      try {
        await NativeH10.stopNotifications(nativeDeviceId, HEART_RATE_SERVICE_UUID, HEART_RATE_MEASUREMENT_UUID);
      } catch {
        // Native BLE notifications may already be stopped.
      }
      try {
        await NativeH10.disconnect(nativeDeviceId);
      } catch {
        // Native BLE may already be disconnected.
      }
    }

    const browserPmd = directH10PmdBrowserRef.current;
    if (browserPmd) {
      await browserPmd.control?.writeValueWithResponse?.(H10_ECG_STOP_COMMAND).catch?.(() => {});
      await browserPmd.control?.writeValueWithResponse?.(H10_ACCELEROMETER_STOP_COMMAND).catch?.(() => {});
      browserPmd.control?.removeEventListener?.("characteristicvaluechanged", browserPmd.controlHandler);
      browserPmd.data?.removeEventListener?.("characteristicvaluechanged", browserPmd.dataHandler);
      await browserPmd.data?.stopNotifications?.().catch?.(() => {});
      await browserPmd.control?.stopNotifications?.().catch?.(() => {});
    }

    const characteristic = directH10CharacteristicRef.current;
    const handler = directH10NotificationHandlerRef.current;
    if (characteristic && handler) {
      try {
        characteristic.removeEventListener("characteristicvaluechanged", handler);
      } catch {
        // Ignore stale browser BLE listener cleanup.
      }
      try {
        await characteristic.stopNotifications();
      } catch {
        // Some browsers throw if notifications already stopped.
      }
    }

    const device = directH10DeviceRef.current;
    if (device?.gatt?.connected) {
      try {
        device.gatt.disconnect();
      } catch {
        // The disconnected event will settle visible state when available.
      }
    }

    directH10CharacteristicRef.current = null;
    directH10NotificationHandlerRef.current = null;
    directH10DeviceRef.current = null;
    directH10NativeDeviceIdRef.current = "";
    directH10TransportRef.current = "";
    directH10RrRef.current = [];
    directH10PmdNativeActiveRef.current = false;
    directH10PmdBrowserRef.current = null;
    directH10PmdStoreRef.current = createH10PmdStore();
    directH10PmdControlWaitersRef.current.forEach((waiter) => {
      window.clearTimeout(waiter.timerId);
      waiter.reject(new Error("H10 disconnected"));
    });
    directH10PmdControlWaitersRef.current.clear();
    h10MultimodalRef.current = emptyH10MultimodalSnapshot();
    setH10Multimodal(emptyH10MultimodalSnapshot());
    if (updateStatus) {
      setDirectH10Status((prev) => ({
        ...prev,
        connected: false,
        connecting: false,
        message: "Direct H10 disconnected",
        error: "",
        rrCount: 0,
        pmdActive: false,
        pmdMessage: "Raw ECG + motion stopped",
      }));
    }
    if (releaseOwnership) releaseH10Collector();
    window.setTimeout(() => {
      directH10IntentionalDisconnectRef.current = false;
    }, 1500);
  }, []);

  const connectDirectH10 = useCallback(async (options = {}) => {
    const autoReconnect = options?.autoReconnect === true;
    const forcePicker = options?.forcePicker === true;
    if (hrSourceSettings.source !== "direct_h10") {
      setDirectH10Status((prev) => ({
        ...prev,
        error: "Switch to Direct Polar H10 and apply it first.",
      }));
      return;
    }
    const useNativeAndroidBle = canUseNativeAndroidBle();
    if (isAndroidRuntime() && !useNativeAndroidBle) {
      setDirectH10Status((prev) => ({
        ...prev,
        connected: false,
        connecting: false,
        message: "Native BLE needed for Android H10.",
        error: "Direct H10 browser Bluetooth is disabled on Android because it can crash during BLE connect. Use the installed Sarah app for native H10, or Pulsoid in mobile Chrome.",
      }));
      return;
    }
    if (useNativeAndroidBle) {
      if (!autoReconnect) directH10ReconnectAttemptRef.current = 0;
      directH10ReconnectEnabledRef.current = true;
      if (directH10ReconnectTimerRef.current) {
        window.clearTimeout(directH10ReconnectTimerRef.current);
        directH10ReconnectTimerRef.current = null;
      }
      setDirectH10Status((prev) => ({
        ...prev,
        connecting: true,
        error: "",
        message: autoReconnect
          ? "Reconnecting the saved Polar H10."
          : readRememberedDirectH10Device() && !forcePicker
            ? "Connecting the saved Polar H10."
            : "Opening Android BLE picker for Polar H10.",
      }));

      try {
        await disconnectDirectH10({ updateStatus: false, preserveAutoReconnect: true, releaseOwnership: false });
        await claimH10Collector();
        const device = await getNativeDirectH10Device({
          preferSaved: !forcePicker,
          forcePicker,
          silent: autoReconnect,
        });
        rememberDirectH10Device(device);
        const deviceName = device?.name || "Polar H10";
        directH10TransportRef.current = "native";
        directH10NativeDeviceIdRef.current = device.deviceId;
        directH10DeviceRef.current = device;


        setDirectH10Status((prev) => ({
          ...prev,
          connecting: true,
          deviceName,
          message: "Opening native H10 heart-rate service.",
          error: "",
        }));

        // Clear stale Android GATT state before opening a fresh connection to the remembered ID.
        directH10IntentionalDisconnectRef.current = true;
        await NativeH10.disconnect(device.deviceId).catch(() => {});
        await wait(250);
        directH10IntentionalDisconnectRef.current = false;
        await NativeH10.configure({
          endpoint: new URL(apiUrl("/live-capture/hr-direct-h10/telemetry"), window.location.href).href,
          collectorId: getH10CollectorIdentity().id,
          deviceName,
        });
        await NativeH10.connect(device.deviceId);
        await NativeH10.startNotifications(
          device.deviceId,
          HEART_RATE_SERVICE_UUID,
          HEART_RATE_MEASUREMENT_UUID,
          (value) => publishDirectH10Measurement({ ...parseHeartRateMeasurement(value), receivedAt: value.receivedAt }, deviceName),
          { timeout: 12000 },
        );
        startNativeH10Pmd(device.deviceId).catch((error) => {
          setDirectH10Status((previous) => ({
            ...previous,
            pmdActive: false,
            pmdMessage: `HR/RR live; raw ECG/motion unavailable: ${error?.message || error}`,
          }));
        });

        setDirectH10Status((prev) => ({
          ...prev,
          connected: true,
          connecting: false,
          deviceName,
          message: "Native Direct H10 connected. Waiting for first HR packet.",
          error: "",
        }));
        setHrLossDialog(null);
      } catch (error) {
        const message = friendlyDirectH10Error(error);
        directH10NativeDeviceIdRef.current = "";
        directH10TransportRef.current = "";
        directH10DeviceRef.current = null;
        directH10RrRef.current = [];
        setDirectH10Status((prev) => ({
          ...prev,
          connected: false,
          connecting: false,
          message: "Direct H10 not connected",
          error: message,
        }));
        if (directH10ReconnectEnabledRef.current && readRememberedDirectH10Device()) {
          scheduleNativeH10Reconnect({ reason: message });
        }
      }
      return;
    }
    if (!navigator.bluetooth) {
      const origin = typeof window !== "undefined" ? window.location.origin : "unknown origin";
      const secureContext = typeof window !== "undefined" ? window.isSecureContext : false;
      const desktopPlatform = window?.sarahDesktop?.platform;
      setDirectH10Status((prev) => ({
        ...prev,
        error: desktopPlatform
          ? `Sarah ${desktopPlatform} does not expose Web Bluetooth at ${origin} (secure context: ${secureContext ? "yes" : "no"}). Install the latest desktop package and restart Sarah completely.`
          : "This browser does not expose Web Bluetooth. Use Chrome/Edge on localhost, or use Pulsoid in the installed Android app.",
      }));
      return;
    }

    setDirectH10Status((prev) => ({
      ...prev,
      connecting: true,
      error: "",
      message: autoReconnect
        ? "Trying to reconnect the saved H10 permission."
        : "Opening the browser Bluetooth picker. Select the Polar H10, even if Windows already says paired.",
    }));

    try {
      const devicePromise = getDirectH10Device({ preferSaved: autoReconnect, silent: autoReconnect });
      await disconnectDirectH10({ updateStatus: false, releaseOwnership: false });
      await claimH10Collector();
      const device = await devicePromise;
      directH10DeviceRef.current = device;
      const handleDisconnected = () => {
        const intentionalDisconnect = directH10IntentionalDisconnectRef.current;
        directH10IntentionalDisconnectRef.current = false;
        directH10CharacteristicRef.current = null;
        directH10NotificationHandlerRef.current = null;
        directH10DeviceRef.current = null;
        directH10RrRef.current = [];
        if (!intentionalDisconnect) {
          setHrLossDialog({
            title: "H10 disconnected",
            message: "The browser BLE connection dropped. Tap Reconnect H10 if it does not resume on its own.",
            reconnecting: false,
          });
        }
        setDirectH10Status((prev) => ({
          ...prev,
          connected: false,
          connecting: false,
          message: "Direct H10 disconnected",
          rrCount: 0,
        }));
      };
      device.addEventListener("gattserverdisconnected", handleDisconnected, { once: true });

      setDirectH10Status((prev) => ({
        ...prev,
        connecting: true,
        deviceName: device.name || "Polar H10",
        message: "Opening H10 heart-rate service.",
        error: "",
      }));

      const characteristic = await getHeartRateMeasurementCharacteristic(device);
      directH10CharacteristicRef.current = characteristic;

      const handleMeasurement = (event) => {
        const parsed = parseHeartRateMeasurement(event.target.value);
        publishDirectH10Measurement(parsed, device.name || "Polar H10");
      };

      directH10NotificationHandlerRef.current = handleMeasurement;
      characteristic.addEventListener("characteristicvaluechanged", handleMeasurement);
      await withTimeout(
        characteristic.startNotifications(),
        12000,
        "Timed out starting H10 heart-rate notifications.",
      );
      startBrowserH10Pmd(device).catch((error) => {
        setDirectH10Status((previous) => ({
          ...previous,
          pmdActive: false,
          pmdMessage: `HR/RR live; raw ECG/motion unavailable: ${error?.message || error}`,
        }));
      });
      setDirectH10Status((prev) => ({
        ...prev,
        connected: true,
        connecting: false,
        deviceName: device.name || "Polar H10",
        message: "Direct H10 connected. Waiting for first HR packet.",
        error: "",
      }));
    } catch (error) {
      const message = friendlyDirectH10Error(error);
      if (autoReconnect) {
        setHrLossDialog({
          title: "H10 needs a tap",
          message,
          reconnecting: false,
        });
      }
      setDirectH10Status((prev) => ({
        ...prev,
        connected: false,
        connecting: false,
        message: "Direct H10 not connected",
        error: message,
      }));
    }
  }, [disconnectDirectH10, hrSourceSettings.source, publishDirectH10Measurement, scheduleNativeH10Reconnect, startBrowserH10Pmd, startNativeH10Pmd]);

  useEffect(() => {
    directH10ConnectRef.current = connectDirectH10;
    return () => {
      if (directH10ConnectRef.current === connectDirectH10) directH10ConnectRef.current = null;
    };
  }, [connectDirectH10]);

  useEffect(() => {
    if(isNativeSarah()&&!isPhoneAcquisition())return;
    if (hrSourceSettings.source !== "direct_h10") {
      directH10ReconnectEnabledRef.current = false;
      directH10AutoConnectStartedRef.current = false;
      if (directH10ReconnectTimerRef.current) {
        window.clearTimeout(directH10ReconnectTimerRef.current);
        directH10ReconnectTimerRef.current = null;
      }
      return undefined;
    }

    directH10ReconnectEnabledRef.current = true;
    if (!canUseNativeAndroidBle() || !readRememberedDirectH10Device()) return undefined;

    let mounted = true;
    let appStateHandle = null;
    const reconnectRememberedH10 = async () => {
      if (!mounted || document.visibilityState === "hidden") return;
      const native = await NativeH10.status().catch(() => null);
      if (!mounted || native?.enabled) return; // Native watchdog owns reconnect, including in background.
      const now = Date.now();
      const current = directH10StatusRef.current || {};
      const lastPacketMs = timestampMs(current.lastMessageAt);
      const hasFreshPacket = current.connected && Number.isFinite(lastPacketMs) && Date.now() - lastPacketMs <= 9000;
      if (current.connecting || hasFreshPacket) return;
      if (now - directH10ForegroundReconnectCooldownRef.current < 12000) return;
      directH10ForegroundReconnectCooldownRef.current = now;
      scheduleNativeH10Reconnect({ reason: "Restoring the remembered Polar H10 connection." });
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") reconnectRememberedH10();
    };

    if (!directH10AutoConnectStartedRef.current) {
      directH10AutoConnectStartedRef.current = true;
      window.setTimeout(reconnectRememberedH10, 500);
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    import("@capacitor/app")
      .then(({ App: CapacitorApp }) => CapacitorApp?.addListener?.("appStateChange", ({ isActive } = {}) => {
        if (isActive) reconnectRememberedH10();
      }))
      .then((handle) => {
        appStateHandle = handle;
      })
      .catch(() => {});

    return () => {
      mounted = false;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      appStateHandle?.remove?.();
    };
  }, [hrSourceSettings.source, scheduleNativeH10Reconnect]);

  useEffect(() => {
    if (hrSourceSettings.source !== "direct_h10") return undefined;
    const timer = window.setInterval(() => {
      const serverDirect = status?.hr?.directH10 || {};
      const sourceStatus = status?.hr?.sourceStatus || {};
      const lastMessageAt = directH10Status.lastMessageAt || serverDirect.lastMessageAt || sourceStatus.lastMessageAt;
      const lastMs = timestampMs(lastMessageAt);
      const connectedFlag = Boolean(directH10Status.connected || serverDirect.connected || sourceStatus.connected);
      const signalLost = serverDirect.error && /signal lost|no hr packets/i.test(serverDirect.error);
      const sharedSample = latestHrRef.current || hrTelemetry || status?.hr?.latestTelemetry;
      const sharedHr = readNumber(sharedSample?.currentHr, sharedSample?.hr, sharedSample?.heartRate);
      const sharedStamp = sharedSample?.engineReceivedAt || sharedSample?.receivedAt || sharedSample?.lastMessageAt || sharedSample?.measuredAt || sharedSample?.source_at;
      const sharedAgeMs = sharedStamp ? Date.now() - timestampMs(sharedStamp) : NaN;
      const sharedHrRecent = sharedHr != null
        && Number.isFinite(sharedAgeMs)
        && sharedAgeMs >= -5000
        && sharedAgeMs <= SHARED_HR_PACKET_STALE_MS;

      if (sharedHrRecent) {
        directH10ReconnectAttemptRef.current = 0;
        setHrLossDialog((prev) => (prev?.title === "H10 signal lost" ? null : prev));
        return;
      }

      if (signalLost) {
        setHrLossDialog((prev) => prev || {
          title: "H10 signal lost",
          message: serverDirect.error,
          reconnecting: false,
        });
      }

      if (!connectedFlag || !Number.isFinite(lastMs)) return;
      const ageMs = Date.now() - lastMs;
      if (ageMs <= 9000) {
        directH10ReconnectAttemptRef.current = 0;
        return;
      }

      const nativeAndroidBle = canUseNativeAndroidBle();
      if (nativeAndroidBle) {
        setHrLossDialog(null);
      } else {
        setHrLossDialog({
          title: "H10 signal lost",
          message: `No heart-rate packet has arrived for ${Math.round(ageMs / 1000)} seconds. Sarah will try the saved H10 once; tap reconnect if Chrome needs permission again.`,
          reconnecting: directH10ReconnectAttemptRef.current < 2,
        });
      }
      setDirectH10Status((prev) => ({
        ...prev,
        connected: false,
        error: "Direct H10 signal lost - no HR packets received recently.",
        message: nativeAndroidBle ? "H10 signal stale; reconnecting saved strap." : "Trying to reconnect Direct H10.",
      }));

      if (nativeAndroidBle) {
        scheduleNativeH10Reconnect({ reason: `No heart-rate packet arrived for ${Math.round(ageMs / 1000)} seconds.` });
      } else if (directH10ReconnectAttemptRef.current < 2) {
        directH10ReconnectAttemptRef.current += 1;
        connectDirectH10({ autoReconnect: true }).catch(() => {
          // Visible state is already updated by connectDirectH10.
        });
      }
    }, 2500);
    return () => window.clearInterval(timer);
  }, [
    connectDirectH10,
    directH10Status.connected,
    directH10Status.lastMessageAt,
    hrTelemetry,
    hrSourceSettings.source,
    scheduleNativeH10Reconnect,
    status?.hr?.directH10?.connected,
    status?.hr?.directH10?.error,
    status?.hr?.directH10?.lastMessageAt,
    status?.hr?.latestTelemetry,
    status?.hr?.sourceStatus?.connected,
    status?.hr?.sourceStatus?.lastMessageAt,
  ]);

  const forgetDirectH10 = useCallback(async () => {
    if (canUseNativeAndroidBle()) {
      forgetRememberedDirectH10Device();
      directH10AutoConnectStartedRef.current = false;
      await disconnectDirectH10({ updateStatus: false });
      directH10RrRef.current = [];
      setDirectH10Status((prev) => ({
        ...prev,
        connected: false,
        connecting: false,
        deviceName: "",
        message: "Forgot the saved H10. Tap Connect H10 to choose a strap.",
        error: "",
        lastMessageAt: null,
        rrCount: 0,
      }));
      return;
    }
    if (!navigator.bluetooth?.getDevices) {
      setDirectH10Status((prev) => ({
        ...prev,
        error: "This browser cannot list saved Bluetooth permissions. Use the browser site settings to clear Bluetooth access.",
      }));
      return;
    }
    setDirectH10Status((prev) => ({
      ...prev,
      connecting: true,
      error: "",
      message: "Clearing saved H10 Bluetooth permission.",
    }));
    try {
      await disconnectDirectH10({ updateStatus: false });
      forgetRememberedDirectH10Device();
      const devices = await navigator.bluetooth.getDevices();
      const h10Devices = devices.filter((device) => /polar\s+h10/i.test(device?.name || ""));
      for (const device of h10Devices) {
        if (typeof device.forget === "function") await device.forget();
      }
      directH10RrRef.current = [];
      setDirectH10Status((prev) => ({
        ...prev,
        connected: false,
        connecting: false,
        deviceName: "",
        message: h10Devices.length
          ? "Forgot saved H10 permission. Tap Connect H10 and choose it again."
          : "No saved H10 permission found. Tap Connect H10 and choose the strap.",
        error: "",
        lastMessageAt: null,
        rrCount: 0,
      }));
    } catch (error) {
      setDirectH10Status((prev) => ({
        ...prev,
        connected: false,
        connecting: false,
        error: error?.message || String(error),
      }));
    }
  }, [disconnectDirectH10]);

  useEffect(() => {
    const settings = {...readHrSourceSettings(),...(isPhoneAcquisition()?{source:'direct_h10'}:{})};
    setHrSourceSettings(settings);
    applyHrSourceSettings(settings);
  }, [applyHrSourceSettings]);

  useEffect(() => () => {
    directH10RelaySocketRef.current?.close?.();
    directH10RelaySocketRef.current = null;
    if (!canUseNativeAndroidBle()) disconnectDirectH10();
  }, [disconnectDirectH10]);

  useEffect(() => {
    if (!canUseNativeAndroidBle() || !isPhoneAcquisition()) return undefined;
    let active = true;
    let unobserve;
    let configuredEndpoint = "";
    NativeH10.observe(HEART_RATE_MEASUREMENT_UUID, (value) => {
      publishDirectH10Measurement({ ...parseHeartRateMeasurement(value), receivedAt: value.receivedAt }, directH10StatusRef.current?.deviceName);
    }).then((remove) => { if (active) unobserve = remove; else remove(); }).catch(() => {});
    const refresh = async () => {
      const native = await NativeH10.status().catch(() => null);
      if (!active || !native?.enabled) return;
      const endpoint = new URL(apiUrl("/live-capture/hr-direct-h10/telemetry"), window.location.href).href;
      if (endpoint !== configuredEndpoint) {
        try {
          await NativeH10.configure({ endpoint, collectorId: getH10CollectorIdentity().id, deviceName: native.deviceName });
          configuredEndpoint = endpoint;
        } catch (error) {
          if (active) setDirectH10Status((previous) => ({ ...previous, error: error.message || "Could not restore H10 delivery." }));
          return;
        }
      }
      if (!active) return;
      directH10NativeDeviceIdRef.current = native.deviceId;
      directH10TransportRef.current = "native";
      setDirectH10Status((previous) => ({
        ...previous,
        connected: native.connected,
        deviceName: native.deviceName,
        pending: native.pending,
        lastMessageAt: native.lastPacketAt ? new Date(native.lastPacketAt).toISOString() : previous.lastMessageAt,
        message: !native.connected ? `H10 reconnecting${native.pending ? ` · ${native.pending.toLocaleString()} readings saved on phone` : ""}`
          : native.pending > 2 ? `H10 connected · ${native.pending.toLocaleString()} readings saved on phone, waiting to sync`
          : "Native H10 capture active · background protected",
        error: native.error || "",
      }));
    };
    refresh();
    const timer = window.setInterval(refresh, 3000);
    return () => { active = false; unobserve?.(); window.clearInterval(timer); };
  }, [publishDirectH10Measurement]);

  useEffect(() => {
    let disposed = false;
    let refreshGeneration = 0, refreshPending=false;
    let appStateHandle = null;
    const refresh = () => {
    if(disposed||refreshPending)return;refreshPending=true;
    const generation = ++refreshGeneration;
    fetch(apiUrl("/live-capture/status"), { cache: "no-store",signal:AbortSignal.timeout(5000) }).then((res) => {if(!res.ok)throw Error('Session status unavailable');return res.json();}).then((data) => {
      if (disposed || generation !== refreshGeneration) return;
      serverMonitoringSnapshotRef.current = isPhoneAcquisition()?null:data.monitoring;
      serverMonitoringRef.current = !isPhoneAcquisition() && ownsMonitoringHistory(data.monitoring) && !phoneCaptureRef.current;
      setSessionSyncedAt(Date.now());
      setStatus(data);
      const nextHr = isPhoneAcquisition()?latestHrRef.current:preferLiveHrTelemetry(data.hr?.latestTelemetry || null, latestHrRef.current);
      const nextEmg = isPhoneAcquisition()?null:data.emg?.latestTelemetry || null;
      latestHrRef.current = nextHr;
      latestEmgRef.current = nextEmg;
      setHrTelemetry(nextHr);
      setEmgTelemetry(nextEmg);
      setRecording(data.hr?.recording || null);
      setFiles(data.files || null);
      setLiveSession(data.session || null);
      setCalibrationCommandStatus(data.emg?.calibrationCommandStatus || null);
      if (serverMonitoringRef.current) fetch(apiUrl("/live-capture/monitoring"), { cache: "no-store" })
        .then(res => res.json()).then(monitor => {
          if (disposed || generation !== refreshGeneration || !Array.isArray(monitor.history)) return;
          const sameSession = serverMonitoringSessionRef.current === monitor.sessionId;
          serverMonitoringSessionRef.current = monitor.sessionId;
          setTelemetryHistory(prev => mergeMonitoringPoints(sameSession ? prev : [], monitor.history));
        }).catch(() => {});
    }).catch(() => {}).finally(()=>{refreshPending=false;});
    };
    refresh();

    const events = createResumableLiveStream(apiUrl("/live-capture/stream"), { onResume: refresh });
    import("@capacitor/app").then(({ App }) => App.addListener("appStateChange", ({ isActive }) => {
      if (isActive) events.resume();
    })).then(handle => { if (disposed) handle.remove(); else appStateHandle = handle; }).catch(() => {});
    events.onopen = () => {setConnected(true);refresh();};
    events.onerror = () => setConnected(false);
    events.addEventListener("status", (event) => {
      const data = JSON.parse(event.data);
      setSessionSyncedAt(Date.now());
      serverMonitoringSnapshotRef.current = isPhoneAcquisition()?null:data.monitoring;
      serverMonitoringRef.current = !isPhoneAcquisition() && ownsMonitoringHistory(data.monitoring) && !phoneCaptureRef.current;
      const nextHr = isPhoneAcquisition()?latestHrRef.current:preferLiveHrTelemetry(data.hr?.latestTelemetry || null, latestHrRef.current);
      const nextEmg = isPhoneAcquisition()?null:data.emg?.latestTelemetry || null;
      latestHrRef.current = nextHr;
      latestEmgRef.current = nextEmg;
      setStatus(data);
      setHrTelemetry(nextHr);
      setEmgTelemetry(nextEmg);
      setRecording(data.hr?.recording || null);
      setFiles(data.files || null);
      setLiveSession(data.session || null);
      setCalibrationCommandStatus(data.emg?.calibrationCommandStatus || null);
    });
    events.addEventListener("hr_telemetry", (event) => {
      if(isPhoneAcquisition())return;
      const data = JSON.parse(event.data);
      latestHrRef.current = data;
      setHrTelemetry(data);
      if (!serverMonitoringRef.current) appendTelemetryPointRef.current(data, latestEmgRef.current);
      maybeTriggerHeartbeatFromTelemetry(data);
    });
    events.addEventListener("emg_telemetry", (event) => {
      if(isPhoneAcquisition())return;
      const data = JSON.parse(event.data);
      latestEmgRef.current = data;
    });
    events.addEventListener("telemetry_snapshot", (event) => {
      if(isPhoneAcquisition())return;
      const snapshot = JSON.parse(event.data);
      serverMonitoringSnapshotRef.current = snapshot.monitoring;
      const nextHr = preferLiveHrTelemetry(snapshot.hr || null, latestHrRef.current);
      const nextEmg = snapshot.emg || latestEmgRef.current;
      latestHrRef.current = nextHr;
      latestEmgRef.current = nextEmg;
      setStatus((prev) => ({ ...(prev || {}), engine: snapshot.engine || null, monitoring: snapshot.monitoring || prev?.monitoring }));
      setHrTelemetry(nextHr);
      setEmgTelemetry(nextEmg);
      if (ownsMonitoringHistory(snapshot.monitoring) && !phoneCaptureRef.current) {
        serverMonitoringRef.current = true;
        const sameSession = serverMonitoringSessionRef.current === snapshot.monitoring.sessionId;
        serverMonitoringSessionRef.current = snapshot.monitoring.sessionId;
        setTelemetryHistory(prev => mergeMonitoringPoints(sameSession ? prev : [], [snapshot.monitoring.point]));
      } else {
        serverMonitoringRef.current = false;
        if (serverMonitoringSessionRef.current != null) {
          serverMonitoringSessionRef.current = null;
          setTelemetryHistory([]);
        }
        appendTelemetryPointRef.current(nextHr, nextEmg);
      }
    });
    events.addEventListener("emg_calibration_status", (event) => {
      setCalibrationCommandStatus(JSON.parse(event.data));
    });
    events.addEventListener("recording", (event) => setRecording(JSON.parse(event.data)));
    events.addEventListener("recording_finalized", (event) => setRecording(JSON.parse(event.data)));
    events.addEventListener("files", (event) => setFiles(JSON.parse(event.data)));
    events.addEventListener("live_session", (event) => {setSessionSyncedAt(Date.now());setLiveSession(JSON.parse(event.data));});
    events.addEventListener("live_session_imported", (event) => {
      setLiveSession((prev) => ({ ...(prev || {}), lastImportedAt: new Date().toISOString(), lastImportResult: JSON.parse(event.data) }));
    });
    const statusFallback=window.setInterval(refresh,3000);
    return () => { disposed = true; window.clearInterval(statusFallback);events.close(); appStateHandle?.remove?.(); };
  }, [maybeTriggerHeartbeatFromTelemetry]);

  useEffect(() => {localStorage.setItem('pulsepoint.captureKind',captureKind);},[captureKind]);
  useEffect(() => {
    if(liveSession?.captureKind && !phoneCaptureRef.current)setCaptureKind(liveSession.captureKind);
  },[liveSession?.captureKind]);
  const chooseCaptureKind=async kind=>{
    if(liveSession?.active || cameraRecording)return;
    setCaptureKind(kind);setCaptureKindError('');
    try {
      const response=await fetch(apiUrl('/live-capture/capture-kind'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({captureKind:kind})});
      const data=await response.json();if(!response.ok)throw Error(data.error||'Session type could not sync.');
      setLiveSession(data.session);setSessionSyncedAt(Date.now());
    } catch(error){setCaptureKindError(`Session type is local until the server reconnects: ${error.message}`);}
  };

  useEffect(() => {
    localStorage.setItem("pulsepoint.captureMode", captureMode);
  }, [captureMode]);

  useEffect(() => {
    localStorage.setItem("pulsepoint.emgSensorConfig", emgSensorConfig);
  }, [emgSensorConfig]);

  useEffect(() => {
    let stopped=false,timer;
    const controller=new AbortController();
    const poll=async()=>{
      try {
        const response=await fetch(apiUrl('/howl/control/status'),{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(4500)])});
        const live=await response.json();
        if(!stopped&&response.ok&&live.ok&&live.howl){
          const sample={...live.howl,source:'howl_status',measured_at:live.measured_at,received_at:new Date().toISOString(),raw:live.raw};
          setHowlTelemetry(previous=>Date.parse(previous?.measured_at||'')>Date.parse(sample.measured_at)?previous:sample);
          for(const channel of ['a','b'])howlChannelControllerRef.current[channel]=observeHowlIntensity(howlChannelControllerRef.current[channel],readHowlChannelIntensity(sample,channel));
        }
      } catch { /* Keep the last reported level; freshness marks a lost connection. */ }
      if(!stopped)timer=window.setTimeout(poll,HOWL_TELEMETRY_POLL_MS);
    };
    refreshHowlTelemetry({quiet:true});poll();
    const details=window.setInterval(()=>refreshHowlTelemetry({quiet:true}),30000);
    return()=>{stopped=true;controller.abort();window.clearTimeout(timer);window.clearInterval(details);};
  }, [refreshHowlTelemetry]);

  useEffect(() => {
    localStorage.setItem("pulsepoint.telemetryNotices", telemetryNoticesEnabled ? "on" : "off");
  }, [telemetryNoticesEnabled]);

  useEffect(() => {
    heartbeatAudioEnabledRef.current = heartbeatAudioEnabled;
    localStorage.setItem("pulsepoint.heartbeatAudio", heartbeatAudioEnabled ? "on" : "off");
    if (heartbeatAudioEnabled) getHeartbeatAudioContext();
    else clearHeartbeatPrediction();
  }, [clearHeartbeatPrediction, getHeartbeatAudioContext, heartbeatAudioEnabled]);

  useEffect(() => () => {
    clearHeartbeatPrediction();
    heartbeatAudioContextRef.current?.close?.().catch?.(() => {});
  }, [clearHeartbeatPrediction]);

  useEffect(() => {
    maybeTriggerHeartbeatFromTelemetry(hrTelemetry);
  }, [hrTelemetry, maybeTriggerHeartbeatFromTelemetry]);

  useEffect(() => {
    if (!presetModalOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") setPresetModalOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [presetModalOpen]);

  useEffect(() => {
    const sessionId = liveSession?.activeSessionId;
    if (!sessionId) {
      setLiveEvents([]);
      setActiveSessionDoc(null);
      return;
    }
    let cancelled = false;
    const refreshActiveSessionDoc = () => liveRecordApi.filter({ id: sessionId }).then((rows) => {
      if (cancelled) return;
      const session = rows[0] || null;
      setActiveSessionDoc(session);
      const events = session?.event_timeline || [];
      setLiveEvents([...events].sort((a, b) => Number(a.time_s || 0) - Number(b.time_s || 0)));
    }).catch(() => {});
    refreshActiveSessionDoc();
    const timer = window.setInterval(refreshActiveSessionDoc, ACTIVE_SESSION_REFRESH_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [liveRecordApi, liveSession?.activeSessionId, liveSession?.lastImportedAt]);

  useEffect(() => {
    const sessionId = liveSession?.activeSessionId;
    const calibration = calibrationCommandStatus?.calibration;
    if (
      !sessionId
      || calibrationCommandStatus?.status !== "applied"
      || !calibrationCommandStatus?.id
      || pendingCalibrationCommandRef.current !== calibrationCommandStatus.id
      || appliedCalibrationCommandRef.current === calibrationCommandStatus.id
      || !calibration
    ) {
      return;
    }
    appliedCalibrationCommandRef.current = calibrationCommandStatus.id;
    const patch = {};
    if (calibration.rest_l != null) patch.emg_rest_left = calibration.rest_l;
    if (calibration.max_l != null) patch.emg_max_left = calibration.max_l;
    if (calibration.rest_r != null) patch.emg_rest_right = calibration.rest_r;
    if (calibration.max_r != null) patch.emg_max_right = calibration.max_r;
    if (calibration.rest != null) patch.emg_rest_left = calibration.rest;
    if (calibration.max_contract != null) patch.emg_max_left = calibration.max_contract;
    if (calibration.flip_lr != null) patch.emg_left_right_flipped = calibration.flip_lr;
    if (!Object.keys(patch).length) return;
    liveRecordApi.update(sessionId, patch).then(() => {
      setActiveSessionDoc((prev) => (prev ? { ...prev, ...patch } : prev));
      setCalibrationStatus(`${calibrationCommandStatus.message} Calibration values have been saved with this session.`);
    }).catch(() => {
      setCalibrationError("Calibration was applied by the helper, but its raw reference values could not be saved to this session.");
    });
  }, [calibrationCommandStatus, liveRecordApi, liveSession?.activeSessionId]);

  const hasRecentHrPacket = useCallback(() => {
    const sample = latestHrRef.current || hrTelemetry;
    const hr = readNumber(sample?.currentHr, sample?.hr, sample?.heartRate);
    if (hr == null || sample?.quality?.stale) return false;
    const stamp = sample?.measuredAt || sample?.engineReceivedAt || sample?.receivedAt || sample?.lastMessageAt || sample?.measuredAt || sample?.source_at;
    const ageMs = stamp ? Date.now() - timestampMs(stamp) : 0;
    return Boolean(stamp) && (
      Number.isFinite(ageMs)
      && ageMs >= -5000
      && ageMs < SHARED_HR_PACKET_STALE_MS
    );
  }, [hrTelemetry]);

  const serverPredictionReady = !isPhoneAcquisition() && !cameraRecording && canUseServerPrediction(status?.monitoring, hrTelemetry);
  const prediction = useMemo(() => (serverPredictionReady && status?.monitoring?.basePrediction) || computeLiveClimaxPrediction(hrTelemetry, emgTelemetry, telemetryHistory, {
    sessionTimeSec: cameraRecording || liveSession?.active ? getCurrentSessionTime() : telemetryHistory.at(-1)?.sessionTimeSec,
  }), [cameraRecording, liveSession?.active, serverPredictionReady, status?.monitoring?.basePrediction, emgTelemetry, getCurrentSessionTime, hrTelemetry, telemetryHistory]);
  const monitoringPrediction = useMemo(() => (serverPredictionReady && status?.monitoring?.prediction) || withCivetEvidence(prediction, civet.latest, Math.max(emgTelemetry?.left_pct || emgTelemetry?.level_pct || 0, emgTelemetry?.right_pct || 0)), [serverPredictionReady, status?.monitoring?.prediction, prediction, civet.latest, emgTelemetry]);
  const recordingTransportActive = Boolean(recording?.active);
  const recordingPaused = Boolean(recordingTransportActive && recording?.paused);
  const recordingActive = Boolean(recordingTransportActive && !recordingPaused);

  useEffect(() => {
    const tracker = nearClimaxEpisodeRef.current;
    if (serverPredictionReady) {
      setNearClimaxEpisodeCount(status.monitoring.candidateCount || 0);
      return;
    }
    if (!recordingTransportActive) {
      if (tracker.count) setNearClimaxEpisodeCount(0);
      nearClimaxEpisodeRef.current = { active: false, candidateSince: 0, belowSince: 0, count: 0 };
      return;
    }
    if (recordingPaused) return;

    const now = Date.now();
    const highProbability = Boolean(
      monitoringPrediction.nearClimax >= 68
      && monitoringPrediction.buildEligibleForNearClimax
      && monitoringPrediction.confirmationCount >= 2
      && monitoringPrediction.controllerConfidence >= 50
      && monitoringPrediction.multimodalTrusted
    );
    if (highProbability) {
      tracker.belowSince = 0;
      if (tracker.active) return;
      if (!tracker.candidateSince) tracker.candidateSince = now;
      if (now - tracker.candidateSince < 5000) return;
      tracker.active = true;
      tracker.candidateSince = 0;
      tracker.count += 1;
      setNearClimaxEpisodeCount(tracker.count);
      appendLiveSessionEventsRef.current?.({
        id: `approach_candidate_${tracker.count}_${Math.round(getCurrentSessionTime())}`,
        time_s: getCurrentSessionTime(),
        label: `High-probability physiology candidate ${tracker.count}`,
        note: `Physiology-only approach candidate: near-climax watch reached ${monitoringPrediction.nearClimax}% with ${monitoringPrediction.confirmationCount} signal families. Post-session visual or event evidence is required before confirmation.`,
        category: ["physiology", "phase_detection", "review_candidate"],
        annotation_tags: ["approach_candidate", "high_probability", "trend_detected", "needs_context_confirmation"],
        source: "live_climax_prediction",
        created_at: new Date().toISOString(),
        prediction: {
          near_climax: monitoringPrediction.nearClimax,
          controller_confidence: monitoringPrediction.controllerConfidence,
          confirmation_count: monitoringPrediction.confirmationCount,
          reason: monitoringPrediction.reason,
          evidence_status: "physiology_only",
        },
      })?.catch?.(() => {});
      return;
    }

    tracker.candidateSince = 0;
    if (!tracker.active || monitoringPrediction.nearClimax >= 52) return;
    if (!tracker.belowSince) tracker.belowSince = now;
    if (now - tracker.belowSince >= 8000) {
      tracker.active = false;
      tracker.belowSince = 0;
    }
  }, [getCurrentSessionTime, monitoringPrediction, recordingPaused, recordingTransportActive, serverPredictionReady, status?.monitoring]);

  useEffect(() => {
    let cancelled = false;
    const keepScreenAwake = cameraRecording || recordingTransportActive || captureArmed;

    const releaseWakeLock = async () => {
      const wakeLock = liveCaptureWakeLockRef.current;
      liveCaptureWakeLockRef.current = null;
      try {
        await wakeLock?.release?.();
      } catch {
        // The browser may already have released it when the app was backgrounded.
      }
    };

    const requestWakeLock = async () => {
      if (!keepScreenAwake || document.hidden || liveCaptureWakeLockRef.current || !("wakeLock" in navigator)) return;
      try {
        const wakeLock = await navigator.wakeLock.request("screen");
        if (cancelled) {
          await wakeLock.release();
          return;
        }
        liveCaptureWakeLockRef.current = wakeLock;
        wakeLock.addEventListener?.("release", () => {
          if (liveCaptureWakeLockRef.current === wakeLock) liveCaptureWakeLockRef.current = null;
        });
      } catch {
        // Unsupported or denied wake locks must not interrupt an active capture.
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        releaseWakeLock();
      } else {
        requestWakeLock();
      }
    };

    if (keepScreenAwake) requestWakeLock();
    else releaseWakeLock();
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      releaseWakeLock();
    };
  }, [cameraRecording, captureArmed, recordingTransportActive]);

  useEffect(() => {
    // Keep the Android collector awake for the entire time Live Capture is open,
    // including room prep and temporary OBS/session reconnects.
    setLiveCaptureKeepAwake(true).catch(() => {});
    return () => {
      setLiveCaptureKeepAwake(false).catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (captureArmed && recordingTransportActive) setCaptureArmed(false);
  }, [captureArmed, recordingTransportActive]);

  const recentHrPacket = hasRecentHrPacket();
  const hrConnected = isPhoneAcquisition()?recentHrPacket:Boolean(recentHrPacket || status?.hr?.sourceStatus?.connected || status?.hr?.connected);
  const emgSourceAt = emgTelemetry?.source_at || status?.emg?.lastSourceAt || status?.emg?.lastMessageAt;
  const emgLive = captureMode !== "hr" && recordingActive && isRecent(emgSourceAt);
  const telemetryEmgLive = isRecent(emgSourceAt);
  const distanceTelemetryView = true;
  const hasHrTrend = telemetryHistory.some((point) => point.hr != null || point.hrSmoothed != null);
  const hasEmgTrend = telemetryHistory.some((point) => point.left != null || point.right != null || point.diff != null);
  const visiblePhaseMarkerTimes = useMemo(
    () => new Set(telemetryHistory.map((point) => point.time).filter(Boolean)),
    [telemetryHistory],
  );
  const visiblePhaseMarkers = useMemo(
    () => phaseMarkers.filter((marker) => marker.chartTime && visiblePhaseMarkerTimes.has(marker.chartTime)),
    [phaseMarkers, visiblePhaseMarkerTimes],
  );
  const heldCurrentHr = heldTelemetryValue(telemetryHistory, "hr", hrTelemetry?.currentHr);
  const heldBaselineHr = heldTelemetryValue(telemetryHistory, "baseline", hrTelemetry?.baselineHr);
  const currentHrLevel = hrLevelPercent(heldCurrentHr, heldBaselineHr);
  const buildLevel = readNumber(hrTelemetry?.buildConfidence, hrTelemetry?.build_confidence);
  const hrv = hrTelemetry?.hrv || {};
  const rrCount = readNumber(hrTelemetry?.quality?.rrCount, hrv.sampleCount);
  const hrvRmssd = readNumber(hrv.rmssdMs, hrTelemetry?.hrv_rmssd_ms);
  const hrvSdnn = readNumber(hrv.sdnnMs, hrTelemetry?.hrv_sdnn_ms);
  const hrvQuality = hrv.quality || hrTelemetry?.hrv_quality || null;
  const directH10Source = hrSourceSettings.source === "direct_h10";
  const effectiveH10Multimodal = hrTelemetry?.multimodal?.streams?.ecg?.sampleCount > 0
    ? hrTelemetry.multimodal
    : h10Multimodal;
  const h10SignalConfidence = effectiveH10Multimodal?.signalConfidence || {};
  const h10Motion = effectiveH10Multimodal?.motion || {};
  const h10Respiration = effectiveH10Multimodal?.respiration || {};
  const h10Recovery = effectiveH10Multimodal?.recovery || {};
  const h10Position = effectiveH10Multimodal?.position || {};
  const h10Latency = effectiveH10Multimodal?.responseLatency || {};
  const h10State = effectiveH10Multimodal?.state || { label: "WAITING", tone: "neutral" };
  const rawRrUsable = Boolean(
    directH10Source
    && Number(rrCount) >= 10
    && ["high", "moderate"].includes(String(hrvQuality || "").toLowerCase())
  );
  const rawRrWeak = Boolean(
    directH10Source
    && recentHrPacket
    && !rawRrUsable
  );
  const emgConfigured = captureMode !== "hr" && emgSensorConfig !== "generic";
  const liveHealthHrSeenAtRef = useRef(recentHrPacket ? Date.now() : 0);
  const liveHealthHrLinkAtRef = useRef(hrConnected ? Date.now() : 0);
  const liveHealthRrUsableAtRef = useRef(rawRrUsable ? Date.now() : 0);
  const liveHealthRrSeenAtRef = useRef(rawRrWeak ? Date.now() : 0);
  const liveHealthEmgSeenAtRef = useRef(telemetryEmgLive ? Date.now() : 0);
  const [liveHealthNowMs, setLiveHealthNowMs] = useState(() => Date.now());

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setLiveHealthNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    const now = Date.now();
    if (recentHrPacket) liveHealthHrSeenAtRef.current = now;
    if (hrConnected) liveHealthHrLinkAtRef.current = now;
    if (rawRrUsable) liveHealthRrUsableAtRef.current = now;
    if (rawRrWeak || (directH10Source && Number(rrCount) > 0)) liveHealthRrSeenAtRef.current = now;
    if (telemetryEmgLive) liveHealthEmgSeenAtRef.current = now;
  }, [recentHrPacket, hrConnected, rawRrUsable, rawRrWeak, directH10Source, rrCount, telemetryEmgLive]);

  const healthRecentHrPacket = recentHrPacket || (liveHealthNowMs - liveHealthHrSeenAtRef.current) <= LIVE_HEALTH_HR_GRACE_MS;
  const healthHrConnected = hrConnected || (liveHealthNowMs - liveHealthHrLinkAtRef.current) <= LIVE_HEALTH_HR_GRACE_MS;
  const healthRrUsable = rawRrUsable || (
    directH10Source
    && (liveHealthNowMs - liveHealthRrUsableAtRef.current) <= LIVE_HEALTH_RR_USABLE_GRACE_MS
  );
  const healthRrWeak = Boolean(
    directH10Source
    && healthRecentHrPacket
    && !healthRrUsable
    && (
      rawRrWeak
      || (liveHealthNowMs - liveHealthRrSeenAtRef.current) <= LIVE_HEALTH_RR_SEEN_GRACE_MS
    )
  );
  const healthTelemetryEmgLive = telemetryEmgLive || (
    emgConfigured
    && (liveHealthNowMs - liveHealthEmgSeenAtRef.current) <= LIVE_HEALTH_EMG_GRACE_MS
  );
  const latestBpReading = selectLiveSessionBloodPressure({
    activeSessionId: liveSession?.active ? liveSession.activeSessionId : null,
    activeSessionDoc,
    captureState: bpCapture.cuffDeliveryPending ? null : bpCapture,
    window: {
      startMs: Date.parse(liveSession?.startedAt || activeSessionDoc?.capture_started_at || ""),
      endMs: Date.parse(activeSessionDoc?.capture_finalized_at || liveSession?.finalizedAt || "") || Date.now(),
      pauses: activeSessionDoc?.capture_pause_intervals || liveSession?.pauseIntervals || [],
    },
  });
  const localReceipt = bpCapture.lastCuffReceipt;
  const receiptForTelemetry = Date.parse(sharedTelemetryBp?.received_at || "") > (Date.parse(localReceipt?.received_at || "") || 0)
    ? sharedTelemetryBp : localReceipt;
  const telemetryBp = selectTelemetryBloodPressure({
    receipt: receiptForTelemetry,
    stored: storedTelemetryBp,
    sessionReading: latestBpReading,
    openedAt: bpCaptureOpenedAtRef.current,
    sessionWindow: liveSession?.active ? {
      startMs:Date.parse(liveSession.startedAt),endMs:Date.now(),sessionId:liveSession.activeSessionId,
      pauses:liveSession.pauseIntervals||[],
    } : phoneCaptureRef.current?.startedAt ? {
      startMs:Date.parse(phoneCaptureRef.current.startedAt),endMs:Date.now(),sessionId:phoneCaptureRef.current.id,
    } : undefined,
  });
  const displayedBp = telemetryBp?.reading;
  const latestBpValue = displayedBp
    ? `${displayedBp.systolic_mm_hg}/${displayedBp.diastolic_mm_hg}`
    : "--";
  const latestBpHelper = displayedBp ? [
    displayedBp.pulse_bpm ? `${Math.round(Number(displayedBp.pulse_bpm))} bpm pulse` : "",
    telemetryBp.state === "pending" ? displayedBp.local_saved ? "Saved on phone · server copy pending" : "Received · server save pending"
      : telemetryBp.state === "clock_unknown" ? "Received · cuff date unavailable"
      : telemetryBp.state === "session" ? "Saved in this session" : displayedBp.local_saved ? "Saved in phone history" : "Saved to BP history",
    displayedBp.measured_at && telemetryBp.state !== "clock_unknown" ? formatBloodPressureTime(displayedBp.measured_at, displayedBp.timestamp_source) : "",
  ].filter(Boolean).join(" · ") : "Waiting for a cuff reading";
  const leftEmgLevel = readNumber(emgTelemetry?.left_pct, emgTelemetry?.level_pct);
  const rightEmgLevel = readNumber(emgTelemetry?.right_pct);
  const displayedHr = recentHrPacket ? heldCurrentHr : null;
  const hrResponseDelta = displayedHr != null && Number(heldBaselineHr) > 0 ? displayedHr - heldBaselineHr : null;
  const currentObservation = telemetryHistory.at(-1);
  const priorObservation = currentObservation
    ? telemetryHistory.findLast(point => point.ts <= currentObservation.ts - 30000 && point.hr != null) : null;
  const hrChange30s = priorObservation && displayedHr != null ? displayedHr - priorObservation.hr : null;
  const procedureRecord = phoneCaptureRef.current || (liveSession?.active ? activeSessionDoc : null);
  const procedureEvents = procedureRecord?.event_timeline || [];

  const monitoringHelper = status?.monitoring?.paused && !cameraRecording ? "Recording paused"
    : !recentHrPacket ? "Waiting for fresh heart-rate data"
    : serverPredictionReady ? status.monitoring.mode === "passive" ? "Passive physiology monitoring" : "Live session monitoring"
    : cameraRecording ? "Monitoring the local capture" : "Passive physiology monitoring on this screen";
  const displayedNearClimax = recentHrPacket && !(!cameraRecording && status?.monitoring?.paused)
    ? monitoringPrediction.nearClimax : null;
  const displayedRrCount = heldTelemetryValue(telemetryHistory, "rrCount", rrCount);
  const displayedRmssd = heldTelemetryValue(telemetryHistory, "hrvRmssd", hrvRmssd);
  const displayedSdnn = heldTelemetryValue(telemetryHistory, "hrvSdnn", hrvSdnn);
  const displayedRespiration = heldTelemetryValue(telemetryHistory, "respirationBpm", h10Respiration.available ? h10Respiration.bpm : null);
  const displayedMotion = heldTelemetryValue(telemetryHistory, "motionRms", h10Motion.available ? h10Motion.dynamicRmsMilliG : null);
  const displayedRecoveryDrop = heldTelemetryValue(telemetryHistory, "recoveryDropBpm", h10Recovery.available ? h10Recovery.currentDropBpm : null);
  const emgUnavailable = emgTelemetry?.stale || emgTelemetry?.calibration_valid === false || (emgSetupStatus?.running && (!emgSetupStatus.receiving || !emgSetupStatus.setup?.calibration?.saved));
  const displayedLeftEmg = emgUnavailable ? null : heldTelemetryValue(telemetryHistory, "left", emgTelemetry?.left_pct ?? emgTelemetry?.level_pct);
  const displayedRightEmg = emgUnavailable ? null : heldTelemetryValue(telemetryHistory, "right", emgTelemetry?.right_pct);
  const engineStatus = status?.engine || null;
  const engineRunning = Boolean(engineStatus?.running);
  const engineStorageOk = engineStatus?.storage?.ok !== false && Number(engineStatus?.queue?.droppedStored || 0) === 0;
  const engineBufferFill = Math.max(
    Number(engineStatus?.buffers?.hr?.fillRatio || 0),
    Number(engineStatus?.buffers?.emg?.fillRatio || 0),
    Number(engineStatus?.buffers?.events?.fillRatio || 0),
  );
  const engineBufferPct = Math.round(engineBufferFill * 100);
  const calibrationReading = useMemo(
    () => summarizeEmgCalibrationReading(telemetryHistory, emgTelemetry),
    [emgTelemetry, telemetryHistory],
  );
  const captureDigest = activeSessionDoc?.capture_digest || null;
  const postCaptureWrap = useMemo(() => {
    const events = [...(activeSessionDoc?.event_timeline || [])]
      .filter((event) => Number.isFinite(Number(event?.time_s)))
      .sort((a, b) => Number(a.time_s) - Number(b.time_s));
    if (!events.length && !captureDigest) return null;
    const artifacts = events.filter((event) => {
      const categories = asArray(event.category).map((category) => String(category).toLowerCase());
      const note = String(event.note || "").toLowerCase();
      return categories.includes("artifact") || note.includes("artifact") || note.includes("telemetry noise");
    });
    const bpEvents = events.filter((event) => event?.blood_pressure || asArray(event.category).includes("blood_pressure"));
    const phaseMoments = [
      activeSessionDoc?.pre_climax_offset_s != null ? { label: "Pre-Climax", timeS: Number(activeSessionDoc.pre_climax_offset_s) } : null,
      activeSessionDoc?.climax_offset_s != null ? { label: "Climax", timeS: Number(activeSessionDoc.climax_offset_s) } : null,
      activeSessionDoc?.recovery_offset_s != null ? { label: "Recovery", timeS: Number(activeSessionDoc.recovery_offset_s) } : null,
    ].filter(Boolean);
    return {
      totalEvents: events.length,
      quickPadEvents: events.filter((event) => asArray(event.annotation_tags).includes("quick_pad")).length,
      artifactCount: artifacts.length,
      bpCount: bpEvents.length,
      phaseMoments,
      notableEvents: [...events].reverse().slice(0, 5),
    };
  }, [activeSessionDoc, captureDigest]);
  const recentLiveEvents = useMemo(() => [...liveEvents].sort((a, b) => Number(b.time_s || 0) - Number(a.time_s || 0)).slice(0, 8), [liveEvents]);
  const recentPhaseMarkers = useMemo(() => [...phaseMarkers].reverse().slice(0, 5), [phaseMarkers]);
  const quickEventPads = useMemo(() => (
    captureIsBodyExploration
      ? [
        {
          key: "instillation",
          label: "Instillation",
          category: ["instrumentation", "procedure"],
          note: "Instillation marked. Volume can be recorded in a voice note.",
        },
        {
          key: "drainage",
          label: "Drainage",
          category: ["physical", "procedure"],
          note: "Drainage observed.",
        },
        {
          key: "cramping",
          label: "Cramping",
          category: ["sensation", "comfort"],
          note: "Cramping reported.",
        },
        {
          key: "procedure_pause",
          label: "Procedure Pause",
          category: ["procedure", "comfort"],
          note: "Procedure paused.",
        },
        {
          key: "instrument_change",
          label: "Instrument Change",
          category: ["instrumentation", "instrumentation_change"],
          note: "Instrumentation changed.",
        },
        {
          key: "finding",
          label: "Physical Finding",
          category: ["physical"],
          note: "New physical finding observed.",
        },
        {
          key: "comfort",
          label: "Comfort Check",
          category: ["comfort", "sensation"],
          note: "Comfort or tolerance changed.",
        },
        {
          key: "setup_change",
          label: "Setup Change",
          category: ["setup"],
          note: "Position or setup changed.",
        },
        {
          key: "artifact",
          label: "Artifact",
          category: ["other"],
          note: "Movement or contact artifact likely affected telemetry.",
        },
        {
          key: "bp_taken",
          label: "BP Taken",
          category: ["physical", "other"],
          note: latestBpReading ? `Blood pressure captured: ${formatBloodPressure(latestBpReading)}.` : "Blood pressure check performed.",
        },
      ]
      : [
        {
          key: "stim_start",
          label: "Stim Start",
          category: ["stimulation", "stimulation_started"],
          note: "Stimulation started.",
        },
        {
          key: "stim_pause",
          label: "Stim Pause",
          category: ["stimulation", "stimulation_paused"],
          note: "Stimulation paused.",
        },
        {
          key: "position_change",
          label: "Position",
          category: ["movement_observed", "other"],
          note: "Position or body mechanics changed.",
        },
        {
          key: "near_climax",
          label: "Near Climax",
          category: ["sensation", "near_climax"],
          note: "Near-climax state observed.",
        },
        {
          key: "climax",
          label: "Climax",
          category: ["physical", "other"],
          note: "Climax or release observed.",
          phaseKey: "climax_offset_s",
          phaseLabel: "Climax",
        },
        {
          key: "recovery_start",
          label: "Recovery",
          category: ["physical", "other"],
          note: "Recovery started.",
          phaseKey: "recovery_offset_s",
          phaseLabel: "Recovery",
        },
        {
          key: "howl_change",
          label: "Howl Change",
          category: ["stimulation", "other"],
          note: "Howl or device setting changed.",
        },
        {
          key: "artifact",
          label: "Artifact",
          category: ["movement_observed", "other"],
          note: "Movement or contact artifact likely affected telemetry.",
        },
        {
          key: "bp_taken",
          label: "BP Taken",
          category: ["physical", "other"],
          note: latestBpReading ? `Blood pressure captured: ${formatBloodPressure(latestBpReading)}.` : "Blood pressure check performed.",
        },
      ]
  ), [captureIsBodyExploration, latestBpReading]);
  const selectedCaptureMode = CAPTURE_MODES.find((mode) => mode.value === captureMode) || CAPTURE_MODES[0];
  const selectedEmgConfig = EMG_SENSOR_CONFIGS.find((config) => config.value === emgSensorConfig) || EMG_SENSOR_CONFIGS[0];
  const usingPerinealEmgConfig = selectedEmgConfig.value === "perineal_body_small_electrodes";
  const perinealCalibration = useMemo(() => calibrationFromSession(activeSessionDoc || {}), [activeSessionDoc]);
  const perinealSignalQuality = useMemo(
    () => signalQualityFromCalibration(perinealCalibration, calibrationReading.left?.spread ?? null),
    [calibrationReading.left?.spread, perinealCalibration],
  );
  const selectedHrSource = HR_SOURCE_OPTIONS.find((option) => option.value === hrSourceSettings.source) || HR_SOURCE_OPTIONS[0];
  const howlMeasuredAt = howlTelemetry?.measured_at || howlTelemetry?.received_at || null;
  const howlLive = isRecent(howlMeasuredAt, 10000);
  const howlModeSummary = [
    howlTelemetry?.mode,
    howlTelemetry?.waveform,
    howlTelemetry?.frequency_hz != null ? `${fmtNumber(howlTelemetry.frequency_hz, 0)} Hz` : null,
    howlTelemetry?.intensity != null ? `intensity ${fmtNumber(howlTelemetry.intensity, 0)}` : null,
    howlTelemetry?.power_level != null ? `power ${fmtNumber(howlTelemetry.power_level, 0)}` : null,
  ].filter(Boolean).join(" · ");
  const howlEndpointText = `${apiUrl("/howl/telemetry").replace(/^https?:\/\/[^/]+/, "")}`;
  const howlControlEnabled = Boolean(howlControlForm.controlEnabled);
  const howlSarahAutoEnabled = Boolean(howlControlForm.sarahAutoEnabled);
  const howlControlCeiling = readNumber(howlControlForm.intensityCeiling) ?? HOWL_MAX_INTENSITY;
  const howlControlFloor = readNumber(howlControlForm.intensityFloor) ?? 0;
  const howlHelperPollPath = apiUrl("/howl/control/next?client=howl-helper").replace(/^https?:\/\/[^/]+/, "");
  const howlControlUrlPreview = previewHowlControlUrl(howlControlForm.controlUrl);
  const howlRemoteKeyReady = Boolean(String(howlControlForm.remoteAccessKey || "").trim());
  const howlConnectionSucceeded = howlConnectionTest.status === "ok";
  const howlManualControlsUnlocked = howlControlEnabled && howlConnectionSucceeded;
  const selectedHowlActivity = HOWL_ACTIVITY_MODES.find((mode) => mode.name === howlCommandForm.mode) || HOWL_ACTIVITY_MODES.find((mode) => mode.name === "MILKMASTER");
  const latestHowlStateCommand = latestHowlCommandState(howlCommandHistory);
  const howlChannelAIntensity = readNumber(
    readHowlChannelIntensity(howlTelemetry, "a"),
    howlTelemetry?.raw?.options?.power_a,
    latestHowlStateCommand?.dispatch?.howl?.power_a,
    howlCommandForm.channel === "a" ? howlCommandForm.intensity : null,
  );
  const howlChannelBIntensity = readNumber(
    readHowlChannelIntensity(howlTelemetry, "b"),
    howlTelemetry?.raw?.options?.power_b,
    latestHowlStateCommand?.dispatch?.howl?.power_b,
    howlCommandForm.channel === "b" ? howlCommandForm.intensity : null,
  );
  const howlSelectedChannelIntensity = readNumber(
    howlCommandForm.channel === "b" ? howlChannelBIntensity : howlChannelAIntensity,
    howlCommandForm.intensity,
    0,
  ) ?? 0;
  const physiologyChartData = useMemo(() => telemetryHistory.map((point) => ({
    ...point,
    hrDelta: point.hr != null && point.baseline != null ? point.hr - point.baseline : null,
    motionLoad: point.motionRms == null ? null : Math.min(100, Number(point.motionRms) / 3.6),
    howlDose: point.howlIntensity == null || howlControlCeiling <= 0
      ? null
      : Math.min(100, (Number(point.howlIntensity) / howlControlCeiling) * 100),
    breathHoldBand: point.possibleBreathHold ? 100 : null,
  })), [howlControlCeiling, telemetryHistory]);
  const hasThresholdPhysiologyTrend = physiologyChartData.some((point) => (
    point.plateau != null
    || point.controllerConfidence != null
    || point.respirationBpm != null
    || point.motionLoad != null
  ));
  const howlControllerMode = String(howlPhysiologyControllerRef.current?.mode || "baseline").replaceAll("_", " ");
  const howlWaveformLabel = readHowlChannelText(howlTelemetry, howlCommandForm.channel, "waveform")
    || readHowlChannelText(howlTelemetry, howlCommandForm.channel, "mode")
    || selectedHowlActivity?.displayName
    || howlCommandForm.mode
    || "";
  const howlTelemetryHasWaveform = Boolean(
    readHowlChannelText(howlTelemetry, howlCommandForm.channel, "waveform")
    || readHowlChannelText(howlTelemetry, howlCommandForm.channel, "mode")
    || howlTelemetry?.waveform
    || howlTelemetry?.mode,
  );
  // Keep the emergency control visible only while Howl is actually delivering
  // output. A configured/tested controller at zero intensity must not obscure
  // the preflight or distance display.
  const howlSafetyActive = Boolean(howlLive && Number(howlSelectedChannelIntensity) > 0);
  const howlDisplayStatus = howlSarahAutoEnabled
    ? howlAutoStatus
    : howlManualControlsUnlocked
      ? "Manual Howl control ready."
      : howlConnectionSucceeded
        ? "Connection tested; enable manual control to send commands."
        : "Set up and test Howl before sending commands.";
  const howlControlModeLabel = howlControlEnabled
    ? howlControlForm.dispatchMode === "direct_http"
      ? "Direct HTTP"
      : howlControlForm.dispatchMode === "queue_and_direct"
        ? "Queue + direct"
        : "Helper queue"
    : "Disabled";
  const visibleHeartbeatPulseId = heartbeatAudioEnabled ? heartbeatPulseId : 0;

  useEffect(() => {
    howlChannelControllerRef.current = {};
    howlAutoCandidateRef.current = { key: '', since: 0, target: null };
    howlAutoLastActionRef.current = { at: 0, intensity: null, reason: '' };
  }, [liveSession?.activeSessionId]);

  useEffect(() => {
    if (!howlManualControlsUnlocked || !howlSarahAutoEnabled) {
      howlAutoCandidateRef.current = { key: "", since: 0, target: null };
      howlPhysiologyControllerRef.current = createHowlPhysiologyControllerState(howlCommandForm.intensity);
      setHowlAutoStatus(howlManualControlsUnlocked ? "Sarah auto-control is off." : "Manual Howl control must be enabled and tested first.");
      return;
    }
    if (!recordingActive) {
      howlAutoCandidateRef.current = { key: "", since: 0, target: null };
      setHowlAutoStatus("Sarah is armed, but automatic adjustment is locked until OBS is actively recording.");
      return;
    }
    if (!hrTelemetry || !hrConnected) {
      howlAutoCandidateRef.current = { key: "", since: 0, target: null };
      setHowlAutoStatus("Sarah is armed, waiting for live HR/HRV.");
      return;
    }
    if (howlControlBusy) return;

    const now = Date.now();
    const cooldownMs = Math.max(2000, (readNumber(howlControlForm.autoCooldownSeconds) ?? 8) * 1000);
    const last = howlAutoLastActionRef.current || { at: 0, intensity: null };
    if (now - last.at < cooldownMs) {
      const remaining = Math.ceil((cooldownMs - (now - last.at)) / 1000);
      setHowlAutoStatus(`Sarah holding for ${remaining}s after last adjustment.`);
      return;
    }

    const channel = howlCommandForm.channel || "a";
    const observedIntensity = readHowlChannelIntensity(howlTelemetry, channel);
    const currentIntensity = readNumber(observedIntensity, last.intensity, howlCommandForm.intensity, 0) ?? 0;
    const floor = Math.max(0, howlControlFloor);
    const ceiling = Math.max(floor, howlControlCeiling);
    const decision = computeHowlPhysiologyAction({
      prediction,
      multimodal: hrTelemetry?.multimodal || {},
      currentIntensity,
      floor,
      ceiling,
      settings: howlControlForm,
      state: howlChannelControllerRef.current[channel] || createHowlPhysiologyControllerState(currentIntensity),
    });
    howlPhysiologyControllerRef.current = decision.state;
    howlChannelControllerRef.current[channel] = decision.state;
    const target = decision.target;
    const desiredAction = decision.action;
    const dwellMs = decision.dwellMs;
    const reason = `sarah_auto_${desiredAction} near=${prediction.nearClimax} plateau=${prediction.plateauScore} recovery=${prediction.recovery} confidence=${prediction.controllerConfidence}`;

    if (target === Math.round(currentIntensity)) {
      howlAutoCandidateRef.current = { key: "", since: 0, target: null };
      setHowlAutoStatus(`${decision.explanation} ${prediction.reason || prediction.label}`);
      return;
    }

    const candidateKey = `${desiredAction}:${target}`;
    const candidate = howlAutoCandidateRef.current || { key: "", since: 0, target: null };
    if (candidate.key !== candidateKey) {
      howlAutoCandidateRef.current = { key: candidateKey, since: now, target };
      const waitSeconds = Math.max(1, Math.ceil(dwellMs / 1000));
      setHowlAutoStatus(
        desiredAction === "build_ramp"
          ? `Sarah is watching a sustained build before nudging intensity to ${target}. Holding about ${waitSeconds}s to confirm it is not just noise.`
          : desiredAction === "final_approach" || desiredAction === "reapproach"
            ? `Sarah is confirming ${desiredAction === "reapproach" ? "recovery clearance" : "threshold stability"} for about ${waitSeconds}s before advancing to ${target}.`
            : `Sarah is confirming a genuine recovery window for about ${waitSeconds}s before the shallow retreat to ${target}.`
      );
      return;
    }

    if (now - candidate.since < dwellMs) {
      const remaining = Math.max(1, Math.ceil((dwellMs - (now - candidate.since)) / 1000));
      setHowlAutoStatus(
        desiredAction === "build_ramp"
          ? `Sarah build watch holding ${remaining}s more before stepping up. ${prediction.reason || prediction.label}`
          : desiredAction === "final_approach" || desiredAction === "reapproach"
            ? `Sarah final-approach watch holding ${remaining}s more before stepping up. ${prediction.reason || prediction.label}`
            : `Sarah recovery watch holding ${remaining}s more before the bounded retreat. ${prediction.reason || prediction.label}`
      );
      return;
    }

    howlAutoLastActionRef.current = { at: now, intensity: target, reason };
    howlChannelControllerRef.current[channel] = { ...decision.state, expectedIntensity: target };
    howlAutoCandidateRef.current = { key: "", since: 0, target: null };
    setHowlCommandForm((prev) => ({ ...prev, intensity: target }));
    setHowlAutoStatus(
      `Sarah ${target > currentIntensity ? "increased" : "reduced"} Howl intensity to ${target} after ${Math.round(dwellMs / 1000)}s of stable ${decision.state.mode.replaceAll("_", " ")} evidence.`
    );
    sendHowlControlCommand("set_intensity", {
      channel,
      intensity: target,
      reason,
      controller: {
        source: "sarah_live_hrv_controller",
        nearClimax: prediction.nearClimax,
        recovery: prediction.recovery,
        recentSlope: prediction.recentSlope,
        label: prediction.label,
        hrvSignal: prediction.hrvSignal,
        hrvUsable: prediction.hrvUsable,
        rmssd: prediction.rmssd,
        rrCount: prediction.rrCount,
        currentHr: readNumber(hrTelemetry?.currentHr, hrTelemetry?.hr, hrTelemetry?.heartRate),
        observedIntensity,
        previousIntensity: currentIntensity,
        targetIntensity: target,
        desiredAction,
        dwellMs,
        confirmationCount: prediction.confirmationCount,
        buildEligibleForNearClimax: prediction.buildEligibleForNearClimax,
        plateauScore: prediction.plateauScore,
        physiologicalIntensity: prediction.physiologicalIntensity,
        controllerConfidence: prediction.controllerConfidence,
        multimodalTrusted: prediction.multimodalTrusted,
        respirationBpm: prediction.respirationBpm,
        possibleBreathHold: prediction.possibleBreathHold,
        motionClass: prediction.motionClass,
        retainedPeakIntensity: decision.state.peakIntensity,
        recoveryFloor: decision.state.recoveryFloor,
        manualFloor: decision.state.manualFloor ?? null,
      },
    });
  }, [
    howlCommandForm.channel,
    howlCommandForm.intensity,
    howlControlBusy,
    howlControlCeiling,
    howlControlFloor,
    howlControlForm.autoCooldownSeconds,
    howlControlForm.buildRampEnabled,
    howlControlForm.buildStep,
    howlControlForm.buildThreshold,
    howlControlForm.finalApproachEnabled,
    howlControlForm.finalApproachStep,
    howlControlForm.maxRecoveryRetreat,
    howlControlForm.nearClimaxReductionEnabled,
    howlControlForm.nearClimaxThreshold,
    howlControlForm.plateauThreshold,
    howlControlForm.recoveryReductionEnabled,
    howlControlForm.recoveryThreshold,
    howlControlForm.reduceStep,
    howlManualControlsUnlocked,
    howlSarahAutoEnabled,
    howlTelemetry,
    hrConnected,
    hrTelemetry,
    prediction,
    recordingActive,
    sendHowlControlCommand,
  ]);
  const emgCalibrationSteps = useMemo(() => {
    if (!usingPerinealEmgConfig) return EMG_CALIBRATION_STEPS;
    return EMG_CALIBRATION_STEPS.map((step) => {
      if (step.key === "neutral") {
        return {
          ...step,
          label: "Relaxed baseline",
          instruction: "Relax the pelvic floor/perineal body and hold still for a quiet reference.",
        };
      }
      if (step.key === "both_max") {
        return {
          ...step,
          label: "Comfortable contraction",
          instruction: "Briefly contract the perineal body/pelvic floor as clearly as is comfortable, then release.",
        };
      }
      if (step.key === "left_max") {
        return {
          ...step,
          label: "Primary channel contraction",
          instruction: "Use this only with dual-channel placement when the primary perineal channel should be calibrated separately.",
        };
      }
      if (step.key === "right_max") {
        return {
          ...step,
          label: "Aux channel contraction",
          instruction: "Use this only with dual-channel placement when the aux/reference channel should be calibrated separately.",
        };
      }
      return step;
    });
  }, [usingPerinealEmgConfig]);
  const maxHr = useMemo(() => {
    const values = telemetryHistory.map((point) => point.hr).filter((value) => value != null);
    const current = readNumber(hrTelemetry?.currentHr, hrTelemetry?.hr, hrTelemetry?.heartRate);
    if (current != null) values.push(current);
    return values.length ? Math.max(...values) : null;
  }, [hrTelemetry, telemetryHistory]);

  const setFocusView = useCallback((enabled, mode = "media") => {
    const nextParams = new URLSearchParams(searchParams);
    if (enabled) {
      nextParams.set("display", mode === "telemetry" ? "telemetry" : "media");
    } else {
      nextParams.delete("display");
    }
    setSearchParams(nextParams);
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    if (!focusView) return undefined;
    const previousBodyOverflow = document.body.style.overflow;
    const previousDocumentOverflow = document.documentElement.style.overflow;
    const handleFocusViewKeyDown = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setSelectedTelemetryPanel("");
      setFocusView(false);
    };
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    window.addEventListener("keydown", handleFocusViewKeyDown, { capture: true });
    return () => {
      window.removeEventListener("keydown", handleFocusViewKeyDown, { capture: true });
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousDocumentOverflow;
    };
  }, [focusView, setFocusView]);

  useEffect(() => {
    localStorage.setItem(TELEMETRY_DASHBOARD_STORAGE_KEY, JSON.stringify(telemetryDashboard));
  }, [telemetryDashboard]);

  const [telemetryPreset,setTelemetryPreset]=useState(()=>localStorage.getItem("sarah.telemetry.preset")||"custom");
  const applyTelemetryPreset = name => {
    setTelemetryPreset(name);localStorage.setItem("sarah.telemetry.preset",name);
    const panels = name === 'bedside' ? ['vitals'] : ['vitals','cardiac','phase','threshold','civet','howl'];
    setTelemetryDashboard(previous => defaultTelemetryDashboard().map(panel => ({...panel,enabled:panels.includes(panel.id)||Boolean(previous.find(p=>p.id===panel.id)?.enabled && !['respiratory','engine'].includes(panel.id))})));
    const hide=['metric:Respiration','metric:Chest Motion','metric:RR Samples'];
    if(name==='bedside')hide.push('metric:SDNN','metric:Below recent peak','metric:Recovery');
    setHiddenTelemetryItems(hide);setSelectedTelemetryPanel('');setTelemetryControlsOpen(false);
    const weights = name==='device' ? {civet:{widthWeight:1.8,heightWeight:3},howl:{heightWeight:2}}
      : name==='cardiac' ? {cardiac:{widthWeight:1.6,heightWeight:3}}
      : name==='response' ? {threshold:{heightWeight:2.5},phase:{heightWeight:1.4}} : {};
    window.dispatchEvent(new CustomEvent('telemetry-layout-reset',{detail:weights}));
  };

  useEffect(()=>{
    if(!telemetryFocusView||localStorage.getItem('sarah.telemetry.preset'))return;
    if(window.innerWidth<600)applyTelemetryPreset('bedside');
    else if(window.innerHeight<500)applyTelemetryPreset('cardiac');
  },[telemetryFocusView]);

  const telemetryPanelEnabled = useCallback((id) => (
    telemetryDashboard.find((panel) => panel.id === id)?.enabled !== false
  ), [telemetryDashboard]);

  const telemetryPanelOrder = useCallback((id) => {
    const index = telemetryDashboard.findIndex((panel) => panel.id === id);
    return index < 0 ? TELEMETRY_DASHBOARD_PANELS.length : index;
  }, [telemetryDashboard]);

  const telemetryPanelLayout = useCallback((id) => {
    const definition = telemetryDefinitions.find((panel) => panel.id === id);
    const saved = telemetryDashboard.find((panel) => panel.id === id);
    return {
      cols: Math.max(3, Math.min(12, Number(saved?.cols) || definition?.cols || 6)),
      rows: Math.max(1, Math.min(8, Number(saved?.rows) || definition?.rows || 3)),
    };
  }, [telemetryDashboard, captureIsBodyExploration]);

  const updateTelemetryPanel = useCallback((id, update) => {
    setTelemetryDashboard((previous) => previous.map((panel) => (
      panel.id === id ? { ...panel, ...update } : panel
    )));
  }, []);

  const moveTelemetryPanel = useCallback((id, direction) => {
    setTelemetryDashboard((previous) => {
      const index = previous.findIndex((panel) => panel.id === id);
      const nextIndex = index + direction;
      if (index < 0 || nextIndex < 0 || nextIndex >= previous.length) return previous;
      const next = [...previous];
      [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
      return next;
    });
  }, []);

  const reorderTelemetryPanel = useCallback((sourceId, targetId) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    setTelemetryDashboard((previous) => {
      const sourceIndex = previous.findIndex((panel) => panel.id === sourceId);
      const targetIndex = previous.findIndex((panel) => panel.id === targetId);
      if (sourceIndex < 0 || targetIndex < 0) return previous;
      const next = [...previous];
      const [moved] = next.splice(sourceIndex, 1);
      next.splice(targetIndex, 0, moved);
      return next;
    });
  }, []);

  const clearMediaVideo = useCallback(() => {
    if (mediaObjectUrlRef.current) {
      URL.revokeObjectURL(mediaObjectUrlRef.current);
      mediaObjectUrlRef.current = null;
    }
    setMediaVideo(null);
    setMediaPlaying(false);
    setMediaProcessing("");
    setMediaError("");
    if (mediaInputRef.current) mediaInputRef.current.value = "";
  }, []);

  const loadMediaFile = useCallback(async (file) => {
    if (!isMediaVideoFile(file)) {
      setMediaError("Choose a video file. WMV, MP4, WebM, MOV, MKV, M4V, and AVI are accepted.");
      return;
    }
    if (mediaObjectUrlRef.current) URL.revokeObjectURL(mediaObjectUrlRef.current);
    mediaObjectUrlRef.current = null;
    setMediaError("");
    if (needsMediaTranscode(file)) {
      setMediaProcessing(`Converting ${file.name} to MP4 for browser playback...`);
      setMediaVideo(null);
      try {
        const converted = await base44.integrations.Core.ConvertVideoForPlayback({ file, label: file.name });
        setMediaVideo({
          url: converted.url || converted.file_url,
          name: file.name,
          size: file.size,
          convertedName: converted.filename,
          convertedSize: converted.size,
          converted: true,
        });
        setMediaPlaying(false);
      } catch (error) {
        setMediaError(error?.data?.error || error?.message || "Could not convert that WMV for playback.");
      } finally {
        setMediaProcessing("");
      }
      return;
    }
    const url = URL.createObjectURL(file);
    mediaObjectUrlRef.current = url;
    setMediaVideo({ url, name: file.name, size: file.size, converted: false });
    setMediaPlaying(false);
    setMediaProcessing("");
  }, []);

  const loadMediaFiles = useCallback((filesList) => {
    const file = Array.from(filesList || []).find(isMediaVideoFile);
    if (file) loadMediaFile(file);
    else setMediaError("Drop or choose a video file. WMV, MP4, WebM, MOV, MKV, M4V, and AVI are accepted.");
  }, [loadMediaFile]);

  const openMediaFullscreen = useCallback(async () => {
    const player = mediaPlayerRef.current;
    if (!player) return;
    if (player.requestFullscreen) await player.requestFullscreen();
    else if (player.webkitRequestFullscreen) player.webkitRequestFullscreen();
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      setMediaFullscreen(document.fullscreenElement === mediaPlayerRef.current || document.webkitFullscreenElement === mediaPlayerRef.current);
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    document.addEventListener("webkitfullscreenchange", onFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      document.removeEventListener("webkitfullscreenchange", onFullscreenChange);
    };
  }, []);

  useEffect(() => () => {
    if (mediaObjectUrlRef.current) URL.revokeObjectURL(mediaObjectUrlRef.current);
  }, []);

  useEffect(() => {
    const video = mediaVideoRef.current;
    if (!video) {
      setMediaPlaying(false);
      return undefined;
    }
    const syncPlaying = () => setMediaPlaying(!video.paused && !video.ended);
    syncPlaying();
    video.addEventListener("play", syncPlaying);
    video.addEventListener("pause", syncPlaying);
    video.addEventListener("ended", syncPlaying);
    return () => {
      video.removeEventListener("play", syncPlaying);
      video.removeEventListener("pause", syncPlaying);
      video.removeEventListener("ended", syncPlaying);
    };
  }, [mediaVideo]);

  const toggleMediaPlayback = useCallback(async () => {
    const video = mediaVideoRef.current;
    if (!video) return;
    try {
      if (video.paused || video.ended) {
        await video.play();
      } else {
        video.pause();
      }
    } catch (error) {
      setMediaError(error?.message || "Could not start video playback.");
    }
  }, []);

  const refreshFiles = async () => {
    const res = await fetch(apiUrl("/live-capture/refresh-files"), { method: "POST" });
    if (res.ok) setFiles(await res.json());
  };

  const ensureSession = async (recordingOverride = recording) => {
    const currentPmdStore = directH10PmdStoreRef.current;
    const currentMultimodal = h10MultimodalRef.current || {};
    const currentPmdMessage = directH10StatusRef.current?.pmdMessage || directH10Status.pmdMessage || "";
    const currentRawStreamsActive = Boolean(
      directH10Source
      && currentPmdStore.ecgSamples.length > 0
      && currentPmdStore.accelerometerSamples.length > 0
    );
    const currentRawStreamFailure = Boolean(
      directH10Source
      && healthHrConnected
      && !currentRawStreamsActive
      && /unavailable|rejected|timed out|delivered no complete sensor stream|failed/i.test(currentPmdMessage)
    );
    const currentRespiration = currentMultimodal.respiration || h10Respiration;
    const currentMotion = currentMultimodal.motion || h10Motion;
    const capturePreflight = {
      capturedAt: new Date().toISOString(),
      guidanceMode: liveGuidanceMode.label,
      hr: {
        available: Boolean(healthRecentHrPacket),
        connected: Boolean(healthHrConnected),
        source: serverHrLabel,
      },
      rrHrv: {
        available: Boolean(healthRrUsable),
        quality: String(hrvQuality || "unavailable").toLowerCase(),
        sampleCount: Number(rrCount || 0),
      },
      rawH10: {
        available: currentRawStreamsActive,
        ecgAvailable: currentPmdStore.ecgSamples.length > 0,
        accelerometerAvailable: currentPmdStore.accelerometerSamples.length > 0,
        full: currentRawStreamsActive,
        failed: currentRawStreamFailure,
        ecgSamples: Number(currentPmdStore.ecgSamples.length || 0),
        accelerometerSamples: Number(currentPmdStore.accelerometerSamples.length || 0),
        message: currentPmdMessage,
        diagnostics: currentPmdStore.diagnostics || null,
      },
      respiration: {
        available: Boolean(currentRespiration.available),
        source: currentRespiration.source || "unavailable",
        confidence: currentRespiration.confidence || "unavailable",
        reason: currentRespiration.reason || "",
      },
      motion: {
        available: Boolean(currentMotion.available),
        source: currentMotion.source || "unavailable",
        state: currentMotion.class || "unavailable",
      },
      emg: {
        configured: Boolean(emgConfigured),
        available: Boolean(healthTelemetryEmgLive),
      },
      obs: {
        preferred: Boolean(obsPreferred),
        ready: Boolean(obsReady),
        recording: Boolean(recordingActive),
      },
    };
    const res = await fetch(apiUrl("/live-capture/ensure-session"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recording: recordingOverride, captureKind, capturePreflight }),
    });
    if (res.ok) {
      const data = await res.json();
      setLiveSession(data.session);
      return data.session;
    }
    return null;
  };
  ensureSessionRef.current = ensureSession;

  useEffect(() => {
    if (!recordingTransportActive) {
      capturePreflightSyncKeyRef.current = "";
      return undefined;
    }
    const recordingKey = String(recording?.startedAtMs || recording?.filename || "recording");
    if (capturePreflightSyncKeyRef.current === recordingKey) return undefined;
    capturePreflightSyncKeyRef.current = recordingKey;
    // OBS can create the record server-side before the browser sees the state
    // transition. Refresh the record a moment later so the actual PMD sample
    // counts and control errors—not an empty startup snapshot—are preserved.
    const timer = window.setTimeout(() => {
      ensureSessionRef.current?.(recording).catch(() => {
        capturePreflightSyncKeyRef.current = "";
      });
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [recording?.filename, recording?.startedAtMs, recordingTransportActive]);

  const voiceRecordingSupported = typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== "undefined";
  const wakePlatform = liveVoiceWakePlatform();
  const desktopWakeUnsupported = isSarahDesktopRuntime() && !wakePlatform;
  const voiceReady = Boolean(wakePlatform);
  const embeddedObsStatus = status?.hr?.relay?.obs || null;
  const obsReady = Boolean(recordingActive || embeddedObsStatus?.identified);
  const emgRecent = isRecent(emgSourceAt);
  const liveSessionPaused = Boolean(liveSession?.activeSessionId && liveSession?.active && !recordingActive);

  const stopObsRecording = useCallback(async () => {
    if (!recordingTransportActive || endingSession) return;
    setEndingSession(true);
    try {
      let relayUrl;
      relayUrl = getLiveCaptureRelayUrl();

      let socket = directH10RelaySocketRef.current;
      if (!socket || [WebSocket.CLOSING, WebSocket.CLOSED].includes(socket.readyState)) {
        socket = new WebSocket(relayUrl);
        directH10RelaySocketRef.current = socket;
      }
      if (socket.readyState === WebSocket.CONNECTING) {
        await new Promise((resolve, reject) => {
          const timeout = window.setTimeout(() => reject(new Error("Sarah timed out connecting to the OBS relay.")), 5000);
          socket.addEventListener("open", () => {
            window.clearTimeout(timeout);
            resolve();
          }, { once: true });
          socket.addEventListener("error", () => {
            window.clearTimeout(timeout);
            reject(new Error("Sarah could not connect to the OBS relay."));
          }, { once: true });
        });
      }
      if (socket.readyState !== WebSocket.OPEN) throw new Error("The local OBS relay is not ready.");
      socket.send(JSON.stringify({
        type: "obs_stop_record",
        source: "live_capture_ui",
        requestId: crypto.randomUUID(),
        requestedAt: new Date().toISOString(),
      }));

      const deadline = Date.now() + 20_000;
      while (Date.now() < deadline) {
        await wait(300);
        const response = await fetch(apiUrl("/live-capture/status"), { cache: "no-store" });
        if (!response.ok) continue;
        const nextStatus = await response.json();
        setStatus(nextStatus);
        setRecording(nextStatus?.hr?.recording || null);
        if (!nextStatus?.hr?.recording?.active) {
          setLaunchState({ phase: "recovery", message: "Recording stopped. Sarah is finalizing the session.", steps: [], busy: false, error: "" });
          toast({ title: "Session recording stopped", description: "Sarah is attaching telemetry and preparing the record for review." });
          return;
        }
      }
      throw new Error("OBS did not confirm that recording stopped within 20 seconds.");
    } catch (error) {
      toast({
        title: "Session could not be stopped",
        description: error?.message || "Stop recording in OBS, then Sarah will finalize the same session.",
        variant: "destructive",
      });
    } finally {
      setEndingSession(false);
    }
  }, [endingSession, recordingTransportActive, toast]);

  const endActiveSession = useCallback(async () => {
    if (endingSession) return;
    const confirmed = window.confirm(
      recordingTransportActive
        ? "End this active capture? Sarah will tell OBS to stop recording and will finalize the record."
        : "Finalize this active capture now? No OBS recording is currently running."
    );
    if (!confirmed) return;
    if (recordingTransportActive) {
      await stopObsRecording();
      return;
    }
    if (!liveSession?.activeSessionId || !liveSession?.active || liveSession?.importing) return;

    setEndingSession(true);
    try {
      const response = await fetch(apiUrl("/live-capture/end-session"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recording: recording || {} }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.error || "Sarah could not end the active session.");

      setLiveSession(data.session || null);
      setLaunchState({
        phase: "recovery",
        message: "Session ended. Sarah is preparing the record for review.",
        steps: [],
        busy: false,
        error: "",
      });
      toast({
        title: "Active session ended",
        description: "Telemetry was preserved and the record is ready for final processing.",
      });
    } catch (error) {
      toast({
        title: "Session could not be ended",
        description: error?.message || "Sarah could not finalize the active record.",
        variant: "destructive",
      });
    } finally {
      setEndingSession(false);
    }
  }, [endingSession, liveSession?.active, liveSession?.activeSessionId, liveSession?.importing, recording, recordingTransportActive, stopObsRecording, toast]);

  useEffect(() => {
    perinealProtocolRef.current = perinealProtocol;
  }, [perinealProtocol]);

  useEffect(() => {
    const detector = createPerinealEmgDetector({ calibration: perinealCalibration });
    perinealDetectorRef.current = detector;
    setPerinealDetectorSnapshot({ ...detector, counts: { ...detector.counts } });
    lastPerinealSampleSignatureRef.current = "";
  }, [
    perinealCalibration?.id,
    perinealCalibration?.baseline_mean_pct,
    perinealCalibration?.suggested_detection_threshold_pct,
    perinealCalibration?.suggested_strong_threshold_pct,
  ]);

  const appendLiveSessionEvents = useCallback(async (eventsToAdd, extraPatch = {}) => {
    const additions = (Array.isArray(eventsToAdd) ? eventsToAdd : [eventsToAdd])
      .filter(Boolean)
      .filter(shouldKeepLiveSessionEvent);
    if (!additions.length && !Object.keys(extraPatch).length) return;
    const camera = phoneCaptureRef.current;
    if (camera) {
      const events = new Map(camera.event_timeline.map((event, index) => [event.id || `existing-${index}`, event]));
      for (const event of additions) events.set(event.id || crypto.randomUUID(), event);
      Object.assign(camera, extraPatch, { event_timeline: [...events.values()].sort((a, b) => Number(a.time_s || 0) - Number(b.time_s || 0)) });
      setLiveEvents(camera.event_timeline);
      return;
    }
    const save = async () => {
      const sessionState = liveSession?.activeSessionId ? liveSession : await ensureSession();
      const sessionId = sessionState?.activeSessionId;
      if (!sessionId) throw new Error("No active live session is available.");
      const rows = await liveRecordApi.filter({ id: sessionId });
      const session = rows[0] || activeSessionDoc || {};
      const existing = Array.isArray(session.event_timeline) ? session.event_timeline : [];
      const seen = new Set(existing.map((event) => event.id).filter(Boolean));
      const merged = [...existing];
      for (const event of additions) {
        if (event.id && seen.has(event.id)) continue;
        if (event.id) seen.add(event.id);
        merged.push(event);
      }
      const patch = {
        ...extraPatch,
        event_timeline: merged.sort((a, b) => Number(a.time_s || 0) - Number(b.time_s || 0)),
      };
      await liveRecordApi.update(sessionId, patch);
      setLiveEvents(patch.event_timeline);
      setActiveSessionDoc((prev) => ({ ...(prev || session), ...patch }));
    };
    liveEventSaveQueueRef.current = liveEventSaveQueueRef.current.catch(() => {}).then(save);
    return liveEventSaveQueueRef.current;
  }, [activeSessionDoc, ensureSession, liveRecordApi, liveSession]);

  useEffect(() => {
    appendLiveSessionEventsRef.current = appendLiveSessionEvents;
  }, [appendLiveSessionEvents]);

  const resolveLiveSessionStartMs = useCallback((session = activeSessionDoc) => {
    const direct = Number(recording?.startedAtMs) || (liveSession?.startedAt ? new Date(liveSession.startedAt).getTime() : 0);
    if (direct && Number.isFinite(direct)) return direct;
    const sessionDateMs = new Date(session?.date || session?.capture_started_at || 0).getTime();
    if (!Number.isFinite(sessionDateMs) || sessionDateMs <= 0) return 0;
    if (session?.start_time && /^\d{1,2}:\d{2}/.test(String(session.start_time))) {
      const date = new Date(sessionDateMs);
      const [hour, minute] = String(session.start_time).split(":").map(Number);
      date.setHours(hour, minute, 0, 0);
      return date.getTime();
    }
    return sessionDateMs;
  }, [activeSessionDoc, liveSession?.startedAt, recording?.startedAtMs]);

  const readingIsInActiveSession = useCallback((reading, session = activeSessionDoc) => {
    if (!liveSession?.active || !liveSession?.activeSessionId) return false;
    const startMs = resolveLiveSessionStartMs(session);
    const final = Date.parse(session?.capture_finalized_at || liveSession?.finalizedAt || "");
    const endMs = Number.isFinite(final) ? final : liveSession?.active ? Date.now() : startMs + Math.max(0, Number(session?.duration_minutes || 0)) * 60000;
    return bloodPressureFallsInSession(reading, {startMs, endMs, sessionId: liveSession.activeSessionId,
      pauses: session?.capture_pause_intervals || liveSession?.pauseIntervals || []});
  }, [activeSessionDoc, liveSession, resolveLiveSessionStartMs]);

  const stampBloodPressureReadings = useCallback(async (readings = [], { source = "health_connect_auto" } = {}) => {
    const sessionState = liveSession?.activeSessionId ? liveSession : null;
    const sessionId = sessionState?.activeSessionId;
    if (!sessionId || bpSessionKeyRef.current !== sessionId) return { stamped: 0, latest: null };
    const rows = await liveRecordApi.filter({ id: sessionId });
    const session = rows[0] || activeSessionDoc || {};
    const startMs = resolveLiveSessionStartMs(session);
    if (!startMs) return { stamped: 0, latest: null };

    const existingIds = new Set((session.event_timeline || []).map((event) => event.id).filter(Boolean));
    const usable = readings
      .filter((reading) => readingIsInActiveSession(reading, session))
      .filter((reading) => !existingIds.has(`blood-pressure-${reading.id || new Date(reading.measured_at).getTime()}`))
      .sort((a, b) => new Date(a.measured_at).getTime() - new Date(b.measured_at).getTime());
    if (!usable.length) return { stamped: 0, latest: null };

    const events = usable.map((reading) => {
      const measuredMs = new Date(reading.measured_at).getTime();
      const timeS = Math.max(0, Math.round((measuredMs - startMs) / 1000));
      return {
        id: `blood-pressure-${reading.id || measuredMs}`,
        time_s: timeS,
        note: `Blood pressure captured: ${formatBloodPressure(reading)}`,
        label: "Blood pressure captured",
        category: ["physiology", "blood_pressure"],
        source,
        created_at: new Date().toISOString(),
        blood_pressure: {
          reading_id: reading.id,
          measured_at: reading.measured_at,
          timestamp_source: reading.timestamp_source,
          timestamp_note: reading.timestamp_note,
          systolic_mm_hg: reading.systolic_mm_hg,
          diastolic_mm_hg: reading.diastolic_mm_hg,
          pulse_bpm: reading.pulse_bpm ?? null,
          source_app: reading.source_app || "Health Connect",
          source_device: reading.source_device || "",
        },
      };
    });
    const latest = usable[usable.length - 1];
    if (bpSessionKeyRef.current !== sessionId) return { stamped: 0, latest: null };
    await appendLiveSessionEvents(events, {
      session_context: {
        ...(session.session_context || {}),
        blood_pressure: {
          reading_id: latest.id,
          measured_at: latest.measured_at,
          timestamp_source: latest.timestamp_source,
          timestamp_note: latest.timestamp_note,
          systolic_mm_hg: latest.systolic_mm_hg,
          diastolic_mm_hg: latest.diastolic_mm_hg,
          pulse_bpm: latest.pulse_bpm ?? null,
          source_app: latest.source_app || "Health Connect",
          source_device: latest.source_device || "",
          relationship: "captured_during_live_session",
        },
      },
      latest_blood_pressure_reading: {
        id: latest.id,
        measured_at: latest.measured_at,
        timestamp_source: latest.timestamp_source,
        timestamp_note: latest.timestamp_note,
        systolic_mm_hg: latest.systolic_mm_hg,
        diastolic_mm_hg: latest.diastolic_mm_hg,
        pulse_bpm: latest.pulse_bpm ?? null,
        source_app: latest.source_app || "Health Connect",
      },
    });
    return { stamped: events.length, latest };
  }, [
    activeSessionDoc,
    appendLiveSessionEvents,
    liveRecordApi,
    liveSession,
    readingIsInActiveSession,
    resolveLiveSessionStartMs,
  ]);

  const syncBloodPressureForLiveSession = useCallback(async ({ manual = false } = {}) => {
    if(isPhoneAcquisition())return;
    if (bpSyncInFlightRef.current) {
      if (manual) {
        setBpCapture((prev) => ({
          ...prev,
          message: "BP refresh is already running. Give it a second, then the latest reading will update here.",
        }));
      }
      return;
    }

    bpSyncInFlightRef.current = true;
    if (manual) {
      setBpCapture((prev) => ({
        ...prev,
        syncing: true,
        status: "syncing",
        error: "",
        message: "Refreshing BP readings...",
      }));
    }
    try {
      const nativeStatus = await getBloodPressureStatus().catch(() => ({ native: false, permissionGranted: false }));
      let readings = [];
      let nativeSyncAttempted = false;
      let nativePermissionGranted = Boolean(nativeStatus?.permissionGranted);

      if ((!bpOmronListening || manual) && nativeStatus?.native !== false && nativeStatus?.permissionGranted) {
        nativeSyncAttempted = true;
        const result = await syncBloodPressureFromHealthConnect({ days: 2, limit: 25 });
        readings = Array.isArray(result?.readings) ? result.readings : [];
      } else {
        const recent = await listRecentBloodPressure(25);
        readings = Array.isArray(recent?.readings) ? recent.readings : [];
      }

      if (nativeSyncAttempted) {
        const recent = await listRecentBloodPressure(25);
        readings = Array.isArray(recent?.readings) && recent.readings.length ? recent.readings : readings;
      }
      const latestStoredReading = readings[0] || null;
      if (latestStoredReading && !isPhoneAcquisition()) setStoredTelemetryBp(previous=>!previous||Date.parse(latestStoredReading.measured_at)>Date.parse(previous.measured_at)?latestStoredReading:previous);
      const camera = phoneCaptureRef.current;
      if (camera) {
        for (const reading of readings) {
          if (bloodPressureFallsInSession(reading, {
            startMs: Date.parse(camera.startedAt), endMs: Date.now(), sessionId: camera.id,
          })) camera.bloodPressure.set(bloodPressureKey(reading), reading);
        }
      }

      const stamped = await stampBloodPressureReadings(readings, {
        source: nativeSyncAttempted
          ? manual ? "health_connect_manual_sync" : "health_connect_auto_sync"
          : manual ? "blood_pressure_database_manual_refresh" : "blood_pressure_database_auto_refresh",
      });
      const activeSessionId = liveSession?.active ? liveSession.activeSessionId || null : null;
      const needsPermission = nativeStatus?.native !== false && !nativePermissionGranted;
      setBpCapture((prev) => {
        if (bpSessionKeyRef.current !== activeSessionId) return prev;
        if (bpOmronListening && !manual && !stamped.stamped) return prev;
        return ({
        ...prev,
        sessionId: stamped.latest
          ? activeSessionId
          : prev.sessionId === activeSessionId ? prev.sessionId : null,
        native: nativeStatus?.native !== false,
        permissionGranted: nativePermissionGranted,
        syncing: false,
        status: stamped.stamped
          ? "captured"
          : !manual && prev.status === "captured"
            ? "captured"
            : needsPermission
              ? "permission_needed"
              : "idle",
        lastReading: stamped.latest
          ? stamped.latest
          : prev.sessionId === activeSessionId ? prev.lastReading : null,
        lastCapturedAt: stamped.latest ? new Date().toISOString() : prev.lastCapturedAt,
        capturedCount: prev.capturedCount + stamped.stamped,
        message: stamped.stamped
          ? `Captured ${stamped.stamped} BP reading${stamped.stamped === 1 ? "" : "s"} into this session.`
          : latestStoredReading
            ? "Saved BP readings exist, but none were captured during this session."
            : needsPermission
              ? "Health Connect BP permission is not granted on this device. Desktop will still show readings after the phone syncs them."
              : (manual ? "No saved BP reading found yet." : prev.message || "BP sync is watching the local database."),
      });
      });
    } catch (error) {
      setBpCapture((prev) => ({
        ...prev,
        syncing: false,
        status: "error",
        error: error?.message || "Could not sync BP.",
        message: error?.message || "Could not sync BP.",
      }));
    } finally {
      bpSyncInFlightRef.current = false;
    }
  }, [bpOmronListening, liveSession?.active, liveSession?.activeSessionId, stampBloodPressureReadings]);

  const saveOmronBloodPressureForLiveSession = useCallback(async (reading) => {
    if (!reading) throw new Error("OMRON did not return a blood pressure reading.");
    reading = correctOmronFutureDstReading(reading);
    noteCuffReceipt(reading);
    const readingKey = reading.external_id || reading.id || `${reading.measured_at}-${reading.systolic_mm_hg}-${reading.diastolic_mm_hg}-${reading.pulse_bpm || ""}`;
    if (bpOmronSeenRef.current.has(readingKey)) return;
    const activeSessionId = liveSession?.active ? liveSession.activeSessionId || null : null;
    const camera = phoneCaptureRef.current;
    const cameraBelongs = camera && bloodPressureFallsInSession(reading, {
      startMs: Date.parse(camera.startedAt), endMs: Date.now(), sessionId: camera.id,
    });
    const belongs = Boolean(!camera && activeSessionId && readingIsInActiveSession(reading));
    const receipt = cuffReceiptSince(reading, bpCaptureOpenedAtRef.current);
    if (receipt) setBpCapture(prev => ({...prev, lastCuffReceipt:receipt, cuffDeliveryPending:true,
      ...(belongs && bpSessionKeyRef.current === activeSessionId ? {sessionId:activeSessionId,lastReading:reading} : {})}));
    const sessionId = cameraBelongs ? camera.id : belongs ? activeSessionId : null;
    let saved;
    try {saved=await ingestBloodPressureReadings([sessionId ? {...reading, session: sessionId} : reading]);}
    catch(error) {
      if(reading.local_saved){
        setBpCapture(prev=>({...prev,error:'',syncing:false,cuffDeliveryPending:true,message:'Saved on this phone · server copy pending.'}));
        error.mirrorPending=true;
      }
      throw error;
    }
    if (!Array.isArray(saved?.readings) || !saved.readings.length) throw new Error("The BP server did not confirm saving this reading. It will be retried.");
    const latestReading = {...saved.readings[0],...(reading.local_saved?{local_saved:true}:{})};
    setStoredTelemetryBp(previous => Date.parse(previous?.measured_at || "") > Date.parse(latestReading.measured_at) ? previous : latestReading);
    if (cameraBelongs) camera.bloodPressure.set(bloodPressureKey(latestReading), latestReading);
    if (bpSessionKeyRef.current !== activeSessionId) return;
    if (!belongs) {
      bpOmronSeenRef.current.add(readingKey);
      setBpCapture(prev => ({...prev, syncing:false, error:"", cuffDeliveryPending:false,
        message: cameraBelongs ? "Cuff reading saved to BP history and captured with this recording."
          : "Cuff reading saved to BP history."}));
      return;
    }
    const stamped = await stampBloodPressureReadings(saved.readings, {source:"omron_direct_ble_listener"});
    if (bpSessionKeyRef.current !== activeSessionId) return;
    bpOmronSeenRef.current.add(readingKey);
    setBpCapture(prev => ({...prev, native:true, syncing:false, error:"", cuffDeliveryPending:false, status:"captured", sessionId:activeSessionId,
      lastReading:stamped.latest || latestReading, lastCapturedAt:new Date().toISOString(),
      capturedCount:prev.capturedCount + (stamped.stamped || 0),
      message:`OMRON captured ${formatBloodPressure(latestReading)} during this session.`}));
  }, [liveSession?.active, liveSession?.activeSessionId, noteCuffReceipt, readingIsInActiveSession, stampBloodPressureReadings]);

  const saveOmronReadingRef = useRef(saveOmronBloodPressureForLiveSession);
  saveOmronReadingRef.current = saveOmronBloodPressureForLiveSession;

  const startOmronBloodPressureListenerForLiveSession = useCallback(async ({ auto = false, forceDevicePicker = false } = {}) => {
    if (bpOmronActionInFlightRef.current) {
      if (!auto) {
        setBpCapture((prev) => ({
          ...prev,
          message: "OMRON listener is already handling the previous tap.",
        }));
      }
      return false;
    }
    if (auto && !isOmronAutoListenEnabled()) return false;
    if (auto && !getRememberedOmronDevice()) return false;
    if (auto && getOmronBloodPressureListenerState()?.listening) {
      setBpOmronListening(true);
      return true;
    }

    bpOmronActionInFlightRef.current = true;
    setBpCapture((prev) => ({
      ...prev,
      syncing: true,
      status: "syncing",
      error: "",
      message: auto ? "Re-arming saved OMRON listener..." : "Starting OMRON listener...",
    }));
    try {
      await startOmronBloodPressureListener({
        forceDevicePicker,
        onHeldReading: (reading) => {
          noteCuffReceipt(reading);
          setHeldBpReadings((prev) => ({ ...prev, [bloodPressureKey(reading)]: reading }));
        },
        onStatus: (message, connection = {}) => {
          for (const reading of connection.pendingReadings || [connection.pendingReading].filter(Boolean)) noteCuffReceipt(reading);
          setBpCapture((prev) => ({
            ...prev,
            syncing: false,
            status: prev.error ? "error" : prev.lastReading ? prev.status : "armed",
            message: prev.error ? prev.message : message,
            cuffConnected: Boolean(connection.connected),
            cuffConnectionMessage: message,
            cuffDeliveryPending: Boolean(connection.deliveryError || connection.pendingReadings?.length || connection.pendingReading),
          }));
        },
        onReading: (reading) => {
          return saveOmronReadingRef.current(reading).catch((error) => {
            if(error.mirrorPending)throw error;
            setBpCapture((prev) => ({
              ...prev,
              syncing: false,
              status: "error",
              error: error?.message || "Could not save OMRON blood pressure.",
              message: error?.message || "Could not save OMRON blood pressure.",
            }));
            throw error;
          });
        },
        onDisconnect: ({ stopped } = {}) => {
          const stillArmed = !stopped && Boolean(getOmronBloodPressureListenerState()?.listening);
          setBpOmronListening(stillArmed);
          setBpCapture((prev) => ({
            ...prev,
            syncing: false,
            status: stillArmed ? "syncing" : (prev.lastReading ? "ready" : "idle"),
            message: stillArmed
              ? "OMRON is armed and waiting for the cuff to wake."
              : (prev.lastReading ? "OMRON listener stopped. Latest BP is saved." : "OMRON listener stopped before a BP reading arrived."),
          }));
        },
        onError: (error) => {
          setBpCapture((prev) => ({
            ...prev,
            syncing: false,
            status: "error",
            error: error?.message || "Could not parse OMRON blood pressure.",
            message: error?.message || "Could not parse OMRON blood pressure.",
          }));
        },
      });
      setOmronAutoListenEnabled(true);
      setBpOmronListening(true);

      return true;
    } catch (error) {
      setBpOmronListening(false);
      setBpCapture((prev) => ({
        ...prev,
        syncing: false,
        status: auto ? (prev.lastReading ? "ready" : "idle") : "error",
        error: auto ? "" : error?.message || "Could not start OMRON listener.",
        message: auto
          ? (prev.lastReading ? "Latest BP is saved. OMRON will re-arm when the cuff/app is available." : "OMRON auto-listen is waiting for the saved cuff to be available.")
          : error?.message || "Could not start OMRON listener.",
      }));
      return false;
    } finally {
      bpOmronActionInFlightRef.current = false;
    }
  }, [noteCuffReceipt, saveOmronBloodPressureForLiveSession]);

  const copyCuffDiagnostics = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(await getOmronConnectionDiagnostics(), null, 2));
      toast({title:"Cuff connection diagnostics copied",description:"Paste into this chat. No BP readings or device address are included."});
    } catch (error) { toast({title:"Could not copy cuff diagnostics",description:error.message,variant:"destructive"}); }
  }, [toast]);

  const toggleOmronBloodPressureListener = useCallback(async (forceStop = false) => {
    if (bpOmronActionInFlightRef.current) {
      setBpCapture((prev) => ({
        ...prev,
        message: "OMRON listener is already handling the previous tap.",
      }));
      return;
    }

    if (bpOmronListening || forceStop === true) {
      bpOmronActionInFlightRef.current = true;
      setBpCapture((prev) => ({
        ...prev,
        syncing: true,
        error: "",
        message: "Stopping OMRON listener...",
      }));
      try {
        setOmronAutoListenEnabled(false);
        await stopOmronBloodPressureListener();
        setBpOmronListening(false);
        setBpCapture((prev) => ({
          ...prev,
          syncing: false,
          status: prev.lastReading ? "ready" : "idle",
          message: "Cuff disconnected. Saved readings are retained.",
          cuffConnectionMessage: "Cuff disconnected.",
          cuffConnected: false,
        }));
      } catch (error) {
        setBpCapture((prev) => ({
          ...prev,
          syncing: false,
          status: "error",
          error: error?.message || "Could not stop OMRON listener.",
          message: error?.message || "Could not stop OMRON listener.",
        }));
      } finally {
        bpOmronActionInFlightRef.current = false;
      }
      return;
    }

    await startOmronBloodPressureListenerForLiveSession();
  }, [bpOmronListening, startOmronBloodPressureListenerForLiveSession]);

  useEffect(() => () => {
    if (detachedTelemetry) return;
    stopOmronBloodPressureListener().catch(() => {});
  }, [detachedTelemetry]);

  const requestBloodPressureForLiveCapture = useCallback(async () => {
    setBpCapture((prev) => ({
      ...prev,
      syncing: true,
      status: "syncing",
      error: "",
      message: "Requesting Health Connect BP permission...",
    }));
    try {
      const status = await requestBloodPressurePermission();
      setBpCapture((prev) => ({
        ...prev,
        native: status?.native !== false,
        permissionGranted: Boolean(status?.permissionGranted),
        syncing: false,
        status: status?.permissionGranted ? "ready" : "permission_needed",
        message: status?.permissionGranted ? "BP permission granted. Watching for readings." : "BP permission was not granted yet. Open Health Connect and grant Sarah blood pressure access manually.",
      }));
      if (status?.permissionGranted) {
        syncBloodPressureForLiveSession({ manual: true });
      }
    } catch (error) {
      setBpCapture((prev) => ({
        ...prev,
        syncing: false,
        status: "error",
        error: error?.message || "Could not request BP permission.",
        message: error?.message || "Could not request BP permission.",
      }));
    }
  }, [syncBloodPressureForLiveSession]);

  const openBloodPressureSettingsForLiveCapture = useCallback(async () => {
    setBpCapture((prev) => ({
      ...prev,
      syncing: true,
      error: "",
      message: "Opening Health Connect settings...",
    }));
    try {
      await openHealthConnectSettings();
      setBpCapture((prev) => ({
        ...prev,
        syncing: false,
        status: "permission_needed",
        message: "Health Connect opened. Grant Sarah blood pressure access, then return here and tap Sync BP now.",
      }));
    } catch (error) {
      setBpCapture((prev) => ({
        ...prev,
        syncing: false,
        status: "error",
        error: error?.message || "Could not open Health Connect settings.",
        message: error?.message || "Could not open Health Connect settings.",
      }));
    }
  }, []);

  const syncBloodPressureRef = useRef(syncBloodPressureForLiveSession);
  syncBloodPressureRef.current = syncBloodPressureForLiveSession;
  useEffect(() => {
    syncBloodPressureRef.current({ manual: false });
    const timer = window.setInterval(() => {
      syncBloodPressureRef.current({ manual: false });
    }, BLOOD_PRESSURE_SYNC_POLL_MS);
    return () => window.clearInterval(timer);
  }, [liveSession?.activeSessionId]);

  useEffect(() => {
    if (detachedTelemetry || !isSarahNativeShell()) return undefined;

    let mounted = true;
    let appStateHandle = null;
    const refreshAndRearmBloodPressure = () => {
      if (!mounted) return;
      const now = Date.now();
      if (now - bpForegroundRefreshCooldownRef.current < 12000) return;
      bpForegroundRefreshCooldownRef.current = now;
      const listenerState = getOmronBloodPressureListenerState();
      const listenerActive = Boolean(bpOmronListening || listenerState?.listening);
      if (!listenerActive && !bpOmronActionInFlightRef.current) {
        syncBloodPressureForLiveSession({ manual: false });
      }
      if (isOmronAutoListenEnabled() && !listenerActive && !bpOmronActionInFlightRef.current) {
        startOmronBloodPressureListenerForLiveSession({ auto: true }).catch(() => {});
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") refreshAndRearmBloodPressure();
    };

    if (isOmronAutoListenEnabled()) {
      window.setTimeout(refreshAndRearmBloodPressure, 500);
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    import("@capacitor/app")
      .then(({ App: CapacitorApp }) => CapacitorApp?.addListener?.("appStateChange", ({ isActive } = {}) => {
        if (isActive) refreshAndRearmBloodPressure();
      }))
      .then((handle) => {
        appStateHandle = handle;
      })
      .catch(() => {});

    return () => {
      mounted = false;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      appStateHandle?.remove?.();
    };
  }, [
    bpOmronListening,
    detachedTelemetry,
    liveSession?.activeSessionId,
    startOmronBloodPressureListenerForLiveSession,
    syncBloodPressureForLiveSession,
  ]);

  useEffect(()=>{localStorage.setItem('sarah.encouragement.mode',liveCueSettings.generationMode||'generated');},[liveCueSettings.generationMode]);

  const voiceMonitoringActive = Boolean(recentHrPacket && !recordingPaused && !status?.monitoring?.paused);
  const voiceObservationId = liveSession?.activeSessionId || phoneCaptureRef.current?.id || `monitor:${localObservationRef.current.startedAt || status?.monitoring?.observationStartedAt || "live"}`;
  const liveCuePhraseBank = useMemo(
    () => resolveLiveCuePhraseBank(liveCueSettings, { captureKind }),
    [captureKind, liveCueSettings],
  );
  const liveCueAudio = useLiveCueAudio({
    phrases: liveCueSettings.generationMode!=="prerecorded"?{voice_check:["Sarah is ready. I’ll keep feedback brief and grounded in your live readings."]}:liveCuePhraseBank.phrases,
    settings: liveCuePhraseBank.settings,
    enabled: liveCueSettings.enabled,
  });
  const phaseAnnouncements = usePhaseAnnouncements({
    prediction: monitoringPrediction, voiceSettings: liveCuePhraseBank.settings, sessionId: voiceObservationId,
    microphoneActive: annotationRecording,
    sample: { active: voiceMonitoringActive, measuredAt: timestampMs(hrTelemetry?.measuredAt || hrTelemetry?.receivedAt),
      hr: hrTelemetry?.currentHr, baselineHr: hrTelemetry?.baselineHr, buildConfidence: hrTelemetry?.buildConfidence,
      bodyExploration: captureIsBodyExploration },
  });
  const liveCueEngine = useLiveCueEngine({
    active: voiceMonitoringActive,
    captureKind,
    cueSettings: liveCueSettings,
    audio: liveCueAudio,
    sessionId: voiceObservationId,
    getSessionTime: () => recordingActive || cameraRecording ? getCurrentSessionTime() : telemetryHistory.at(-1)?.sessionTimeSec || 0,
    microphoneActive: annotationRecording,
    onTimelineEvent: (event) => {
      const finalEvent = {
        id: `live-cue-${event.type}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        source: "sarah_live_cue",
        label: event.label,
        note: event.label,
        time_s: event.time_s,
        category: event.type,
        metadata: event.metadata,
      };
      if (recordingActive || cameraRecording) appendLiveSessionEvents(finalEvent).catch(() => {});
    },
  });

  const toggleLiveEncouragement = useCallback(async () => {
    if (liveCueSettings.enabled) {
      liveCueAudio.stop();
      liveCueEngine.reset();
      setLiveCueSettings((previous) => ({ ...previous, enabled: false }));
      return;
    }
    try {
      await liveCueAudio.unlock();
      setLiveCueSettings((previous) => ({ ...previous, enabled: true }));
    } catch (error) {
      toast({
        title: "Sarah encouragement could not start",
        description: error?.message || "Audio playback is unavailable in this browser context.",
        variant: "destructive",
      });
    }
  }, [liveCueAudio, liveCueEngine, liveCueSettings.enabled, toast]);

  const testLiveEncouragement = useCallback(async () => {
    try {
      const result = await liveCueAudio.testVoice();
      if (!result.ok) throw new Error(liveCuePlaybackMessage(result.reason) || "Sarah could not play the test clip.");
      toast({ title: "Sarah voice test", description: "Playing through this device's current audio output." });
    } catch (error) {
      toast({ title: "Sarah voice needs attention", description: error?.message || "Unable to play Sarah voice.", variant: "destructive" });
    }
  }, [liveCueAudio.testVoice, toast]);

  useEffect(() => {
    if (!voiceMonitoringActive || !liveCueSettings.enabled || liveCueAudio.status.phase !== "idle") return;
    liveCueAudio.prepare().catch((error) => {
      toast({
        title: "Sarah encouragement is unavailable",
        description: error?.message || "The encouragement clips could not be prepared.",
        variant: "destructive",
      });
    });
  }, [liveCueAudio, liveCueSettings.enabled, voiceMonitoringActive, toast]);

  useEffect(() => {
    const enableAudio = () => {
      if (liveCueSettings.enabled) liveCueAudio.unlock().catch(() => {});
      if (phaseAnnouncements.settings.enabled) phaseAnnouncements.audio.unlock().catch(() => {});
    };
    document.addEventListener('pointerdown',enableAudio);
    document.addEventListener('keydown',enableAudio);
    return () => { document.removeEventListener('pointerdown',enableAudio);document.removeEventListener('keydown',enableAudio); };
  },[liveCueSettings.enabled,liveCueAudio.unlock,phaseAnnouncements.settings.enabled,phaseAnnouncements.audio.unlock]);

  const waitForRecentHrPacket = useCallback((timeoutMs = 25000) => new Promise((resolve) => {
    const started = Date.now();
    const timer = window.setInterval(() => {
      if (hasRecentHrPacket()) {
        window.clearInterval(timer);
        resolve(true);
      } else if (Date.now() - started >= timeoutMs) {
        window.clearInterval(timer);
        resolve(false);
      }
    }, 350);
  }), [hasRecentHrPacket]);

  const saveSessionDetails = async () => {
    if(!liveSession?.activeSessionId || !liveSession?.active)return;
    try {
      const patch={title:sessionTitle.trim(),notes:sessionNotes};
      await liveRecordApi.update(liveSession.activeSessionId,patch);
      setActiveSessionDoc(old=>({...old,...patch}));sessionDetailsDirty.current=false;setSessionDetailsStatus('Session title and notes saved.');
    }catch(error){setSessionDetailsStatus(`Details were not saved: ${error.message}`);}
  };
  useEffect(()=>{
    if(!liveSession?.active || !liveSession.activeSessionId || !pendingSessionDetails.current)return;
    const details=pendingSessionDetails.current;pendingSessionDetails.current=null;
    liveRecordApi.update(liveSession.activeSessionId,details).then(()=>{sessionDetailsDirty.current=false;setSessionDetailsStatus('Session title and notes saved.');}).catch(error=>setSessionDetailsStatus(`Details were not saved: ${error.message}. Use Save session details to retry.`));
  },[liveSession?.active,liveSession?.activeSessionId,liveRecordApi]);
  useEffect(()=>{
    if(!activeSessionDoc?.id || !liveSession?.active || sessionDetailsDirty.current)return;
    setSessionTitle(activeSessionDoc.title||'');setSessionNotes(activeSessionDoc.notes||'');
  },[activeSessionDoc?.id,activeSessionDoc?.title,activeSessionDoc?.notes,liveSession?.active]);
  const startSessionRecording = async () => {
    if(launchState.busy||sessionStartInFlight.current)return;
    sessionStartInFlight.current=true;
    const draftDetails={...(sessionTitle.trim()?{title:sessionTitle.trim()}:{}),...(sessionNotes?{notes:sessionNotes}:{})};
    setSessionDetailsStatus('Checking the shared session…');
    try {
      const check=await fetch(apiUrl('/live-capture/status'),{cache:'no-store',signal:AbortSignal.timeout(5000)});
      if(!check.ok)throw Error('Cannot verify the shared session. Reconnect to Sarah before starting.');
      const shared=await check.json();setSessionSyncedAt(Date.now());setStatus(shared);setRecording(shared.hr?.recording||null);setLiveSession(shared.session||null);
      if(shared.session?.active){
        pendingSessionDetails.current=null;sessionDetailsDirty.current=false;
        setSessionDetailsStatus('Joined the existing shared session. Controls and telemetry follow the server.');
        setLaunchState(prev=>({...prev,busy:false,error:'',message:'Joined the existing shared session. Controls and telemetry follow the server.'}));return;
      }
      pendingSessionDetails.current=draftDetails;
      setSessionDetailsStatus('Details will be attached when Sarah confirms the new session.');
      if(!shared.hr?.recording?.active){
        if(!obsReady)throw Error('OBS is not connected. Open OBS on the recording computer, or use phone / browser camera instead.');
        if(!liveSession?.active){
          const reply=await fetch(apiUrl('/live-capture/capture-kind'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({captureKind})});
          if(!reply.ok)throw Error((await reply.json()).error||'Could not set session type.');
        }else await saveSessionDetails();
        await startFromLaunchpad({allowWithoutRawSensors:true});
        setLaunchState(prev=>({...prev,busy:true,message:'Starting OBS recording…'}));
        let socket=directH10RelaySocketRef.current;
        if(!socket || socket.readyState>WebSocket.OPEN){socket=new WebSocket(getLiveCaptureRelayUrl());directH10RelaySocketRef.current=socket;}
        if(socket.readyState===WebSocket.CONNECTING)await new Promise((resolve,reject)=>{
          const timer=setTimeout(()=>reject(Error('OBS relay connection timed out.')),6000);
          socket.addEventListener('open',()=>{clearTimeout(timer);resolve();},{once:true});
          socket.addEventListener('error',()=>{clearTimeout(timer);reject(Error('OBS relay is unavailable.'));},{once:true});
        });
        socket.send(JSON.stringify({type:'obs_start_record',source:'live_capture_session',requestId:crypto.randomUUID(),requestedAt:new Date().toISOString()}));
      }
      const deadline=Date.now()+20000;
      while(Date.now()<deadline){
        const response=await fetch(apiUrl('/live-capture/status'),{cache:'no-store'});const snapshot=await response.json();
        setStatus(snapshot);setRecording(snapshot.hr?.recording||null);setLiveSession(snapshot.session);
        if(snapshot.hr?.recording?.active && snapshot.session?.active){setLaunchState(prev=>({...prev,busy:false,error:'',message:'OBS and Sarah session recording confirmed.'}));return;}
        await wait(400);
      }
      throw Error('OBS/Sarah did not confirm recording. Check OBS before proceeding; live heart rate alone does not mean a session is recording.');
    }catch(error){setLaunchState(prev=>({...prev,busy:false,error:error.message}));}
    finally{sessionStartInFlight.current=false;}
  };

  const setLaunchStep = useCallback((label, state = "active") => {
    setLaunchState((prev) => {
      const labels = ["Restoring setup", "Preparing voice", "Connecting H10", "Waiting for heart rate", "Verifying raw sensors", "Checking OBS", "Starting session", "Live"];
      const currentIndex = labels.indexOf(label);
      return {
        ...prev,
        phase: state === "done" && label === "Live" ? "live" : label,
        message: label,
        steps: labels.map((item, index) => ({
          label: item,
          active: item === label && state !== "done",
          done: currentIndex >= 0 && index < currentIndex || (item === label && state === "done"),
        })),
      };
    });
  }, []);

  const saveSuccessfulLaunchProfile = useCallback((sessionState) => {
    const next = saveLiveCaptureLaunchProfile(buildLaunchProfileFromRuntime({
      captureKind,
      captureMode,
      hrSourceSettings,
      emgSensorConfig,
      telemetryNoticesEnabled,
      heartbeatAudioEnabled,
      howlControlForm,
      mediaVideo,
      cueSettings: liveCueSettings,
      liveSession: sessionState || liveSession,
    }));
    setLaunchProfile(next);
  }, [captureKind, captureMode, emgSensorConfig, heartbeatAudioEnabled, howlControlForm, hrSourceSettings, liveCueSettings, liveSession, mediaVideo, telemetryNoticesEnabled]);

  const startFromLaunchpad = useCallback(async ({ allowWithoutRawSensors = false } = {}) => {
    if (launchInFlightRef.current) return launchInFlightRef.current;
    // Use the launch gesture before any network await, including when encouragement is off.
    if (phaseAnnouncements.settings.enabled) phaseAnnouncements.audio.unlock().catch(() => {});
    const transaction = (async () => {
      setLaunchState({ phase: "starting", message: "Starting session...", steps: [], busy: true, error: "" });
      let rawSensorWarning = "";
      let voiceWarning = "";
      try {
        setLaunchStep("Restoring setup");
        writeHrSourceSettings(hrSourceSettings);
        await applyHrSourceSettings(hrSourceSettings);

        setLaunchStep("Preparing voice");
        let voiceReadyForLaunch = false;
        if (liveCueSettings.enabled) {
          try {
            await liveCueAudio.unlock();
            const prepared = await liveCueAudio.prepare();
            voiceReadyForLaunch = Boolean(prepared?.ok);
          } catch (error) {
            voiceWarning = error?.message || "Sarah voice cues could not be prepared.";
          }
        }

        const directH10Launch = hrSourceSettings.source === "direct_h10";
        if (directH10Launch && !hasRecentHrPacket()) {
          const currentH10 = directH10StatusRef.current || {};
          setLaunchStep("Connecting H10");
          if (!currentH10.connected && !currentH10.connecting) {
            await connectDirectH10({ launch: true });
          }
        }

        setLaunchStep("Waiting for heart rate");
        let receivedHr = await waitForRecentHrPacket(directH10Launch ? 60000 : 25000);
        if (!receivedHr && directH10Launch) {
          const currentH10 = directH10StatusRef.current || {};
          if (!currentH10.connected && !currentH10.connecting) {
            setLaunchStep("Connecting H10");
            await connectDirectH10({ autoReconnect: true, launch: true });
            setLaunchStep("Waiting for heart rate");
            receivedHr = await waitForRecentHrPacket(45000);
          }
        }
        if (!receivedHr) {
          throw new Error(directH10Launch
            ? "H10 is selected, but Sarah has not received the first heart-rate packet yet. Wake the strap, then tap Retry failed step."
            : "H10/source is connected or configured, but no recent heart-rate packet has arrived.");
        }

        if (directH10Launch && !allowWithoutRawSensors) {
          setLaunchStep("Verifying raw sensors");
          try {
            const currentPmd = directH10StatusRef.current || {};
            const knownUnavailable = !currentPmd.pmdActive
              && /unavailable|rejected|timed out|delivered no complete sensor stream|failed/i.test(currentPmd.pmdMessage || "");
            if (knownUnavailable) {
              throw new Error(currentPmd.pmdMessage);
            }
            try {
              await waitForH10PmdSamples(7000);
            } catch {
              await verifyDirectH10Pmd();
            }
            await wait(1200);
          } catch (error) {
            rawSensorWarning = error?.message || String(error);
            const message = /^HR\/RR live;/i.test(rawSensorWarning)
              ? rawSensorWarning
              : `HR/RR live; raw ECG/motion unavailable: ${rawSensorWarning}`;
            const nextStatus = {
              ...(directH10StatusRef.current || {}),
              pmdActive: false,
              pmdMessage: message,
            };
            directH10StatusRef.current = nextStatus;
            setDirectH10Status(nextStatus);
          }
        }

        setLaunchStep("Checking OBS");
        if (launchProfile.obsEnabled && !obsReady && !launchProfile.telemetryOnlyFallback) {
          throw new Error("OBS is unavailable. Reconnect OBS or enable telemetry-only fallback.");
        }

        setLaunchStep("Starting session");
        setCaptureArmed(!recordingActive);
        const sessionState = liveSession?.activeSessionId ? liveSession : null;
        saveSuccessfulLaunchProfile(sessionState);
        setLaunchStep("Live", "done");
        setLaunchState((prev) => ({
          ...prev,
          phase: recordingActive ? "live" : "armed",
          busy: false,
          error: "",
          message: rawSensorWarning
            ? "Telemetry is armed with HR/RR/HRV; waiting for OBS to start recording. Raw ECG, motion, and respiration are unavailable."
            : voiceWarning
              ? `Telemetry is armed; waiting for OBS. Sarah voice is temporarily unavailable: ${voiceWarning}`
            : voiceReadyForLaunch || !liveCueSettings.enabled
              ? recordingActive ? "Session live." : "Telemetry is live. Start recording in OBS when you are ready."
              : recordingActive ? "Session live without voice cues." : "Telemetry monitoring is live. Voice cues can run without recording.",
        }));
        return sessionState;
      } catch (error) {
        setLaunchState((prev) => ({
          ...prev,
          busy: false,
          error: error?.message || String(error),
          message: error?.message || "Launch failed.",
        }));
        throw error;
      } finally {
        launchInFlightRef.current = null;
      }
    })();
    launchInFlightRef.current = transaction;
    return transaction;
  }, [
    applyHrSourceSettings,
    connectDirectH10,
    hasRecentHrPacket,
    hrSourceSettings,
    launchProfile.obsEnabled,
    launchProfile.telemetryOnlyFallback,
    liveCueAudio,
    liveCueSettings.enabled,
    liveSession,
    obsReady,
    saveSuccessfulLaunchProfile,
    setLaunchStep,
    verifyDirectH10Pmd,
    waitForH10PmdSamples,
    waitForRecentHrPacket,
    phaseAnnouncements.settings.enabled,
    phaseAnnouncements.audio.unlock,
  ]);

  const queuePerinealSessionEvents = useCallback((eventsToAdd, extraPatch = {}) => {
    perinealSaveQueueRef.current = perinealSaveQueueRef.current
      .catch(() => {})
      .then(() => appendLiveSessionEvents(eventsToAdd, extraPatch))
      .catch((err) => {
        setCalibrationError(err?.message || "Unable to save perineal EMG timeline event.");
      });
  }, [appendLiveSessionEvents]);

  const perinealTimelineEventFromDetection = useCallback((event) => {
    const timeS = Math.max(0, Math.round(Number(event.peak_time_s ?? event.start_time_s ?? getCurrentSessionTime()) || 0));
    return {
      id: `perineal_emg_${event.event_type}_${Math.round(Number(event.start_time_s || 0) * 10)}_${Math.round(Number(event.peak_time_s || 0) * 10)}`,
      time_s: timeS,
      note: perinealEventNote(event),
      category: ["physical"],
      annotation_tags: ["emg", "perineal_emg", "pelvic_floor", event.contraction_type, event.confidence].filter(Boolean),
      source: "perineal_emg",
      created_at: new Date().toISOString(),
      perineal_emg: event,
      ai_annotation: {
        source: "perineal_emg_detector",
        rationale: "Automatically detected from calibrated perineal-body EMG signal.",
      },
    };
  }, [getCurrentSessionTime]);

  const perinealProtocolAnchorEvent = useCallback((phase, boundary, timeS = getCurrentSessionTime()) => ({
    id: `perineal_protocol_${phase.key}_${boundary}_${Math.round(Number(timeS || 0) * 10)}`,
    time_s: Math.max(0, Math.round(Number(timeS) || 0)),
    note: `Perineal EMG test ${boundary}: ${phase.label}`,
    category: ["other"],
    annotation_tags: ["emg", "perineal_emg", "calibration", "test_protocol", phase.key, boundary],
    source: "perineal_emg_protocol",
    created_at: new Date().toISOString(),
    perineal_emg_protocol: {
      phase_key: phase.key,
      phase_label: phase.label,
      boundary,
      instruction: phase.instruction,
      duration_s: phase.durationS,
    },
  }), [getCurrentSessionTime]);

  useEffect(() => {
    if (!usingPerinealEmgConfig || !recordingActive || !emgTelemetry) return;
    const pct = readNumber(emgTelemetry.level_pct, emgTelemetry.left_pct);
    if (pct == null) return;
    const timeS = getCurrentSessionTime();
    const signature = [
      emgTelemetry.source_at || status?.emg?.lastSourceAt || "",
      timeS,
      Math.round(Number(pct) * 10),
    ].join(":");
    if (lastPerinealSampleSignatureRef.current === signature) return;
    lastPerinealSampleSignatureRef.current = signature;

    const sample = {
      time_s: timeS,
      pct,
      source_at: emgTelemetry.source_at || null,
    };
    const protocolState = perinealProtocolRef.current;
    if (protocolState?.running) {
      const phase = PERINEAL_EMG_PROTOCOL_PHASES[protocolState.phaseIndex];
      if (phase?.captureKey) {
        const captures = {
          ...(protocolState.captures || {}),
          [phase.captureKey]: [
            ...((protocolState.captures || {})[phase.captureKey] || []),
            sample,
          ],
        };
        const nextProtocol = { ...protocolState, captures };
        perinealProtocolRef.current = nextProtocol;
        setPerinealProtocol(nextProtocol);
      }
    }

    const result = processPerinealEmgSample(perinealDetectorRef.current, sample, {
      calibration: perinealCalibration,
    });
    perinealDetectorRef.current = result.detector;
    setPerinealDetectorSnapshot({
      ...result.detector,
      counts: { ...result.detector.counts },
      current: result.detector.current ? { ...result.detector.current, samples: [] } : null,
    });
    if (result.event) {
      queuePerinealSessionEvents(perinealTimelineEventFromDetection(result.event));
    }
  }, [
    emgTelemetry,
    getCurrentSessionTime,
    perinealCalibration,
    perinealTimelineEventFromDetection,
    queuePerinealSessionEvents,
    recordingActive,
    status?.emg?.lastSourceAt,
    usingPerinealEmgConfig,
  ]);

  const startPerinealProtocol = useCallback(async () => {
    if (!usingPerinealEmgConfig) {
      setCalibrationError("Select Perineal Body EMG before starting the pelvic-floor test protocol.");
      return;
    }
    if (!emgRecent) {
      setCalibrationError("Start the EMG feed first. Sarah needs a recent perineal EMG signal before the protocol can run.");
      return;
    }
    await ensureSession();
    const firstPhase = PERINEAL_EMG_PROTOCOL_PHASES[0];
    const nowMs = Date.now();
    const timeS = getCurrentSessionTime();
    const nextProtocol = {
      running: true,
      phaseIndex: 0,
      phaseStartedAtMs: nowMs,
      phaseEndsAtMs: nowMs + firstPhase.durationS * 1000,
      captures: {},
      message: firstPhase.instruction,
      startedAt: new Date().toISOString(),
    };
    perinealProtocolRef.current = nextProtocol;
    setPerinealProtocol(nextProtocol);
    setCalibrationStatus(`Perineal EMG test started: ${firstPhase.label}.`);
    setCalibrationError("");
    queuePerinealSessionEvents(perinealProtocolAnchorEvent(firstPhase, "start", timeS));
  }, [emgRecent, ensureSession, getCurrentSessionTime, perinealProtocolAnchorEvent, queuePerinealSessionEvents, usingPerinealEmgConfig]);

  const stopPerinealProtocol = useCallback(() => {
    const protocolState = perinealProtocolRef.current;
    const phase = PERINEAL_EMG_PROTOCOL_PHASES[protocolState?.phaseIndex];
    if (protocolState?.running && phase) {
      queuePerinealSessionEvents(perinealProtocolAnchorEvent(phase, "stopped", getCurrentSessionTime()));
    }
    const nextProtocol = {
      running: false,
      phaseIndex: -1,
      phaseStartedAtMs: null,
      phaseEndsAtMs: null,
      captures: protocolState?.captures || {},
      message: "Stopped",
    };
    perinealProtocolRef.current = nextProtocol;
    setPerinealProtocol(nextProtocol);
    setCalibrationStatus("Perineal EMG test protocol stopped.");
  }, [getCurrentSessionTime, perinealProtocolAnchorEvent, queuePerinealSessionEvents]);

  useEffect(() => {
    if (!perinealProtocol.running) return undefined;
    const timer = setInterval(() => {
      const protocolState = perinealProtocolRef.current;
      if (!protocolState?.running) return;
      const phase = PERINEAL_EMG_PROTOCOL_PHASES[protocolState.phaseIndex];
      if (!phase || Date.now() < Number(protocolState.phaseEndsAtMs || 0)) return;
      const timeS = getCurrentSessionTime();
      const endEvent = perinealProtocolAnchorEvent(phase, "end", timeS);
      const nextIndex = protocolState.phaseIndex + 1;
      const nextPhase = PERINEAL_EMG_PROTOCOL_PHASES[nextIndex];
      if (!nextPhase) {
        const calibration = buildPerinealEmgCalibration({
          baseline: protocolState.captures?.baseline || [],
          light: protocolState.captures?.light || [],
          strong: protocolState.captures?.strong || [],
          hold: protocolState.captures?.hold || [],
          artifacts: {
            cough: protocolState.captures?.cough || [],
            glute: protocolState.captures?.glute || [],
            adductor: protocolState.captures?.adductor || [],
          },
        });
        const completedEvent = {
          id: `perineal_protocol_completed_${Math.round(Number(timeS || 0) * 10)}`,
          time_s: Math.max(0, Math.round(Number(timeS) || 0)),
          note: "Perineal EMG test protocol completed",
          category: ["other"],
          annotation_tags: ["emg", "perineal_emg", "calibration", "test_protocol", "completed"],
          source: "perineal_emg_protocol",
          created_at: new Date().toISOString(),
          perineal_emg_protocol: {
            completed: true,
            calibration_id: calibration.id,
            baseline_sample_count: calibration.baseline_sample_count,
            detection_threshold_pct: calibration.suggested_detection_threshold_pct,
            strong_threshold_pct: calibration.suggested_strong_threshold_pct,
          },
        };
        const calibrationLine = `[${fmtMmSs(timeS)}] Perineal EMG protocol completed. Baseline ${fmtNumber(calibration.baseline_mean_pct)}% +/- ${fmtNumber(calibration.baseline_std_pct)}%; detection threshold ${fmtNumber(calibration.suggested_detection_threshold_pct)}%; strong threshold ${fmtNumber(calibration.suggested_strong_threshold_pct)}%.`;
        queuePerinealSessionEvents([endEvent, completedEvent], {
          emg_enabled: true,
          emg_target_area: "Perineal body / pelvic floor",
          emg_sensor_type: "Small surface EMG electrodes (perineal body)",
          emg_channels: "single",
          emg_perineal_calibration: calibration,
          emg_rest_left: calibration.baseline_mean_pct,
          emg_max_left: calibration.strong_median_peak_pct ?? calibration.suggested_strong_threshold_pct,
          emg_calibration_notes: [activeSessionDoc?.emg_calibration_notes, calibrationLine].filter(Boolean).join("\n"),
        });
        const detector = createPerinealEmgDetector({ calibration });
        perinealDetectorRef.current = detector;
        setPerinealDetectorSnapshot({ ...detector, counts: { ...detector.counts } });
        const doneProtocol = {
          running: false,
          phaseIndex: -1,
          phaseStartedAtMs: null,
          phaseEndsAtMs: null,
          captures: protocolState.captures || {},
          message: "Completed",
          completedAt: new Date().toISOString(),
        };
        perinealProtocolRef.current = doneProtocol;
        setPerinealProtocol(doneProtocol);
        setCalibrationStatus("Perineal EMG test protocol completed and calibration values queued for saving.");
        return;
      }
      const nowMs = Date.now();
      const nextProtocol = {
        ...protocolState,
        phaseIndex: nextIndex,
        phaseStartedAtMs: nowMs,
        phaseEndsAtMs: nowMs + nextPhase.durationS * 1000,
        message: nextPhase.instruction,
      };
      perinealProtocolRef.current = nextProtocol;
      setPerinealProtocol(nextProtocol);
      setCalibrationStatus(`Perineal EMG test: ${nextPhase.label}.`);
      queuePerinealSessionEvents([
        endEvent,
        perinealProtocolAnchorEvent(nextPhase, "start", timeS),
      ]);
    }, 500);
    return () => clearInterval(timer);
  }, [
    activeSessionDoc?.emg_calibration_notes,
    getCurrentSessionTime,
    perinealProtocol.running,
    perinealProtocolAnchorEvent,
    queuePerinealSessionEvents,
  ]);

  useEffect(() => {
    if (captureIsBodyExploration || !recordingActive || !telemetryHistory.length) return;
    const strongLabel = prediction.nearClimax >= 75 && prediction.buildEligibleForNearClimax && prediction.confirmationCount >= 2
      ? "Near-climax possibility"
      : prediction.recovery >= 70
        ? "Recovery watch"
        : Number(buildLevel) >= 55 && prediction.recentSlope > 0
          ? "Sustained build observed"
        : prediction.nearClimax >= 45 && (prediction.elapsedMinutes >= 5 || prediction.buildDurationSec >= 60)
          ? "Build intensifying"
          : prediction.nearClimax >= 35
            ? "Arousal/build signal rising"
          : "";
    if (!strongLabel) return;
    const now = Date.now();
    if (lastPhaseMarkerRef.current.label === strongLabel && now - lastPhaseMarkerRef.current.ts < 30000) return;
    lastPhaseMarkerRef.current = { label: strongLabel, ts: now };
    const lastPoint = telemetryHistory[telemetryHistory.length - 1];
    setPhaseMarkers((prev) => [
      ...prev,
      {
        time_s: getCurrentSessionTime(),
        chartTime: lastPoint.time,
        label: strongLabel,
        confidence: strongLabel.includes("Recovery") ? prediction.recovery : prediction.nearClimax,
        reason: prediction.reason || strongLabel,
      },
    ].slice(-20));
  }, [buildLevel, captureIsBodyExploration, getCurrentSessionTime, prediction, recordingActive, telemetryHistory]);

  useEffect(() => {
    if (!voiceMonitoringActive || !telemetryHistory.length || !hrTelemetry) return;
    liveCueEngine.step(monitoringPrediction, {
      hr: readNumber(hrTelemetry?.currentHr, hrTelemetry?.hr, hrTelemetry?.heartRate),
      baselineHr: readNumber(hrTelemetry?.baselineHr, hrTelemetry?.baseline_hr),
      measuredAt: timestampMs(hrTelemetry.measuredAt || hrTelemetry.receivedAt),
      hrvRmssd: hrvRmssd, hrvSdnn: hrvSdnn,
      recentSlope: monitoringPrediction.recentSlope,
      emgContribution: readNumber(emgTelemetry?.left_pct, emgTelemetry?.level_pct) != null ? 1 : 0,
      hasMultipleSignalFamilies: Boolean(prediction.hrvUsable || emgTelemetry),
      sessionTimeSec: getCurrentSessionTime(),
    });
  }, [cameraRecording, emgTelemetry, getCurrentSessionTime, hrTelemetry, hrvRmssd, hrvSdnn, liveCueEngine.step, monitoringPrediction, voiceMonitoringActive, telemetryHistory.length]);

  useEffect(() => {
    const cue = liveCueEngine.latestCue;
    if (!cue) return;
    setLatestTelemetryNotice(toLiveTelemetryNotice(cue));
  }, [liveCueEngine.latestCue]);

  useEffect(() => {
    if (voiceMonitoringActive) return;
    setLatestTelemetryNotice(null);
    lastPhaseMarkerRef.current = { label: "", ts: 0 };
    liveCueEngine.reset();
  }, [liveCueEngine.reset, voiceMonitoringActive]);

  const getAudioContext = useCallback(async () => {
    if (!audioContextRef.current || audioContextRef.current.state === "closed") {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return null;
      audioContextRef.current = new AudioCtor();
    }
    if (audioContextRef.current.state === "suspended") {
      await audioContextRef.current.resume();
    }
    return audioContextRef.current;
  }, []);

  const playVoiceFeedback = useCallback(async (type) => {
    try {
      const ctx = await getAudioContext();
      if (!ctx) return;
      if (type === "start") playToneSequence(ctx, [660, 880]);
      else if (type === "stop") playToneSequence(ctx, [520, 330]);
      else if (type === "wake") playToneSequence(ctx, [988]);
    } catch {}
  }, [getAudioContext]);

  const speakLiveAcknowledgement = useCallback(async (text) => {
    const phrase = String(text || "").trim();
    if (!phrase) return false;
    try {
      liveCueAudio.stop();
      const runtime = getTTSRuntime();
      const response = await base44.functions.invoke("openaiTTS", {
        text: prepareTTSInput(phrase),
        voice: liveCueSettings.voice || "nova",
        model: runtime.model,
        speed: runtime.speed,
        instructions: runtime.supportsInstructions ? runtime.instructions : "",
        format: runtime.format,
        ttsProvider: runtime.ttsProvider,
      });
      const audioBase64 = response?.data?.audio;
      if (!audioBase64) return false;
      const audio = new Audio(`data:${getTTSMime(response?.data?.format || runtime.format)};base64,${audioBase64}`);
      audio.volume = Math.max(0, Math.min(1, Number(liveCueSettings.volume ?? 0.28)));
      await new Promise((resolve, reject) => {
        const timeout = window.setTimeout(() => reject(new Error("Live acknowledgement audio timed out.")), 20000);
        audio.onended = () => { window.clearTimeout(timeout); resolve(); };
        audio.onerror = () => { window.clearTimeout(timeout); reject(new Error("Live acknowledgement audio failed.")); };
        audio.play().catch(reject);
      });
      return true;
    } catch (error) {
      console.warn("Unable to play live volume acknowledgement", error);
      return false;
    }
  }, [liveCueAudio, liveCueSettings.voice, liveCueSettings.volume]);

  const buildLivePhysiologySnapshot = useCallback(() => ({
    hr_bpm: readNumber(latestHrRef.current?.currentHr, latestHrRef.current?.hr),
    baseline_hr_bpm: readNumber(latestHrRef.current?.baselineHr, latestHrRef.current?.baseline_hr),
    rmssd_ms: hrvRmssd ?? null,
    hrv_quality: hrvQuality || "unavailable",
    respiration_bpm: h10Respiration.available ? readNumber(h10Respiration.bpm) : null,
    respiration_confidence: h10Respiration.confidence || "unavailable",
    possible_breath_hold: Boolean(h10Respiration.possibleBreathHold),
    chest_motion_mg_rms: h10Motion.available ? readNumber(h10Motion.dynamicRmsMilliG) : null,
    chest_motion_state: h10Motion.class || "unavailable",
    emg_left_pct: readNumber(emgTelemetry?.left_pct, emgTelemetry?.level_pct),
    emg_right_pct: readNumber(emgTelemetry?.right_pct),
    howl_channel_a: readNumber(howlTelemetry?.channel_a_intensity, howlTelemetry?.channelAIntensity),
    howl_channel_b: readNumber(howlTelemetry?.channel_b_intensity, howlTelemetry?.channelBIntensity),
    capture_kind: captureKind,
    interpretation: captureIsBodyExploration ? "body_exploration" : prediction.label,
    interpretation_confidence: captureIsBodyExploration ? null : prediction.controllerConfidence,
  }), [captureIsBodyExploration, captureKind, emgTelemetry, h10Motion, h10Respiration, howlTelemetry, hrvQuality, hrvRmssd, prediction.controllerConfidence, prediction.label]);

  const appendVoiceAnnotation = useCallback(async (text, timeS, physiologySnapshot = null) => {
    const clean = normalizeVoiceAnnotationText(text);
    if (!clean) return;
    const phoneSession = phoneCaptureRef.current;
    const sessionState = phoneSession ? null : liveSession?.activeSessionId ? liveSession : await ensureSession();
    const sessionId = sessionState?.activeSessionId;
    if (!phoneSession && !sessionId) throw new Error("Start a capture before saving an annotation.");
    const session = phoneSession || (await liveRecordApi.filter({ id: sessionId }))[0] || {};
    const existingEvents = session.event_timeline || [];
    const volumeEntry = parseEnemaVolumeEntry(clean);
    const timelineTotal = sumEnemaInstilledVolume(existingEvents);
    const hasStructuredVolumeEvents = existingEvents.some((event) => enemaInstilledAmountFromEvent(event) > 0);
    const legacyBaseMl = Math.max(0, Number(session.enema_instilled_legacy_base_ml) || (
      hasStructuredVolumeEvents ? 0 : Number(session.enema_instilled_total_ml) || 0
    ));
    const priorTotal = legacyBaseMl + timelineTotal;
    const cumulativeVolumeMl = volumeEntry ? Math.round((priorTotal + volumeEntry.amountMl) * 10) / 10 : null;
    const categories = categorizeVoiceNote(clean);
    const tags = tagVoiceNote(clean);
    if (volumeEntry && !categories.includes("instrumentation")) categories.push("instrumentation");
    if (volumeEntry) tags.push("enema_instilled_volume", "measured_volume");
    const nextEvent = {
      time_s: Math.max(0, Math.round(Number(timeS) || 0)),
      note: volumeEntry
        ? `Enema instillation: ${formatMilliliters(volumeEntry.amountMl)}. Running total instilled: ${formatMilliliters(cumulativeVolumeMl)}.`
        : clean,
      voice_transcript: clean,
      category: [...new Set(categories)],
      annotation_tags: [...new Set(tags)],
      ai_annotation: {
        source: "live-voice-local",
        rationale: "Live voice annotation tagged locally for immediate review.",
      },
      source: "live_voice_annotation",
      created_at: new Date().toISOString(),
      hr_bpm: physiologySnapshot?.hr_bpm ?? readNumber(latestHrRef.current?.currentHr, latestHrRef.current?.hr),
      context_window: { before_seconds: 10, after_seconds: 20 },
      physiology_snapshot: physiologySnapshot || buildLivePhysiologySnapshot(),
      ...(volumeEntry ? {
        instilled_volume_ml: volumeEntry.amountMl,
        cumulative_instilled_volume_ml: cumulativeVolumeMl,
        procedure_measurement: {
          type: "enema_instilled_volume",
          route: "rectal",
          amount_ml: volumeEntry.amountMl,
          cumulative_ml: cumulativeVolumeMl,
          unit: "mL",
          source: "live_voice_annotation",
        },
      } : {}),
    };
    const updated = [...existingEvents, nextEvent].sort((a, b) => Number(a.time_s || 0) - Number(b.time_s || 0));
    const patch = {
      event_timeline: updated,
      ...(volumeEntry ? {
        enema_instilled_total_ml: cumulativeVolumeMl,
        enema_instillation_count: updated.filter((event) => Number(event?.procedure_measurement?.amount_ml ?? event?.instilled_volume_ml) > 0).length,
        enema_instilled_legacy_base_ml: legacyBaseMl,
        enema_volume_updated_at: nextEvent.created_at,
      } : {}),
    };
    if (phoneSession) {
      Object.assign(phoneSession, patch);
    } else {
      await liveRecordApi.update(sessionId, patch);
      setLiveEvents(updated);
      setActiveSessionDoc((prev) => (prev ? { ...prev, ...patch } : prev));
    }
    setLastVoiceNote(`[${Math.floor(nextEvent.time_s / 60)}:${String(nextEvent.time_s % 60).padStart(2, "0")}] ${nextEvent.note}`);
    return { event: nextEvent, volumeEntry, cumulativeVolumeMl };
  }, [buildLivePhysiologySnapshot, ensureSession, liveRecordApi, liveSession]);

  const updateActiveSession = useCallback(async (patch) => {
    const sessionState = liveSession?.activeSessionId ? liveSession : await ensureSession();
    const sessionId = sessionState?.activeSessionId;
    if (!sessionId) throw new Error("No active live session is available.");
    await liveRecordApi.update(sessionId, patch);
    setActiveSessionDoc((prev) => (prev ? { ...prev, ...patch } : prev));
    return sessionId;
  }, [ensureSession, liveRecordApi, liveSession]);

  const applyEmgSensorConfig = useCallback(async (config) => {
    if (!config) return;
    setEmgSensorConfig(config.value);
    setCalibrationStatus("");
    setCalibrationError("");
    if (!config.placementPatch || !Object.keys(config.placementPatch).length) {
      return;
    }
    try {
      const sessionId = await updateActiveSession(config.placementPatch);
      setCalibrationStatus(`${config.label} configuration saved to this live session.`);
      setLiveSession((prev) => prev ? { ...prev, activeSessionId: sessionId } : prev);
    } catch (err) {
      setCalibrationError(err?.message || "Unable to save the EMG sensor configuration to this session.");
    }
  }, [updateActiveSession]);

  const handleFootTrackingSnapshot = useCallback(async (summary) => {
    if (!summary || !liveSession?.activeSessionId) return;
    const patch = {
      live_foot_tracking: summary,
      live_foot_tracking_updated_at: summary.updated_at || new Date().toISOString(),
    };
    try {
      await liveRecordApi.update(liveSession.activeSessionId, patch);
      setActiveSessionDoc((prev) => (prev ? { ...prev, ...patch } : prev));
    } catch (err) {
      console.warn("Unable to save live foot tracking summary", err);
    }
  }, [liveRecordApi, liveSession?.activeSessionId]);

  const captureEmgCalibrationReference = useCallback(async (step) => {
    const reading = summarizeEmgCalibrationReading(telemetryHistory, latestEmgRef.current);
    if (!reading.left && !reading.right) {
      setCalibrationError("No recent EMG signal is available. Start the EMG feed, then capture this reference again.");
      return;
    }
    setCalibrationSaving(step.key);
    setCalibrationStatus("");
    setCalibrationError("");
    try {
      const sessionState = liveSession?.activeSessionId ? liveSession : await ensureSession();
      const sessionId = sessionState?.activeSessionId;
      if (!sessionId) throw new Error("No active live session is available for calibration.");
      const commandResponse = await fetch(apiUrl("/live-capture/emg/calibration-command"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: EMG_CALIBRATION_ACTIONS[step.key], save: true }),
      });
      const commandStatus = await commandResponse.json();
      if (!commandResponse.ok) throw new Error(commandStatus?.error || "Unable to send calibration command to the EMG helper.");
      pendingCalibrationCommandRef.current = commandStatus.id;
      setCalibrationCommandStatus(commandStatus);
      const rows = await liveRecordApi.filter({ id: sessionId });
      const session = rows[0] || {};
      const timeS = getCurrentSessionTime();
      const leftText = reading.left ? `left ${reading.left.value}%` : "left unavailable";
      const rightText = reading.right ? `right ${reading.right.value}%` : "right unavailable";
      const note = `EMG calibration command requested: ${step.label.toLowerCase()} (${leftText}, ${rightText} on the live display). Intentional calibration maneuver; exclude this window from spontaneous response interpretation.`;
      const nextEvent = {
        time_s: timeS,
        note,
        category: ["other"],
        annotation_tags: ["calibration", "emg_calibration", "context", "exclude_from_response_interpretation"],
        source: "emg_calibration",
        created_at: new Date().toISOString(),
        emg_calibration: {
          step: step.key,
          label: step.label,
          left_pct: reading.left?.value ?? null,
          right_pct: reading.right?.value ?? null,
          diff_pct: reading.diff,
          sample_count: reading.sampleCount,
          left_spread_pct: reading.left?.spread ?? null,
          right_spread_pct: reading.right?.spread ?? null,
          command_id: commandStatus.id,
          backend_action: EMG_CALIBRATION_ACTIONS[step.key],
          status: "requested",
        },
      };
      const calibrationLine = `[${fmtMmSs(timeS)}] Requested ${step.label} calibration in the active EMG helper (${leftText}, ${rightText} on the live display; ${reading.sampleCount} recent normalized sample${reading.sampleCount === 1 ? "" : "s"}). Intentional calibration maneuver; exclude from spontaneous physiological response interpretation.`;
      const patch = {
        emg_enabled: true,
        emg_calibration_notes: [session.emg_calibration_notes, calibrationLine].filter(Boolean).join("\n"),
        event_timeline: [...(session.event_timeline || []), nextEvent].sort((a, b) => Number(a.time_s || 0) - Number(b.time_s || 0)),
      };
      if (selectedEmgConfig?.placementPatch && selectedEmgConfig.value !== "generic") {
        Object.entries(selectedEmgConfig.placementPatch).forEach(([key, value]) => {
          if (patch[key] == null && (session[key] == null || session[key] === "")) {
            patch[key] = value;
          }
        });
      }
      if (reading.right) patch.emg_channels = "dual";
      await liveRecordApi.update(sessionId, patch);
      setLiveEvents(patch.event_timeline);
      setActiveSessionDoc((prev) => ({ ...(prev || session), ...patch }));
      setCalibrationStatus(`${step.label} sent at ${fmtMmSs(timeS)}. Waiting for the running EMG helper to confirm it applied the new calibration.`);
    } catch (err) {
      setCalibrationError(err?.message || "Unable to save EMG calibration reference.");
    } finally {
      setCalibrationSaving("");
    }
  }, [ensureSession, getCurrentSessionTime, liveRecordApi, liveSession, selectedEmgConfig, telemetryHistory]);

  const undoLastVoiceAnnotation = useCallback(async () => {
    const sessionId = liveSession?.activeSessionId;
    if (!sessionId) return;
    const rows = await liveRecordApi.filter({ id: sessionId });
    const session = rows[0] || {};
    const events = [...(session.event_timeline || [])].sort((a, b) => Number(a.time_s || 0) - Number(b.time_s || 0));
    const idx = [...events].reverse().findIndex((event) => event.source === "live_voice_annotation");
    if (idx === -1) {
      setVoiceStatus("No live voice annotation to undo.");
      return;
    }
    const removeIndex = events.length - 1 - idx;
    const removed = events[removeIndex];
    const updated = events.filter((_event, index) => index !== removeIndex);
    const remainingVolumeMl = Math.max(0, Number(session.enema_instilled_legacy_base_ml) || 0) + sumEnemaInstilledVolume(updated);
    const patch = {
      event_timeline: updated,
      ...(Number(removed?.procedure_measurement?.amount_ml ?? removed?.instilled_volume_ml) > 0 ? {
        enema_instilled_total_ml: remainingVolumeMl,
        enema_instillation_count: updated.filter((event) => Number(event?.procedure_measurement?.amount_ml ?? event?.instilled_volume_ml) > 0).length,
        enema_volume_updated_at: new Date().toISOString(),
      } : {}),
    };
    await liveRecordApi.update(sessionId, patch);
    setLiveEvents(updated);
    setActiveSessionDoc((prev) => (prev ? { ...prev, ...patch } : prev));
    setVoiceStatus(Number(removed?.procedure_measurement?.amount_ml ?? removed?.instilled_volume_ml) > 0
      ? `Removed volume note at ${fmtMmSs(removed.time_s)}. Running total: ${formatMilliliters(remainingVolumeMl)}.`
      : `Removed last voice note at ${fmtMmSs(removed.time_s)}.`);
  }, [liveRecordApi, liveSession?.activeSessionId]);

  const captureLiveMoment = useCallback(() => ({
    timeS: getCurrentSessionTime(),
    chartTime: telemetryHistory[telemetryHistory.length - 1]?.time,
    createdAt: new Date().toISOString(),
    hrBpm: readNumber(latestHrRef.current?.currentHr, latestHrRef.current?.hr),
    physiologySnapshot: buildLivePhysiologySnapshot(),
  }), [buildLivePhysiologySnapshot, getCurrentSessionTime, telemetryHistory]);

  const recordQuickLiveEvent = useCallback(async (command) => {
    if (!command) return false;
    const moment = captureLiveMoment();
    const event = {
      id: `livepad_${command.key || "event"}_${moment.timeS}_${Math.random().toString(36).slice(2, 7)}`,
      time_s: moment.timeS,
      note: typeof command.note === "function" ? command.note(moment) : command.note,
      label: command.label,
      category: Array.isArray(command.category) ? command.category : [command.category || "other"],
      annotation_tags: command.annotationTags || ["quick_pad"],
      source: command.source || "live_quick_pad",
      created_at: moment.createdAt,
      hr_bpm: moment.hrBpm ?? null,
      context_window: { before_seconds: 10, after_seconds: 20 },
      physiology_snapshot: moment.physiologySnapshot,
    };
    await appendLiveSessionEvents(event);
    if (command.phaseKey && !captureIsBodyExploration) {
      await updateActiveSession({ [command.phaseKey]: moment.timeS });
      setPhaseMarkers((prev) => [
        ...prev,
        {
          time_s: moment.timeS,
          chartTime: moment.chartTime,
          label: command.phaseLabel || command.label,
          kind: command.phaseKey,
          confidence: 100,
          reason: "Marked by quick pad",
        },
      ].slice(-20));
    }
    setVoiceStatus(`${command.label} marked at ${fmtMmSs(moment.timeS)}.`);
    return true;
  }, [appendLiveSessionEvents, captureIsBodyExploration, captureLiveMoment, updateActiveSession]);

  const applyLiveCommand = useCallback(async (command) => {
    if (!command) return false;
    if (command.type === "stop_listening") {
      voiceWakeEnabledRef.current = false;
      setVoiceWakeEnabled(false);
      setVoiceStatus("Wake listening paused.");
      return true;
    }
    if (command.type === "undo_last") {
      await undoLastVoiceAnnotation();
      return true;
    }
    if (command.type === "quick_event") {
      await recordQuickLiveEvent(command);
      return true;
    }
    if (command.type === "mark_phase") {
      if (captureIsBodyExploration) {
        setVoiceStatus("Body Exploration mode is active; climax phase marks are disabled.");
        return false;
      }
      const { timeS, chartTime } = captureLiveMoment();
      await updateActiveSession({ [command.key]: timeS });
      setPhaseMarkers((prev) => [...prev, { time_s: timeS, chartTime, label: command.label, kind: command.key, confidence: 100, reason: "Marked by voice command" }].slice(-20));
      setVoiceStatus(`${command.label} marked at ${fmtMmSs(timeS)}.`);
      return true;
    }
    return false;
  }, [captureIsBodyExploration, captureLiveMoment, recordQuickLiveEvent, undoLastVoiceAnnotation, updateActiveSession]);

  wakeActionsRef.current = {
    moment: captureLiveMoment,
    async command(heard, explicitlyAddressed) {
      const normalized = heard.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      if (isEndListeningCommand(normalized)) {
        voiceWakeEnabledRef.current = false;
        setVoiceWakeEnabled(false);
        setVoiceStatus("Wake listening stopped.");
        return true;
      }
      const howlCommand = !phoneOnly && explicitlyAddressed
        && /^(?:emergency stop|panic|kill|mute|stop howl|howl|(?:set|turn) (?:howl|power|intensity)|(?:switch|change|load|select|start|play) (?:to |howl )?|(?:power|channel [ab]) (?:up|down))\b/.test(normalized)
        && parseHowlVoiceCommand(`Sarah ${heard}`, { ceiling: howlControlCeiling });
      if (howlCommand) {
        await runHowlVoiceCommand(howlCommand);
        return true;
      }
      const command = parseLiveCommand(normalized);
      if (!command) return false;
      const phoneSession = phoneCaptureRef.current;
      if (phoneSession && command.type === "undo_last") {
        phoneSession.event_timeline.pop();
        phoneSession.enema_instilled_total_ml = sumEnemaInstilledVolume(phoneSession.event_timeline);
        phoneSession.enema_instillation_count = phoneSession.event_timeline.filter((event) => enemaInstilledAmountFromEvent(event) > 0).length;
        setLastVoiceNote("");
        return true;
      }
      if (phoneSession && command.type === "mark_phase") {
        await appendVoiceAnnotation(command.label, getCurrentSessionTime());
        return true;
      }
      if (phoneOnly && command.type !== "stop_listening") return false;
      return applyLiveCommand(command);
    },
    async save(heard, moment) {
      const saved = await appendVoiceAnnotation(heard, moment.timeS, moment.physiologySnapshot);
      if (saved?.volumeEntry) {
        return `Volume saved. Total instilled: ${formatMilliliters(saved.cumulativeVolumeMl)}.`;
      }
      return saved ? "Annotation saved." : "No speech detected.";
    },
  };

  useEffect(() => {
    if (!voiceWakeEnabled || !wakePlatform || manualVoiceBusy || cameraAudioActive) return undefined;
    let active = true;
    let ready = false;
    let note = null;
    let noteTimer;
    let busy = false;
    const armedStatus = "Listening for “Sarah”… say “Sarah, stop listening” to turn it off.";
    const clearNote = () => {
      clearTimeout(noteTimer);
      note = null;
    };
    const cue = () => {
      setVoiceStatus("Speak your annotation or command…");
      if (wakePlatform === "android") playAndroidWakeCue();
      else playVoiceFeedback("wake");
      clearTimeout(noteTimer);
      noteTimer = setTimeout(() => {
        clearNote();
        setVoiceStatus("No annotation heard. " + armedStatus);
      }, MAX_VOICE_NOTE_MS);
    };
    setVoiceStatus("Starting Wake Listening…");
    const disconnect = connectLiveVoiceWake(wakePlatform, (event) => {
      if (!active || !voiceWakeEnabledRef.current || manualVoiceBusyRef.current) return;
      if (event.type === "error") {
        voiceWakeEnabledRef.current = false;
        setVoiceWakeEnabled(false);
        setVoiceError(event.message);
        setVoiceStatus("Wake listening stopped. Record Now is available.");
      } else if (event.type === "suspended" || event.type === "retrying") {
        ready = false;
        clearNote();
        setWakeListening(false);
        setVoiceStatus(event.type === "suspended" ? "Wake will resume when Live Capture is visible." : "Reconnecting speech…");
      } else if (event.type === "ready") {
        setWakeListening(true);
        if (!ready && !busy) setVoiceStatus(armedStatus);
        ready = true;
      } else if (event.type === "recognized" && !busy) {
        const heard = String(event.transcript || "").trim();
        if (!heard) return;
        const wakeWord = /^\s*(?:hey[\s,]+)?(?:sarah|sara)\b[\s,.:!?-]*/i.exec(heard);
        if (!note && !wakeWord) return;
        const moment = note?.moment;
        const input = (wakeWord ? heard.slice(wakeWord[0].length) : heard).trim();
        busy = true;
        (async () => {
          if (!ready) return;
          if (!input) {
            note = { moment: moment || wakeActionsRef.current.moment() };
            cue();
            return;
          }
          clearNote();
          const capturedAt = moment || wakeActionsRef.current.moment();
          const isNote = /^\s*(?:note|annotation)[\s,:-]+/i.test(input);
          const command = !isNote && await wakeActionsRef.current.command(input, Boolean(wakeWord));
          let status = "Command heard.";
          if (!command) {
            setVoiceStatus("Saving annotation…");
            status = await wakeActionsRef.current.save(input.replace(/^(?:note|annotation)[\s,:-]+/i, ""), capturedAt);
          }
          if (active && voiceWakeEnabledRef.current) {
            setVoiceStatus(status + " " + armedStatus);
            if (wakePlatform === "android" && status !== "No speech detected.") acknowledgeAndroidVoice();
            else playVoiceFeedback("start");
          }
        })().catch((error) => {
          if (active) {
            setVoiceError(error.message || "Voice command or annotation could not be completed.");
            setVoiceStatus(armedStatus);
          }
        }).finally(() => { busy = false; });
      }
    });
    wakeConnectionRef.current = disconnect;
    return () => {
      active = false;
      clearNote();
      disconnect();
      wakeConnectionRef.current = null;
      setWakeListening(false);
    };
  }, [cameraAudioActive, manualVoiceBusy, playVoiceFeedback, voiceWakeEnabled, wakePlatform]);

  const stopVoiceAnnotation = useCallback(() => {
    clearTimeout(voiceNoteTimeoutRef.current);
    voiceNoteTimeoutRef.current = null;
    if (voiceSilenceRafRef.current) {
      cancelAnimationFrame(voiceSilenceRafRef.current);
      voiceSilenceRafRef.current = null;
    }
    voiceSilenceStartedRef.current = null;
    try { voiceAudioSourceRef.current?.disconnect(); } catch {}
    voiceAudioSourceRef.current = null;
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    }
  }, []);

  const startVoiceAnnotation = useCallback(async () => {
    if (phoneOnly || !voiceRecordingSupported || manualVoiceBusyRef.current || cameraAudioActive) return;
    manualVoiceBusyRef.current = true;
    setManualVoiceBusy(true);
    let stream;
    try {
      await wakeConnectionRef.current?.();
      if (!voicePageMountedRef.current) return;
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!voicePageMountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "audio/ogg";
      const recorder = new MediaRecorder(stream, { mimeType });
      voiceChunksRef.current = [];
      voiceNoteTimeRef.current = getCurrentSessionTime();
      voiceNotePhysiologyRef.current = buildLivePhysiologySnapshot();
      const startedAt = Date.now();
      recorder.ondataavailable = (event) => {
        if (event.data?.size > 0) voiceChunksRef.current.push(event.data);
      };
      recorder.onstop = async () => {
        if (voiceSilenceRafRef.current) {
          cancelAnimationFrame(voiceSilenceRafRef.current);
          voiceSilenceRafRef.current = null;
        }
        voiceSilenceStartedRef.current = null;
        try { voiceAudioSourceRef.current?.disconnect(); } catch {}
        voiceAudioSourceRef.current = null;
        stream.getTracks().forEach((track) => track.stop());
        mediaRecorderRef.current = null;
        setAnnotationRecording(false);
        setVoiceStatus("Transcribing annotation…");
        try {
          const blob = new Blob(voiceChunksRef.current, { type: mimeType });
          voiceChunksRef.current = [];
          const audioBase64 = await blobToBase64(blob);
          const res = await base44.functions.invoke("whisperSTT", {
            audio_base64: audioBase64,
            mime_type: mimeType,
            prompt: WHISPER_PROMPT,
            provider: readSttProviderPreference(),
          });
          const text = normalizeVoiceAnnotationText(res.data?.text);
          if (text) {
            const saved = await appendVoiceAnnotation(text, voiceNoteTimeRef.current, voiceNotePhysiologyRef.current);
            if (saved?.volumeEntry) {
              const acknowledgement = `Logged ${saved.volumeEntry.amountMl} milliliters. Total volume instilled is ${saved.cumulativeVolumeMl} milliliters.`;
              setVoiceStatus(`${formatMilliliters(saved.volumeEntry.amountMl)} saved. Running total: ${formatMilliliters(saved.cumulativeVolumeMl)}. Sarah is confirming aloud…`);
              await speakLiveAcknowledgement(acknowledgement);
              setVoiceStatus(`Volume saved. Total instilled: ${formatMilliliters(saved.cumulativeVolumeMl)}. Listening for “Sarah”… say “end” to stop.`);
            } else {
              setVoiceStatus("Annotation saved. Listening for “Sarah”… say “end” to stop.");
            }
          } else {
            setVoiceStatus("No speech detected. Listening for “Sarah”… say “end” to stop.");
          }
        } catch (error) {
          setVoiceError(error.message || String(error));
          setVoiceStatus("Annotation failed. Listening can continue.");
        } finally {
          manualVoiceBusyRef.current = false;
          if (voicePageMountedRef.current) setManualVoiceBusy(false);
        }
      };
      mediaRecorderRef.current = recorder;
      setAnnotationRecording(true);
      setVoiceError("");
      setVoiceStatus("Recording annotation… pause briefly after the note to save.");
      recorder.start();

      try {
        const ctx = await getAudioContext();
        if (ctx) {
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 1024;
          source.connect(analyser);
          voiceAudioSourceRef.current = source;
          const samples = new Uint8Array(analyser.fftSize);
          const monitorSilence = () => {
            if (recorder.state === "inactive") return;
            analyser.getByteTimeDomainData(samples);
            let sum = 0;
            for (let i = 0; i < samples.length; i += 1) {
              const centered = (samples[i] - 128) / 128;
              sum += centered * centered;
            }
            const rms = Math.sqrt(sum / samples.length);
            const now = Date.now();
            const oldEnough = now - startedAt >= VOICE_NOTE_MIN_MS;
            if (oldEnough && rms < VOICE_NOTE_SILENCE_RMS) {
              if (!voiceSilenceStartedRef.current) voiceSilenceStartedRef.current = now;
              if (now - voiceSilenceStartedRef.current >= VOICE_NOTE_SILENCE_MS) {
                stopVoiceAnnotation();
                return;
              }
            } else {
              voiceSilenceStartedRef.current = null;
            }
            voiceSilenceRafRef.current = requestAnimationFrame(monitorSilence);
          };
          voiceSilenceRafRef.current = requestAnimationFrame(monitorSilence);
        }
      } catch {}

      voiceNoteTimeoutRef.current = window.setTimeout(stopVoiceAnnotation, MAX_VOICE_NOTE_MS);
    } catch (error) {
      stream?.getTracks().forEach((track) => track.stop());
      mediaRecorderRef.current = null;
      manualVoiceBusyRef.current = false;
      if (!voicePageMountedRef.current) return;
      setVoiceError(error.message || String(error));
      setAnnotationRecording(false);
      setManualVoiceBusy(false);
    }
  }, [appendVoiceAnnotation, buildLivePhysiologySnapshot, cameraAudioActive, getAudioContext, getCurrentSessionTime, phoneOnly, speakLiveAcknowledgement, stopVoiceAnnotation, voiceRecordingSupported]);

  const toggleVoiceWake = useCallback(() => {
    const enabled = !voiceWakeEnabledRef.current;
    voiceWakeEnabledRef.current = enabled;
    setVoiceWakeEnabled(enabled);
    setVoiceError("");
    if (enabled && wakePlatform !== "android") getAudioContext().catch(() => {});
    if (!enabled) setVoiceStatus("Wake listening stopped.");
  }, [getAudioContext, wakePlatform]);

  const startManualVoiceNote = startVoiceAnnotation;

  useEffect(() => {
    voicePageMountedRef.current = true;
    return () => {
      voicePageMountedRef.current = false;
      stopVoiceAnnotation();
    };
  }, [stopVoiceAnnotation]);

  const voiceAnnotationPanel = (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-primary flex items-center gap-1.5">
            <Mic className="h-4 w-4" /> Voice Annotation
          </p>
          <div className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
            <Mic className={`h-4 w-4 ${annotationRecording || wakeListening ? "text-primary" : "text-muted-foreground"}`} />
            <span role="status">{cameraAudioActive ? "Camera audio is using the microphone." : voiceStatus}</span>
          </div>
          {desktopWakeUnsupported && (
            <p className="mt-1 text-xs text-destructive">Wake phrase listening is not available in the Windows EXE right now. Use Record Now for timestamped notes.</p>
          )}
          {!desktopWakeUnsupported && !voiceReady && (
            <p className="mt-1 text-xs text-destructive">Wake needs on-device speech support. Use Record Now for manual notes.</p>
          )}
          {phoneOnly ? (
            <p className="mt-1 text-xs text-muted-foreground">Start the camera first, then use Wake to save notes alongside the recording.</p>
          ) : !voiceRecordingSupported && (
            <p className="mt-1 text-xs text-destructive">Microphone recording is not available in this browser context.</p>
          )}
          {voiceError && <p className="mt-1 text-xs text-destructive">{voiceError}</p>}
          {lastVoiceNote && <p className="mt-1 text-xs text-muted-foreground">Last saved: {lastVoiceNote}</p>}
          {Number(activeSessionDoc?.enema_instilled_total_ml) > 0 && (
            <p className="mt-2 inline-flex rounded-full border border-primary/25 bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
              Enema instilled: {formatMilliliters(activeSessionDoc.enema_instilled_total_ml)}
              {Number(activeSessionDoc?.enema_instillation_count) > 0
                ? ` across ${activeSessionDoc.enema_instillation_count} entr${Number(activeSessionDoc.enema_instillation_count) === 1 ? "y" : "ies"}`
                : ""}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={toggleVoiceWake}
            disabled={!voiceReady || cameraAudioActive}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors disabled:opacity-50 ${
              voiceWakeEnabled ? "bg-primary text-primary-foreground hover:bg-primary/90" : "bg-muted text-foreground hover:bg-muted/80"
            }`}
          >
            <Mic className="h-3.5 w-3.5" />
            {desktopWakeUnsupported ? "Wake Unavailable" : voiceWakeEnabled ? "Wake Listening On" : "Enable Wake"}
          </button>
          {annotationRecording ? (
            <button
              type="button"
              onClick={stopVoiceAnnotation}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-destructive/15 px-3 py-2 text-xs font-semibold text-destructive hover:bg-destructive/20"
            >
              <MicOff className="h-3.5 w-3.5" /> Stop & Save
            </button>
          ) : (
            <button
              type="button"
              onClick={startVoiceAnnotation}
              disabled={phoneOnly || !voiceRecordingSupported || cameraAudioActive || manualVoiceBusy}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-muted px-3 py-2 text-xs font-semibold text-foreground hover:bg-muted/80 disabled:opacity-50"
            >
              <Mic className="h-3.5 w-3.5" /> Record Now
            </button>
          )}
          <button
            type="button"
            onClick={undoLastVoiceAnnotation}
            disabled={!recentLiveEvents.length}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-muted px-3 py-2 text-xs font-semibold text-foreground hover:bg-muted/80 disabled:opacity-50"
          >
            <Undo2 className="h-3.5 w-3.5" /> Undo Last
          </button>
        </div>
      </div>
      <div className="mt-3 rounded-lg border border-border bg-muted/25 px-3 py-2">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          {captureIsBodyExploration ? "Say “Sarah”, wait for the tone, then dictate a procedure note. Say “undo last” to remove the last note."
              : "Commands: “Sarah”, “end”, “undo last”, “mark climax”, “Sarah set Howl intensity to 10”, “Sarah switch to milkmaster mode”"}
        </p>
      </div>
      {recentLiveEvents.length > 0 && (
        <div className="mt-3 rounded-lg border border-border bg-muted/20 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-primary">Live Annotations</p>
            <span className="text-[10px] text-muted-foreground">{liveEvents.length} total</span>
          </div>
          <div className="mt-2 grid gap-2 lg:grid-cols-2">
            {recentLiveEvents.slice(0, captureMode === "media" ? 4 : 8).map((event, index) => (
              <div key={`${event.created_at || event.time_s}-${index}`} className="rounded-lg bg-card/70 px-3 py-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-[10px] text-primary">{fmtMmSs(event.time_s)}</span>
                  {asArray(event.annotation_tags || event.category).slice(0, 4).map((tag) => (
                    <span key={tag} className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[9px] font-medium text-primary">
                      {String(tag).replace(/_/g, " ")}
                    </span>
                  ))}
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-foreground">{event.note}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  const howlQuickControlPanel = (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_10rem]">
        <div className="rounded-xl border border-border bg-muted/20 p-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
                <Zap className="h-4 w-4" /> Howl Live Control
              </p>
              <p className="mt-1 text-sm font-semibold text-foreground">
                {howlLive ? howlModeSummary || "Howl telemetry live" : "No recent Howl telemetry"}
              </p>
            </div>
            <span className={`rounded-full px-2 py-1 text-[10px] font-semibold uppercase tracking-wider ${
              howlSarahAutoEnabled ? "bg-primary/15 text-primary" : howlManualControlsUnlocked ? "bg-emerald-500/10 text-emerald-400" : "bg-muted text-muted-foreground"
            }`}>
              {howlSarahAutoEnabled ? "Sarah auto" : howlManualControlsUnlocked ? "manual" : "locked"}
            </span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{howlDisplayStatus}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <CompactStat label="Channel A" value={fmtNumber(howlChannelAIntensity, 0)} helper="power" level={howlChannelAIntensity} />
            <CompactStat label="Channel B" value={fmtNumber(howlChannelBIntensity, 0)} helper="power" level={howlChannelBIntensity} />
          </div>
        </div>
        <div className="rounded-xl border border-border bg-muted/20 p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Ceiling</p>
          <p className="mt-1 font-mono text-4xl font-bold text-foreground">{fmtNumber(howlControlCeiling, 0)}</p>
          <p className="mt-1 text-xs text-muted-foreground">floor {fmtNumber(howlControlFloor, 0)} · selected {String(howlCommandForm.channel || "a").toUpperCase()}</p>
        </div>
      </div>

      <HowlWaveformPreview
        label={howlWaveformLabel}
        intensity={howlSelectedChannelIntensity}
        live={howlLive && howlTelemetryHasWaveform}
      />

      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
        <label className="space-y-1">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Howl activity</span>
          <select
            className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
            value={selectedHowlActivity?.name || ""}
            onChange={(event) => setHowlCommandForm((prev) => ({ ...prev, mode: event.target.value }))}
          >
            {HOWL_ACTIVITY_MODES.map((mode) => (
              <option key={mode.name} value={mode.name}>{mode.displayName}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Channel</span>
          <select
            className="h-10 rounded-lg border border-border bg-background px-3 text-sm"
            value={howlCommandForm.channel || "a"}
            onChange={(event) => setHowlCommandForm((prev) => ({ ...prev, channel: event.target.value }))}
          >
            <option value="a">A</option>
            <option value="b">B</option>
            <option value="all">All</option>
          </select>
        </label>
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => sendHowlControlCommand("load_activity", { activityName: selectedHowlActivity?.name, activityDisplayName: selectedHowlActivity?.displayName, play: false })}
          disabled={!howlManualControlsUnlocked || Boolean(howlControlBusy) || !selectedHowlActivity}
          className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-45"
        >
          Load activity
        </button>
        <button
          type="button"
          onClick={() => sendHowlControlCommand("increment_power", { channel: howlCommandForm.channel || "a", step: 1 })}
          disabled={!howlManualControlsUnlocked || Boolean(howlControlBusy)}
          className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-45"
        >
          Power up
        </button>
        <button
          type="button"
          onClick={() => sendHowlControlCommand("decrement_power", { channel: howlCommandForm.channel || "a", step: 1 })}
          disabled={!howlManualControlsUnlocked || Boolean(howlControlBusy)}
          className="rounded-lg bg-primary/10 px-3 py-2 text-xs font-semibold text-primary hover:bg-primary/20 disabled:cursor-not-allowed disabled:opacity-45"
        >
          Power down
        </button>
      </div>

      <div className="flex flex-col gap-2 rounded-xl border border-primary/20 bg-primary/[0.05] p-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">Automatic control</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Manual intensity increases set a new floor for Auto’s ramps. Auto keeps the saved ceiling, cooldown, and physiology rules.
          </p>
        </div>
        <button
          type="button"
          onClick={() => saveHowlControlSettings({ sarahAutoEnabled: !howlSarahAutoEnabled })}
          disabled={!howlManualControlsUnlocked || howlControlBusy === "settings"}
          className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
            howlSarahAutoEnabled ? "bg-primary/15 text-primary hover:bg-primary/25" : "bg-primary text-primary-foreground hover:bg-primary/90"
          }`}
        >
          {howlSarahAutoEnabled ? "Turn Auto off" : "Turn Auto on"}
        </button>
      </div>

      {howlControlStatus && (
        <div className="rounded-lg border border-primary/25 bg-primary/10 px-3 py-2 text-xs text-primary">{howlControlStatus}</div>
      )}
      {howlError && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">{howlError}</div>
      )}
    </div>
  );

  const mediaPanel = (captureMode === "media" || mediaFocusView) ? (
    <div className={mediaFocusView
      ? "fixed inset-0 z-[60] !m-0 flex h-[100dvh] flex-col overflow-hidden bg-background p-3"
      : focusView
        ? "flex h-full flex-col bg-background p-3"
        : "rounded-xl border border-border bg-card p-3 md:p-4"}>
      <div className="mb-3 flex shrink-0 flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className={`${focusView ? "text-sm" : "text-xs"} font-semibold uppercase tracking-wider text-primary flex items-center gap-1.5`}>
            <Video className="h-4 w-4" /> Media Review
          </p>
          <p className={`mt-1 text-muted-foreground ${focusView ? "text-base" : "text-sm"}`}>
            Local video playback with live HR context kept in view.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm font-semibold text-foreground">
            <input
              type="checkbox"
              checked={telemetryNoticesEnabled}
              onChange={(event) => setTelemetryNoticesEnabled(event.target.checked)}
              className="h-4 w-4 accent-primary"
            />
            Live notices
          </label>
          <label className="inline-flex items-center gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm font-semibold text-foreground">
            <input
              type="checkbox"
              checked={heartbeatAudioEnabled}
              onChange={async (event) => {
                const enabled = event.target.checked;
                setHeartbeatAudioEnabled(enabled);
                if (enabled) {
                  await getHeartbeatAudioContext();
                  triggerHeartbeatPulse(latestHrRef.current);
                }
              }}
              className="h-4 w-4 accent-rose-400"
            />
            Beat beep
          </label>
          <button
            type="button"
            onClick={() => setHowlQuickModalOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-primary/35 bg-primary/10 px-3 py-2 text-sm font-semibold text-foreground hover:bg-primary/15"
          >
            <Zap className="h-4 w-4 text-primary" />
            Howl {fmtNumber(howlSelectedChannelIntensity, 0)}
          </button>
          <button
            type="button"
            onClick={() => setFocusView(!mediaFocusView, "media")}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-muted px-3 py-2 text-sm font-semibold text-foreground hover:bg-muted/80"
          >
            {mediaFocusView ? <X className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            {mediaFocusView ? "Exit Display View" : "Display View"}
          </button>
          {mediaFocusView && (
            <button
              type="button"
              onClick={() => setFocusView(true, "telemetry")}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-primary/35 bg-primary/10 px-3 py-2 text-sm font-semibold text-foreground hover:bg-primary/15"
            >
              <Activity className="h-4 w-4 text-primary" /> Full Telemetry
            </button>
          )}
          <input
            ref={mediaInputRef}
            type="file"
            accept="video/*,.wmv"
            className="hidden"
            onChange={(event) => loadMediaFiles(event.target.files)}
          />
          <button
            type="button"
            onClick={() => mediaInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
          >
            <UploadCloud className="h-4 w-4" />
            {mediaVideo ? "Change Video" : "Load Video"}
          </button>
          {mediaVideo && (
            <>
              <button type="button" aria-pressed={mediaPlayerControls} onClick={()=>setMediaPlayerControls(value=>!value)} className="rounded-lg border border-border px-3 py-2 text-sm">{mediaPlayerControls?"Hide player controls":"Player controls"}</button>
              <button
                type="button"
                onClick={openMediaFullscreen}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-muted px-3 py-2 text-sm font-semibold text-foreground hover:bg-muted/80"
              >
                <Maximize2 className="h-4 w-4" /> Full Screen
              </button>
              <button
                type="button"
                onClick={clearMediaVideo}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-muted px-3 py-2 text-sm font-semibold text-muted-foreground hover:bg-muted/80 hover:text-foreground"
              >
                <X className="h-4 w-4" /> Clear
              </button>
            </>
          )}
        </div>
      </div>
      {(mediaProcessing || mediaError) && (
        <div className={`mb-3 rounded-lg border px-3 py-2 text-sm ${
          mediaError
            ? "border-destructive/30 bg-destructive/10 text-destructive"
            : "border-primary/30 bg-primary/10 text-primary"
        }`}>
          {mediaProcessing || mediaError}
        </div>
      )}

      <div className={`grid gap-3 ${focusView ? "min-h-0 flex-1 xl:grid-cols-[minmax(0,1fr)_30rem]" : "min-h-[calc(100vh-15rem)] xl:grid-cols-[minmax(0,1fr)_27rem]"}`}>
        <div
          ref={mediaPlayerRef}
          className={`relative flex items-center justify-center overflow-hidden rounded-xl border ${focusView ? "min-h-0" : "min-h-[22rem]"} ${
            mediaDragging ? "border-primary bg-primary/10" : "border-border bg-black"
          }`}
          onDragEnter={(event) => {
            event.preventDefault();
            setMediaDragging(true);
          }}
          onDragOver={(event) => {
            event.preventDefault();
            setMediaDragging(true);
          }}
          onDragLeave={(event) => {
            event.preventDefault();
            if (event.currentTarget === event.target) setMediaDragging(false);
          }}
          onDrop={(event) => {
            event.preventDefault();
            setMediaDragging(false);
            loadMediaFiles(event.dataTransfer.files);
          }}
        >
          {mediaVideo ? (
            <>
              <video
                ref={mediaVideoRef}
                src={mediaVideo.url}
                controls={mediaPlayerControls}
                controlsList="nofullscreen"
                preload="metadata"
                playsInline
                onClick={() => {
                  toggleMediaPlayback().catch(() => {});
                }}
                className={`${focusView ? "h-full min-h-0 max-h-full" : "max-h-[calc(100vh-17rem)] min-h-[22rem]"} w-full cursor-pointer bg-black object-contain`}
              />
              {!mediaFullscreen && (
                <div className="absolute bottom-3 left-3 flex items-center gap-2 rounded-lg border border-white/15 bg-black/70 px-2 py-2 text-white shadow-xl backdrop-blur-sm">
                  <button
                    type="button"
                    onClick={() => {
                      toggleMediaPlayback().catch(() => {});
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
                  >
                    {mediaPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    {mediaPlaying ? "Pause" : "Play"}
                  </button>
                  <span className="text-[11px] text-white/75">{mediaVideo.name}</span>
                </div>
              )}
            </>
          ) : mediaProcessing ? (
            <div className="flex h-full min-h-[22rem] w-full flex-col items-center justify-center gap-3 px-6 text-center text-muted-foreground">
              <RefreshCw className="h-10 w-10 animate-spin text-primary" />
              <span className="text-base font-semibold text-foreground">Preparing browser playback</span>
              <span className="max-w-md text-sm">{mediaProcessing}</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => mediaInputRef.current?.click()}
              className="flex h-full min-h-[22rem] w-full flex-col items-center justify-center gap-3 px-6 text-center text-muted-foreground hover:text-foreground"
            >
              <UploadCloud className="h-10 w-10 text-primary" />
              <span className="text-base font-semibold text-foreground">Drop a local video here</span>
              <span className="max-w-md text-sm">or use Load Video above to start media review. WMV files will be converted locally to MP4 first.</span>
            </button>
          )}
          {mediaVideo && !mediaFullscreen && (
            <div className="pointer-events-none absolute left-3 top-3 max-w-[70%] rounded-lg bg-black/65 px-3 py-2 text-xs text-white backdrop-blur-sm">
              <p className="truncate font-semibold">Loaded video</p>
              {mediaVideo.converted && <p className="mt-0.5 text-[10px] text-white/75">WMV converted to MP4 preview</p>}
            </div>
          )}
          {!mediaFullscreen && (
            <button
              type="button"
              onClick={() => setHowlQuickModalOpen(true)}
              className="absolute right-3 top-3 max-w-[min(22rem,calc(100%-1.5rem))] rounded-lg border border-white/15 bg-black/70 px-3 py-2 text-left text-white shadow-xl backdrop-blur-sm transition-colors hover:bg-black/80"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-white/75">
                  <Zap className="h-3.5 w-3.5 text-primary" /> Howl
                </span>
                <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider ${howlSarahAutoEnabled ? "bg-primary/25 text-primary" : "bg-white/10 text-white/75"}`}>
                  {howlSarahAutoEnabled ? "auto" : "manual"}
                </span>
              </div>
              <div className="mt-1 flex items-end gap-3">
                <span className="font-mono text-3xl font-bold leading-none">{fmtNumber(howlSelectedChannelIntensity, 0)}</span>
                <span className="pb-1 text-xs text-white/75">A {fmtNumber(howlChannelAIntensity, 0)} · B {fmtNumber(howlChannelBIntensity, 0)}</span>
              </div>
              <p className="mt-1 line-clamp-1 text-[10px] text-white/70">{howlWaveformLabel || howlDisplayStatus}</p>
            </button>
          )}
        </div>

        {!mediaFullscreen && (
          <div aria-label="Media review live telemetry" data-display={focusView} data-body-exploration={captureIsBodyExploration} className={`media-live-sidebar ${focusView ? "min-h-0 overflow-y-auto pr-1" : "xl:sticky xl:top-4 xl:max-h-[calc(100vh-9rem)] xl:overflow-y-auto"}`}>
            <div className="grid auto-rows-fr grid-cols-2 items-stretch gap-2">
              <CompactStat compact label="Current HR" value={fmtNumber(displayedHr, 0)} helper="bpm" level={currentHrLevel} emphasis beatPulse={visibleHeartbeatPulseId} />
              <CompactStat compact label="Blood Pressure" reading={displayedBp} value={latestBpValue} helper={latestBpHelper} emphasis />
              <CompactStat compact label="Max HR" value={fmtNumber(maxHr, 0)} helper="session peak" level={hrLevelPercent(maxHr, hrTelemetry?.baselineHr)} emphasis />
              {!captureIsBodyExploration && (
                <>
                  <CompactStat compact
                    label="Near-Climax Watch"
                    value={displayedNearClimax == null ? "--" : `${fmtNumber(displayedNearClimax, 0)}%`}
                    helper="live approach"
                    level={displayedNearClimax}
                  />
                </>
              )}
            </div>

            {!captureIsBodyExploration && (
              <section aria-label="Real-time phase watch" className="media-phase-watch rounded-xl border border-border bg-muted/20 p-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-primary">Phase watch</h3>
                  <span className="text-sm tabular-nums"><strong>{nearClimaxEpisodeCount}</strong> high-probability episodes</span>
                </div>
                <div className="media-phase-track" role="meter" aria-label="Live phase marker" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(displayedNearClimax)}>
                  <div className="media-phase-fill" style={{width:`${displayedNearClimax}%`,backgroundColor:levelColor(displayedNearClimax)}} />
                  <span className="media-phase-marker" style={{left:`${Math.max(2, Math.min(98, displayedNearClimax))}%`}} />
                </div>
                <div className="flex justify-between text-xs text-muted-foreground"><span>Baseline</span><span>Build</span><span>High watch</span></div>
              </section>
            )}

            <div className="media-live-pressure" hidden={!civetEnabled}><CivetLiveCard live={civet} compact onSetup={() => {setCivetEnabled(true);setCivetSetupOpen(true);}} /></div>

            <TrendPanel nativeRows={telemetryHistory} nativeGroups={[[{key:'hr',label:'HR · bpm',color:'#34e37e'},{key:'hrSmoothed',label:'Smoothed HR',color:'#ec4899'},{key:'baseline',label:'Baseline',color:'#8ca3b8',dash:'4 3'}]]} nativeMarkers={visiblePhaseMarkers} title="HR Trend" empty={!hasHrTrend} heightClass="h-64" distanceView fill={focusView} compactHeading>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={telemetryHistory} margin={{ top: 8, right: 8, bottom: 0, left: -22 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.35} />
                  <XAxis dataKey="time" hide />
                  <YAxis yAxisId="hr" hide domain={["dataMin - 4", "dataMax + 4"]} />
                  <YAxis yAxisId="watch" hide orientation="right" domain={[0, 100]} />
                  <Tooltip content={<ChartTooltip />} />
                  {visiblePhaseMarkers.map((marker, index) => (
                    <ReferenceLine
                      key={`${marker.label}-${marker.chartTime}-media-${index}`}
                      yAxisId="hr"
                      x={marker.chartTime}
                      stroke={phaseMarkerColor(marker.label)}
                      strokeDasharray="4 3"
                      ifOverflow="extendDomain"
                    />
                  ))}
                  <Line yAxisId="hr" type="monotone" dataKey="baseline" name="Baseline" stroke="hsl(var(--muted-foreground))" strokeDasharray="5 5" strokeWidth={1.25} dot={false} connectNulls />
                  <Line yAxisId="hr" type="monotone" dataKey="hrSmoothed" name="Smoothed" stroke="hsl(var(--chart-2))" strokeWidth={1.75} dot={false} connectNulls />
                  <Line yAxisId="hr" type="monotone" dataKey="hr" name="HR" stroke="hsl(var(--primary))" strokeWidth={2.25} dot={false} connectNulls />
                  {!captureIsBodyExploration && <Line yAxisId="watch" type="monotone" dataKey="nearClimax" name="Approach" stroke="hsl(var(--destructive))" strokeWidth={1.75} dot={false} connectNulls />}
                </LineChart>
              </ResponsiveContainer>
            </TrendPanel>

            {!captureIsBodyExploration && (
              <div className="rounded-xl border border-border bg-muted/20 p-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Quick Phase Marks</p>
                <div className="mt-2 grid grid-cols-3 gap-1.5">
                  {[
                    { key: "pre_climax_offset_s", label: "Pre" },
                    { key: "climax_offset_s", label: "Climax" },
                    { key: "recovery_offset_s", label: "Recovery" },
                  ].map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => applyLiveCommand({ type: "mark_phase", key: item.key, label: item.label === "Pre" ? "Pre-climax" : item.label })}
                      className="rounded-lg bg-muted px-2 py-2 text-sm font-semibold text-foreground hover:bg-muted/80"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  ) : null;

  const launchSetupSummary = summarizeLaunchProfile({
    ...launchProfile,
    captureKind,
    captureMode,
    hrSource: hrSourceSettings.source,
    pulsoidMode: hrSourceSettings.pulsoidMode,
    emgEnabled: emgSensorConfig !== "generic",
    emgSensorConfig,
    livePhysiologyCuesEnabled: liveCueSettings.enabled,
    cueStyle: liveCueSettings.style,
    cueVolume: liveCueSettings.volume,
    mediaLayout: mediaVideo ? "loaded" : "none",
    howlEnabled: howlControlEnabled,
    howlAutoControlEnabled: howlSarahAutoEnabled,
    telemetryNoticesEnabled,
    heartbeatAudioEnabled,
  });
  const h10Recent = recentHrPacket;
  const serverHrSource = status?.hr?.sourceStatus?.source || status?.hr?.latestTelemetry?.source || hrTelemetry?.source || "";
  const serverHrLabel = status?.hr?.sourceStatus?.label || hrTelemetry?.sourceLabel || selectedHrSource.label;
  const sharedServerHr = Boolean(
    h10Recent
    && serverHrSource
    && (serverHrSource !== hrSourceSettings.source || !directH10Status.connected)
  );
  const launchActive = captureArmed || recordingTransportActive || Boolean(liveSession?.activeSessionId && (liveSession?.active || liveSession?.importing));
  const completedLiveSession = Boolean(liveSession?.activeSessionId && !liveSession?.active && !liveSession?.importing);
  const captureKindLabel = CAPTURE_KINDS.find((kind) => kind.value === captureKind)?.label || "Session";
  const launchReadiness = {
    h10: {
      error: hrSourceSettings.source === "direct_h10" ? directH10Status.error : "",
      action: hrSourceSettings.source === "direct_h10" && (!h10Recent || directH10Status.error) ? {
        label: directH10Status.connecting ? "Connecting…" : "Reconnect H10",
        disabled: directH10Status.connecting,
        onClick: () => connectDirectH10(),
      } : null,
      label: sharedServerHr ? "Shared HR" : hrSourceSettings.source === "direct_h10" ? "H10" : "HR Source",
      value: sharedServerHr
        ? "Receiving"
        : hrSourceSettings.source === "direct_h10"
        ? h10Recent
          ? "Connected"
          : directH10Status.connecting
            ? "Connecting"
            : directH10Status.connected
              ? "Waiting packet"
              : "Needs connection"
        : selectedHrSource.label,
      helper: sharedServerHr
        ? `${serverHrLabel} from the shared Sarah backend.`
        : hrSourceSettings.source === "direct_h10" ? directH10Status.message || "Direct H10 HR + RR source" : selectedHrSource.helper,
      tone: h10Recent || hrSourceSettings.source !== "direct_h10" ? "good" : directH10Status.connected || directH10Status.connecting ? "warn" : "bad",
    },
    hr: {
      error: hrSourceSettings.source === "direct_h10" ? directH10Status.error : "",
      value: h10Recent ? `${fmtNumber(hrTelemetry?.currentHr, 0)} BPM` : "Waiting",
      helper: h10Recent ? directH10Status.pending > 2 && hrSourceSettings.source === "direct_h10"
        ? `Live readings arriving · ${directH10Status.pending.toLocaleString()} older readings waiting to sync.`
        : `${serverHrLabel} packet received.` : "Sarah will wait for an actual HR packet.",
      tone: h10Recent ? "good" : "warn",
    },
    obs: {
      value: recordingActive ? "Recording" : obsReady ? "Ready" : "Optional",
      helper: recordingActive ? recording?.filename || "OBS recording is live." : obsReady ? "OBS relay identified." : "Start telemetry-only or reconnect OBS.",
      tone: recordingActive || obsReady ? "good" : "neutral",
    },
    emg: {
      value: emgRecent ? "Live" : emgSensorConfig !== "generic" ? "Configured" : "Optional",
      helper: emgRecent ? "Recent EMG telemetry received." : "Does not block a normal HR session.",
      tone: emgRecent ? "good" : "neutral",
    },
    voice: {
      value: liveCueAudio.ready ? "Preloaded" : liveCueSettings.enabled ? (liveCueAudio.status.phase === "preparing" ? "Preparing" : "Enabled") : "Disabled",
      helper: liveCueAudio.status.message || `${LIVE_CUE_PRESETS[liveCueSettings.style]?.label || "Sarah"} · ${Math.round((liveCueSettings.volume ?? 0.28) * 100)}%`,
      tone: liveCueAudio.ready ? "good" : liveCueSettings.enabled ? "warn" : "neutral",
      required: false,
    },
    media: {
      value: mediaVideo ? "Loaded" : "None",
      helper: mediaVideo?.name || "Media is optional.",
      tone: mediaVideo ? "good" : "neutral",
    },
    howl: {
      value: howlSarahAutoEnabled ? "Sarah armed" : howlManualControlsUnlocked ? "Ready" : howlControlEnabled ? "Needs test" : "Disabled",
      helper: howlSarahAutoEnabled ? howlAutoStatus : "Howl does not block launch.",
      tone: howlSarahAutoEnabled || howlManualControlsUnlocked ? "good" : howlControlEnabled ? "warn" : "neutral",
    },
  };
  const launchPrimaryLabel = launchActive
    ? captureArmed && !recordingTransportActive ? "Waiting for OBS" : "Session Live"
    : !h10Recent && hrSourceSettings.source === "direct_h10"
      ? "Connect H10 and Start Session"
      : liveCueSettings.enabled && !liveCueAudio.ready
        ? "Prepare Sarah and Start Session"
        : "Start Session";
  const externalRecorderControls = obsWorkflow && captureTab !== "camera" && !phoneCaptureBusy;
  const showLiveControlBar = externalRecorderControls && !focusView && (launchActive || endingSession);
  const showAdvancedSetupConsole = !phoneOnly && captureTab === "devices";
  const obsPreferred = Boolean(launchProfile.obsEnabled && !launchProfile.telemetryOnlyFallback);
  const h10RawStreamsActive = Boolean(
    directH10Source
    && effectiveH10Multimodal?.streams?.ecg?.sampleCount > 0
    && effectiveH10Multimodal?.streams?.accelerometer?.sampleCount > 0
  );
  const h10RawStreamFailure = Boolean(
    directH10Source
    && healthHrConnected
    && !h10RawStreamsActive
    && /unavailable|rejected|timed out|delivered no complete sensor stream|failed/i.test(directH10Status.pmdMessage || "")
  );
  const liveGuidanceMode = !healthRecentHrPacket
    ? {
      label: "Telemetry unstable",
      tone: "bad",
      helper: "No recent HR packet. Sarah should not trust live phase/build guidance until heart-rate telemetry is current again.",
    }
    : healthRrWeak
      ? {
        label: "HR-only watch",
        tone: "warn",
        helper: "Heart rate is live, but RR/HRV quality is weak. Treat Near-Climax Watch as lower-confidence and lean on manual marks.",
      }
      : emgConfigured && !healthTelemetryEmgLive
        ? {
          label: "HR-led watch",
          tone: "warn",
          helper: "HR and RR are live, but the configured EMG feed is not current. EMG-specific cues are stepped down until the feed stabilizes.",
        }
        : directH10Source && !h10RawStreamsActive
          ? {
            label: "HR / HRV only",
            tone: "warn",
            helper: h10RawStreamFailure
              ? `Raw H10 physiology failed: ${directH10Status.pmdMessage}. Motion and respiration are not being collected.`
              : "HR and RR are live. Sarah is still confirming real ECG and accelerometer packets before enabling motion or respiration tracking.",
          }
          : {
          label: h10RawStreamsActive ? h10State.label || "Multimodal tracking" : "Full guidance",
          tone: "good",
          helper: h10RawStreamsActive
            ? `Raw H10 ECG and chest motion are active. Signal confidence ${fmtNumber(h10SignalConfidence.score, 0)}%; motion and respiration claims remain quality-gated.`
            : "Heart rate is current and Sarah has enough live signal quality for the normal guidance stack.",
          };
  const liveHealthPills = [
    {
      label: "HR Source",
      value: healthRecentHrPacket ? "Live" : healthHrConnected ? "Link only" : "Offline",
      helper: healthRecentHrPacket
        ? `${serverHrLabel} packets are current.`
        : healthHrConnected
          ? "Connection exists, but Sarah is waiting for a fresh HR packet."
          : "No live HR telemetry.",
      tone: healthRecentHrPacket ? "good" : healthHrConnected ? "warn" : "bad",
    },
    {
      label: "RR / HRV",
      value: directH10Source ? (healthRrUsable ? "Usable" : healthRrWeak ? "Weak" : "Waiting") : "N/A",
      helper: directH10Source
        ? healthRrUsable
          ? `RR ${fmtNumber(rrCount, 0)} · HRV ${String(hrvQuality || "").toLowerCase() || "usable"}`
          : healthRrWeak
            ? `RR ${fmtNumber(rrCount, 0)} · HRV ${String(hrvQuality || "low").toLowerCase()}`
            : "Direct H10 is live, but the RR window is not ready yet."
        : "RR-driven HRV only applies to direct H10 sessions.",
      tone: directH10Source ? (healthRrUsable ? "good" : healthRrWeak ? "warn" : "neutral") : "neutral",
    },
    {
      label: "Raw H10 Sensors",
      value: h10RawStreamsActive ? `${fmtNumber(h10SignalConfidence.score, 0)}%` : h10RawStreamFailure ? "FAILED" : directH10Source ? "Confirming" : "N/A",
      helper: h10RawStreamsActive
        ? `ECG ${h10SignalConfidence.ecg || "waiting"} · accelerometer ${h10SignalConfidence.accelerometer || "waiting"}`
        : directH10Source
          ? directH10Status.pmdMessage || "HR/RR remains live while ECG and chest motion start."
          : "Available with Direct Polar H10.",
      tone: h10RawStreamsActive ? (h10SignalConfidence.level === "high" ? "good" : "warn") : h10RawStreamFailure ? "bad" : "neutral",
    },
    {
      label: "Respiration",
      value: h10Respiration.possibleBreathHold ? "HOLD?" : h10Respiration.available ? `${fmtNumber(h10Respiration.bpm, 1)}/min` : "Withheld",
      helper: h10Respiration.available
        ? `${h10Respiration.source?.replaceAll?.("_", " ") || "H10"} · ${h10Respiration.confidence || "limited"} confidence${h10Respiration.possibleBreathHold ? " · at least 4 s low-motion stillness" : ""}`
        : `Reason: ${(h10Respiration.reason || "waiting for 45 s low-motion window").replaceAll?.("_", " ")}`,
      tone: h10Respiration.available ? (h10Respiration.confidence === "high" ? "good" : "warn") : "neutral",
    },
    {
      label: "Chest Motion / Position",
      value: (h10Motion.class || "unavailable").replaceAll?.("_", " "),
      helper: `${(h10Position.state || "unavailable").replaceAll?.("_", " ")}${h10Position.orientationChangeDegrees != null ? ` · ${h10Position.orientationChangeDegrees}° from reference` : ""}`,
      tone: h10Motion.class === "low_motion" ? "good" : h10Motion.available ? "warn" : "neutral",
    },
    {
      label: "Recovery / Response",
      value: h10Recovery.available ? `-${fmtNumber(h10Recovery.currentDropBpm, 0)} bpm` : "Learning",
      helper: h10Recovery.available
        ? `30 s ${h10Recovery.drop30Bpm != null ? `-${h10Recovery.drop30Bpm}` : "--"} · 60 s ${h10Recovery.drop60Bpm != null ? `-${h10Recovery.drop60Bpm}` : "--"} · latency ${h10Latency.available ? `${h10Latency.medianSeconds}s (${h10Latency.sampleCount}/${h10Latency.evaluatedCount || h10Latency.sampleCount} marks)` : "learning"}`
        : `Response latency ${h10Latency.available ? `${h10Latency.medianSeconds}s median` : `needs ${Math.max(0, 2 - Number(h10Latency.sampleCount || 0))} more marked response${Math.max(0, 2 - Number(h10Latency.sampleCount || 0)) === 1 ? "" : "s"}`}`,
      tone: h10Recovery.available ? "good" : "neutral",
    },
    {
      label: "EMG",
      value: healthTelemetryEmgLive ? "Live" : emgConfigured ? "Stale" : "Optional",
      helper: healthTelemetryEmgLive
        ? selectedEmgConfig.trendSubtitle || "Recent EMG telemetry received."
        : emgConfigured
          ? "Configured, but no current EMG sample is landing."
          : "No EMG preset selected for this capture.",
      tone: healthTelemetryEmgLive ? "good" : emgConfigured ? "warn" : "neutral",
    },
    {
      label: "Session / OBS",
      value: recordingActive ? "Recording" : obsReady ? "Ready" : obsPreferred ? "Missing" : "Optional",
      helper: recordingActive
        ? recording?.filename || "OBS recording is live."
        : obsReady
          ? "OBS relay/session shell identified."
          : obsPreferred
            ? "This launch profile expects OBS, but it is not currently ready."
            : "Telemetry-only capture is acceptable here.",
      tone: recordingActive || obsReady ? "good" : obsPreferred ? "warn" : "neutral",
    },
    {
      label: "Blood Pressure",
      value: latestBpReading ? "Recent" : bpOmronListening ? "Armed" : "Idle",
      helper: latestBpReading
        ? latestBpHelper
        : bpOmronListening
          ? "OMRON listener is armed and waiting for the cuff."
          : "No recent BP reading is attached.",
      tone: latestBpReading ? "good" : bpOmronListening ? "warn" : "neutral",
    },
  ];

  const renderTelemetryDashboardPanel = (id, content) => {
    if (!focusView) return <div className="contents">{content}</div>;
    const definition = telemetryDefinitions.find((panel) => panel.id === id);
    return <EditableTelemetryPanel id={id} label={definition.label} layout={telemetryPanelLayout(id)}
      order={telemetryPanelOrder(id)} selected={selectedTelemetryPanel === id} onSelect={setSelectedTelemetryPanel}
      onResize={(size) => updateTelemetryPanel(id, size)} onMove={(direction) => moveTelemetryPanel(id, direction)}
      onReorder={(targetId) => reorderTelemetryPanel(id, targetId)}
      onReset={() => updateTelemetryPanel(id, { cols: definition.cols, rows: definition.rows })}>
      {content}
    </EditableTelemetryPanel>;
  };

  return (
    <div className={`${focusView ? "h-screen overflow-hidden bg-[#071016] p-0" : "p-4 md:p-6"} space-y-4`}>
      {!focusView && <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <PageHeader
          title="Live Capture"
          subtitle="Record, monitor telemetry, and annotate a live session."
          icon={Radio}
        />
        <div className="flex flex-wrap items-center gap-2 md:mt-1">
          {phoneOnly && <button type="button" onClick={onExitPhoneCapture} disabled={phoneCaptureBusy}
            className="rounded-lg border border-border px-3 py-2 text-sm font-semibold disabled:opacity-50">
            Return to Sarah
          </button>}
          {(!phoneOnly || captureTab === "telemetry") &&
          <button
            type="button"
            onClick={() => setFocusView(true, captureTab === "telemetry" ? "telemetry" : "media")}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-primary/40 bg-primary/10 px-3 py-2 text-sm font-semibold text-foreground shadow-sm hover:bg-primary/15"
          >
            <Maximize2 className="h-4 w-4 text-primary" />
            <span>Display View</span>
          </button>}
        </div>
      </div>}

      {!focusView && <nav aria-label="Live Capture sections" className="flex flex-wrap gap-1 rounded-xl border border-border bg-card p-1.5">
        {[["session", "Session"], ["camera", "Camera"], ["telemetry", "Telemetry"], ["voice", "Voice & Audio"], ["devices", "Devices & Setup"]]
          .filter(([id]) => !phoneOnly || ["camera", "telemetry", "voice", "devices"].includes(id)).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={captureTab === id} onClick={() => setCaptureTab(id)}
            className={`min-h-10 flex-1 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold ${captureTab === id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}>
            {label}
          </button>
        ))}
      </nav>}
      {!focusView && captureTab === "session" && (
        <LiveSessionConsole recording={recording} session={liveSession} camera={displayCameraRecording?{...cameraCapture,phase:'recording'}:cameraCapture} obsConnected={obsReady}
          captureKind={liveSession?.active?liveSession.captureKind:captureKind} onKindChange={chooseCaptureKind}
          sync={{fresh:Date.now()-sessionSyncedAt<10000,streaming:connected,sessionId:liveSession?.active?liveSession.activeSessionId:null}}
          title={sessionTitle} notes={sessionNotes} onTitleChange={value=>{sessionDetailsDirty.current=true;setSessionTitle(value);}} onNotesChange={value=>{sessionDetailsDirty.current=true;setSessionNotes(value);}}
          onSave={saveSessionDetails} onStart={startSessionRecording} onCamera={()=>setCaptureTab('camera')}
          busy={launchState.busy} error={launchState.error||captureKindError} metadataStatus={sessionDetailsStatus}
          hrReady={h10Recent} civetEnabled={civetEnabled} onCivetChange={setCivetEnabled}/>
      )}
      {!focusView && phoneOnly && captureTab==='devices' && <section className="space-y-4 rounded-xl border border-border p-4" aria-label="Phone sensor setup">
        <h3 className="font-semibold text-primary">Sensors connected to this phone</h3>
        <p className="text-sm">A session and a server connection are not required for bedside monitoring.</p>
        <div className="flex flex-wrap items-center gap-3">
          <strong>Polar H10</strong><span>{directH10Status.lastMessageAt&&Date.now()-Date.parse(directH10Status.lastMessageAt)<5000?'Receiving heart rate and RR':directH10Status.connecting?'Connecting…':'No fresh heart-rate signal'}</span>
          <button className="rounded-lg border border-primary/40 px-3 py-2" onClick={()=>connectDirectH10({forcePicker:true})}>Choose H10</button>
          <button className="rounded-lg border border-border px-3 py-2" onClick={()=>disconnectDirectH10()}>Disconnect H10</button>
        </div>
        <BloodPressureCuffControls label="Phone blood pressure" listening={bpOmronListening} busy={bpOmronActionInFlightRef.current}
          message={bpCapture.error || bpCapture.cuffConnectionMessage || 'Cuff listener stopped.'} error={Boolean(bpCapture.error)}
          receipt={bpCapture.lastCuffReceipt} sessionReading={displayedBp} deliveryPending={bpCapture.cuffDeliveryPending}
          onToggle={toggleOmronBloodPressureListener} onChoose={()=>startOmronBloodPressureListenerForLiveSession({forceDevicePicker:true})} onDiagnostics={copyCuffDiagnostics}/>
        <div className="flex flex-wrap items-center gap-3"><strong>CIVET</strong><span>{civet.latest?'Receiving live pressure':civet.connected?'Bluetooth connected · waiting for pressure':'No fresh pressure signal'}</span>
          <button className="rounded-lg border border-primary/40 px-3 py-2" onClick={()=>{setCivetEnabled(true);setCivetSetupOpen(true);}}>CIVET · connect &amp; calibrate</button></div>
        <p className="text-sm text-muted-foreground">Arduino EMG still requires its computer USB helper. It is not a phone-acquired sensor in this build.</p>
      </section>}
      {!focusView && isNativeSarah() && !phoneOnly && <section className="rounded-xl border border-border bg-card p-3 text-sm" aria-label="Capture workflow">
        <strong>Full Sarah · server-connected workflow</strong>
        <p>CIVET connects and calibrates through this phone by default, here or in standalone capture. For H10 + BP + CIVET bedside monitoring without the server, open standalone phone capture.</p>
        <button className="mt-2 rounded-lg border border-primary/40 px-3 py-2" onClick={()=>window.dispatchEvent(new Event('sarah-open-phone-capture'))}>Open standalone phone capture</button>
      </section>}
      {!focusView && !isNativeSarah() && captureTab==='devices' && <section className="rounded-xl border border-border bg-card p-3 text-sm" aria-label="Laptop capture workflow">
        <strong>Laptop + OBS · phone sensors upstairs</strong>
        <p>OBS on the laptop records your cameras. The phone APK connects to CIVET over Bluetooth and sends pressure through Sarah’s server. Open CIVET setup here to calibrate that same stream. The server can stay downstairs.</p>
      </section>}
      {!focusView && isPhoneAcquisition() && <section className="rounded-xl border border-primary/40 bg-card p-3 text-sm" aria-label="Phone acquisition status">
        <strong>This phone acquires and keeps your telemetry.</strong>
        <p>{phoneJournalError || `${phoneJournalCount.toLocaleString()} local records · H10, BP and CIVET use this phone’s Bluetooth. Server copies are separate.`}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button className="rounded-lg border border-border px-3 py-2" onClick={()=>{setCaptureTab('telemetry');setFocusView(true,'telemetry');}}>Bedside monitor</button>
          <button className="rounded-lg border border-border px-3 py-2" onClick={async()=>{
            try{const result=await PhoneTelemetry.export();toast({title:'Telemetry exported',description:`${result.location}/${result.name}`});}
            catch(error){toast({title:'Export failed',description:error.message});}
          }}>Export phone telemetry</button>
        </div>
      </section>}
      {!focusView && showAdvancedSetupConsole && <BloodPressureCuffControls label="Blood pressure cuff controls" listening={bpOmronListening} busy={bpOmronActionInFlightRef.current}
        message={bpCapture.error || bpCapture.cuffConnectionMessage || (bpOmronListening ? "Waiting for cuff." : "Cuff disconnected.")}
        error={Boolean(bpCapture.error || bpCapture.cuffDeliveryPending)} receipt={bpCapture.lastCuffReceipt} sessionReading={latestBpReading} deliveryPending={bpCapture.cuffDeliveryPending}
        onToggle={toggleOmronBloodPressureListener} onChoose={() => startOmronBloodPressureListenerForLiveSession({forceDevicePicker:true})} onDiagnostics={copyCuffDiagnostics} />}
      <CivetLiveAlert live={civet} enabled={civetEnabled} onDisable={()=>setCivetEnabled(false)} onSetup={() => {setCivetEnabled(true);setCivetSetupOpen(true);}} />
      {civetSetupOpen && <CivetSetup live={civet} onClose={() => setCivetSetupOpen(false)} />}
      {emgSetupOpen && <EmgSetup onClose={() => setEmgSetupOpen(false)} onProfileChange={names => { if(names) setEmgNames(names); }} onConnected={() => updateTelemetryPanel("emg", { enabled: true })} />}
      {!focusView && showAdvancedSetupConsole && <div className="flex flex-wrap items-center gap-3"><button type="button" className="rounded-lg border border-primary px-4 py-2" onClick={() => {setCivetEnabled(true);setCivetSetupOpen(true);}}>Pelvic pressure · setup</button><button type="button" className="rounded-lg border border-primary px-4 py-2" onClick={() => setEmgSetupOpen(true)}>EMG · setup & sensor names</button><span className="text-sm text-muted-foreground">{!emgSetupStatus?'EMG status unavailable':emgSetupStatus.receiving?'EMG receiving live samples':emgSetupStatus.running?'EMG helper running · waiting for samples':emgSetupStatus.installed?'EMG helper installed · stopped':'EMG helper setup needed'}</span></div>}
      {hrLossDialog && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/45 p-4">
          <div
            className="w-full max-w-md rounded-xl border border-destructive/40 bg-card p-4 shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="h10-loss-title"
          >
            <div className="flex items-start gap-3">
              <div className="mt-0.5 rounded-full bg-destructive/15 p-2 text-destructive">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p id="h10-loss-title" className="text-base font-semibold text-foreground">{hrLossDialog.title}</p>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{hrLossDialog.message}</p>
                {hrLossDialog.reconnecting && (
                  <p className="mt-2 text-xs font-semibold uppercase tracking-wider text-primary">Trying automatic reconnect</p>
                )}
              </div>
            </div>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                className="rounded-lg border border-border bg-background px-3 py-2 text-sm font-semibold text-muted-foreground hover:text-foreground"
                onClick={() => setHrLossDialog(null)}
              >
                Dismiss
              </button>
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"
                onClick={() => {
                  directH10ReconnectAttemptRef.current = 0;
                  setHrLossDialog(null);
                  connectDirectH10();
                }}
              >
                <RefreshCw className="h-4 w-4" />
                Reconnect H10
              </button>
            </div>
          </div>
        </div>
      )}

      {howlQuickModalOpen && createPortal((
        <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/45 p-4" onMouseDown={() => setHowlQuickModalOpen(false)}>
          <div
            className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-border bg-card p-4 shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="howl-quick-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <p id="howl-quick-title" className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-primary">
                  <Zap className="h-4 w-4" /> Howl Quick Access
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Live e-stim state, bounded manual controls, and Sarah auto status.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHowlQuickModalOpen(false)}
                className="rounded-lg bg-muted p-2 text-muted-foreground hover:text-foreground"
                aria-label="Close Howl quick access"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {howlQuickControlPanel}
          </div>
        </div>
      ), document.fullscreenElement || document.body)}

      {!focusView && showAdvancedSetupConsole && !phoneCaptureBusy && <ObsRecordingSync />}

      {externalRecorderControls && hasActiveLiveSession(liveSession,recording) && !focusView && !liveSession?.importing && (
        <button
          type="button"
          onClick={endActiveSession}
          disabled={endingSession}
          className="fixed bottom-5 left-5 z-[70] inline-flex min-h-14 items-center gap-3 rounded-2xl border-2 border-red-300 bg-red-600 px-6 py-3 text-base font-black text-white shadow-2xl shadow-red-950/30 hover:bg-red-700 disabled:opacity-60"
          aria-label="End the active session and preserve its data"
        >
          <Video className="h-5 w-5" />
          {endingSession ? "ENDING SESSION…" : "END ACTIVE SESSION"}
        </button>
      )}

      {!phoneOnly && showLiveControlBar && (
        <section className={`${focusView ? "fixed left-3 right-3 top-3 z-[80]" : "sticky top-2 z-50"} rounded-2xl border border-primary/35 bg-card/95 p-3 shadow-xl backdrop-blur`} aria-label="Live session controls">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <span className={`h-3 w-3 shrink-0 rounded-full ${recordingActive ? "animate-pulse bg-red-500" : recordingPaused ? "bg-amber-400" : "bg-muted-foreground/45"}`} />
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase tracking-[0.16em] text-primary">
                  {recordingTransportActive ? "Step 2 · Live cockpit" : captureArmed ? "Step 1 · Telemetry armed" : endingSession || liveSession?.importing ? "Step 3 · Finalizing" : "Safety controls"}
                </p>
                <p className="truncate text-base font-bold text-foreground">
                  {recordingPaused
                    ? `Paused at ${fmtMmSs(getCurrentSessionTime())}`
                    : recordingActive
                      ? `${captureKindLabel} recording · ${fmtMmSs(getCurrentSessionTime())}`
                      : captureArmed
                        ? "Telemetry live · waiting for OBS"
                      : endingSession || liveSession?.importing
                        ? "Preserving telemetry and preparing review"
                        : "Howl controls available before launch"}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {recording?.filename || (captureArmed ? "Start recording in OBS when prep is complete. Sarah will create the record from that exact start." : recordingActive ? "OBS recording confirmed" : liveGuidanceMode.helper)}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {captureArmed && !recordingTransportActive && (
                <button
                  type="button"
                  onClick={() => {
                    setCaptureArmed(false);
                    setLaunchState({ phase: "idle", message: "Telemetry waiting cancelled.", steps: [], busy: false, error: "" });
                  }}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-muted/50 px-4 py-2 text-sm font-bold text-foreground hover:bg-muted"
                >
                  <X className="h-4 w-4" /> Cancel waiting
                </button>
              )}
              {recordingTransportActive && (
                <button
                  type="button"
                  onClick={annotationRecording ? stopVoiceAnnotation : startManualVoiceNote}
                  disabled={!annotationRecording && (!voiceRecordingSupported || cameraAudioActive || manualVoiceBusy)}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold disabled:opacity-45 ${annotationRecording ? "bg-primary text-primary-foreground" : "border border-border bg-muted/50 text-foreground hover:bg-muted"}`}
                >
                  {annotationRecording ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  {annotationRecording ? "Save note" : "Voice note"}
                </button>
              )}
              {recordingTransportActive && !focusView && (
                <button
                  type="button"
                  onClick={() => setDetailedTelemetryOpen((open) => !open)}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 py-2 text-sm font-bold ${detailedTelemetryOpen ? "border-primary bg-primary/10 text-primary" : "border-border bg-muted/50 text-foreground hover:bg-muted"}`}
                >
                  <Activity className="h-4 w-4" /> {detailedTelemetryOpen ? "Hide charts" : "Detailed telemetry"}
                </button>
              )}
              {howlSafetyActive && (
                <>
                  <button
                    type="button"
                    onClick={() => setHowlQuickModalOpen(true)}
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-muted/50 px-4 py-2 text-sm font-bold text-foreground hover:bg-muted"
                  >
                    <Zap className="h-4 w-4 text-primary" /> Howl {fmtNumber(howlSelectedChannelIntensity, 0)}
                  </button>
                  <button
                    type="button"
                    onClick={sendHowlEmergencyStop}
                    disabled={howlControlBusy === "emergency_stop"}
                    className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-red-600 px-5 py-2 text-sm font-black tracking-wide text-white shadow-lg hover:bg-red-700 disabled:opacity-55"
                  >
                    <AlertTriangle className="h-5 w-5" /> STOP HOWL NOW
                  </button>
                </>
              )}
              {externalRecorderControls && launchActive && !liveSession?.importing && (
                <button
                  type="button"
                  onClick={endActiveSession}
                  disabled={endingSession}
                  className="inline-flex min-h-12 items-center gap-2 rounded-xl border-2 border-destructive/50 bg-destructive/10 px-5 py-2 text-sm font-black text-destructive hover:bg-destructive/20 disabled:opacity-55"
                >
                  <Video className="h-5 w-5" /> {endingSession ? "Ending safely…" : "End Active Session"}
                </button>
              )}
              {!focusView && (
                <button
                  type="button"
                  onClick={() => setAdvancedSetupOpen((open) => !open)}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-sm font-bold text-foreground hover:bg-muted"
                >
                  <SlidersHorizontal className="h-4 w-4" /> {showAdvancedSetupConsole ? "Hide setup" : "Setup"}
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {!focusView && obsWorkflow && !phoneCaptureBusy && captureTab === "session" && launchActive && (<section className={`rounded-2xl border p-4 shadow-sm ${liveHealthToneClasses(liveGuidanceMode.tone)}`} aria-live="polite">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider">
              {liveGuidanceMode.tone === "good"
                ? <CheckCircle2 className="h-4 w-4" />
                : <AlertTriangle className="h-4 w-4" />}
              Live Capture Health
            </p>
            <p className="mt-1 text-lg font-semibold">{liveGuidanceMode.label}</p>
            <p className="mt-1 max-w-3xl text-sm leading-relaxed opacity-90">{liveGuidanceMode.helper}</p>
          </div>
          <div className="shrink-0 rounded-xl border border-current/15 bg-black/10 px-3 py-2 text-xs font-semibold uppercase tracking-wider">
            {captureMode === "hr" ? "HR Distance View" : captureIsBodyExploration ? "Body Exploration Capture" : "Full Capture"}
          </div>
        </div>
        <div className="mt-4 grid gap-2 md:grid-cols-2 xl:grid-cols-5">
          {liveHealthPills.map((item) => (
            <LiveHealthPill
              key={item.label}
              label={item.label}
              value={item.value}
              helper={item.helper}
              tone={item.tone}
            />
          ))}
        </div>
        {recordingActive && <div className="mt-4 rounded-xl border border-current/15 bg-black/10 p-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider">
                <CircleDot className="h-4 w-4" /> Quick Event Pads
              </p>
              <p className="mt-1 text-sm opacity-90">
                One tap stamps the current live moment into the session timeline.
              </p>
            </div>
            <p className="text-[11px] font-semibold uppercase tracking-wider opacity-75">
              Uses the same timestamp path as voice and live markers
            </p>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {quickEventPads.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => applyLiveCommand({ type: "quick_event", ...item })}
                className="inline-flex items-center justify-between gap-3 rounded-lg border border-current/15 bg-background/70 px-3 py-2 text-left text-sm font-semibold text-foreground transition hover:bg-background/90"
              >
                <span>{item.label}</span>
                <CircleDot className="h-4 w-4 shrink-0 opacity-70" />
              </button>
            ))}
          </div>
        </div>}
      </section>)}

      {!focusView && obsWorkflow && !phoneCaptureBusy && captureTab === "session" && completedLiveSession && (
        <section className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 shadow-sm">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.16em] text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4" /> Step 3 · Capture complete
              </p>
              <p className="mt-1 text-lg font-bold text-foreground">The recording and telemetry are ready for review.</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {liveSession?.lastImportResult
                  ? `Saved ${liveSession.lastImportResult.hr_rows || 0} heart-rate rows${liveSession.lastImportResult.emg_attached ? " with EMG attached" : ""}.`
                  : "Sarah preserved the completed live record."}
              </p>
            </div>
            <Link
              to={`/${captureIsBodyExploration ? "exploration" : "sessions"}/${liveSession.activeSessionId}`}
              className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-black text-white hover:bg-emerald-700"
            >
              <ExternalLink className="h-4 w-4" /> Review capture
            </Link>
          </div>
        </section>
      )}

      {!focusView && captureTab === "voice" && (
        <div className="space-y-3">
          {voiceAnnotationPanel}
          <PhaseAnnouncementControls bodyExploration={captureIsBodyExploration} controller={phaseAnnouncements} />
          <LiveEncouragementControls
            generationMode={liveCueSettings.generationMode} onGenerationMode={mode=>setLiveCueSettings(previous=>({...previous,generationMode:mode}))}
            enabled={liveCueSettings.enabled}
            volume={liveCueSettings.volume}
            audioState={liveCueAudio.audioState}
            status={liveCueAudio.status}
            playback={liveCueEngine.latestCue?.playback}
            onToggle={toggleLiveEncouragement}
            onTest={testLiveEncouragement}
            onVolume={(volume) => setLiveCueSettings((previous) => ({ ...previous, volume }))}
          />
        </div>
      )}

      {!focusView && (phoneCaptureBusy || cameraCapture.phase === "saved") && captureTab !== "camera" && (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-3">
          <span className={cameraRecording ? "font-bold text-red-500" : "font-semibold"}>
            {cameraRecording ? `Recording locally · ${fmtMmSs(getCurrentSessionTime())}`
              : cameraCapture.phase === "starting" ? "Starting local capture…"
              : cameraCapture.phase === "saving" ? "Recording stopped · saving files…" : "Capture finished"}
          </span>
          {cameraRecording && <Button type="button" variant="destructive" size="sm" onClick={() => stopCameraCaptureRef.current?.()}>Stop &amp; Save</Button>}
          <Button type="button" variant="outline" size="sm" onClick={() => setCaptureTab("camera")}>Open Camera</Button>
        </div>
      )}

      {!focusView && !phoneOnly && captureTab==='devices' && (
        <label className="inline-flex items-center gap-2 text-sm font-medium">
          Record as
          <select aria-label="Capture type" className="rounded-md border border-border bg-card px-3 py-2" value={captureKind} disabled={phoneCaptureBusy || Boolean(liveSession?.active)}
            onChange={event => chooseCaptureKind(event.target.value)}>
            {CAPTURE_KINDS.map(kind => <option key={kind.value} value={kind.value}>{kind.label}</option>)}
          </select>
        </label>
      )}
      {!detachedTelemetry && <div hidden={focusView || captureTab !== "camera"}>
        <LiveSessionMobileRecorder
          phoneCaptureRef={phoneCaptureRef}
          stopCaptureRef={stopCameraCaptureRef}
          onCameraAudioChange={setCameraAudioActive}
          onCaptureStatus={reportCameraCapture}
          captureKind={captureKind}
          showSessionLink={!phoneOnly}
          wakeEnabled={voiceWakeEnabled || manualVoiceBusy}
          hrTelemetry={hrTelemetry}
          emgTelemetry={emgTelemetry}
          latestSpo2Reading={activeSessionDoc?.latest_pulse_ox_reading || activeSessionDoc?.session_context?.pulse_ox || null}
        />
      </div>}



      {!focusView && obsWorkflow && !phoneCaptureBusy && captureTab === "devices" && !launchActive && (
        <LiveCaptureLaunchpad
          setupSummary={launchSetupSummary}
          readiness={launchReadiness}
          primaryLabel={launchPrimaryLabel}
          primaryBusy={launchState.busy}
          primaryDisabled={launchActive}
          progress={launchState.steps}
          active={launchActive}
          captureLabel={captureKindLabel}
          captureKind={captureKind}
          captureKinds={CAPTURE_KINDS}
          obsRequired={obsPreferred}
          onOpenSetup={() => setCaptureTab("devices")}
          onCaptureKindChange={chooseCaptureKind}
          onStart={() => startFromLaunchpad().catch((error) => {
            toast({
              title: "Live Capture launch paused",
              description: error?.message || "Sarah could not complete the launch sequence.",
              variant: "destructive",
            });
          })}
        />
      )}

      {!focusView && showAdvancedSetupConsole && (
        <CollapsibleControlSection
          icon={Activity}
          title="Blood Pressure"
          helper={bpCapture.lastReading
            ? `Last reading: ${formatBloodPressure(bpCapture.lastReading)} · ${formatBloodPressureTime(bpCapture.lastReading.measured_at, bpCapture.lastReading.timestamp_source || bpCapture.lastReading.raw?.timestamp_source)}`
            : "OMRON and Health Connect controls"}
          status={bpOmronListening ? (bpCapture.cuffConnected ? "Cuff connected" : "Waiting for cuff") : bpCapture.lastReading ? (bpCapture.error ? "Not saved" : "Latest ready") : "Not connected"}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
                <Activity className="h-4 w-4" /> Blood Pressure
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {bpCapture.lastReading
                  ? `Last reading: ${formatBloodPressure(bpCapture.lastReading)} · ${formatBloodPressureTime(bpCapture.lastReading.measured_at, bpCapture.lastReading.timestamp_source || bpCapture.lastReading.raw?.timestamp_source)}`
                  : bpCapture.message || "Waiting for a saved BP reading."}
              </p>
              {bpCapture.lastCapturedAt && (
                <p className="mt-1 text-xs text-primary">
                  Successfully stamped into this session {formatBloodPressureTime(bpCapture.lastCapturedAt)}.
                </p>
              )}
              {bpCapture.error && <p className="mt-1 text-xs text-destructive">{bpCapture.error}</p>}
              {Object.keys(heldBpReadings).length > 0 && (
            <details className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm">
              <summary>{Object.keys(heldBpReadings).length} older cuff reading(s) preserved — date needs recovery</summary>
              <ul className="mt-2 list-disc pl-5">
                {Object.entries(heldBpReadings).map(([key, reading]) => <li key={key}>{formatBloodPressure(reading)}</li>)}
              </ul>
              <p className="mt-2">These remain on this phone. They are not retried or treated as current measurements. New cuff readings can still be captured normally.</p>
            </details>
          )}
          <p className="mt-2 text-[11px] text-muted-foreground">
                Windows EXE and the phone APK can both listen to the OMRON BP7000 directly. Use one collector at a time; every reading is saved to the same local PulsePoint database and stamped into the active session.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full border px-2 py-1 text-[10px] font-semibold uppercase tracking-wider ${
                bpCapture.status === "captured"
                  ? "border-primary/30 bg-primary/10 text-primary"
                  : bpCapture.status === "error"
                    ? "border-destructive/30 bg-destructive/10 text-destructive"
                    : bpCapture.status === "permission_needed"
                      ? "border-amber-400/30 bg-amber-400/10 text-amber-300"
                      : "border-border bg-muted/40 text-muted-foreground"
              }`}>
                {bpCapture.syncing ? "Syncing" : bpCapture.status === "captured" ? "Captured" : bpCapture.status === "permission_needed" ? "Permission needed" : bpCapture.error ? "Not saved" : bpCapture.lastReading ? "Latest ready" : "Watching"}
              </span>
              {bpOmronListening && (
                <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                  OMRON listening
                </span>
              )}
              {bpCapture.status === "permission_needed" && (
                <button
                  type="button"
                  onClick={requestBloodPressureForLiveCapture}
                  disabled={bpCapture.syncing}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Allow BP
                </button>
              )}
              {(bpCapture.status === "permission_needed" || bpCapture.status === "error") && bpCapture.native !== false && (
                <button
                  type="button"
                  onClick={openBloodPressureSettingsForLiveCapture}
                  disabled={bpCapture.syncing}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-muted px-3 py-2 text-xs font-semibold text-foreground hover:bg-muted/80 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Health Connect
                </button>
              )}
              <button
                type="button"
                onClick={toggleOmronBloodPressureListener}
                disabled={bpOmronActionInFlightRef.current}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${
                  bpOmronListening
                    ? "bg-muted text-foreground hover:bg-muted/80"
                    : "bg-primary text-primary-foreground hover:bg-primary/90"
                }`}
              >
                {bpCapture.syncing ? (
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
                ) : (
                  <Radio className="h-3.5 w-3.5" />
                )}
                {bpOmronListening ? "Stop OMRON" : "Listen OMRON"}
              </button>
              <button
                type="button"
                onClick={() => syncBloodPressureForLiveSession({ manual: true })}
                disabled={bpCapture.syncing}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary/10 px-3 py-2 text-xs font-semibold text-primary hover:bg-primary/20 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {bpCapture.syncing ? (
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                Refresh BP
              </button>
            </div>
          </div>
        </CollapsibleControlSection>
      )}



      {!focusView && obsWorkflow && !phoneCaptureBusy && captureTab === "session" && launchState.error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          <p className="font-semibold">Launch stopped at: {launchState.message}</p>
          <p className="mt-1">{launchState.error}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => startFromLaunchpad().catch(() => {})}
              className="rounded-lg bg-destructive px-3 py-2 text-xs font-semibold text-destructive-foreground"
            >
              Retry failed step
            </button>
            <button
              type="button"
              onClick={() => startFromLaunchpad({ allowWithoutVoice: true }).catch(() => {})}
              className="rounded-lg border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground"
            >
              Start without optional voice
            </button>
            <button
              type="button"
              onClick={() => startFromLaunchpad({ allowWithoutRawSensors: true }).catch(() => {})}
              className="rounded-lg border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground"
            >
              Start HR / HRV only
            </button>
            <button
              type="button"
              onClick={() => setAdvancedSetupOpen(true)}
              className="rounded-lg border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground"
            >
              Open advanced setup
            </button>
          </div>
        </div>
      )}



      {!focusView && showAdvancedSetupConsole && (
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">Session Settings</p>
              <p className="mt-1 text-sm text-muted-foreground">Capture type, notices, presets, and optional devices.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <div className="inline-flex rounded-lg border border-border bg-muted/25 p-1">
                {CAPTURE_KINDS.map((kind) => (
                  <button
                    key={kind.value}
                    type="button"
                    disabled={recordingTransportActive}
                    onClick={() => chooseCaptureKind(kind.value)}
                    className={`rounded-md px-2.5 py-1.5 text-sm font-semibold ${captureKind === kind.value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-background"}`}
                  >
                    {kind.label}
                  </button>
                ))}
              </div>
              <label className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm font-semibold text-foreground">
                <input
                  type="checkbox"
                  checked={telemetryNoticesEnabled}
                  onChange={(event) => setTelemetryNoticesEnabled(event.target.checked)}
                  className="h-4 w-4 accent-primary"
                />
                Live notices
              </label>
              <button
                type="button"
                onClick={() => setPresetModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm font-semibold text-foreground hover:bg-muted"
              >
                <SlidersHorizontal className="h-4 w-4 text-primary" />
                {selectedCaptureMode.label}
              </button>
            </div>
          </div>
        </div>
      )}

      {!focusView && captureKindError && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {captureKindError}
        </div>
      )}

      {!focusView && presetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-end bg-black/20 p-4 pt-20 md:p-6 md:pt-24" onMouseDown={() => setPresetModalOpen(false)}>
          <div
            className="w-full max-w-lg rounded-xl border border-border bg-card p-4 shadow-2xl"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-primary">Capture Preset</p>
                <p className="mt-1 text-sm text-muted-foreground">Choose the live capture view without moving the workspace around.</p>
              </div>
              <button
                type="button"
                onClick={() => setPresetModalOpen(false)}
                className="rounded-lg bg-muted p-2 text-muted-foreground hover:text-foreground"
                aria-label="Close preset selector"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {CAPTURE_MODES.map((mode) => (
                <button
                  key={mode.value}
                  type="button"
                  onClick={() => {
                    setCaptureMode(mode.value);
                    setPresetModalOpen(false);
                  }}
                  className={`rounded-lg border px-3 py-3 text-left transition-colors ${
                    captureMode === mode.value
                      ? "border-primary bg-primary/12 text-foreground"
                      : "border-border bg-muted/30 text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                  }`}
                >
                  <span className="block text-sm font-semibold">{mode.label}</span>
                  <span className="mt-1 block text-xs">{mode.helper}</span>
                </button>
              ))}
            </div>
            <div className="mt-5 border-t border-border pt-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-primary">EMG Sensor Configuration</p>
                  <p className="mt-1 text-sm text-muted-foreground">Choose how Live Capture labels and saves EMG placement context.</p>
                </div>
                {activeSessionDoc?.emg_target_area && (
                  <span className="rounded-full border border-primary/25 bg-primary/10 px-2 py-1 text-[10px] font-semibold text-primary">
                    {activeSessionDoc.emg_target_area}
                  </span>
                )}
              </div>
              <div className="mt-3 grid gap-2">
                {EMG_SENSOR_CONFIGS.map((config) => (
                  <button
                    key={config.value}
                    type="button"
                    onClick={() => applyEmgSensorConfig(config)}
                    className={`rounded-lg border px-3 py-3 text-left transition-colors ${
                      emgSensorConfig === config.value
                        ? "border-primary bg-primary/12 text-foreground"
                        : "border-border bg-muted/30 text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                    }`}
                  >
                    <span className="block text-sm font-semibold">{config.label}</span>
                    <span className="mt-1 block text-xs leading-relaxed">{config.helper}</span>
                    {config.value !== "generic" && (
                      <span className="mt-2 block text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                        Saves target area, sensor type, and placement notes to the active session
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {!focusView && showAdvancedSetupConsole && (
        <div className="rounded-xl border border-primary/20 bg-primary/[0.05] p-3">
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: "1. Sources", value: hrConnected ? "HR ready" : "Check HR source", active: hrConnected },
              { label: "2. Session", value: cameraRecording || externalRecorderControls && recordingActive ? "Recording live" : "Ready to start", active: cameraRecording || externalRecorderControls && recordingActive },
              { label: "3. Annotate", value: annotationRecording ? "Recording note" : voiceWakeEnabled ? "Wake listening on" : "Record when needed", active: annotationRecording || voiceWakeEnabled },
              { label: "4. Watch", value: hrTelemetry?.currentHr != null ? `${fmtNumber(hrTelemetry.currentHr, 0)} bpm live` : "Waiting for telemetry", active: hrTelemetry?.currentHr != null },
            ].map((item) => (
              <div key={item.label} className={`rounded-lg border px-3 py-2 ${item.active ? "border-primary/30 bg-primary/10" : "border-border bg-card/70"}`}>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{item.label}</p>
                <p className="mt-1 text-sm font-semibold text-foreground">{item.value}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {!focusView && showAdvancedSetupConsole && externalRecorderControls && (
        <div className="rounded-2xl border border-primary/25 bg-card p-4 shadow-sm">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
                <Radio className="h-4 w-4" />
                Session Start
              </p>
              <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted-foreground">
                Start here: confirm HR acquisition, OBS boundary, EMG target, Howl ingest, and annotation readiness before the recording gets rolling.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setPresetModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-muted px-3 py-2 text-sm font-semibold text-foreground hover:bg-muted/80"
              >
                <SlidersHorizontal className="h-4 w-4" />
                Presets
              </button>
              {!liveSession?.activeSessionId && (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm font-semibold text-muted-foreground">
                  <FileText className="h-4 w-4" /> Start OBS to create the record
                </span>
              )}
              {liveSession?.activeSessionId && (
                <Link
                  to={`/sessions/${liveSession.activeSessionId}`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-muted px-3 py-2 text-sm font-semibold text-foreground hover:bg-muted/80"
                >
                  <ExternalLink className="h-4 w-4" />
                  Open Session
                </Link>
              )}
            </div>
          </div>

          <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            <SetupTile
              icon={<HeartPulse className="h-3.5 w-3.5 text-primary" />}
              label="Heart Rate Acquisition"
              value={hrConnected ? `${fmtNumber(hrTelemetry?.currentHr, 0)} bpm` : selectedHrSource.label}
              helper={hrConnected
                ? `${status?.hr?.sourceStatus?.label || selectedHrSource.label} live${rrCount ? ` · ${rrCount} RR samples` : ""}`
                : status?.hr?.sourceStatus?.message || selectedHrSource.helper}
              active={hrConnected}
              tone={hrConnected ? "default" : "warn"}
            >
              <button
                type="button"
                onClick={() => setPresetModalOpen(true)}
                className="rounded-md border border-border bg-background px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted"
              >
                Provider
              </button>
              <button
                type="button"
                onClick={() => applyHrSourceSettings()}
                disabled={hrSourceSaving}
                className="rounded-md bg-primary/10 px-2.5 py-1.5 text-xs font-semibold text-primary hover:bg-primary/20 disabled:opacity-50"
              >
                {hrSourceSaving ? "Applying..." : "Apply HR"}
              </button>
              {hrSourceSettings.source === "direct_h10" && (
                <button
                  type="button"
                  onClick={() => connectDirectH10()}
                  disabled={directH10Status.connecting}
                  className="rounded-md bg-primary px-2.5 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                >
                  {directH10Status.connecting ? "Connecting..." : "Connect H10"}
                </button>
              )}
            </SetupTile>

            <SetupTile
              icon={<Video className="h-3.5 w-3.5 text-primary" />}
              label="OBS Session Boundary"
              value={recordingPaused ? "Paused" : recordingActive ? "Recording" : obsReady ? "Ready" : "Waiting"}
              helper={recordingPaused
                ? "OBS pause is timestamped; resume continues this session."
                : recordingActive
                ? recording?.filename || "OBS recording is driving the live session."
                : obsReady
                  ? "OBS relay identified. Start recording when ready."
                  : embeddedObsStatus?.error || "OBS relay status will appear here once identified."}
              active={obsReady}
              tone={obsReady ? "default" : "warn"}
            >
              <button
                type="button"
                onClick={refreshFiles}
                className="rounded-md border border-border bg-background px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted"
              >
                Refresh Files
              </button>
            </SetupTile>

            <SetupTile
              icon={<Activity className="h-3.5 w-3.5 text-primary" />}
              label="EMG Target"
              value={usingPerinealEmgConfig ? "Perineum" : selectedEmgConfig.label}
              helper={emgRecent
                ? `${selectedEmgConfig.leftLabel} live at ${fmtNumber(leftEmgLevel)}%`
                : usingPerinealEmgConfig
                  ? "Perineal-body preset saved; start the EMG helper for live signal."
                  : "Choose Perineal Body EMG here when tracking pelvic-floor/perineal activation."}
              active={usingPerinealEmgConfig || emgRecent}
            >
              <button
                type="button"
                onClick={() => applyEmgSensorConfig(EMG_SENSOR_CONFIGS.find((config) => config.value === "perineal_body_small_electrodes"))}
                className="rounded-md bg-primary/10 px-2.5 py-1.5 text-xs font-semibold text-primary hover:bg-primary/20"
              >
                Track Perineum
              </button>
              <button
                type="button"
                onClick={() => setCalibrationOpen(true)}
                className="rounded-md border border-border bg-background px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted"
              >
                Calibrate
              </button>
            </SetupTile>

            <SetupTile
              icon={<Zap className="h-3.5 w-3.5 text-primary" />}
              label="Howl Control"
              value={howlSarahAutoEnabled ? "Sarah armed" : howlManualControlsUnlocked ? "Manual ready" : howlConnectionSucceeded ? "Tested" : howlLive ? "Telemetry live" : "Setup needed"}
              helper={howlLive
                ? `${howlModeSummary || `Last sample ${fmtTime(howlMeasuredAt)}`} · ${howlSarahAutoEnabled ? howlAutoStatus : howlControlModeLabel}`
                : howlError || `Direct HTTP ${howlControlUrlPreview || "http://PHONE_IP:4695"}; telemetry POST ${howlEndpointText}`}
              active={howlLive || howlControlEnabled || howlSarahAutoEnabled || howlConnectionSucceeded}
            >
              <button
                type="button"
                onClick={() => setHowlControlOpen((open) => !open)}
                className="rounded-md bg-primary/10 px-2.5 py-1.5 text-xs font-semibold text-primary hover:bg-primary/20"
              >
                Controls
              </button>
              <button
                type="button"
                onClick={() => refreshHowlTelemetry({ forceSettings: true })}
                disabled={howlRefreshing}
                className="rounded-md border border-border bg-background px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50"
              >
                {howlRefreshing ? "Checking..." : "Refresh"}
              </button>
              <span className="rounded-md bg-muted px-2.5 py-1.5 text-xs font-semibold text-muted-foreground">
                {howlCapabilities?.mode || "manual_control"}
              </span>
            </SetupTile>

            <SetupTile
              icon={voiceWakeEnabled ? <Mic className="h-3.5 w-3.5 text-primary" /> : <MicOff className="h-3.5 w-3.5 text-primary" />}
              label="Voice Notes"
              value={annotationRecording ? "Recording" : voiceWakeEnabled ? "Armed" : "Manual"}
              helper={desktopWakeUnsupported
                ? "Wake phrase is unavailable in the Windows EXE right now. Record Note still timestamps the session."
                : voiceReady
                  ? "Timestamp notes during the session."
                  : "Microphone capture unavailable in this browser context."}
              active={annotationRecording || voiceWakeEnabled}
            >
              <button
                type="button"
                onClick={toggleVoiceWake}
                disabled={!voiceReady || cameraAudioActive}
                className="rounded-md border border-border bg-background px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50"
              >
                {desktopWakeUnsupported ? "Wake Unavailable" : voiceWakeEnabled ? "Wake Off" : "Wake On"}
              </button>
              <button
                type="button"
                onClick={startManualVoiceNote}
                disabled={!voiceRecordingSupported || cameraAudioActive || manualVoiceBusy}
                className="rounded-md bg-primary/10 px-2.5 py-1.5 text-xs font-semibold text-primary hover:bg-primary/20 disabled:opacity-50"
              >
                Record Note
              </button>
            </SetupTile>

            <SetupTile
              icon={<Volume2 className="h-3.5 w-3.5 text-primary" />}
              label={captureIsBodyExploration ? "Relaxation Coaching" : "Sarah Encouragement"}
              value={liveCueSettings.enabled ? "On" : "Off"}
              helper={liveCueSettings.enabled
                ? captureIsBodyExploration
                  ? `Stress-aware relaxation prompts · ${liveCueAudio.ready ? "voice ready" : liveCueAudio.status.message || "prepares at session start"}`
                  : `${LIVE_CUE_PRESETS[liveCueSettings.style]?.label || "Sarah"} · ${liveCueAudio.ready ? "voice ready" : liveCueAudio.status.message || "prepares at session start"}`
                : captureIsBodyExploration
                  ? "Optional, rate-limited breathing and muscle-relaxation prompts when sustained physiological strain is detected."
                  : "Optional encouragement during build, plateau, final approach, and recovery."}
              active={liveCueSettings.enabled}
            >
                <button
                  type="button"
                  onClick={toggleLiveEncouragement}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-semibold ${liveCueSettings.enabled ? "bg-primary text-primary-foreground" : "border border-border bg-background text-foreground hover:bg-muted"}`}
                >
                  {liveCueSettings.enabled ? "Encouragement On" : "Turn On"}
                </button>
                {!captureIsBodyExploration && <select
                  value={liveCueSettings.style}
                  onChange={(event) => setLiveCueSettings((previous) => ({ ...previous, style: event.target.value }))}
                  className="rounded-md border border-border bg-background px-2.5 py-1.5 text-xs font-semibold text-foreground"
                  aria-label="Sarah encouragement style"
                >
                  <option value="clinical_minimal">Clinical minimal</option>
                  <option value="sarah_soft">Warm encouragement</option>
                  <option value="intimate_coaching">Direct encouragement</option>
                  <option value="intimate_lovers_voice">Intimate lover</option>
                  <option value="custom">Custom encouragement</option>
                </select>}
            </SetupTile>

            {!captureIsBodyExploration && (
              <SetupTile
                icon={<Brain className="h-3.5 w-3.5 text-primary" />}
                label="Phase Watch"
                value={`${monitoringPrediction.nearClimax}%`}
                helper={monitoringPrediction.reason || monitoringPrediction.label}
                active={monitoringPrediction.nearClimax >= 35 || monitoringPrediction.recovery >= 35}
              >
                <button
                  type="button"
                  onClick={() => setFocusView(true)}
                  className="rounded-md border border-border bg-background px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted"
                >
                  Display View
                </button>
              </SetupTile>
            )}
          </div>

          {(hrSourceError || directH10Status.error || calibrationError || howlError) && (
            <div className="mt-3 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs leading-relaxed text-destructive">
              {[hrSourceError, directH10Status.error, calibrationError, howlError].filter(Boolean)[0]}
            </div>
          )}
        </div>
      )}

      {(mediaFocusView || captureTab === "camera") && mediaPanel}

      {!focusView && showAdvancedSetupConsole && (
        <CollapsibleControlSection
          icon={HeartPulse}
          title="Heart-Rate Source Settings"
          helper="Switch providers, connect Direct H10, or update Pulsoid settings."
          status={hrConnected ? `${status?.hr?.sourceStatus?.label || "HR"} live` : "Needs attention"}
        >
          <HrSourceSelector
            settings={hrSourceSettings}
            status={status}
            recordingActive={recordingActive}
            saving={hrSourceSaving}
            error={hrSourceError}
            directStatus={directH10Status}
            onChange={updateHrSourceSettings}
            onApply={() => applyHrSourceSettings()}
            onConnectDirectH10={() => connectDirectH10({ forcePicker: true })}
            onDisconnectDirectH10={disconnectDirectH10}
            onForgetDirectH10={forgetDirectH10}
          />
        </CollapsibleControlSection>
      )}

      {!focusView && showAdvancedSetupConsole && externalRecorderControls && <CollapsibleControlSection
        icon={CheckCircle2}
        title="Capture Readiness"
        helper="OBS is the session boundary; HR can run alone and EMG stays optional."
        status={recordingActive ? "Recording live" : hrConnected && obsReady ? "Ready" : "Review setup"}
        defaultOpen={!hrConnected || !obsReady}
      >
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm text-muted-foreground">Quick check before the recording window starts.</p>
          </div>
          <p className="text-xs text-muted-foreground">
            {recordingActive ? "Recording is live" : liveSession?.activeSessionId ? "Session shell ready" : "Waiting for capture start"}
          </p>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <ReadinessItem
            label="HR Source"
            value={hrConnected ? "Ready" : "Waiting"}
            helper={status?.hr?.sourceStatus?.message || (hrConnected ? "Live Capture is connected to the selected HR source." : status?.hr?.error || status?.hr?.url || "Start the Sarah server and HR source.")}
            ready={hrConnected}
          />
          <ReadinessItem
            label="Raw H10 Physiology"
            value={!directH10Source ? "N/A" : h10RawStreamsActive ? "Verified" : h10RawStreamFailure ? "Failed" : "Confirming"}
            helper={!directH10Source
              ? "Select Direct Polar H10 to collect ECG-derived respiration and chest motion."
              : h10RawStreamsActive
                ? `Real ECG and accelerometer packets are landing: ECG ${effectiveH10Multimodal?.streams?.ecg?.sampleCount || 0} · motion ${effectiveH10Multimodal?.streams?.accelerometer?.sampleCount || 0}.`
                : h10RawStreamFailure
                  ? `${directH10Status.pmdMessage}. Reconnect the H10 before recording if motion and respiration are required.`
                  : "Waiting for real ECG and accelerometer packets. Do not treat this as ready until it says Verified."}
            ready={h10RawStreamsActive}
            optional={!directH10Source}
          />
          <ReadinessItem
            label="OBS Sync"
            value={recordingPaused ? "Paused" : recordingActive ? "Recording" : obsReady ? "Ready" : embeddedObsStatus ? "Waiting" : "Relay connected"}
            helper={
              recordingPaused
                ? "Physiology persistence is paused; OBS Resume continues the same timestamped session."
                : recordingActive
                ? recording?.filename || "OBS recording is driving the live session."
                : embeddedObsStatus?.error
                  ? embeddedObsStatus.error
                  : embeddedObsStatus?.identified
                    ? "OBS websocket is ready to start a session."
                    : "OBS readiness appears once the embedded relay identifies."
            }
            ready={obsReady}
          />
          <ReadinessItem
            label="Voice Notes"
            value={voiceReady ? "Available" : "Unavailable"}
            helper={voiceReady
              ? "Wake uses on-device speech while Live Capture is open. Record Now uses your selected transcription provider."
              : voiceRecordingSupported ? "Record Now is available for manual notes." : "Microphone capture is unavailable here."}
            ready={voiceReady}
          />
          <ReadinessItem
            label="EMG Feed"
            value={emgRecent ? "Live" : "Optional"}
            helper={emgRecent ? status?.emg?.textDir || "Recent EMG telemetry is available." : "Start the EMG helper only when this session uses EMG."}
            ready={emgRecent}
            optional
          />
        </div>
      </CollapsibleControlSection>}

      {!focusView && showAdvancedSetupConsole && (
        <div className="rounded-xl border border-border bg-card">
          <button
            type="button"
            onClick={() => setHowlControlOpen((open) => !open)}
            className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 p-4 text-left"
            aria-expanded={howlControlOpen}
          >
            <Zap className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">Howl Connection Setup</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Connect to Howl remote access, test /status, then unlock bounded manual controls.
              </p>
            </div>
            <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${howlControlOpen ? "rotate-180" : ""}`} />
            <span className={`col-start-2 max-w-full justify-self-start truncate rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
              howlControlEnabled ? "border-primary/35 bg-primary/10 text-primary" : "border-border bg-muted/30 text-muted-foreground"
            }`}>
              {howlControlModeLabel}
            </span>
          </button>
          {howlControlOpen && (
            <div className="space-y-4 border-t border-border p-4">
              <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                <div className="rounded-lg border border-primary/20 bg-primary/[0.06] p-3">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <p className="text-sm font-semibold text-foreground">Howl Connection Setup</p>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        Open Howl settings on the phone, enable Allow remote access, then copy the remote access key here.
                      </p>
                    </div>
                    <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider ${
                      howlConnectionSucceeded ? "bg-emerald-500/10 text-emerald-300" : "bg-muted text-muted-foreground"
                    }`}>
                      {howlConnectionSucceeded ? "Connection tested" : "Needs test"}
                    </span>
                  </div>

                  <div className="mt-4 space-y-4">
                    <div className="rounded-lg border border-border bg-background/70 p-3">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Step 1</p>
                      <p className="mt-1 text-sm font-semibold text-foreground">Enable remote access in Howl</p>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        Open Howl settings, turn on Allow remote access, then copy the remote access key.
                      </p>
                    </div>

                    <label className="block space-y-1">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Step 2 · Phone IP or Howl URL</span>
                      <input
                        className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
                        value={howlControlForm.controlUrl}
                        placeholder="192.168.1.42 or http://192.168.1.42:4695"
                        onFocus={() => { howlFocusedFieldRef.current = "controlUrl"; }}
                        onBlur={() => { howlFocusedFieldRef.current = ""; }}
                        onChange={(event) => updateHowlControlForm({ controlUrl: event.target.value })}
                      />
                      <span className="block text-[11px] text-muted-foreground">Bridge target for the phone or helper that exposes Howl control endpoints.</span>
                      <span className="block text-[11px] text-muted-foreground">
                        URL preview: <span className="font-mono text-foreground">{howlControlUrlPreview || "http://PHONE_IP:4695"}</span>
                      </span>
                    </label>

                    <label className="block space-y-1">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Step 3 · Remote access key</span>
                      <input
                        className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
                        type="password"
                        value={howlControlForm.remoteAccessKey || ""}
                        placeholder="Paste Howl remote access key"
                        autoComplete="off"
                        onFocus={() => { howlFocusedFieldRef.current = "remoteAccessKey"; }}
                        onBlur={() => { howlFocusedFieldRef.current = ""; }}
                        onChange={(event) => updateHowlControlForm({ remoteAccessKey: event.target.value })}
                      />
                      <span className="block text-[11px] text-muted-foreground">Shared secret copied from Howl so PulsePoint can authenticate remote-control requests.</span>
                      <span className="block text-[11px] text-muted-foreground">Local setting: {maskHowlKey(howlControlForm.remoteAccessKey)}</span>
                    </label>

                    <div className="grid gap-2 sm:grid-cols-2">
                      <label className="space-y-1">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Intensity ceiling</span>
                        <input
                          className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
                          type="number"
                          min="0"
                          max={HOWL_MAX_INTENSITY}
                          value={howlControlForm.intensityCeiling}
                          onChange={(event) => updateHowlControlForm({ intensityCeiling: event.target.value }, { resetConnection: false })}
                        />
                        <span className="block text-[11px] text-muted-foreground">Upper safety bound applied to manual commands and Sarah auto-control.</span>
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Default dispatch</span>
                        <div className="flex h-10 items-center rounded-lg border border-border bg-background px-3 text-sm font-semibold text-foreground">
                          Direct HTTP
                        </div>
                        <span className="block text-[11px] text-muted-foreground">Primary command path: send requests straight to the configured Howl endpoint.</span>
                      </label>
                    </div>

                    <button
                      type="button"
                      onClick={() => setHowlAdvancedOpen((open) => !open)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
                    >
                      <ChevronDown className={`h-3.5 w-3.5 transition-transform ${howlAdvancedOpen ? "rotate-180" : ""}`} />
                      Advanced dispatch modes
                    </button>
                    {howlAdvancedOpen && (
                      <div className="rounded-lg border border-border bg-background/70 p-3">
                        <label className="space-y-1">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Dispatch mode</span>
                          <select
                            className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
                            value={howlControlForm.dispatchMode}
                            onChange={(event) => updateHowlControlForm({ dispatchMode: event.target.value }, { resetConnection: false })}
                          >
                            <option value="direct_http">Direct HTTP</option>
                            <option value="queue">Helper queue</option>
                            <option value="queue_and_direct">Queue + direct</option>
                          </select>
                          <span className="block text-[11px] text-muted-foreground">Choose whether commands go directly to Howl, through the helper queue, or both for redundancy.</span>
                        </label>
                        <p className="mt-2 text-[11px] text-muted-foreground">
                          Helper queue exposes commands at <span className="font-mono text-foreground">{howlHelperPollPath}</span>. Normal setup should stay on Direct HTTP.
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={testHowlConnection}
                      disabled={howlControlBusy === "test" || !howlControlForm.controlUrl || !howlRemoteKeyReady}
                      className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      {howlControlBusy === "test" ? "Testing..." : "Test Howl Connection"}
                    </button>
                    <button
                      type="button"
                      onClick={() => saveHowlControlSettings()}
                      disabled={howlControlBusy === "settings"}
                      className="rounded-lg border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50"
                    >
                      {howlControlBusy === "settings" ? "Saving..." : "Save bridge settings"}
                    </button>
                    <button
                      type="button"
                      onClick={() => refreshHowlTelemetry({ forceSettings: true })}
                      disabled={howlRefreshing}
                      className="rounded-lg border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50"
                    >
                      {howlRefreshing ? "Checking..." : "Refresh state"}
                    </button>
                  </div>
                  {(howlSettingsDirty || howlConnectionTest.message) && (
                    <div className={`mt-3 rounded-lg border px-3 py-2 text-xs ${
                      howlConnectionTest.status === "ok"
                        ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-300"
                        : howlConnectionTest.status === "error"
                          ? "border-destructive/30 bg-destructive/10 text-destructive"
                          : "border-border bg-background/70 text-muted-foreground"
                    }`}>
                      {howlConnectionTest.message || "Unsaved Howl settings."}
                    </div>
                  )}
                </div>

                <div className="rounded-lg border border-border bg-muted/20 p-3">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <p className="text-sm font-semibold text-foreground">Step 5 · Manual control</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Manual control unlocks after /status succeeds. Commands are capped at {fmtNumber(howlControlCeiling, 0)} server-side and client-side.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => saveHowlControlSettings({ controlEnabled: !howlControlEnabled, sarahAutoEnabled: false })}
                      disabled={howlControlBusy === "settings" || (!howlControlEnabled && !howlConnectionSucceeded)}
                      className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                        howlControlEnabled ? "bg-primary/15 text-primary hover:bg-primary/25" : "bg-primary text-primary-foreground hover:bg-primary/90"
                      }`}
                    >
                      {howlControlBusy === "settings" ? "Saving..." : howlControlEnabled ? "Disable manual control" : "Enable manual control"}
                    </button>
                  </div>

                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    <label className="space-y-1 sm:col-span-2">
                      <span className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        <span>Intensity ceiling</span>
                        <span>{fmtNumber(howlControlCeiling, 0)}</span>
                      </span>
                      <input
                        className="w-full accent-primary"
                        type="range"
                        min="0"
                        max={HOWL_MAX_INTENSITY}
                        step="1"
                        value={Math.max(0, Math.min(HOWL_MAX_INTENSITY, Number(howlControlForm.intensityCeiling) || 0))}
                        onChange={(event) => updateHowlControlForm({ intensityCeiling: Number(event.target.value) }, { resetConnection: false })}
                      />
                      <span className="block text-[11px] text-muted-foreground">Howl range: 0–{HOWL_MAX_INTENSITY}. Manual and Sarah-driven changes also respect each channel's limit in Howl.</span>
                    </label>
                    <label className="space-y-1 sm:col-span-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Howl activity mode</span>
                      <select
                        className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
                        value={selectedHowlActivity?.name || ""}
                        onChange={(event) => setHowlCommandForm((prev) => ({ ...prev, mode: event.target.value }))}
                      >
                        {HOWL_ACTIVITY_MODES.map((mode) => (
                          <option key={mode.name} value={mode.name}>{mode.displayName}</option>
                        ))}
                      </select>
                      {selectedHowlActivity && (
                        <span className="block text-[11px] text-muted-foreground">{selectedHowlActivity.description}</span>
                      )}
                      <span className={`block text-[11px] ${howlActivitySync.status === "verified" ? "text-emerald-600 dark:text-emerald-400" : howlActivitySync.status === "mismatch" ? "text-destructive" : "text-amber-600 dark:text-amber-400"}`}>
                        {howlActivitySync.message}
                      </span>
                    </label>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => sendHowlControlCommand("load_activity", { activityName: selectedHowlActivity?.name, activityDisplayName: selectedHowlActivity?.displayName, play: false })}
                      disabled={!howlManualControlsUnlocked || Boolean(howlControlBusy) || !selectedHowlActivity}
                      className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      Load + verify activity
                    </button>
                    <button
                      type="button"
                      onClick={() => sendHowlControlCommand("increment_power", { channel: "a", step: 1 })}
                      disabled={!howlManualControlsUnlocked || Boolean(howlControlBusy)}
                      className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      Power up A
                    </button>
                    <button
                      type="button"
                      onClick={() => sendHowlControlCommand("decrement_power", { channel: "a", step: 1 })}
                      disabled={!howlManualControlsUnlocked || Boolean(howlControlBusy)}
                      className="rounded-lg bg-primary/10 px-3 py-2 text-xs font-semibold text-primary hover:bg-primary/20 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      Power down A
                    </button>
                    <button
                      type="button"
                      onClick={() => sendHowlControlCommand("increment_power", { channel: "b", step: 1 })}
                      disabled={!howlManualControlsUnlocked || Boolean(howlControlBusy)}
                      className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      Power up B
                    </button>
                    <button
                      type="button"
                      onClick={() => sendHowlControlCommand("decrement_power", { channel: "b", step: 1 })}
                      disabled={!howlManualControlsUnlocked || Boolean(howlControlBusy)}
                      className="rounded-lg bg-primary/10 px-3 py-2 text-xs font-semibold text-primary hover:bg-primary/20 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      Power down B
                    </button>
                  </div>
                  {!howlManualControlsUnlocked && (
                    <p className="mt-3 rounded-lg border border-border bg-background/70 px-3 py-2 text-xs text-muted-foreground">
                      Test the Howl connection, then enable manual control. Closed-loop remains off until you explicitly arm it later.
                    </p>
                  )}
                  <details className="mt-3 rounded-lg border border-border bg-background/70 px-3 py-2 text-xs text-muted-foreground">
                    <summary className="cursor-pointer font-semibold text-foreground">Howl modes Sarah understands</summary>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      {HOWL_ACTIVITY_MODES.map((mode) => (
                        <div key={mode.name} className="rounded-md border border-border/70 bg-muted/20 p-2">
                          <p className="font-semibold text-foreground">{mode.displayName}</p>
                          <p>{mode.description}</p>
                        </div>
                      ))}
                    </div>
                  </details>
                </div>
              </div>

              <div className="rounded-lg border border-primary/20 bg-primary/[0.045] p-3">
                <div className="flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <p className="text-sm font-semibold text-foreground">Automatic control settings</p>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      Test the connection and enable manual control first. Auto is off until you turn it on.
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      Confirmed manual intensity changes set the baseline for that channel. Auto can ramp above it, but recovery will not drop below it. Lowering intensity manually resets that baseline.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => saveHowlControlSettings({ sarahAutoEnabled: !howlSarahAutoEnabled })}
                    disabled={!howlManualControlsUnlocked || howlControlBusy === "settings"}
                    className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                      howlSarahAutoEnabled ? "bg-primary/15 text-primary hover:bg-primary/25" : "bg-primary text-primary-foreground hover:bg-primary/90"
                    }`}
                  >
                    {howlSarahAutoEnabled ? "Turn Auto off" : "Turn Auto on"}
                  </button>
                </div>

                <details className="mt-4 rounded-xl border border-border bg-background/60 p-3">
                  <summary className="cursor-pointer py-2 text-base font-semibold">Advanced settings · thresholds and adjustment rules</summary>
                  <p className="mt-2 text-sm text-muted-foreground">These are the existing settings. Editing a field does not save it until you select Save settings.</p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  <label className="space-y-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Build starts</span>
                    <input
                      className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
                      type="number"
                      min="0"
                      max="100"
                      value={howlControlForm.buildThreshold}
                      onChange={(event) => updateHowlControlForm({ buildThreshold: event.target.value }, { resetConnection: false })}
                    />
                    <span className="block text-[11px] text-muted-foreground">Minimum Sarah approach score before auto-ramp is allowed to start nudging intensity upward.</span>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Final approach</span>
                    <input
                      className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
                      type="number"
                      min="0"
                      max="100"
                      value={howlControlForm.nearClimaxThreshold}
                      onChange={(event) => updateHowlControlForm({ nearClimaxThreshold: event.target.value }, { resetConnection: false })}
                    />
                    <span className="block text-[11px] text-muted-foreground">Approach score where Sarah begins the bounded final-approach push instead of automatically reducing intensity.</span>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Plateau gate</span>
                    <input
                      className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
                      type="number"
                      min="0"
                      max="100"
                      value={howlControlForm.plateauThreshold}
                      onChange={(event) => updateHowlControlForm({ plateauThreshold: event.target.value }, { resetConnection: false })}
                    />
                    <span className="block text-[11px] text-muted-foreground">Minimum sustained-load score before plateau is treated as a stable launch point.</span>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Recovery</span>
                    <input
                      className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
                      type="number"
                      min="0"
                      max="100"
                      value={howlControlForm.recoveryThreshold}
                      onChange={(event) => updateHowlControlForm({ recoveryThreshold: event.target.value }, { resetConnection: false })}
                    />
                    <span className="block text-[11px] text-muted-foreground">Requires a corroborated HR drop, HRV opening, H10 recovery slope, or extended possible breath hold before retreat.</span>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Final step</span>
                    <input
                      className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
                      type="number"
                      min="0"
                      max="10"
                      value={howlControlForm.finalApproachStep}
                      onChange={(event) => updateHowlControlForm({ finalApproachStep: event.target.value }, { resetConnection: false })}
                    />
                    <span className="block text-[11px] text-muted-foreground">Bounded step used during plateau, final approach, and recovery re-approach.</span>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Step up</span>
                    <input
                      className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
                      type="number"
                      min="0"
                      max="10"
                      value={howlControlForm.buildStep}
                      onChange={(event) => updateHowlControlForm({ buildStep: event.target.value }, { resetConnection: false })}
                    />
                    <span className="block text-[11px] text-muted-foreground">How many intensity points Sarah adds per auto-ramp action while the build window is active.</span>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Step down</span>
                    <input
                      className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
                      type="number"
                      min="0"
                      max="25"
                      value={howlControlForm.reduceStep}
                      onChange={(event) => updateHowlControlForm({ reduceStep: event.target.value }, { resetConnection: false })}
                    />
                    <span className="block text-[11px] text-muted-foreground">Size of each temporary retreat when recovery is physiologically corroborated.</span>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Max retreat</span>
                    <input
                      className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
                      type="number"
                      min="0"
                      max="25"
                      value={howlControlForm.maxRecoveryRetreat}
                      onChange={(event) => updateHowlControlForm({ maxRecoveryRetreat: event.target.value }, { resetConnection: false })}
                    />
                    <span className="block text-[11px] text-muted-foreground">Hard limit below the highest intensity reached in the current build cycle.</span>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Cooldown sec</span>
                    <input
                      className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
                      type="number"
                      min="2"
                      max="120"
                      value={howlControlForm.autoCooldownSeconds}
                      onChange={(event) => updateHowlControlForm({ autoCooldownSeconds: event.target.value }, { resetConnection: false })}
                    />
                    <span className="block text-[11px] text-muted-foreground">Minimum wait between Sarah auto-actions so intensity does not thrash up and down every telemetry refresh.</span>
                  </label>
                  <label className="flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-xs font-semibold text-muted-foreground md:col-span-2">
                    <input
                      type="checkbox"
                      checked={howlControlForm.finalApproachEnabled !== false}
                      onChange={(event) => updateHowlControlForm({ finalApproachEnabled: event.target.checked }, { resetConnection: false })}
                    />
                    <span>
                      Push through sustained plateau
                      <span className="block text-[11px] font-normal text-muted-foreground">Uses trusted multimodal plateau/threshold evidence to continue bounded increases toward the configured ceiling.</span>
                    </span>
                  </label>
                  <label className="flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-xs font-semibold text-muted-foreground md:col-span-2">
                    <input
                      type="checkbox"
                      checked={howlControlForm.buildRampEnabled !== false}
                      onChange={(event) => updateHowlControlForm({ buildRampEnabled: event.target.checked }, { resetConnection: false })}
                    />
                    <span>
                      Gradually increase during build
                      <span className="block text-[11px] font-normal text-muted-foreground">Lets Sarah use the build threshold plus Step up to gently ramp intensity during sustained loading.</span>
                    </span>
                  </label>
                  <label className="flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-xs font-semibold text-muted-foreground md:col-span-2">
                    <input
                      type="checkbox"
                      checked={howlControlForm.nearClimaxReductionEnabled !== false}
                      onChange={(event) => updateHowlControlForm({ nearClimaxReductionEnabled: event.target.checked }, { resetConnection: false })}
                    />
                    <span>
                      Protect retained cycle intensity
                      <span className="block text-[11px] font-normal text-muted-foreground">Prevents repeated recovery actions from walking intensity below the configured Max retreat from the cycle peak.</span>
                    </span>
                  </label>
                  <label className="flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-xs font-semibold text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={howlControlForm.recoveryReductionEnabled !== false}
                      onChange={(event) => updateHowlControlForm({ recoveryReductionEnabled: event.target.checked }, { resetConnection: false })}
                    />
                    <span>
                      Allow verified recovery retreat
                      <span className="block text-[11px] font-normal text-muted-foreground">Allows a shallow temporary reduction only when multiple physiological signals support recovery.</span>
                    </span>
                  </label>
                </div>

                </details>

                <div className="mt-3 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                  <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs text-muted-foreground">
                    <span className="font-semibold text-foreground">Sarah status:</span> {howlAutoStatus}
                  </div>
                  <button
                    type="button"
                    onClick={() => saveHowlControlSettings()}
                    disabled={howlControlBusy === "settings"}
                    className="rounded-lg border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50"
                  >
                    Save settings
                  </button>
                </div>
              </div>

              <div className="grid gap-3 lg:grid-cols-2">
                <div className="rounded-lg border border-border bg-muted/20 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Latest Howl telemetry</p>
                  <p className="mt-1 text-sm font-semibold text-foreground">{howlLive ? howlModeSummary || "Howl sample received" : "No recent Howl sample"}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Telemetry ingest: <span className="font-mono text-foreground">{howlEndpointText}</span>
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-muted/20 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Recent commands</p>
                  <div className="mt-2 space-y-1">
                    {howlCommandHistory.length ? howlCommandHistory.slice(0, 4).map((command) => (
                      <div key={command.id} className="flex items-center justify-between gap-2 rounded-md bg-card px-2 py-1.5 text-xs">
                        <span className="truncate text-foreground">{command.action} · {command.channel}{command.intensity != null ? ` · ${command.intensity}` : ""}</span>
                        <span className="shrink-0 text-muted-foreground">{command.status}</span>
                      </div>
                    )) : (
                      <p className="text-xs text-muted-foreground">No commands sent yet.</p>
                    )}
                  </div>
                </div>
              </div>

              {howlControlStatus && (
                <div className="rounded-lg border border-primary/25 bg-primary/10 px-3 py-2 text-xs text-primary">{howlControlStatus}</div>
              )}
              {howlError && (
                <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">{howlError}</div>
              )}
            </div>
          )}
        </div>
      )}


      {!focusView && showAdvancedSetupConsole && captureMode !== "media" && (
        <div className="rounded-xl border border-border bg-card">
          <button
            type="button"
            onClick={() => setCalibrationOpen((open) => !open)}
            className="flex w-full items-start gap-3 p-4 text-left"
            aria-expanded={calibrationOpen}
          >
            <Activity className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                {usingPerinealEmgConfig ? "Perineal Body EMG Reference Capture" : "EMG Calibration Reference Capture"}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {usingPerinealEmgConfig
                  ? "Track best-effort perineal-body contraction changes from small electrodes with explicit calibration context."
                  : "Record neutral and intentional contraction references so later AI interpretation can recognize calibration maneuvers."}
              </p>
            </div>
            <ChevronDown className={`ml-auto h-4 w-4 shrink-0 text-muted-foreground transition-transform ${calibrationOpen ? "rotate-180" : ""}`} />
          </button>
          {calibrationOpen && (
            <div className="space-y-4 border-t border-border p-4">
              <button type="button" className="min-h-11 rounded-lg border border-primary px-4 py-2" onClick={() => setEmgSetupOpen(true)}>Open guided EMG setup · names, status & calibration</button>
              <div className="rounded-lg border border-primary/20 bg-primary/[0.06] p-3 text-xs text-muted-foreground">
                {selectedEmgConfig.calibrationIntro}
              </div>

              {usingPerinealEmgConfig && (
                <div className="rounded-lg border border-primary/25 bg-primary/[0.05] p-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-primary">Perineal contraction detector</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Automatic Kegel markers are saved only while recording is active and this preset is selected.
                      </p>
                    </div>
                    <span className={`rounded-full border px-2 py-1 text-[10px] font-semibold uppercase tracking-wider ${
                      perinealSignalQuality.tone === "good"
                        ? "border-primary/30 bg-primary/10 text-primary"
                        : perinealSignalQuality.tone === "warn"
                          ? "border-amber-400/30 bg-amber-400/10 text-amber-300"
                          : "border-border bg-muted/30 text-muted-foreground"
                    }`}>
                      {perinealSignalQuality.label}
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div className="rounded-md bg-card px-3 py-2">
                      <p className="text-[10px] text-muted-foreground">Current</p>
                      <p className="mt-1 font-mono text-lg font-semibold text-foreground">{leftEmgLevel != null ? `${fmtNumber(leftEmgLevel)}%` : "--"}</p>
                    </div>
                    <div className="rounded-md bg-card px-3 py-2">
                      <p className="text-[10px] text-muted-foreground">Baseline</p>
                      <p className="mt-1 font-mono text-lg font-semibold text-foreground">{fmtNumber(perinealCalibration.baseline_mean_pct)}%</p>
                    </div>
                    <div className="rounded-md bg-card px-3 py-2">
                      <p className="text-[10px] text-muted-foreground">Detect</p>
                      <p className="mt-1 font-mono text-lg font-semibold text-foreground">{fmtNumber(perinealCalibration.suggested_detection_threshold_pct)}%</p>
                    </div>
                    <div className="rounded-md bg-card px-3 py-2">
                      <p className="text-[10px] text-muted-foreground">State</p>
                      <p className="mt-1 text-sm font-semibold capitalize text-foreground">{perinealDetectorSnapshot.phase || "relaxed"}</p>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
                    {[
                      ["Total", perinealDetectorSnapshot.counts?.total || 0],
                      ["Light", perinealDetectorSnapshot.counts?.light || 0],
                      ["Moderate", perinealDetectorSnapshot.counts?.moderate || 0],
                      ["Strong", perinealDetectorSnapshot.counts?.strong || 0],
                      ["Hold", perinealDetectorSnapshot.counts?.sustained || 0],
                    ].map(([label, value]) => (
                      <div key={label} className="rounded-md border border-border bg-muted/20 px-3 py-2">
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</p>
                        <p className="mt-1 font-mono text-base font-semibold text-foreground">{value}</p>
                      </div>
                    ))}
                  </div>
                  {perinealDetectorSnapshot.lastEvent && (
                    <p className="mt-3 rounded-md border border-border bg-card px-3 py-2 text-xs text-muted-foreground">
                      Last: <span className="font-semibold text-foreground">{perinealEventNote(perinealDetectorSnapshot.lastEvent)}</span>{" "}
                      at {fmtMmSs(perinealDetectorSnapshot.lastEvent.peak_time_s)} · peak {fmtNumber(perinealDetectorSnapshot.lastEvent.peak_pct)}% · {perinealDetectorSnapshot.lastEvent.confidence} confidence
                    </p>
                  )}
                  <div className="mt-3 rounded-md border border-border bg-card px-3 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-foreground">
                          {perinealProtocol.running
                            ? PERINEAL_EMG_PROTOCOL_PHASES[perinealProtocol.phaseIndex]?.label || "Protocol running"
                            : "Guided calibration/test protocol"}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {perinealProtocol.running
                            ? perinealProtocol.message
                            : "Runs baseline, light Kegels, strong Kegels, long hold, artifact checks, and final baseline."}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        {perinealProtocol.running ? (
                          <button
                            type="button"
                            onClick={stopPerinealProtocol}
                            className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive"
                          >
                            Stop protocol
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={startPerinealProtocol}
                            disabled={!emgRecent}
                            className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Start Perineal EMG Test Protocol
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="mt-3 grid gap-1.5">
                      {PERINEAL_EMG_PROTOCOL_PHASES.map((phase, index) => (
                        <div
                          key={phase.key}
                          className={`rounded border px-2 py-1.5 text-[10px] ${
                            perinealProtocol.running && index === perinealProtocol.phaseIndex
                              ? "border-primary/40 bg-primary/10 text-primary"
                              : "border-border bg-muted/20 text-muted-foreground"
                          }`}
                        >
                          <span className="font-semibold">{phase.label}</span>
                          <span className="ml-2">{phase.durationS}s</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-border bg-muted/20 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{selectedEmgConfig.leftLabel}</p>
                  <p className="mt-1 text-2xl font-bold text-primary">{calibrationReading.left ? `${fmtNumber(calibrationReading.left.value)}%` : "—"}</p>
                  <p className="mt-1 text-[10px] text-muted-foreground">
                    {calibrationReading.left ? `Recent spread ${fmtNumber(calibrationReading.left.spread)}%` : "No live sample"}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-muted/20 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{selectedEmgConfig.rightLabel}</p>
                  <p className="mt-1 text-2xl font-bold text-chart-2">{calibrationReading.right ? `${fmtNumber(calibrationReading.right.value)}%` : "—"}</p>
                  <p className="mt-1 text-[10px] text-muted-foreground">
                    {calibrationReading.right ? `Recent spread ${fmtNumber(calibrationReading.right.spread)}%` : "Single channel or no sample"}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-muted/20 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Verification</p>
                  <p className="mt-1 text-sm font-semibold text-foreground">
                    {!calibrationReading.left && !calibrationReading.right
                      ? "Waiting for EMG"
                      : Math.max(calibrationReading.left?.spread || 0, calibrationReading.right?.spread || 0) <= 8
                        ? "Stable capture window"
                        : "Signal moving"}
                  </p>
                  <p className="mt-1 text-[10px] text-muted-foreground">
                    {calibrationReading.sampleCount
                      ? `${calibrationReading.sampleCount} recent sample${calibrationReading.sampleCount === 1 ? "" : "s"} averaged`
                      : "Hold the intended state briefly before saving."}
                  </p>
                </div>
              </div>

              <div className="grid gap-2 lg:grid-cols-2">
                {emgCalibrationSteps.map((step) => {
                  const requiresDualChannel = step.key === "left_max" || step.key === "right_max";
                  const hasReference = step.key === "neutral"
                    ? activeSessionDoc?.emg_rest_left != null || activeSessionDoc?.emg_rest_right != null
                    : step.key === "left_max"
                      ? activeSessionDoc?.emg_max_left != null
                      : step.key === "right_max"
                        ? activeSessionDoc?.emg_max_right != null
                        : activeSessionDoc?.emg_max_left != null && activeSessionDoc?.emg_max_right != null;
                  return (
                    <div key={step.key} className="rounded-lg border border-border bg-muted/20 p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-foreground">{step.label}</p>
                          <p className="mt-1 text-xs text-muted-foreground">{step.instruction}</p>
                        </div>
                        {hasReference && (
                          <span className="rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                            Saved
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={Boolean(calibrationSaving) || (!calibrationReading.left && !calibrationReading.right) || (requiresDualChannel && !calibrationReading.right)}
                        onClick={() => emgSetupStatus?.installed ? setEmgSetupOpen(true) : captureEmgCalibrationReference(step)}
                        className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-primary/10 px-3 py-2 text-xs font-semibold text-primary transition-colors hover:bg-primary/20 disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        {calibrationSaving === step.key ? (
                          <span className="h-3 w-3 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                        ) : (
                          <CircleDot className="h-3.5 w-3.5" />
                        )}
                        {calibrationSaving === step.key ? "Sending command..." : "Apply calibration now"}
                      </button>
                      {requiresDualChannel && !calibrationReading.right && (
                        <p className="mt-2 text-[10px] text-muted-foreground">Requires the dual-channel EMG feed.</p>
                      )}
                    </div>
                  );
                })}
              </div>

              {(activeSessionDoc?.emg_rest_left != null || activeSessionDoc?.emg_max_left != null || activeSessionDoc?.emg_rest_right != null || activeSessionDoc?.emg_max_right != null) && (
                <div className="rounded-lg border border-border bg-muted/20 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Stored Raw Calibration Values</p>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {[
                      [usingPerinealEmgConfig ? "Perineal baseline" : "Left neutral", activeSessionDoc?.emg_rest_left],
                      [usingPerinealEmgConfig ? "Aux baseline" : "Right neutral", activeSessionDoc?.emg_rest_right],
                      [usingPerinealEmgConfig ? "Perineal max" : "Left max", activeSessionDoc?.emg_max_left],
                      [usingPerinealEmgConfig ? "Aux max" : "Right max", activeSessionDoc?.emg_max_right],
                    ].map(([label, value]) => (
                      <div key={label} className="rounded-md bg-card px-3 py-2">
                        <p className="text-[10px] text-muted-foreground">{label}</p>
                        <p className="mt-1 font-mono text-sm font-semibold text-foreground">{value != null ? fmtNumber(value) : "—"}</p>
                      </div>
                    ))}
                  </div>
                  {activeSessionDoc?.emg_left_right_flipped && (
                    <p className="mt-2 text-xs text-amber-300">Left/right channel flip is enabled for this session; interpret displayed sides using that saved orientation.</p>
                  )}
                </div>
              )}

              {calibrationCommandStatus && (
                <div className={`rounded-lg border px-3 py-3 text-xs ${
                  calibrationCommandStatus.status === "applied"
                    ? "border-primary/25 bg-primary/10"
                    : calibrationCommandStatus.status === "rejected"
                      ? "border-destructive/30 bg-destructive/10"
                      : "border-border bg-muted/20"
                }`}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold uppercase tracking-wider text-foreground">EMG Helper Status</p>
                    <span className="rounded-full border border-current/20 px-2 py-0.5 font-semibold uppercase tracking-wider">
                      {calibrationCommandStatus.status}
                    </span>
                  </div>
                  <p className="mt-2 text-muted-foreground">{calibrationCommandStatus.message}</p>
                  {calibrationCommandStatus.status === "applied" && calibrationCommandStatus.calibration && (
                    <p className="mt-2 text-muted-foreground">
                      Raw calibration:{" "}
                      {calibrationCommandStatus.calibration.rest_l != null
                        ? `left ${fmtNumber(calibrationCommandStatus.calibration.rest_l)} / ${fmtNumber(calibrationCommandStatus.calibration.max_l)}, right ${fmtNumber(calibrationCommandStatus.calibration.rest_r)} / ${fmtNumber(calibrationCommandStatus.calibration.max_r)}`
                        : `rest ${fmtNumber(calibrationCommandStatus.calibration.rest)} / max ${fmtNumber(calibrationCommandStatus.calibration.max_contract)}`}
                    </p>
                  )}
                </div>
              )}

              {calibrationStatus && (
                <div className="rounded-lg border border-primary/25 bg-primary/10 px-3 py-2 text-xs text-primary">{calibrationStatus}</div>
              )}
              {calibrationError && (
                <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">{calibrationError}</div>
              )}
            </div>
          )}
        </div>
      )}

      {(captureMode !== "media" || telemetryFocusView) && (
        <>
      {!focusView && showAdvancedSetupConsole && <CollapsibleControlSection
        icon={Radio}
        title="Connection Details"
        helper="Relay, provider, and sensor status for troubleshooting."
        status={connected && hrConnected ? "Core feeds connected" : "Review connections"}
      >
        <div className={`grid gap-3 ${emgLive ? "md:grid-cols-4" : "md:grid-cols-3"}`}>
          <MetricCard icon={<Radio className="w-4 h-4" />} label="Sarah Stream" value={connected ? "Live" : "Offline"} helper="App telemetry bridge" active={connected} />
          <MetricCard icon={<HeartPulse className="w-4 h-4" />} label="HR Source" value={hrConnected ? "Connected" : "Waiting"} helper={status?.hr?.sourceStatus?.label || status?.hr?.url || "ws://127.0.0.1:8765"} active={hrConnected} />
          {emgLive && <MetricCard icon={<Activity className="w-4 h-4" />} label="EMG Feed" value="Live" helper={status?.emg?.textDir || "EMG text files"} active />}
          {externalRecorderControls && <MetricCard
            icon={<Video className="w-4 h-4" />}
            label="OBS Recording"
            value={recordingPaused ? "Paused" : recordingActive ? "Recording" : "Stopped"}
            helper={recordingPaused ? "Same session remains open; resume in OBS when ready." : recording?.filename || "No active capture"}
            active={recordingActive}
          />}
        </div>
      </CollapsibleControlSection>}

      {!focusView && showAdvancedSetupConsole && externalRecorderControls && <div className="rounded-xl border border-border bg-card p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-primary flex items-center gap-1.5">
              <FileText className="w-4 h-4" /> Live Session
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {liveSession?.activeSessionId
                ? liveSession.importing
                  ? "Finalizing telemetry and attaching capture files…"
                  : liveSession.active
                    ? recordingPaused
                      ? "OBS is paused. Sarah is preserving this break and will resume the same session."
                      : "Recording into a new Sarah session shell."
                    : "Capture session ready for review and detail entry."
                : "A new session will be created automatically when OBS recording starts."}
            </p>
            {liveSession?.lastImportError && (
              <p className="mt-1 text-xs text-destructive">{liveSession.lastImportError}</p>
            )}
            {liveSession?.lastImportResult && (
              <p className="mt-1 text-xs text-muted-foreground">
                HR rows {liveSession.lastImportResult.hr_rows || 0}
                {liveSession.lastImportResult.emg_attached ? " · EMG attached" : " · EMG pending"}
              </p>
            )}
            {liveSessionPaused && (
              <p className="mt-2 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
                {recordingPaused
                  ? `OBS paused at ${new Date(liveSession?.pausedAt || Date.now()).toLocaleTimeString()}. Sarah is not saving physiology during the break; Resume Recording in OBS continues this same session with a timestamped boundary.`
                    : "OBS is not actively recording, but finalization is still completing. Do not start another recording until this record is ready for review."}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!liveSession?.activeSessionId && (
              <span className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm font-semibold text-muted-foreground">
                Start OBS to create the record
              </span>
            )}
            {liveSession?.activeSessionId && (
              <Link
                to={`/sessions/${liveSession.activeSessionId}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-muted px-3 py-2 text-sm font-semibold text-foreground hover:bg-muted/80"
              >
                <ExternalLink className="h-4 w-4" /> Open Session
              </Link>
            )}
          </div>
        </div>
        {captureDigest && (
          <div className="mt-4 grid gap-3 border-t border-border pt-4 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="rounded-lg border border-border bg-muted/25 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-primary">Post-Capture Review</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-4">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Duration</p>
                  <p className="text-lg font-bold text-foreground">{captureDigest.duration_text || "—"}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Avg HR</p>
                  <p className="text-lg font-bold text-foreground">{captureDigest.avg_hr || "—"}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Peak HR</p>
                  <p className="text-lg font-bold text-foreground">{captureDigest.peak_hr || "—"}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Rows</p>
                  <p className="text-lg font-bold text-foreground">{captureDigest.hr_rows || 0}</p>
                </div>
              </div>
              {postCaptureWrap && (
                <div className="mt-3 grid gap-2 sm:grid-cols-4">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Events</p>
                    <p className="text-lg font-bold text-foreground">{postCaptureWrap.totalEvents}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Quick Pads</p>
                    <p className="text-lg font-bold text-foreground">{postCaptureWrap.quickPadEvents}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground">BP Stamps</p>
                    <p className="text-lg font-bold text-foreground">{postCaptureWrap.bpCount}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Artifacts</p>
                    <p className="text-lg font-bold text-foreground">{postCaptureWrap.artifactCount}</p>
                  </div>
                </div>
              )}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {(captureDigest.findings || []).slice(0, 8).map((finding) => (
                  <span key={finding} className="rounded-full bg-primary/10 px-2 py-1 text-[10px] font-medium text-primary">
                    {finding}
                  </span>
                ))}
              </div>
              {postCaptureWrap?.phaseMoments?.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {postCaptureWrap.phaseMoments.map((moment) => (
                    <span key={moment.label} className="rounded-full border border-primary/20 bg-background/70 px-2 py-1 text-[10px] font-semibold text-foreground">
                      {moment.label} {fmtMmSs(moment.timeS)}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="space-y-3">
              <div className="rounded-lg border border-border bg-muted/25 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Review Queue</p>
                <div className="mt-2 space-y-1.5">
                  {(captureDigest.review_items || []).map((item) => (
                    <div key={item} className="flex gap-2 text-xs text-muted-foreground">
                      <Flag className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>
              {postCaptureWrap?.notableEvents?.length > 0 && (
                <div className="rounded-lg border border-border bg-muted/25 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Recent Markers</p>
                  <div className="mt-2 space-y-2">
                    {postCaptureWrap.notableEvents.map((event, index) => (
                      <div key={`${event.time_s}-${index}`} className="rounded-lg bg-card/70 px-3 py-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] font-semibold text-primary">{fmtMmSs(event.time_s)}</span>
                          <span className="text-[10px] text-muted-foreground">{asArray(event.category).slice(0, 2).join(" · ") || "event"}</span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs text-foreground">{event.note || event.label || "Event note"}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>}

      {!focusView && showAdvancedSetupConsole && (
        <CollapsibleControlSection
          icon={Footprints}
          title="Lower-Body Tracking"
          helper="Optional foot and leg landmark capture"
          status={recordingActive ? "Session active" : "Optional"}
        >
          <LiveFootLandmarkTracker
            sessionId={liveSession?.activeSessionId}
            recordingActive={recordingActive}
            getSessionTimeS={getCurrentSessionTime}
            onTrackingSnapshot={handleFootTrackingSnapshot}
            compact
          />
        </CollapsibleControlSection>
      )}

      {(telemetryFocusView || (!focusView && captureTab === "telemetry") || (!focusView && captureTab === "session" && launchActive && detailedTelemetryOpen)) && <div ref={telemetryDisplayRef} data-telemetry-fullscreen={telemetryFullscreen}
        onPointerDown={(event) => { if (!event.target.closest("[data-telemetry-header]")) setTelemetryControlsOpen(false); }}
        className={telemetryFocusView
          ? `telemetry-dashboard-surface ${telemetryCleanFullscreen?"telemetry-fullscreen-clean":""} fixed inset-0 z-[60] !m-0 flex h-[100dvh] flex-col overflow-hidden bg-card p-1`
          : `rounded-xl border border-border bg-card ${distanceTelemetryView ? "space-y-6 p-5 md:p-6" : "space-y-4 p-4"}`}
        style={telemetryFocusView ? {
          "--background": "204 46% 7%",
          "--card": "204 38% 11%",
          "--popover": "204 38% 11%",
          "--foreground": "198 33% 96%",
          "--muted": "204 26% 18%",
          "--muted-foreground": "199 18% 70%",
          "--border": "199 28% 25%",
        } : undefined}
      >
        {telemetryCleanFullscreen&&<div className="telemetry-minimal-clock"><button aria-label="Show full-screen controls" title="Tap time to edit or exit full screen" onClick={()=>setTelemetryChromeVisible(true)}><time>{new Date(liveHealthNowMs).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'})}</time><span aria-label="Session elapsed">{cameraRecording?fmtMmSs(getCurrentSessionTime()):launchActive&&resolveLiveSessionStartMs()?fmtMmSs(Math.max(0,(liveHealthNowMs-resolveLiveSessionStartMs())/1000)):'00:00'}</span></button></div>}
        <div hidden={telemetryCleanFullscreen} className="flex shrink-0 items-center gap-2 px-1 text-sm" aria-label="Telemetry presets"><label>View <select aria-label="Telemetry view preset" className="rounded border border-border bg-card px-2 py-1" value={telemetryPreset} onChange={e=>applyTelemetryPreset(e.target.value)}><option value="custom" disabled>Choose preset</option><option value="balanced">Balanced</option><option value="cardiac">Cardiac focus</option><option value="response">Physiological response</option><option value="bedside">Large bedside numbers</option><option value="device">Pelvic pressure focus</option></select></label></div>
        <div data-telemetry-header hidden={telemetryCleanFullscreen} className={`relative flex min-w-0 flex-wrap items-center justify-between gap-3 ${telemetryFocusView ? "shrink-0 pb-2 z-30" : ""}`}>
          <h3 className={`${telemetryFocusView ? "text-base md:text-xl" : distanceTelemetryView ? "text-lg" : "text-xs"} font-semibold uppercase tracking-wider text-primary flex min-w-0 flex-wrap items-center gap-2`}>
            <CircleDot className={distanceTelemetryView ? "w-6 h-6" : "w-4 h-4"} /> Live Telemetry

            {telemetryFocusView && <span className="ml-2 whitespace-nowrap font-mono text-sm font-medium tracking-normal text-muted-foreground md:text-xl">{new Date(liveHealthNowMs).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>}
          </h3>
          {telemetryFocusView && cameraRecording && <Button type="button" variant="destructive" size="sm" onClick={() => stopCameraCaptureRef.current?.()}>Recording locally · Stop &amp; Save</Button>}
          {telemetryFocusView && !cameraRecording && sharedCameraCapture?.phase === "recording" && (
            <span className="rounded-lg border border-red-500/50 px-2 py-1 text-sm font-semibold text-red-500">Recording in the main window</span>
          )}
          {telemetryFocusView && <div className="flex flex-wrap items-center gap-3"><span aria-label="Session timer" className="whitespace-nowrap font-mono text-sm font-medium tracking-normal text-muted-foreground md:text-xl">{cameraRecording ? fmtMmSs(getCurrentSessionTime())
            : sharedCameraCapture?.phase === "recording" ? fmtMmSs(Math.max(0, (liveHealthNowMs - Date.parse(sharedCameraCapture.startedAt)) / 1000))
            : launchActive && resolveLiveSessionStartMs() ? fmtMmSs(Math.max(0, (liveHealthNowMs - resolveLiveSessionStartMs()) / 1000)) : "00:00"}</span><button type="button" onClick={toggleTelemetryFullscreen} className="rounded-lg border border-border px-3 py-2 text-sm">{telemetryFullscreen?'Exit full screen':'Full screen (F)'}</button>{telemetryFullscreen&&<button type="button" onClick={()=>setTelemetryChromeVisible(false)} className="rounded-lg border border-border px-3 py-2 text-sm">Hide controls</button>}<button type="button" onClick={openTelemetryScreen} className="rounded-lg border border-border px-3 py-2 text-sm">Second screen</button><button type="button" aria-label="Telemetry controls" aria-expanded={telemetryControlsOpen} onClick={() => setTelemetryControlsOpen(true)} className="rounded-lg border border-border px-2 py-1 text-sm">Controls</button></div>}
          <div hidden={telemetryFocusView && !telemetryControlsOpen} className={telemetryFocusView ? "telemetry-top-controls" : ""}>
            <BloodPressureCuffControls label="Telemetry cuff controls" listening={bpOmronListening} busy={bpOmronActionInFlightRef.current}
        message={bpCapture.error || bpCapture.cuffConnectionMessage || (bpOmronListening ? "Waiting for cuff." : "Cuff disconnected.")}
        error={Boolean(bpCapture.error || bpCapture.cuffDeliveryPending)} receipt={bpCapture.lastCuffReceipt} sessionReading={latestBpReading} deliveryPending={bpCapture.cuffDeliveryPending}
        onToggle={toggleOmronBloodPressureListener} onChoose={() => startOmronBloodPressureListenerForLiveSession({forceDevicePicker:true})} onDiagnostics={copyCuffDiagnostics} />
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button type="button" onClick={() => {setCivetEnabled(true);setCivetSetupOpen(true);}} className="min-h-11 rounded-lg border border-primary/40 px-3 text-sm font-semibold">Connect CIVET</button>
            <button type="button" onClick={() => setEmgSetupOpen(true)} className="min-h-11 rounded-lg border border-primary/40 px-3 text-sm font-semibold">Connect EMG</button>
            <span className={`${distanceTelemetryView ? "text-sm" : "text-[10px]"} text-muted-foreground`}>
              HR {fmtTime(status?.hr?.lastMessageAt)}{telemetryEmgLive ? ` · EMG ${fmtTime(status?.emg?.lastMessageAt || status?.emg?.lastPollAt)}` : ""}
            </span>
            <label className="inline-flex items-center gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm font-semibold text-foreground">
              <input
                type="checkbox"
                checked={heartbeatAudioEnabled}
                onChange={async (event) => {
                  const enabled = event.target.checked;
                  setHeartbeatAudioEnabled(enabled);
                  if (enabled) {
                    await getHeartbeatAudioContext();
                    triggerHeartbeatPulse(latestHrRef.current);
                  }
                }}
                className="h-4 w-4 accent-rose-400"
              />
              Beat beep
            </label>
            {telemetryFocusView && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTelemetryPanel("");
                    setFocusView(true, "media");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-primary/35 bg-primary/10 px-3 py-2 text-sm font-semibold text-foreground hover:bg-primary/15"
                >
                  <Video className="h-4 w-4 text-primary" /> Media + Telemetry
                </button>
                {howlSafetyActive && (
                  <button
                    type="button"
                    onClick={sendHowlEmergencyStop}
                    disabled={howlControlBusy === "emergency_stop"}
                    className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-red-600 px-3 py-2 text-sm font-black text-white shadow-lg hover:bg-red-700 disabled:opacity-55"
                    title="Immediately stop active Howl output"
                  >
                    <AlertTriangle className="h-4 w-4" /> Stop Howl
                  </button>
                )}
                {externalRecorderControls && launchActive && !liveSession?.importing && (
                  <button
                    type="button"
                    onClick={endActiveSession}
                    disabled={endingSession}
                    className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm font-bold text-destructive hover:bg-destructive/20 disabled:opacity-55"
                  >
                    <Video className="h-4 w-4" /> {endingSession ? "Ending…" : "End Active Session"}
                  </button>
                )}
                <label className="inline-flex items-center gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm font-semibold text-foreground">
                  <input
                    type="checkbox"
                    checked={telemetryNoticesEnabled}
                    onChange={(event) => setTelemetryNoticesEnabled(event.target.checked)}
                    className="h-4 w-4 accent-primary"
                  />
                  Live notices
                </label>
                <button
                  type="button"
                  onClick={() => setTelemetryDashboardOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-muted px-3 py-2 text-sm font-semibold text-foreground hover:bg-muted/80"
                >
                  <SlidersHorizontal className="h-4 w-4" /> Choose items
                </button>
                <button type="button" onClick={() => setSelectedTelemetryPanel("")} className="min-h-11 rounded-lg border border-border px-3 text-sm">
                  {selectedTelemetryPanel ? "Done editing" : "Use Edit layout to move or resize"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTelemetryPanel("");
                    setFocusView(false);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-muted px-3 py-2 text-sm font-semibold text-foreground hover:bg-muted/80"
                >
                  <X className="h-4 w-4" /> Exit Display View
                </button>
              </>
            )}
          </div>
          {telemetryFocusView && <><LiveEncouragementControls
            enabled={liveCueSettings.enabled} volume={liveCueSettings.volume} audioState={liveCueAudio.audioState}
            status={liveCueAudio.status} playback={liveCueEngine.latestCue?.playback} onToggle={toggleLiveEncouragement}
            onTest={testLiveEncouragement} onVolume={volume=>setLiveCueSettings(previous=>({...previous,volume}))}
            generationMode={liveCueSettings.generationMode} onGenerationMode={generationMode=>setLiveCueSettings(previous=>({...previous,generationMode}))}/><PhaseAnnouncementControls bodyExploration={captureIsBodyExploration} controller={phaseAnnouncements} compact /><button type="button" className="mt-2 rounded-lg border border-border px-3 py-2 text-sm" onClick={() => { setTelemetryControlsOpen(false); document.activeElement?.blur(); }}>Hide controls</button></>}
          </div>
        </div>

        {telemetryDashboardOpen && (
          <div className="fixed inset-0 z-[80] flex items-start justify-end bg-black/55 p-4 pt-20 md:p-7 md:pt-24" onMouseDown={() => setTelemetryDashboardOpen(false)}>
            <div className="max-h-[calc(100vh-7rem)] w-full max-w-xl overflow-y-auto rounded-2xl border border-border bg-card p-5 shadow-2xl" onMouseDown={(event) => event.stopPropagation()}>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Custom telemetry dashboard</p>
                  <p className="mt-1 text-sm text-muted-foreground">Choose visible panels here. Use Edit layout to drag a card or pull its corner; neighboring cards share the space.</p>
                </div>
                <button type="button" onClick={() => setTelemetryDashboardOpen(false)} className="rounded-lg bg-muted p-2 text-muted-foreground hover:text-foreground" aria-label="Close dashboard customization">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <fieldset className="mt-4 grid grid-cols-2 gap-2 rounded-lg border border-border p-3">
                <legend className="px-2 text-sm font-semibold">Individual metric cards</legend>
                {[...['Current HR', 'Blood Pressure', ...(captureIsBodyExploration ? ['HR response', 'HR change'] : ['Near-Climax Watch']), 'RR Samples', 'RMSSD', 'SDNN', 'Respiration', 'Chest Motion', captureIsBodyExploration ? 'Below recent peak' : 'Recovery'].map(label => ({ id: `metric:${label}`, label })), { id: 'metric:emg-left', label: emgNames[0] || 'EMG sensor 1' }, { id: 'metric:emg-right', label: emgNames[1] || 'EMG sensor 2' }].map(item => <label key={item.id} className="flex min-h-11 items-center gap-2 text-sm">
                  <input type="checkbox" aria-label={`Show ${item.label} card`} checked={!hiddenTelemetryItems.includes(item.id)} onChange={event => { setTelemetryItemVisible(item.id, event.target.checked); if (event.target.checked) updateTelemetryPanel('vitals', { enabled: true }); }} />{item.label}
                </label>)}
              </fieldset>
              <div className="mt-5 space-y-2">
                {telemetryDashboard.map((item, index) => {
                  const definition = telemetryDefinitions.find((panel) => panel.id === item.id);
                  if (!definition) return null;
                  return (
                    <div
                      key={item.id}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={(event) => {
                        event.preventDefault();
                        reorderTelemetryPanel(draggedTelemetryPanelId, item.id);
                        setDraggedTelemetryPanelId("");
                      }}
                      className={`flex items-center gap-3 rounded-xl border p-3 ${item.enabled ? "border-primary/30 bg-primary/[0.07]" : "border-border bg-muted/20"}`}
                    >
                      {!focusView && <button
                        type="button"
                        draggable
                        onDragStart={() => setDraggedTelemetryPanelId(item.id)}
                        onDragEnd={() => setDraggedTelemetryPanelId("")}
                        className="shrink-0 cursor-grab rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground active:cursor-grabbing"
                        aria-label={`Move ${definition.label}`}
                      >
                        <GripVertical className="h-4 w-4" />
                      </button>}
                      <input
                        type="checkbox"
                        checked={item.enabled && !hiddenTelemetryItems.includes(item.id)}
                        onChange={(event) => { updateTelemetryPanel(item.id, { enabled: event.target.checked }); setTelemetryItemVisible(item.id, event.target.checked); }}
                        className="h-5 w-5 shrink-0 accent-primary"
                        aria-label={`Show ${definition.label}`}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-foreground">{definition.label}</p>
                        <p className="text-xs text-muted-foreground">{definition.helper}</p>
                      </div>
                      {!focusView && <>                      <label className="grid gap-1 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Width
                        <select
                          value={item.cols}
                          onChange={(event) => updateTelemetryPanel(item.id, { cols: Number(event.target.value) })}
                          className="h-8 rounded-md border border-border bg-background px-2 text-xs font-semibold text-foreground"
                        >
                          <option value="3">Quarter</option>
                          <option value="4">Third</option>
                          <option value="6">Half</option>
                          <option value="8">Wide</option>
                          <option value="12">Full</option>
                        </select>
                      </label>
                      <label className="grid gap-1 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Height
                        <select
                          value={item.rows}
                          onChange={(event) => updateTelemetryPanel(item.id, { rows: Number(event.target.value) })}
                          className="h-8 rounded-md border border-border bg-background px-2 text-xs font-semibold text-foreground"
                        >
                          <option value="1">Compact</option>
                          <option value="2">Short</option>
                          <option value="3">Medium</option>
                          <option value="4">Tall</option>
                          <option value="5">XL</option>
                          <option value="6">XXL</option>
                          <option value="8">Maximum</option>
                        </select>
                      </label>
                      <button type="button" disabled={index === 0} onClick={() => moveTelemetryPanel(item.id, -1)} className="rounded-lg border border-border p-2 text-foreground disabled:opacity-25" aria-label={`Move ${definition.label} up`}>
                        <MoveUp className="h-4 w-4" />
                      </button>
                      <button type="button" disabled={index === telemetryDashboard.length - 1} onClick={() => moveTelemetryPanel(item.id, 1)} className="rounded-lg border border-border p-2 text-foreground disabled:opacity-25" aria-label={`Move ${definition.label} down`}>
                        <MoveDown className="h-4 w-4" />
                      </button>
</>}
                    </div>
                  );
                })}
              </div>
              <div className="mt-5 flex items-center justify-between border-t border-border pt-4">
                <button type="button" onClick={() => { setTelemetryDashboard(defaultTelemetryDashboard()); setHiddenTelemetryItems(["metric:Respiration","metric:Chest Motion"]); setTelemetryPreset("custom"); localStorage.removeItem("sarah.telemetry.preset"); localStorage.removeItem("pulsepoint.telemetryViewport.v1"); window.dispatchEvent(new Event("telemetry-layout-reset")); }} className="rounded-lg border border-border px-3 py-2 text-sm font-semibold text-foreground hover:bg-muted">Reset default</button>
                <button type="button" onClick={() => setTelemetryDashboardOpen(false)} className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground">Use this dashboard</button>
              </div>
            </div>
          </div>
        )}

        <ViewportTelemetryGrid immersive={telemetryCleanFullscreen} hiddenItems={hiddenTelemetryItems} onHide={id => setTelemetryItemVisible(id, false)} enabled={focusView} selected={selectedTelemetryPanel} onSelect={setSelectedTelemetryPanel}>

        {telemetryPanelEnabled("notices") && telemetryNoticesEnabled && latestTelemetryNotice && !focusView && renderTelemetryDashboardPanel("notices", (
          <div
            className={`h-full overflow-hidden rounded-xl border border-primary/40 bg-primary/10 shadow-lg ${distanceTelemetryView ? "p-4" : "p-4"}`}
            style={{ order: telemetryPanelOrder("notices") }}
            role="status"
            aria-live="polite"
          >
            <div className="flex min-w-0 items-start gap-3">
              <Brain className={`${distanceTelemetryView ? "h-8 w-8" : "h-6 w-6"} mt-0.5 shrink-0 text-primary`} />
              <div className="min-w-0 flex-1">
                <p className={`font-bold tracking-normal text-foreground ${distanceTelemetryView ? "text-3xl md:text-4xl" : "text-xl md:text-2xl"}`}>
                  {latestTelemetryNotice.label}
                </p>
                <p className={`mt-2 leading-snug text-muted-foreground ${distanceTelemetryView ? "text-xl md:text-2xl" : "text-base md:text-lg"}`}>
                  {latestTelemetryNotice.message}
                </p>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-primary">
                  {Number.isFinite(Number(latestTelemetryNotice.confidence)) && (
                    <span>{Math.round(Number(latestTelemetryNotice.confidence))}% confidence</span>
                  )}
                  {Number.isFinite(Number(latestTelemetryNotice.sessionTimeSec)) && (
                    <span>{fmtMmSs(latestTelemetryNotice.sessionTimeSec)}</span>
                  )}
                  <span>{latestTelemetryNotice.spoken ? "Sarah announced this cue" : "Visual cue only"}</span>
                </div>
              </div>
            </div>
          </div>
        ))}

        {telemetryPanelEnabled("engine") && !focusView && renderTelemetryDashboardPanel("engine", <div className="grid h-full gap-2 overflow-hidden rounded-lg border border-border bg-muted/20 p-2 text-xs sm:grid-cols-2 lg:grid-cols-6" style={{ order: telemetryPanelOrder("engine") }}>
          <div className="flex items-center gap-2">
            {engineRunning ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> : <AlertTriangle className="h-4 w-4 text-amber-500" />}
            <div>
              <p className="font-semibold text-foreground">Engine</p>
              <p className="text-muted-foreground">{engineRunning ? "Running" : "Waiting"}</p>
            </div>
          </div>
          <div>
            <p className="font-semibold text-foreground">Rates</p>
            <p className="text-muted-foreground">HR {fmtNumber(engineStatus?.sampleRate?.hrHz, 1)} Hz · EMG {fmtNumber(engineStatus?.sampleRate?.emgHz, 1)} Hz</p>
          </div>
          <div>
            <p className="font-semibold text-foreground">Latest HR</p>
            <p className="text-muted-foreground">{fmtAgeMs(engineStatus?.latest?.hrAgeMs)} old</p>
          </div>
          <div>
            <p className="font-semibold text-foreground">Buffer</p>
            <p className="text-muted-foreground">{engineBufferPct}% used · queue {engineStatus?.queue?.pending ?? 0}</p>
          </div>
          <div>
            <p className="font-semibold text-foreground">Display</p>
            <p className="text-muted-foreground">{engineStatus?.display?.droppedDisplayUpdates ?? 0} dropped frames</p>
          </div>
          <div className="flex items-center gap-2">
            {engineStorageOk ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> : <AlertTriangle className="h-4 w-4 text-amber-500" />}
            <div>
              <p className="font-semibold text-foreground">Storage</p>
              <p className="text-muted-foreground">{engineStorageOk ? "OK" : engineStatus?.storage?.lastError || engineStatus?.queue?.lastWarning || "Review"}</p>
            </div>
          </div>
        </div>)}

        {telemetryPanelEnabled("howl") && renderTelemetryDashboardPanel("howl", <HowlLiveCard sample={howlTelemetry} onControls={()=>setHowlQuickModalOpen(true)}/>)}

        {telemetryPanelEnabled("vitals") && renderTelemetryDashboardPanel("vitals", <div className={focusView ? "telemetry-vitals-grid h-full min-h-0 gap-2 overflow-hidden" : `grid h-full min-h-0 auto-rows-fr grid-cols-2 gap-2 overflow-hidden sm:grid-cols-3 ${telemetryEmgLive || hrTelemetry?.source === "direct_h10" ? "lg:grid-cols-4 xl:grid-cols-5" : "lg:grid-cols-3"}`} style={{ order: telemetryPanelOrder("vitals") }}>
          <MetricCard icon={<HeartPulse className="w-4 h-4" />} label="Current HR" value={fmtNumber(displayedHr, 0)} helper={recentHrPacket ? "Live H10 / heart-rate feed" : "Signal stale · check sensor connection"} active={displayedHr != null} level={currentHrLevel} trendValues={telemetryTrendValues(telemetryHistory, "hr", displayedHr)} trendRows={telemetryHistory.filter(row=>Number.isFinite(row.hr)).map(row=>({t:row.ts/1000,v:row.hr}))} large display={focusView} beatPulse={visibleHeartbeatPulseId} />
          <MetricCard icon={<Activity className="w-4 h-4" />} label="Blood Pressure" reading={displayedBp} value={latestBpValue} helper={latestBpHelper} active={Boolean(displayedBp)} valueClassName={focusView ? "!text-[clamp(1.75rem,2.8vw,4rem)]" : "!text-[clamp(2rem,8vw,3rem)]"} large display={focusView} />
          {!captureIsBodyExploration && (
            <>
              <MetricCard
                icon={<Brain className="w-4 h-4" />}
                label="Near-Climax Watch"
                value={displayedNearClimax == null ? "--" : `${fmtNumber(displayedNearClimax, 0)}%`}
                helper={`${monitoringHelper} · ${monitoringPrediction.nearClimaxBeforeCaps > monitoringPrediction.nearClimaxAfterCaps ? `Gated: ${monitoringPrediction.buildDurationSec}s build, ${monitoringPrediction.confirmationCount} supporting cues` : monitoringPrediction.confidenceBand} · ${nearClimaxEpisodeCount} high-probability episode${nearClimaxEpisodeCount === 1 ? "" : "s"}`}
                active={displayedNearClimax >= 42}
                level={displayedNearClimax}
                trendValues={telemetryTrendValues(telemetryHistory, "nearClimax", displayedNearClimax)} trendRows={telemetryHistory.filter(row=>Number.isFinite(row.nearClimax)).map(row=>({t:row.ts/1000,v:row.nearClimax}))}
                large
                display={focusView}
              />
            </>
          )}
          {captureIsBodyExploration && <>
            <MetricCard icon={<Activity className="w-4 h-4" />} label="HR response"
              value={hrResponseDelta == null ? "--" : `${hrResponseDelta > 0 ? "+" : ""}${fmtNumber(hrResponseDelta, 0)}`}
              helper="bpm from personal baseline" active={hrResponseDelta != null}
              trendValues={physiologyChartData.map(point => point.hrDelta).filter(value => value != null)} trendRows={physiologyChartData.filter(row=>Number.isFinite(row.hrDelta)).map(row=>({t:row.ts/1000,v:row.hrDelta}))} large display={focusView} />
            <MetricCard icon={<Activity className="w-4 h-4" />} label="HR change"
              value={hrChange30s == null ? "--" : `${hrChange30s > 0 ? "+" : ""}${fmtNumber(hrChange30s, 0)}`}
              helper="bpm change over the last 30 seconds" active={hrChange30s != null} large display={focusView} />
          </>}
          {hrTelemetry?.source === "direct_h10" && (
            <>
              <MetricCard icon={<HeartPulse className="w-4 h-4" />} label="RR Samples" value={fmtNumber(displayedRrCount, 0)} helper="rolling H10 interval window" active={Number(displayedRrCount) > 0} level={Math.min(100, (Number(displayedRrCount) || 0) * 1.25)} trendValues={telemetryTrendValues(telemetryHistory, "rrCount", displayedRrCount)} trendRows={telemetryHistory.filter(row=>Number.isFinite(row.rrCount)).map(row=>({t:row.ts/1000,v:row.rrCount}))} large display={focusView} />
              <MetricCard icon={<Activity className="w-4 h-4" />} label="RMSSD" value={fmtNumber(displayedRmssd, 1)} helper={hrvQuality ? `HRV quality: ${hrvQuality}` : "holding last valid RR window"} active={displayedRmssd != null} level={hrvQuality === "high" ? 90 : hrvQuality === "moderate" ? 65 : hrvQuality === "low" ? 35 : 0} trendValues={telemetryTrendValues(telemetryHistory, "hrvRmssd", displayedRmssd)} trendRows={telemetryHistory.filter(row=>Number.isFinite(row.hrvRmssd)).map(row=>({t:row.ts/1000,v:row.hrvRmssd}))} large display={focusView} />
              <MetricCard icon={<Activity className="w-4 h-4" />} label="SDNN" value={fmtNumber(displayedSdnn, 1)} helper={hrvQuality ? `HRV quality: ${hrvQuality}` : "holding last valid RR window"} active={displayedSdnn != null} level={hrvQuality === "high" ? 90 : hrvQuality === "moderate" ? 65 : hrvQuality === "low" ? 35 : 0} trendValues={telemetryTrendValues(telemetryHistory, "hrvSdnn", displayedSdnn)} trendRows={telemetryHistory.filter(row=>Number.isFinite(row.hrvSdnn)).map(row=>({t:row.ts/1000,v:row.hrvSdnn}))} large display={focusView} />
              {!hiddenTelemetryItems.includes("metric:Respiration") && (
              <MetricCard
                icon={<Activity className="w-4 h-4" />}
                label="Respiration"
                value={h10Respiration.possibleBreathHold ? "HOLD?" : displayedRespiration != null ? fmtNumber(displayedRespiration, 1) : h10RawStreamsActive ? "WARMING" : "NO PMD"}
                helper={h10Respiration.available ? `breaths/min · ${h10Respiration.confidence} confidence${h10Respiration.possibleBreathHold ? " · possible 4 s hold" : ""}` : h10RawStreamsActive ? `withheld · ${(h10Respiration.reason || "collecting sensor window").replaceAll?.("_", " ")}` : "ECG and accelerometer stream unavailable"}
                active={h10Respiration.available}
                level={h10Respiration.available ? (h10Respiration.confidence === "high" ? 90 : 65) : 0}
                trendValues={telemetryTrendValues(telemetryHistory, "respirationBpm", displayedRespiration)} trendRows={telemetryHistory.filter(row=>Number.isFinite(row.respirationBpm)).map(row=>({t:row.ts/1000,v:row.respirationBpm}))}
                large
                display={focusView}
                valueClassName={!h10Respiration.available && focusView ? "!text-[clamp(1.6rem,2.4vw,3.25rem)]" : ""}
              />
              )}
              {!hiddenTelemetryItems.includes("metric:Chest Motion") && (
              <MetricCard
                icon={<Radio className="w-4 h-4" />}
                label="Chest Motion"
                value={displayedMotion != null ? fmtNumber(displayedMotion, 0) : h10RawStreamsActive ? "WARMING" : "NO PMD"}
                helper={h10Motion.available ? `mg RMS · ${(h10Motion.class || "").replaceAll?.("_", " ")}` : h10RawStreamsActive ? "collecting H10 accelerometer window" : "H10 accelerometer stream unavailable"}
                active={h10Motion.available}
                level={h10Motion.available ? Math.min(100, Number(h10Motion.dynamicRmsMilliG || 0) / 3.6) : 0}
                trendValues={telemetryTrendValues(telemetryHistory, "motionRms", displayedMotion)} trendRows={telemetryHistory.filter(row=>Number.isFinite(row.motionRms)).map(row=>({t:row.ts/1000,v:row.motionRms}))}
                large
                display={focusView}
                valueClassName={!h10Motion.available && focusView ? "!text-[clamp(1.6rem,2.4vw,3.25rem)]" : ""}
              />
              )}
              <MetricCard
                icon={<RefreshCw className="w-4 h-4" />}
                label={captureIsBodyExploration ? "Below recent peak" : "Recovery"}
                value={captureIsBodyExploration
                  ? displayedHr != null ? fmtNumber(Math.max(0, monitoringPrediction.dropFromRecentPeak || 0), 0) : "--"
                  : displayedRecoveryDrop != null && displayedRecoveryDrop >= 0 ? `-${fmtNumber(displayedRecoveryDrop, 0)}` : "LEARNING"}
                helper={captureIsBodyExploration ? "bpm below the recent observed HR peak" : h10Recovery.available ? `bpm from ${fmtNumber(h10Recovery.peakHr, 0)} peak · ${fmtNumber(h10Recovery.secondsSincePeak, 0)} s` : "learns after a sustained HR peak"}
                active={h10Recovery.available}
                level={h10Recovery.available ? Math.min(100, Number(h10Recovery.currentDropBpm || 0) * 5) : 0}
                trendValues={telemetryTrendValues(telemetryHistory, "recoveryDropBpm", displayedRecoveryDrop)} trendRows={telemetryHistory.filter(row=>Number.isFinite(row.recoveryDropBpm)).map(row=>({t:row.ts/1000,v:row.recoveryDropBpm}))}
                large
                display={focusView}
                valueClassName={!h10Recovery.available && focusView ? "!text-[clamp(1.6rem,2.4vw,3.25rem)]" : ""}
              />
            </>
          )}
          {telemetryEmgLive && (
            <>
              <MetricCard icon={<Activity className="w-4 h-4" />} telemetryId="emg-left" label={emgNames[0] || selectedEmgConfig.leftLabel} value={`${fmtNumber(displayedLeftEmg)}%`} helper={selectedEmgConfig.leftHelper} active={displayedLeftEmg != null} level={leftEmgLevel} trendValues={telemetryTrendValues(telemetryHistory, "left", displayedLeftEmg)} trendRows={telemetryHistory.filter(row=>Number.isFinite(row.left)).map(row=>({t:row.ts/1000,v:row.left}))} large display={focusView} />
              {emgTelemetry?.right_pct != null && <MetricCard icon={<Activity className="w-4 h-4" />} telemetryId="emg-right" label={emgNames[1] || selectedEmgConfig.rightLabel} value={`${fmtNumber(displayedRightEmg)}%`} helper={emgTelemetry?.right_pct != null ? `diff ${fmtNumber(emgTelemetry?.diff_pct)}%` : selectedEmgConfig.rightHelper} active={displayedRightEmg != null} level={rightEmgLevel} trendValues={telemetryTrendValues(telemetryHistory, "right", displayedRightEmg)} trendRows={telemetryHistory.filter(row=>Number.isFinite(row.right)).map(row=>({t:row.ts/1000,v:row.right}))} large display={focusView} />}
            </>
          )}
        </div>)}

        {telemetryPanelEnabled("phase") && captureIsBodyExploration && renderTelemetryDashboardPanel("phase", (
          <section className="telemetry-procedure-response h-full overflow-hidden rounded-xl border border-border bg-card p-2" aria-label="Procedure observations">
            <header className="telemetry-procedure-heading flex flex-wrap items-center justify-between gap-1"><h3 className="font-semibold text-primary">Procedure response</h3><span className="text-muted-foreground">Cardiovascular changes · logged observations</span></header>
            <div className="telemetry-procedure-stats mt-1 grid grid-cols-2 gap-1 text-sm">
              <div className="rounded-lg border border-border p-3"><span className="text-muted-foreground">HR from baseline</span>
                <p className="text-xl font-semibold">{hrResponseDelta == null ? "--" : `${hrResponseDelta > 0 ? "+" : ""}${fmtNumber(hrResponseDelta, 0)} bpm`}</p></div>
              <div className="rounded-lg border border-border p-3"><span className="text-muted-foreground">HR change · 30 seconds</span>
                <p className="text-xl font-semibold">{hrChange30s == null ? "--" : `${hrChange30s > 0 ? "+" : ""}${fmtNumber(hrChange30s, 0)} bpm`}</p></div>
            </div>
            <p className="mt-3 text-sm text-muted-foreground">{procedureRecord ? "Mark observations during the recording." : "Start a capture to timestamp procedure observations."}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {quickEventPads.map(command => <button key={command.key} type="button" disabled={!procedureRecord}
                onClick={() => recordQuickLiveEvent(command).catch(error => toast({ title: "Observation could not be saved", description: error.message, variant: "destructive" }))}
                className="min-h-10 rounded-lg border border-border px-3 py-2 text-sm font-semibold disabled:opacity-40">{command.label}</button>)}
            </div>
            {procedureEvents.length > 0 && <details className="mt-3 text-sm">
              <summary className="cursor-pointer">{procedureEvents.length} saved observations · view timeline</summary>
              <ol className="mt-2 space-y-2">{procedureEvents.map((event, index) => (
                <li key={event.id || index}><span className="font-mono text-primary">{fmtMmSs(event.time_s)}</span> {event.note || event.label}</li>
              ))}</ol>
            </details>}
          </section>
        ))}

        {telemetryPanelEnabled("phase") && !captureIsBodyExploration && (
          renderTelemetryDashboardPanel("phase", focusView ? <PhaseOverviewCard prediction={monitoringPrediction} approach={displayedNearClimax} plateau={monitoringPrediction.plateauConfidence} recovery={monitoringPrediction.recovery} encouragement={liveCueSettings.enabled}/> : <div className="h-full overflow-hidden rounded-xl border border-border bg-muted/20 p-3" style={{ order: telemetryPanelOrder("phase") }}>
          <div className={focusView ? "telemetry-phase-body" : "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"}>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-primary flex items-center gap-1.5">
                <Brain className="w-4 h-4" /> Real-Time Phase Watch
              </p>
              <StableTelemetryText enabled={focusView} className="telemetry-phase-label mt-1"><div className="flex flex-wrap items-center gap-2">
                <p className="text-lg font-medium text-foreground">{monitoringPrediction.label}</p>
                <span className="rounded-full border border-rose-400/45 bg-rose-500/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-rose-600 dark:text-rose-300">
                  {monitoringPrediction.physiologicalIntensityLabel}
                </span>
                {howlSarahAutoEnabled && (
                  <span className="rounded-full border border-cyan-400/45 bg-cyan-500/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-cyan-700 dark:text-cyan-300">
                    Howl: {howlControllerMode}
                  </span>
                )}
              </div></StableTelemetryText>
              <StableTelemetryText enabled={focusView} className="telemetry-phase-explanation mt-1 text-sm leading-relaxed text-muted-foreground">
                {monitoringPrediction.civetEvidence ? `${monitoringPrediction.hrvExplanation} · ${monitoringPrediction.civetEvidence}` : monitoringPrediction.hrvExplanation}
              </StableTelemetryText>
              {!focusView && <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={toggleLiveEncouragement}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${liveCueSettings.enabled ? "bg-primary text-primary-foreground hover:bg-primary/90" : "border border-border bg-card text-foreground hover:bg-muted"}`}
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  {liveCueSettings.enabled ? "Sarah Encouragement On" : "Turn Sarah Encouragement On"}
                </button>
                <select
                  value={liveCueSettings.style}
                  onChange={(event) => setLiveCueSettings((previous) => ({ ...previous, style: event.target.value }))}
                  className="rounded-lg border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground"
                  aria-label="Sarah encouragement style"
                >
                  <option value="clinical_minimal">Clinical minimal</option>
                  <option value="sarah_soft">Warm encouragement</option>
                  <option value="intimate_coaching">Direct encouragement</option>
                  <option value="intimate_lovers_voice">Intimate lover</option>
                  <option value="custom">Custom encouragement</option>
                </select>

              </div>}
              {focusView && (
                <p className="mt-2 inline-flex w-fit items-center gap-1.5 rounded-lg bg-primary/15 px-2.5 py-1.5 text-xs font-semibold text-primary">
                  <Volume2 className="h-3.5 w-3.5" /> Sarah encouragement {liveCueSettings.enabled ? "on" : "off"}
                </p>
              )}
              {(focusView || (liveCueSettings.enabled && liveCueEngine.latestCue?.phrase)) && (
                <StableTelemetryText enabled={focusView} className="telemetry-phase-cue mt-2 text-xs text-muted-foreground">
                  {liveCueSettings.enabled && liveCueEngine.latestCue?.phrase ? <>Last encouragement: <span className="font-medium text-foreground">{liveCueEngine.latestCue.phrase}</span></> : ' '}
                </StableTelemetryText>
              )}
            </div>
            <div className={`grid grid-cols-2 gap-2 text-right ${focusView ? "telemetry-phase-stats" : "lg:grid-cols-4"}`}>
              <div className="rounded-lg border px-4 py-3" style={{ borderColor: `${levelColor(displayedNearClimax)}80`, backgroundColor: `${levelColor(displayedNearClimax)}20` }}>
                <p className="text-xs uppercase tracking-wider text-primary font-semibold">Near-Climax Watch</p>
                <div className="flex items-end justify-between gap-3">
                  <p className="text-4xl font-bold text-foreground">{fmtNumber(displayedNearClimax, 0)}%</p>
                  <p className="pb-1 text-xs font-semibold text-muted-foreground">{nearClimaxEpisodeCount} high-prob</p>
                </div>
              </div>
              <div className="rounded-lg border border-amber-400/45 bg-amber-500/10 px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">Plateau</p>
                <p className="text-4xl font-bold text-foreground">{monitoringPrediction.plateauScore}%</p>
              </div>
              <div className="rounded-lg border border-cyan-400/45 bg-cyan-500/10 px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">Control Trust</p>
                <p className="text-4xl font-bold text-foreground">{monitoringPrediction.controllerConfidence}%</p>
              </div>
              <div className="rounded-lg border px-4 py-3" style={{ borderColor: `${levelColor(monitoringPrediction.recovery)}80`, backgroundColor: `${levelColor(monitoringPrediction.recovery)}20` }}>
                <p className="text-xs uppercase tracking-wider text-chart-2 font-semibold">Recovery</p>
                <p className="text-4xl font-bold text-foreground">{monitoringPrediction.recovery}%</p>
              </div>
            </div>
          </div>
          <div className={`${focusView ? "mt-2" : "mt-3"} h-3 shrink-0 overflow-hidden rounded-full bg-muted`}>
            <div className="h-full rounded-full transition-all" style={{ width: `${displayedNearClimax}%`, backgroundColor: levelColor(displayedNearClimax) }} />
          </div>
          {!focusView && <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-border bg-card/70 px-3 py-2"><span className="text-muted-foreground">Respiratory load</span><p className="mt-1 font-semibold text-foreground">{monitoringPrediction.possibleBreathHold ? `Possible ${fmtNumber(monitoringPrediction.breathHoldDurationSeconds, 1)}s hold` : monitoringPrediction.respirationBpm != null ? `${fmtNumber(monitoringPrediction.respirationBpm, 1)} breaths/min` : "Withheld"}</p></div>
            <div className="rounded-lg border border-border bg-card/70 px-3 py-2"><span className="text-muted-foreground">Somatic motion</span><p className="mt-1 font-semibold capitalize text-foreground">{String(monitoringPrediction.motionClass || "unavailable").replaceAll("_", " ")}</p></div>
            <div className="rounded-lg border border-border bg-card/70 px-3 py-2"><span className="text-muted-foreground">Approach velocity</span><p className="mt-1 font-semibold text-foreground">{monitoringPrediction.approachVelocity > 0 ? "+" : ""}{fmtNumber(monitoringPrediction.approachVelocity, 1)} points/30s</p></div>
            <div className="rounded-lg border border-border bg-card/70 px-3 py-2"><span className="text-muted-foreground">Signal gate</span><p className="mt-1 font-semibold text-foreground">{monitoringPrediction.multimodalTrusted ? "Trusted multimodal" : "Hold escalation"}</p></div>
          </div>}
          {!focusView && <div className="mt-3 flex flex-wrap gap-2">
            {[
              { key: "pre_climax_offset_s", label: "Mark Pre-Climax" },
              { key: "climax_offset_s", label: "Mark Climax" },
              { key: "recovery_offset_s", label: "Mark Recovery" },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => applyLiveCommand({ type: "mark_phase", key: item.key, label: item.label.replace("Mark ", "") })}
                className="inline-flex items-center gap-1.5 rounded-lg bg-muted px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted/80"
              >
                <Flag className="h-3.5 w-3.5" />
                {item.label}
              </button>
            ))}
          </div>}
          {!focusView && recentPhaseMarkers.length > 0 && (
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {recentPhaseMarkers.map((marker, index) => (
                <div key={`${marker.label}-${marker.time_s}-${index}`} className="rounded-lg border border-border bg-card/70 px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-foreground">{marker.label}</p>
                    <span className="font-mono text-[10px] text-muted-foreground">{fmtMmSs(marker.time_s)}</span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[10px] text-muted-foreground">{marker.reason}</p>
                </div>
              ))}
            </div>
          )}
          </div>)
        )}

        {telemetryPanelEnabled("threshold") && directH10Source && (
          renderTelemetryDashboardPanel("threshold", <div className="h-full min-h-0">
            <TrendPanel
              nativeRows={physiologyChartData} nativeGroups={captureIsBodyExploration?[[{key:'hrDelta',label:'HR change · bpm',color:'#34e37e'}],[{key:'hrvRmssd',label:'RMSSD · ms',color:'#ffd43b'}]]:[[{key:'nearClimax',label:'Approach',color:'#fb7185'},{key:'plateau',label:'Plateau',color:'#ffd43b'},{key:'controllerConfidence',label:'Trust',color:'#38c8ff'},{key:'recovery',label:'Recovery',color:'#55e4ce'},{key:'howlDose',label:'Howl dose %',color:'#e879f9'}]]}
              title={captureIsBodyExploration ? "Procedure Response Trend" : "Threshold Load Matrix"}
              subtitle={captureIsBodyExploration ? "HR change from baseline (bpm) and measured RMSSD (ms)" : "Approach, sustained plateau, controller trust, recovery, and normalized Howl dose"}
              empty={!hasThresholdPhysiologyTrend}
              heightClass="h-80 md:h-[24rem]"
              distanceView={distanceTelemetryView}
              fill={focusView}
            >
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={physiologyChartData} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
                  <defs>
                    <linearGradient id="approachLoadFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#fb7185" stopOpacity={0.52} />
                      <stop offset="100%" stopColor="#fb7185" stopOpacity={0.03} />
                    </linearGradient>
                    <linearGradient id="plateauLoadFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#f59e0b" stopOpacity={0.38} />
                      <stop offset="100%" stopColor="#f59e0b" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.4} />
                  <XAxis dataKey="time" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} minTickGap={28} />
                  {captureIsBodyExploration ? <>
                    <YAxis yAxisId="hrDelta" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} width={52} />
                    <YAxis yAxisId="rmssd" orientation="right" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} width={52} />
                    <Tooltip content={<ChartTooltip />} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <ReferenceLine yAxisId="hrDelta" y={0} stroke="#94a3b8" strokeDasharray="5 5" />
                    <Line yAxisId="hrDelta" type="monotone" dataKey="hrDelta" name="HR change (bpm)" stroke="#fb7185" strokeWidth={2.5} dot={false} />
                    <Line yAxisId="rmssd" type="monotone" dataKey="hrvRmssd" name="RMSSD (ms)" stroke="#22d3ee" strokeWidth={2} dot={false} />
                  </> : <>
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} width={52} />
                  <Tooltip content={<ChartTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <ReferenceLine y={60} stroke="#f59e0b" strokeDasharray="5 5" opacity={0.65} />
                  <ReferenceLine y={72} stroke="#fb7185" strokeDasharray="5 5" opacity={0.65} />
                  <Area type="monotone" dataKey="nearClimax" name="Approach" stroke="#fb7185" fill="url(#approachLoadFill)" strokeWidth={2.5} dot={false} connectNulls />
                  <Area type="monotone" dataKey="plateau" name="Plateau" stroke="#f59e0b" fill="url(#plateauLoadFill)" strokeWidth={2} dot={false} connectNulls />
                  <Line type="monotone" dataKey="controllerConfidence" name="Control trust" stroke="#22d3ee" strokeWidth={2} dot={false} connectNulls />
                  <Line type="monotone" dataKey="recovery" name="Recovery" stroke="#34d399" strokeWidth={1.75} dot={false} connectNulls />
                  <Line type="stepAfter" dataKey="howlDose" name="Howl dose %" stroke="#e879f9" strokeWidth={2} dot={false} connectNulls />
                  </>}
                </ComposedChart>
              </ResponsiveContainer>
            </TrendPanel></div>))}

        {telemetryPanelEnabled("respiratory") && directH10Source && (renderTelemetryDashboardPanel("respiratory", <div className="h-full min-h-0">
            <TrendPanel
              nativeRows={physiologyChartData} nativeGroups={[[{key:'respirationBpm',label:'Respiration · /min',color:'#55e4ce'}],[{key:'motionLoad',label:'Chest motion load',color:'#38c8ff'},{key:'breathHoldBand',label:'Possible hold',color:'#ff9f43'},{key:'signalConfidence',label:'Signal confidence',color:'#4ade80'}]]} title="Respiratory & Somatic Response"
              subtitle="Quality-gated breathing estimate, chest movement load, and possible breath-hold windows"
              empty={!hasThresholdPhysiologyTrend}
              heightClass="h-80 md:h-[24rem]"
              distanceView={distanceTelemetryView}
              fill={focusView}
            >
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={physiologyChartData} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
                  <defs>
                    <linearGradient id="motionLoadFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.42} />
                      <stop offset="100%" stopColor="#38bdf8" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.4} />
                  <XAxis dataKey="time" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} minTickGap={28} />
                  <YAxis yAxisId="resp" domain={[0, "auto"]} tick={{ fontSize: 11, fill: "#14b8a6" }} tickLine={false} axisLine={false} width={52} />
                  <YAxis yAxisId="load" orientation="right" domain={[0, 100]} tick={{ fontSize: 11, fill: "#38bdf8" }} tickLine={false} axisLine={false} width={52} />
                  <Tooltip content={<ChartTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Area yAxisId="load" type="monotone" dataKey="motionLoad" name="Chest motion load" stroke="#38bdf8" fill="url(#motionLoadFill)" strokeWidth={2} dot={false} connectNulls />
                  <Line yAxisId="resp" type="monotone" dataKey="respirationBpm" name="Respiration/min" stroke="#14b8a6" strokeWidth={2.5} dot={false} connectNulls />
                  <Line yAxisId="load" type="stepAfter" dataKey="breathHoldBand" name="Possible hold" stroke="#f97316" strokeWidth={3} dot={false} connectNulls />
                  <Line yAxisId="load" type="monotone" dataKey="signalConfidence" name="Signal confidence" stroke="#a3e635" strokeWidth={1.75} dot={false} connectNulls />
                </ComposedChart>
              </ResponsiveContainer>
            </TrendPanel>
          </div>)
        )}

        <div className="contents">
        {telemetryPanelEnabled("cardiac") && renderTelemetryDashboardPanel("cardiac", <div className="h-full min-h-0" style={{ order: telemetryPanelOrder("cardiac") }}>
        <TrendPanel nativeRows={telemetryHistory} nativeGroups={[[{key:'hr',label:'HR · bpm',color:'#34e37e'},{key:'hrSmoothed',label:'Smoothed HR',color:'#ec4899'},{key:'baseline',label:'Baseline',color:'#8ca3b8',dash:'4 3'}],[{key:'hrvRmssd',label:'RMSSD · ms',color:'#ffd43b'},{key:'hrvSdnn',label:'SDNN · ms',color:'#38c8ff'}],...(!captureIsBodyExploration?[[{key:'nearClimax',label:'Approach',color:'#ff9f43'}]]:[])]} nativeMarkers={visiblePhaseMarkers} title="Cardiac & Autonomic Trend" subtitle={captureIsBodyExploration ? "Heart rate, baseline, RMSSD and SDNN during procedure review" : "Heart rate, smoothed baseline, RMSSD, SDNN, and session approach load"} empty={!hasHrTrend} heightClass={distanceTelemetryView ? "h-80 md:h-[26rem]" : "h-72 md:h-80"} distanceView={distanceTelemetryView} fill={focusView}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={telemetryHistory} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.45} />
              <XAxis dataKey="time" tick={{ fontSize: distanceTelemetryView ? 13 : 10, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} minTickGap={28} />
              <YAxis yAxisId="hr" tick={{ fontSize: distanceTelemetryView ? 13 : 10, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} domain={["dataMin - 4", "dataMax + 4"]} width={52} />
              <YAxis yAxisId="hrv" orientation="right" tick={{ fontSize: distanceTelemetryView ? 13 : 10, fill: "#22d3ee" }} tickLine={false} axisLine={false} domain={[0, "auto"]} width={52} />
              <YAxis yAxisId="watch" hide domain={[0, 100]} />
              <Tooltip content={<ChartTooltip />} />
              <Legend wrapperStyle={{ fontSize: distanceTelemetryView ? 14 : 11 }} />
              {visiblePhaseMarkers.map((marker, index) => (
                <ReferenceLine
                  key={`${marker.label}-${marker.chartTime}-${index}`}
                  yAxisId="hr"
                  x={marker.chartTime}
                  stroke={phaseMarkerColor(marker.label)}
                  strokeDasharray="4 3"
                  ifOverflow="extendDomain"
                  label={{ value: marker.label, position: "top", fill: phaseMarkerColor(marker.label), fontSize: 10 }}
                />
              ))}
              <Line yAxisId="hr" type="monotone" dataKey="baseline" name="Baseline" stroke="hsl(var(--muted-foreground))" strokeDasharray="5 5" strokeWidth={1.5} dot={false} connectNulls />
              <Line yAxisId="hr" type="monotone" dataKey="hrSmoothed" name="Smoothed" stroke="hsl(var(--chart-2))" strokeWidth={2} dot={false} connectNulls />
              <Line yAxisId="hr" type="monotone" dataKey="hr" name="HR" stroke="hsl(var(--primary))" strokeWidth={2.5} dot={false} connectNulls />
              <Line yAxisId="hrv" type="monotone" dataKey="hrvRmssd" name="RMSSD" stroke="#22d3ee" strokeWidth={2.25} dot={false} connectNulls />
              <Line yAxisId="hrv" type="monotone" dataKey="hrvSdnn" name="SDNN" stroke="#a78bfa" strokeWidth={1.75} dot={false} connectNulls />
              {!captureIsBodyExploration && <Line yAxisId="watch" type="monotone" dataKey="nearClimax" name="Approach" stroke="hsl(var(--destructive))" strokeWidth={2} dot={false} connectNulls />}
            </LineChart>
          </ResponsiveContainer>
        </TrendPanel>
        </div>)}

        {telemetryPanelEnabled("civet") && renderTelemetryDashboardPanel("civet", <div className="h-full min-h-0" style={{ minHeight: focusView ? 0 : 420 }}><CivetLiveCard native={focusView} live={civet} onSetup={() => {setCivetEnabled(true);setCivetSetupOpen(true);}} /></div>)}
        {telemetryPanelEnabled("emg") && telemetryEmgLive && (
          renderTelemetryDashboardPanel("emg", <div className="h-full min-h-0" style={{ order: telemetryPanelOrder("emg") }}><TrendPanel nativeRows={telemetryHistory} nativeGroups={[[{key:'left',label:emgNames[0]||selectedEmgConfig.leftLabel,color:'#ff7ab6'},{key:'right',label:emgNames[1]||selectedEmgConfig.rightLabel,color:'#7dd3fc'}]]} title={selectedEmgConfig.trendTitle} subtitle={selectedEmgConfig.trendSubtitle} empty={!hasEmgTrend} heightClass={distanceTelemetryView ? "h-80 md:h-[26rem]" : "h-64 md:h-72"} distanceView={distanceTelemetryView} fill={focusView}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={telemetryHistory} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.45} />
                <XAxis dataKey="time" tick={{ fontSize: distanceTelemetryView ? 13 : 10, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} minTickGap={28} />
                <YAxis tick={{ fontSize: distanceTelemetryView ? 13 : 10, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} domain={[0, 100]} width={52} />
                <Tooltip content={<ChartTooltip />} />
                <Legend wrapperStyle={{ fontSize: distanceTelemetryView ? 14 : 11 }} />
                <Line type="monotone" dataKey="left" name={emgNames[0] || (usingPerinealEmgConfig ? "Perineal" : "Left")} stroke="hsl(var(--primary))" strokeWidth={2.5} dot={false} connectNulls />
                <Line type="monotone" dataKey="right" name={emgNames[1] || (usingPerinealEmgConfig ? "Aux" : "Right")} stroke="hsl(var(--chart-2))" strokeWidth={2.5} dot={false} connectNulls />
                <Line type="monotone" dataKey="diff" name="Diff" stroke="hsl(var(--chart-4))" strokeWidth={1.75} dot={false} connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </TrendPanel></div>)
        )}
        </div>
        </ViewportTelemetryGrid>
      </div>}

      {!focusView && showAdvancedSetupConsole && <CollapsibleControlSection
        icon={FileText}
        title="Capture Files"
        helper="Latest finalized HR and EMG exports."
        status={files?.latestHrCsv ? "HR CSV available" : "Waiting for capture"}
      >
        <div className="flex items-center justify-end gap-2">
          <button
            onClick={refreshFiles}
            className="rounded-lg bg-muted px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <RefreshCw className="mr-1 inline h-3.5 w-3.5" /> Refresh
          </button>
        </div>
        <div className={`grid gap-3 ${emgLive ? "md:grid-cols-2" : ""}`}>
          <FileCard title="Latest Heart Rate CSV" file={files?.latestHrCsv} />
          {emgLive && <FileCard title="Latest EMG CSV" file={files?.latestEmgCsv} />}
        </div>
      </CollapsibleControlSection>}
        </>
      )}
    </div>
  );
}
