import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import SessionGazeReadout from "../components/SessionGazeReadout";
import { SessionGazeTrial } from "../lib/sessionGazeTrial";
import { measurement } from "../lib/gazeMeasurement";
import { GazeRecorder, HEAD_TOLERANCE, IRIS_TOLERANCE, type GazeSummary } from "../lib/gazeRecorder";
import { EyelidState } from "../lib/eyelids";
import { faceInFrame, framingHint, SteadyHint } from "../lib/framing";
import "./SessionRoom.css";
import MeditationBackground from "../components/MeditationBackground";
import BodyGuideOverlay from "../components/BodyGuideOverlay";
import BreathGuide from "../components/BreathGuide";
import SettleHalo from "../components/SettleHalo";
import BrushstrokeEyes from "../components/BrushstrokeEyes";
import SafetyNote from "../components/SafetyNote";
import GazeFlame from "../components/GazeFlame";
import {
  createSessionScript,
  getFlameRound,
  getScriptTotalDuration,
  type BodyRegion,
  type SessionPhase,
} from "../lib/sessionScript";
import {
  getMandalaDay,
  getPracticeDays,
  loadHistory,
  saveSession,
  saveSessionNote,
  syncHistory,
  type SessionRecord,
} from "../lib/storage";
import { getQuoteForDay } from "../lib/quotes";
import { detectNewlyUnlocked } from "../lib/milestones";
import { SessionAudioController } from "../lib/sessionAudio";
import { keepMediaOffline } from "../lib/offlineMedia";
import {
  defaultSessionSettings,
  type SessionSettings,
} from "../lib/sessionSettings";
import {
  SessionFaceDetector,
  type FaceDetectionSnapshot,
} from "../lib/faceDetection";
import {
  SessionFaceLandmarker,
  type EyeMetricsSnapshot,
} from "../lib/faceLandmarks";
// Maps body-region IDs from the session script to user-facing labels.
const BODY_REGION_LABELS: Record<BodyRegion, string> = {
  feet: "Feet",
  calves: "Calves",
  thighs: "Thighs",
  pelvis: "Pelvis and abs",
  backShoulders: "Back and shoulders",
  armsFingers: "Arms",
  neck: "Neck",
  face: "Face",
};

// Computes arithmetic mean; returns 0 for empty arrays.
function avg(values: number[]) {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function standardDeviation(values: number[]) {
  if (values.length === 0) return 0;
  const mean = avg(values);
  const variance = avg(values.map((value) => (value - mean) ** 2));
  return Math.sqrt(variance);
}

const MIN_SAVED_SECONDS = 60;

// Shared style: stack a visual layer absolutely at the center of its parent so
// cross-fading siblings never push each other off-axis.
const ABSOLUTE_CENTER_LAYER: CSSProperties = {
  position: "absolute",
  inset: 0,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
};

// Keeps children mounted while fading out; fades in on activate — true cross-fade.
function FadeWrapper({
  active,
  durationMs = 900,
  style,
  children,
}: {
  active: boolean;
  durationMs?: number;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const [mounted, setMounted] = useState(active);
  const [opacity, setOpacity] = useState(active ? 1 : 0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    if (active) {
      // Deliberate animation driver (see note on the deactivation branch).
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMounted(true);
      const rId = requestAnimationFrame(() => setOpacity(1));
      return () => cancelAnimationFrame(rId);
    } else {
      // Deliberate: opacity must drop in the same frame the deactivation is
      // observed so the CSS transition runs — this is an animation driver,
      // not derived state.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setOpacity(0);
      timerRef.current = setTimeout(() => setMounted(false), durationMs);
    }
  }, [active, durationMs]);

  if (!mounted) return null;
  return (
    <div style={{ ...style, opacity, transition: `opacity ${durationMs}ms ease-in-out` }}>
      {children}
    </div>
  );
}

// A whisper cue: fades in when its phase becomes active, holds for visibleMs,
// then fades itself out — orientation without persistent chatter. Styled
// identically to the settle sentences so it reads as the same session voice.
function TransientCue({
  active,
  text,
  visibleMs = 6000,
}: {
  active: boolean;
  text: string;
  visibleMs?: number;
}) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!active) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setShow(false);
      return;
    }
    // Fade in on the next frame so the opacity transition runs, then
    // self-dismiss after the hold.
    const rId = requestAnimationFrame(() => setShow(true));
    const tId = window.setTimeout(() => setShow(false), visibleMs);
    return () => {
      cancelAnimationFrame(rId);
      window.clearTimeout(tId);
    };
  }, [active, visibleMs]);

  if (!active) return null;

  return (
    <div
      style={{
        fontSize: "clamp(24px, 2.6vw, 30px)",
        fontFamily: '"Mukta", "DM Sans", sans-serif',
        fontWeight: 300,
        color: "rgba(245, 233, 218, 0.85)",
        lineHeight: 1.45,
        letterSpacing: "0.02em",
        maxWidth: "34ch",
        textAlign: "center",
        opacity: show ? 1 : 0,
        transition: "opacity 1.1s ease-in-out",
      }}
    >
      {text}
    </div>
  );
}

// Sequential text cross-fade: fades opacity to 0, swaps content, fades back to 1.
function useCrossFadeText(text: string, halfDurationMs = 450) {
  const [displayed, setDisplayed] = useState(text);
  const [opacity, setOpacity] = useState(1);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // Cancel first: if the text changes and changes back mid-fade, the pending
    // swap would otherwise land later and leave the wrong words on screen.
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    if (text === displayed) {
      setOpacity(1);
      return;
    }
    // Deliberate animation driver: fade out now, swap text at the midpoint.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpacity(0);
    timerRef.current = setTimeout(() => {
      setDisplayed(text);
      setOpacity(1);
    }, halfDurationMs);
    // `displayed` is intentionally omitted — including it would re-trigger the
    // fade after each swap.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, halfDurationMs]);

  return { displayed, opacity };
}

function attachStreamToVideo(
  video: HTMLVideoElement | null,
  stream: MediaStream | null
) {
  if (!video) return;

  if (!stream) {
    video.srcObject = null;
    return;
  }

  if (video.srcObject !== stream) {
    video.srcObject = stream;
  }

  void video.play().catch(() => {
    /* ignore autoplay/play race; stream remains attached */
  });
}

// In the body phase, first 8 seconds are tense and last 4 are release.
function getBodyCue(phaseSecondsLeft: number) {
  return phaseSecondsLeft > 4 ? "Tense" : "Release";
}

type CameraState = "idle" | "requesting" | "granted" | "denied" | "error";

type SparklineProps = {
  values: number[];
  height?: number;
  stroke?: string;
  minValue?: number;
  maxValue?: number;
};

type TrendCardProps = {
  title: string;
  values: number[];
  currentLabel: string;
  minLabel: string;
  maxLabel: string;
  minValue: number;
  maxValue: number;
  stroke?: string;
};
type SignalQuality = "good" | "fair" | "poor";

type PanelState = {
  graphs: boolean;
};

type CollapsibleCardProps = {
  title: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
};

type QualityWindowSnapshot = {
  faceRecent: boolean;
  eyeRecent: boolean;
  validRatio: number;
  missedRatio: number;
  opennessRecentValid: boolean;
};

function isPlausibleEyeOpenness(value: number | null | undefined) {
  if (value == null) return false;
  return value > 0.003 && value < 0.08;
}

function deriveSignalQuality(window: QualityWindowSnapshot): SignalQuality {
  if (!window.faceRecent || !window.eyeRecent) return "poor";
  if (!window.opennessRecentValid) return "poor";
  if (window.validRatio >= 0.72 && window.missedRatio <= 0.28) return "good";
  if (window.validRatio >= 0.4) return "fair";
  return "poor";
}

function Sparkline({
  values,
  height = 58,
  stroke = "rgba(233, 220, 203, 0.9)",
  minValue,
  maxValue,
}: SparklineProps) {
  const resolvedMin =
    minValue ?? (values.length > 0 ? Math.min(...values) : 0);
  const resolvedMax =
    maxValue ?? (values.length > 0 ? Math.max(...values) : 1);

  if (values.length === 0) {
    return (
      <svg width="100%" height={height} viewBox="0 0 100 100" preserveAspectRatio="none">
        <line
          x1="0"
          y1="50"
          x2="100"
          y2="50"
          stroke="rgba(245,233,218,0.28)"
          strokeWidth="2"
        />
      </svg>
    );
  }

  const range = resolvedMax - resolvedMin || 1;

  const points = values
    .map((value, index) => {
      const x = values.length === 1 ? 0 : (index / (values.length - 1)) * 100;
      const clamped = clamp(value, resolvedMin, resolvedMax);
      const y = 100 - ((clamped - resolvedMin) / range) * 100;
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <svg width="100%" height={height} viewBox="0 0 100 100" preserveAspectRatio="none">
      <polyline
        points={points}
        fill="none"
        stroke={stroke}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
function TrendCard({
  title,
  values,
  currentLabel,
  minLabel,
  maxLabel,
  minValue,
  maxValue,
  stroke,
}: TrendCardProps) {
  return (
    <div
      style={{
        border: "1px solid rgba(255,255,255,0.1)",
        borderRadius: "12px",
        padding: "10px",
        background: "rgba(0,0,0,0.16)",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          gap: "8px",
          marginBottom: "8px",
        }}
      >
        <div style={{ fontSize: "12px", color: "#cbbba7" }}>{title}</div>
        <div style={{ fontSize: "11px", color: "rgba(245,233,218,0.72)" }}>
          {currentLabel}
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "38px minmax(0, 1fr)",
          gap: "8px",
          alignItems: "stretch",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            fontSize: "10px",
            color: "rgba(245,233,218,0.58)",
            lineHeight: 1.2,
            paddingTop: "2px",
            paddingBottom: "2px",
          }}
        >
          <div>{maxLabel}</div>
          <div>{minLabel}</div>
        </div>

        <Sparkline
          values={values}
          height={64}
          stroke={stroke}
          minValue={minValue}
          maxValue={maxValue}
        />
      </div>
    </div>
  );
}
function CollapsibleCard({ title, open, onToggle, children }: CollapsibleCardProps) {
  return (
    <div
      className="glass-card"
      style={{
        width: "100%",
        maxWidth: "760px",
        padding: "12px 14px",
        textAlign: "left",
        background: "rgba(255, 179, 71, 0.02)",
        border: "1px solid rgba(255, 179, 71, 0.06)",
      }}
    >
      <button
        type="button"
        onClick={onToggle}
        style={{
          width: "100%",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          background: "transparent",
          border: "none",
          color: "rgba(245,233,218,0.7)",
          padding: 0,
          cursor: "pointer",
          fontSize: "13px",
          letterSpacing: "0.06em",
          textTransform: "uppercase",
        }}
      >
        <span>{title}</span>
        <span style={{
          fontSize: "18px",
          lineHeight: 1,
          color: "rgba(255,179,71,0.6)",
          transition: "transform 0.2s ease",
          display: "inline-block",
          transform: open ? "rotate(180deg)" : "rotate(0deg)",
        }}>
          ›
        </span>
      </button>

      {open && <div style={{ marginTop: "12px" }}>{children}</div>}
    </div>
  );
}

// Main guided-session screen.
// Coordinates timer phases, audio cues, webcam/vision loops, and summary UI.
function ClosingScreen({ allowNote, saved, onDone }: {
  allowNote: boolean;
  saved: boolean;
  onDone: (note: string) => void;
}) {
  const [day] = useState(() => getMandalaDay(loadHistory()));
  const [quote] = useState(() => getQuoteForDay(Math.max(1, getPracticeDays())));
  const [note, setNote] = useState("");
  return (
    <section className="session-closing" aria-label="Session complete">
      <figure>
        <blockquote>{quote.text}</blockquote>
        <figcaption>{quote.source}</figcaption>
      </figure>
      {allowNote && day > 0 && <p className="session-closing__day">Day {day} of 48</p>}
      {allowNote && (
        <details className="session-closing__note">
          <summary>Add a note</summary>
          <textarea aria-label="Session note" aria-describedby="note-disclosure" rows={3}
            value={note} onChange={e => setNote(e.target.value)} />
          <small id="note-disclosure">The developer can read saved notes.</small>
        </details>
      )}
      <button className="button-outline" disabled={saved} onClick={() => onDone(note)}>Done</button>
    </section>
  );
}

export default function SessionPage({ accountId }: { accountId: string }) {
  const navigate = useNavigate();
  const script = useMemo(() => createSessionScript(), []);
  const totalDuration = useMemo(() => getScriptTotalDuration(script), [script]);

  const audioRef = useRef(new SessionAudioController());
  const faceDetectorRef = useRef(new SessionFaceDetector());
  const faceLandmarkerRef = useRef(new SessionFaceLandmarker());
  const previousPhaseIdRef = useRef<string | undefined>(script[0]?.id);
  const sessionVideoRef = useRef<HTMLVideoElement | null>(null);

  const [cameraState, setCameraState] = useState<CameraState>("idle");
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState("");
  const [faceStatus, setFaceStatus] = useState("idle");
  const [faceSnapshot, setFaceSnapshot] = useState<FaceDetectionSnapshot | null>(null);
  const [eyeStatus, setEyeStatus] = useState("idle");
  const [eyeSnapshot, setEyeSnapshot] = useState<EyeMetricsSnapshot | null>(null);
  const blinkStateRef = useRef<"open" | "closed">("open");
  const blinkStartTimeRef = useRef<number | null>(null);
  const lastBlinkAtRef = useRef<number>(0);
  const [blinkCountLive, setBlinkCountLive] = useState(0);
  const [eyeOpennessHistory, setEyeOpennessHistory] = useState<number[]>([]);
  const [attentionHistory, setAttentionHistory] = useState<number[]>([]);
  const [blinkRateHistory, setBlinkRateHistory] = useState<number[]>([]);
  const [closureBurdenHistory, setClosureBurdenHistory] = useState<number[]>([]);
  const lastEyeTrendSampleAtRef = useRef(0);
  const lastDerivedTrendSampleAtRef = useRef(0);
  const blinkEventTimesRef = useRef<number[]>([]);
  const closureDurationsRef = useRef<number[]>([]);
  const longClosureTimesRef = useRef<number[]>([]);
  const closureSampleStatesRef = useRef<boolean[]>([]);

  const latestSnapshotRef = useRef<{ at: number; snapshot: EyeMetricsSnapshot } | null>(null);
  const lastSnapshotStateAtRef = useRef(0);
  const [signalQuality, setSignalQuality] = useState<SignalQuality>("poor");
  const lastFaceSeenAtRef = useRef<number>(0);
  const lastValidEyeAtRef = useRef<number>(0);
  const recentEyeValidityRef = useRef<boolean[]>([]);
  const lastValidAttentionScoreRef = useRef<number>(84);
  const [panelsOpen, setPanelsOpen] = useState<PanelState>({
    graphs: false,
  });
  // Records and scores gaze for an ordinary sit. The optional Gaze test swaps
  // in its own recorder (see `trial` below).
  const [recorder] = useState(() => new GazeRecorder());
  const [gazeReady, setGazeReady] = useState(false);
  const eyelidsRef = useRef(new EyelidState());
  // Debug panel only.
  const [debugGaze, setDebugGaze] = useState<{
    summary: GazeSummary | null;
    drift: ReturnType<GazeRecorder["drift"]>;
  }>({ summary: null, drift: null });

  // --- Camera setup before the sit ---
  // "position": a mirror view with one hint at a time.
  // "flame": mirror gone, flame up, resting gaze is measured.
  // The two never overlap: people look at themselves when they can see
  // themselves, which would teach the tracker the wrong place.
  const [setupStep, setSetupStep] = useState<"position" | "flame">("position");
  const [setupHint, setSetupHint] = useState<string | null>("Getting the camera ready…");
  const [setupSlow, setSetupSlow] = useState(false);
  // Begin stays locked until the camera can see the person.
  const [inFrame, setInFrame] = useState(false);
  // The tracker has sent nothing for a long time, e.g. on a slow connection.
  const [checkStalled, setCheckStalled] = useState(false);
  // Set once the flame has finished fading in; frames before that don't count.
  const flameShownAtRef = useRef(Infinity);
  const startingRef = useRef(false);

  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [phaseIndex, setPhaseIndex] = useState(0);
  const [phaseSecondsLeft, setPhaseSecondsLeft] = useState(
    script[0]?.durationSec ?? 0
  );
  const [sessionComplete, setSessionComplete] = useState(false);
  // Summary is held back for a ~2.5s "afterglow" — the closing gong needs
  // to breathe against the dissolving visual, not against the bright summary
  // card. sessionComplete triggers save/gong/fade-out; showSummary swaps the
  // UI once the gong has been given room to speak.
  const [showSummary, setShowSummary] = useState(false);
  // True on the user's very first sit — used for one-time teaching whispers
  // (the tone vocabulary for eyes open/close). Captured once on page load.
  const [isFirstSit] = useState(() => loadHistory().length === 0);
  const [saved, setSaved] = useState(false);
  // Seconds of session actually elapsed when it ended — full duration on a
  // natural finish, partial on "end early". This is what gets persisted, so
  // an early end never records an 11-minute session.
  const elapsedAtEndRef = useRef(0);
  const completionHandledRef = useRef(false);
  // The record as last saved, whether finished or not.
  const completedRecordRef = useRef<SessionRecord | null>(null);
  const [settings] = useState<SessionSettings>(defaultSessionSettings);

  const [attentionScore, setAttentionScore] = useState(84);
  const [avgDrift, setAvgDrift] = useState(1.1);
  const [avgRecovery, setAvgRecovery] = useState(0.9);

  useEffect(() => {
    lastValidAttentionScoreRef.current = attentionScore;
  }, [attentionScore]);

  const isDebugMode = useMemo(
    () => new URLSearchParams(window.location.search).get("debug") === "true",
    []
  );

  const [trial, setTrial] = useState<SessionGazeTrial | null>(null);
  const [trialReady, setTrialReady] = useState(false);
  const [seekVersion, setSeekVersion] = useState(0);
  const liveContext = useRef({ trial, isRunning, sessionComplete });

  const scrubToElapsed = useCallback(
    (targetElapsed: number) => {
      (trial ?? recorder).seek();
      setSeekVersion(n => n + 1);
      let acc = 0;
      for (let i = 0; i < script.length; i++) {
        const phase = script[i];
        if (acc + phase.durationSec >= targetElapsed || i === script.length - 1) {
          setPhaseIndex(i);
          setPhaseSecondsLeft(Math.max(1, Math.round(phase.durationSec - (targetElapsed - acc))));
          return;
        }
        acc += phase.durationSec;
      }
    },
    [script, trial, recorder]
  );

  const currentPhase: SessionPhase | undefined = script[phaseIndex];

  const totalSecondsLeft = useMemo(() => {
    const remainingAfterCurrent = script
      .slice(phaseIndex + 1)
      .reduce((sum, phase) => sum + phase.durationSec, 0);

    return phaseSecondsLeft + remainingAfterCurrent;
  }, [phaseIndex, phaseSecondsLeft, script]);

  const elapsedSeconds = Math.max(0, totalDuration - totalSecondsLeft);
  const overallProgress = totalDuration === 0 ? 0 : elapsedSeconds / totalDuration;

  const isSettlePhase = currentPhase?.visualMode === "settle";
  const isGazePhase = currentPhase?.visualMode === "gaze";
  const isBodyPhase = currentPhase?.visualMode === "body";
  const isBreathPhase = currentPhase?.visualMode === "breath";
  const isEyesClosedPhase = currentPhase?.visualMode === "eyesClosed";
  const isIntegratePhase = currentPhase?.visualMode === "integrate";
  const activeRecorder = trial ?? recorder;
  const trackerFailed = eyeStatus === "error";
  const inSetup = !!cameraStream && !isRunning && !sessionComplete && !trackerFailed;
  const positioning = inSetup && setupStep === "position";
  const aligning = inSetup && setupStep === "flame";
  const setupReady = trial ? trialReady : gazeReady;
  // Where the check cannot run at all (no camera, or the tracker won't load),
  // the sit is still allowed. A refused permission is not one of those cases.
  const cannotCheck = cameraStream ? trackerFailed || checkStalled : cameraState === "error";
  const canBegin = trial ? trialReady : cannotCheck || (inSetup && inFrame);
  const showDiya = (isRunning && isGazePhase) || aligning;
  const flameRound = getFlameRound(currentPhase, phaseSecondsLeft);
  const roundId = isRunning && isGazePhase ? currentPhase.id : "";
  useLayoutEffect(() => {
    liveContext.current = { trial, isRunning, sessionComplete };
  }, [trial, isRunning, sessionComplete]);
  useLayoutEffect(() => {
    // The Gaze test stops its clock while the tab is hidden. In a normal sit,
    // looking at another tab is simply time not spent with the flame.
    const sync = () => activeRecorder.setRound(
      roundId, !!cameraStream && !isPaused && !(trial && document.hidden), performance.now());
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, [activeRecorder, trial, roundId, isPaused, seekVersion, cameraStream]);

  // Opens the measuring window once the flame has fully faded in (2.4s).
  useEffect(() => {
    flameShownAtRef.current = aligning ? performance.now() + 2600 : Infinity;
    setSetupSlow(false);
    if (!aligning || setupReady) return;
    const id = window.setTimeout(() => setSetupSlow(true), 14_000);
    return () => window.clearTimeout(id);
  }, [aligning, setupReady]);

  // Start pre-darkening only in the last 3s of the final exhale so the
  // backdrop's 2.4s fade completes as the diya begins its own 2.4s bloom-in.
  // The flame arrives INTO darkness instead of appearing after darkness.
  const isLastBreathClosing =
    currentPhase?.id === "breath-10-out" && phaseSecondsLeft <= 3;
  const wantsBlackBackdrop = !showSummary && (
    showDiya || isEyesClosedPhase || isLastBreathClosing || isIntegratePhase);

  // Stops all media tracks safely when camera is disconnected/unmounted.
  const stopCameraStream = (stream: MediaStream | null) => {
    if (!stream) return;
    stream.getTracks().forEach((track) => track.stop());
  };

  const disableCamera = () => {
    cameraRequest.current++;
    stopCameraStream(cameraStream);
    setCameraStream(null);
    setCameraState("idle");
    setCameraError("");
    setFaceStatus("idle");
    setFaceSnapshot(null);
    setEyeStatus("idle");
    setEyeSnapshot(null);
    blinkStateRef.current = "open";
    blinkStartTimeRef.current = null;
    lastBlinkAtRef.current = 0;
    lastFaceSeenAtRef.current = 0;
    lastValidEyeAtRef.current = 0;
    recentEyeValidityRef.current = [];
    lastValidAttentionScoreRef.current = 84;
    blinkEventTimesRef.current = [];
    closureDurationsRef.current = [];
    longClosureTimesRef.current = [];
    closureSampleStatesRef.current = [];
    setBlinkCountLive(0);
    setEyeOpennessHistory([]);
    setAttentionHistory([]);
    setBlinkRateHistory([]);
    setClosureBurdenHistory([]);
    setSignalQuality("poor");
    lastEyeTrendSampleAtRef.current = 0;
    lastDerivedTrendSampleAtRef.current = 0;
    // Camera off means the resting gaze has to be measured again, unless a sit
    // is under way and its rounds still need it for scoring.
    if (!liveContext.current.isRunning) recorder.recalibrate();
    eyelidsRef.current.reset();
    setGazeReady(false);
    setSetupStep("position");
    setSetupHint("Getting the camera ready…");
    latestSnapshotRef.current = null;
  };

  // Requests webcam access and stores stream state for preview/detection loops.
  const cameraRequest = useRef(0);
  useEffect(() => () => { cameraRequest.current++; }, []);
  const enableCamera = async () => {
    if (cameraStream) return;
    const request = ++cameraRequest.current;

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraState("error");
      setCameraError("Camera is not supported in this browser.");
      return;
    }

    try {
      setCameraState("requesting");
      setCameraError("");

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });

      if (request !== cameraRequest.current) {
        stopCameraStream(stream);
        return;
      }
      // Unplugged or taken by another app: say so instead of measuring nothing.
      stream.getVideoTracks()[0]?.addEventListener("ended", () => {
        if (request !== cameraRequest.current) return;
        disableCamera();
        setCameraError("Camera disconnected.");
      });
      setCameraStream(stream);
      setCameraState("granted");
    } catch (error) {
      if (request !== cameraRequest.current) return;
      console.error("Camera access failed:", error);

      if (error instanceof DOMException && error.name === "NotAllowedError") {
        setCameraState("denied");
        setCameraError("Camera access is off. Allow it in your browser’s site settings, then try again.");
        return;
      }

      if (error instanceof DOMException && error.name === "NotFoundError") {
        setCameraState("error");
        setCameraError("No camera was found.");
        return;
      }

      setCameraState("error");
      setCameraError("Couldn’t open the camera. Another app may be using it.");
    }
  };
  // Blink event state machine with duration + debounce filtering.
  // Input: current eye state from landmarks. Output: increments blink counter on valid transitions.
  const processBlinkState = useCallback((eyeState: "open" | "closed") => {
    const now = performance.now();
    const previousState = blinkStateRef.current;

    if (eyeState === previousState) {
      return;
    }

    if (eyeState === "closed") {
      blinkStateRef.current = "closed";
      blinkStartTimeRef.current = now;
      return;
    }

    if (eyeState === "open" && previousState === "closed") {
      const blinkStart = blinkStartTimeRef.current;
      const closedDuration = blinkStart ? now - blinkStart : 0;
      const msSinceLastBlink = now - lastBlinkAtRef.current;

      blinkStateRef.current = "open";
      blinkStartTimeRef.current = null;

      const validDuration = closedDuration >= 40 && closedDuration <= 500;
      const debounced = msSinceLastBlink >= 120;

      if (validDuration && debounced) {
        lastBlinkAtRef.current = now;
        blinkEventTimesRef.current = [...blinkEventTimesRef.current, now].slice(-24);
        closureDurationsRef.current = [...closureDurationsRef.current, closedDuration].slice(-24);
        setBlinkCountLive((count) => count + 1);
        return;
      }

      const longClosure = closedDuration > 500 && closedDuration <= 4000;

      if (longClosure) {
        longClosureTimesRef.current = [...longClosureTimesRef.current, now].slice(-24);
        closureDurationsRef.current = [...closureDurationsRef.current, closedDuration].slice(-24);
      }
    }
  }, []);

  // Preload/cleanup audio assets once for this page lifecycle.
  useEffect(() => {
    const audioController = audioRef.current;
    audioController.preload();
    void keepMediaOffline();

    return () => {
      audioController.cleanup();
    };
  }, []);

  // Synchronizes ambient audio with phase changes while session runs.
  useEffect(() => {
    audioRef.current.syncPhase({
      phase: currentPhase,
      previousPhaseId: previousPhaseIdRef.current,
      isRunning,
      isPaused,
      settings,
    });

    previousPhaseIdRef.current = currentPhase?.id;
  }, [currentPhase, isRunning, isPaused, settings]);

  // Plays closing cue and returns viewport to top when session ends.
  // The summary card is held back ~2.5s (via showSummary) so the gong rings
  // over the fading integrate visual, not over a bright text-heavy card.
  useEffect(() => {
    if (!sessionComplete) return;
    audioRef.current.fadeOutAmbient();
    audioRef.current.playEndGong(settings);
    window.scrollTo({ top: 0, behavior: "auto" });
    const id = window.setTimeout(() => setShowSummary(true), 2500);
    return () => window.clearTimeout(id);
  }, [sessionComplete, settings]);

  // Writes the sit to this device. Safe to call again as a sit goes on: it keeps
  // one ID, so a later save replaces the earlier one.
  const saveSit = (elapsed: number) => {
    // A sit stopped within its first minute is a false start, not practice.
    if (elapsed < MIN_SAVED_SECONDS) return;
    const gaze = recorder.summary(performance.now());
    const previous = completedRecordRef.current;
    const record: SessionRecord = {
      id: previous?.id ?? crypto.randomUUID(),
      date: previous?.date ?? new Date().toISOString(),
      // True elapsed time — partial when the session was ended early.
      durationMin: Number((elapsed / 60).toFixed(1)),
      feeling: "",
      // Left out, not zero, when there was no camera or it couldn't see enough:
      // "not measured" must never look like "not steady".
      ...(gaze && {
        blinkCount: gaze.blinks,
        avgDrift,
        avgRecovery,
        longestGazeSec: gaze.longest,
        totalStillnessSec: gaze.total,
        blinkRateDuringGaze: gaze.blinksPerMinute,
        gazeStabilitySamples: gaze.samples,
      }),
    };

    const unlocked = detectNewlyUnlocked(loadHistory().filter(sit => sit.id !== record.id), record);
    if (unlocked.length > 0) record.newMilestones = unlocked;

    completedRecordRef.current = record;
    saveSession(accountId, record);
  };

  // A sit can also end without "end early": the tab closes, the phone locks, or
  // a back swipe leaves the page. Save what was done as it happens. If the
  // person comes back, the finished sit replaces this copy.
  const saveUnfinishedRef = useRef(() => {});
  useLayoutEffect(() => {
    saveUnfinishedRef.current = () => {
      if (isRunning && !trial) saveSit(elapsedSeconds);
    };
  });
  useEffect(() => {
    const onHide = () => { if (document.hidden) saveUnfinishedRef.current(); };
    const onLeave = () => saveUnfinishedRef.current();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onLeave);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onLeave);
      onLeave();
    };
  }, []);

  // Session completion: release the camera and auto-save the record
  // immediately — closing the tab on the summary screen must never lose a
  // completed session. "Done" only patches the optional note in afterwards.
  useEffect(() => {
    if (!sessionComplete) return;
    if (completionHandledRef.current) return; // once-guard (StrictMode re-runs)
    completionHandledRef.current = true;

    if (!trial) saveSit(elapsedAtEndRef.current);
    disableCamera();
    void syncHistory(accountId).catch(() => {});
  }, [sessionComplete]);



  // Core phase timer: advances script phases at 1-second cadence.
  // Halts when isPaused — the user can resume without losing position.
  useEffect(() => {
    if (!isRunning || isPaused || !currentPhase) return;

    const interval = window.setInterval(() => {
      setPhaseSecondsLeft((prev) => {
        if (prev > 1) return prev - 1;

        const nextIndex = phaseIndex + 1;
        if (nextIndex >= script.length) {
          window.clearInterval(interval);
          elapsedAtEndRef.current = totalDuration;
          setIsRunning(false);
          setSessionComplete(true);
          return 0;
        }

        setPhaseIndex(nextIndex);
        return script[nextIndex].durationSec;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [isRunning, isPaused, phaseIndex, currentPhase, script, totalDuration]);

  // Live numbers for the debug panel. The saved record is scored separately, once,
  // when the sit ends.
  useEffect(() => {
    if (!isDebugMode || !cameraStream || !isRunning || !isGazePhase) return;
    const id = window.setInterval(() => setDebugGaze({
      summary: activeRecorder.summary(performance.now()), drift: activeRecorder.drift(),
    }), 1000);
    return () => window.clearInterval(id);
  }, [isDebugMode, cameraStream, isRunning, isGazePhase, activeRecorder]);

  // Setup hints, one at a time. Moves on by itself once things look good.
  useEffect(() => {
    if (!positioning) return;
    const canvas = document.createElement("canvas");
    canvas.width = 32;
    canvas.height = 24;
    const pen = canvas.getContext("2d", { willReadFrequently: true });
    const steady = new SteadyHint();
    let goodSince: number | null = null;
    const id = window.setInterval(() => {
      const video = sessionVideoRef.current;
      const seen = latestSnapshotRef.current;
      if (!video || video.readyState < 2 || !seen) return; // still loading
      const now = performance.now();
      let light: number | null = null;
      if (pen) {
        pen.drawImage(video, 0, 0, 32, 24);
        const { data } = pen.getImageData(0, 0, 32, 24);
        let sum = 0;
        for (let i = 0; i < data.length; i += 4) sum += data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
        light = sum / (data.length / 4);
      }
      const hint = steady.next(now, framingHint(now - seen.at < 1000 ? seen.snapshot : null, light));
      setSetupHint(hint);
      goodSince = hint === null ? goodSince ?? now : null;
      if (goodSince !== null && now - goodSince >= 2500) setSetupStep("flame");
    }, 200);
    return () => window.clearInterval(id);
  }, [positioning]);

  // Is the person in the picture? Checked all the way until Begin, so walking
  // away locks it again. Short waits keep one odd frame from flipping it.
  useEffect(() => {
    if (!inSetup) return;
    const started = performance.now();
    let current = false;
    let changedSince: number | null = null;
    const id = window.setInterval(() => {
      const now = performance.now();
      const seen = latestSnapshotRef.current;
      setCheckStalled(!seen && now - started > 25_000);
      const visible = !!seen && now - seen.at < 1000 && faceInFrame(seen.snapshot);
      if (visible === current) { changedSince = null; return; }
      changedSince ??= now;
      if (now - changedSince < (visible ? 400 : 800)) return;
      current = visible;
      changedSince = null;
      setInFrame(visible);
    }, 200);
    return () => {
      window.clearInterval(id);
      setInFrame(false);
      setCheckStalled(false);
    };
  }, [inSetup]);

  useEffect(() => {
    attachStreamToVideo(sessionVideoRef.current, cameraStream);

    return () => {
      attachStreamToVideo(sessionVideoRef.current, null);
    };
  }, [cameraStream]);

  useEffect(() => {
    return () => {
      stopCameraStream(cameraStream);
    };
  }, [cameraStream]);

  // Initializes face detector when camera stream becomes available.
  useEffect(() => {
    let cancelled = false;

    const initFaceDetector = async () => {
      if (!cameraStream) return;

      try {
        setFaceStatus("loading");
        await faceDetectorRef.current.init();

        if (!cancelled) {
          setFaceStatus("ready");
        }
      } catch (error) {
        console.error("Face detector init failed:", error);
        if (!cancelled) {
          setFaceStatus("error");
        }
      }
    };

    initFaceDetector();

    return () => {
      cancelled = true;
    };
  }, [cameraStream]);

  // Initializes landmark model used for eye openness and blink state.
  useEffect(() => {
    let cancelled = false;

    const initFaceLandmarker = async () => {
      if (!cameraStream) return;

      try {
        setEyeStatus("loading");
        await faceLandmarkerRef.current.init();

        if (!cancelled) {
          setEyeStatus("ready");
        }
      } catch (error) {
        console.error("Face landmarker init failed:", error);
        if (!cancelled) {
          setEyeStatus("error");
        }
      }
    };

    initFaceLandmarker();

    return () => {
      cancelled = true;
    };
  }, [cameraStream]);

  // Frame loop for face presence/centering status updates.
  useEffect(() => {
    if (!cameraStream) return;

    let cancelled = false;

    // Only feeds signal quality and debug status, so a few checks a second are
    // plenty; the landmark loop below does the measuring.
    const tick = () => {
      if (cancelled) return;

      const activeVideo = sessionVideoRef.current;

      if (activeVideo) {
        let snapshot: FaceDetectionSnapshot | null = null;
        try {
          snapshot = faceDetectorRef.current.detect(activeVideo);
        } catch (error) {
          console.error("Face detection failed:", error);
        }

        if (snapshot) {
          setFaceSnapshot(snapshot);

          if (!snapshot.facePresent) {
            setFaceStatus("no face");
          } else {
            lastFaceSeenAtRef.current = performance.now();

            if (snapshot.centered) {
              setFaceStatus("face centered");
            } else {
              setFaceStatus("face detected");
            }
          }
        }
      }

    };

    const id = window.setInterval(tick, 250);

    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [cameraStream]);
  // Frame loop for eye landmarks, blink state updates, and eye-trend sampling.
  useEffect(() => {
    if (!cameraStream) return;

    let frameId = 0;
    let cancelled = false;

    const video = sessionVideoRef.current;
    if (!video) return;
    let failures = 0;
    const freshCallbacks = typeof video.requestVideoFrameCallback === "function";
    function schedule() {
      frameId = freshCallbacks ? video!.requestVideoFrameCallback(tick) : window.requestAnimationFrame(tick);
    }
    const tick = () => {
      if (cancelled) return;

      const activeVideo = sessionVideoRef.current;

      if (activeVideo) {
        // One bad frame must not end tracking for the rest of the sit.
        let snapshot: EyeMetricsSnapshot | null = null;
        try {
          snapshot = faceLandmarkerRef.current.detect(activeVideo);
          failures = 0;
        } catch (error) {
          if (++failures === 1) console.error("Landmark detection failed:", error);
          if (failures === 30) setEyeStatus("error");
        }

        const context = liveContext.current;
        const now = performance.now();
        const active = context.trial ?? recorder;
        if (!context.trial || (freshCallbacks && !document.hidden)) {
          const gaze = measurement(snapshot);
          if (context.isRunning) {
            active.sample(now, gaze);
          } else if (!context.sessionComplete && !active.ready && now >= flameShownAtRef.current) {
            active.calibrateFrame(now, gaze);
            if (active.ready) {
              if (context.trial) setTrialReady(true);
              else setGazeReady(true);
            }
          }
        }
        if (snapshot) {
          latestSnapshotRef.current = { at: now, snapshot };
          // Re-rendering the whole page for every camera frame would compete
          // with the flame for the same thread.
          if (now - lastSnapshotStateAtRef.current >= 200) {
            lastSnapshotStateAtRef.current = now;
            setEyeSnapshot(snapshot);
          }

          const opennessIsValid =
            snapshot.facePresent && isPlausibleEyeOpenness(snapshot.eyeOpenAvg);

          recentEyeValidityRef.current.push(opennessIsValid);
          if (recentEyeValidityRef.current.length > 24) {
            recentEyeValidityRef.current = recentEyeValidityRef.current.slice(-24);
          }

          if (!snapshot.facePresent) {
            blinkStateRef.current = "open";
            blinkStartTimeRef.current = null;
            setEyeStatus("no landmarks");
          } else {
            lastValidEyeAtRef.current = performance.now();
            const eyelids = eyelidsRef.current.next(now, snapshot.earAvg);
            processBlinkState(eyelids);

            if (now - lastEyeTrendSampleAtRef.current >= 120) {
              lastEyeTrendSampleAtRef.current = now;

              if (opennessIsValid) {
                setEyeOpennessHistory((prev) => {
                  const next = [...prev, snapshot.eyeOpenAvg];
                  return next.slice(-60);
                });

                const closedNow = eyelids === "closed";
                closureSampleStatesRef.current = [
                  ...closureSampleStatesRef.current,
                  closedNow,
                ].slice(-120);
              }
            }

            if (!opennessIsValid) {
              setEyeStatus("signal noisy");
            } else if (eyelids === "closed") {
              setEyeStatus("blink");
            } else {
              setEyeStatus("eyes detected");
            }
          }
        }
      }

      schedule();
    };

    schedule();

    return () => {
      cancelled = true;
      if (freshCallbacks) video.cancelVideoFrameCallback(frameId);
      else window.cancelAnimationFrame(frameId);
    };
  }, [cameraStream, recorder, processBlinkState]);


  useEffect(() => {
    if (!cameraStream) {
      setSignalQuality("poor");
      return;
    }

    const interval = window.setInterval(() => {
      const now = performance.now();
      const faceRecent = now - lastFaceSeenAtRef.current <= 1000;
      const eyeRecent = now - lastValidEyeAtRef.current <= 800;
      const samples = recentEyeValidityRef.current;
      const validCount = samples.filter(Boolean).length;
      const totalCount = samples.length || 1;
      const validRatio = validCount / totalCount;
      const missedRatio = 1 - validRatio;

      const recentValidOpennessValues = eyeOpennessHistory
        .slice(-8)
        .filter((value) => isPlausibleEyeOpenness(value));

      const opennessRecentValid = recentValidOpennessValues.length >= 3;

      setSignalQuality(
        deriveSignalQuality({
          faceRecent,
          eyeRecent,
          validRatio,
          missedRatio,
          opennessRecentValid,
        })
      );
    }, 250);

    return () => {
      window.clearInterval(interval);
    };
  }, [cameraStream, eyeOpennessHistory]);
  useEffect(() => {
    if (!isRunning) return;

    const interval = window.setInterval(() => {
      const now = performance.now();

      const recentBlinkTimes = blinkEventTimesRef.current.filter(
        (time) => now - time <= 20000
      );
      blinkEventTimesRef.current = blinkEventTimesRef.current.filter(
        (time) => now - time <= 120000
      );

      longClosureTimesRef.current = longClosureTimesRef.current.filter(
        (time) => now - time <= 120000
      );

      const recentClosureSamples = closureSampleStatesRef.current.slice(-120);
      const closedSampleCount = recentClosureSamples.filter(Boolean).length;
      const closureBurden =
        recentClosureSamples.length === 0
          ? 0
          : (closedSampleCount / recentClosureSamples.length) * 100;

      const blinkRatePerMinuteWindow = recentBlinkTimes.length * 3;

      setBlinkRateHistory((prev) => {
        const next = [...prev, blinkRatePerMinuteWindow];
        return next.slice(-60);
      });

      setClosureBurdenHistory((prev) => {
        const next = [...prev, Number(closureBurden.toFixed(1))];
        return next.slice(-60);
      });
    }, 1000);

    return () => {
      window.clearInterval(interval);
    };
  }, [isRunning]);
  useEffect(() => {
    return () => {
      faceDetectorRef.current.close();
    };
  }, []);

  useEffect(() => {
    return () => {
      faceLandmarkerRef.current.close();
    };
  }, []);

  // Keeps the display awake while a sit is running. The browser drops the lock
  // whenever the tab is hidden, so take it again on return.
  useEffect(() => {
    if (!isRunning) return;
    let ended = false;
    let lock: WakeLockSentinel | null = null;
    const hold = async () => {
      if (document.hidden) return;
      try {
        const next = (await navigator.wakeLock?.request("screen")) ?? null;
        if (ended) void next?.release().catch(() => {});
        else lock = next;
      } catch {
        // Unsupported or denied — the sit still works.
      }
    };
    void hold();
    const onVisible = () => void hold();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      ended = true;
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release().catch(() => {});
    };
  }, [isRunning]);


  const handleStart = async () => {
    if (!canBegin || sessionComplete || isRunning || startingRef.current) return;
    startingRef.current = true;
    audioRef.current.unlock(); // must stay first: phones only allow this within the tap

    setSaved(false);
    setIsPaused(false);

    // Fresh run: clear completion bookkeeping from any previous attempt.
    elapsedAtEndRef.current = 0;
    completedRecordRef.current = null;

    setIsRunning(true);
    startingRef.current = false;
    await audioRef.current.playStartGong(settings);
  };

  const handleTogglePause = () => {
    if (!isRunning) return;
    setIsPaused((prev) => !prev);
  };

  // Ends the session early — records the true elapsed time and routes the
  // user to the summary screen. Used when life interrupts.
  const handleEndEarly = () => {
    if (!isRunning) return;
    elapsedAtEndRef.current = elapsedSeconds;
    setIsRunning(false);
    setIsPaused(false);
    setSessionComplete(true);
  };

  const handleDone = (note: string) => {
    if (saved) return;
    setSaved(true);
    const record = completedRecordRef.current;
    if (record && note.trim()) {
      saveSessionNote(accountId, record.id, note.trim());
      void syncHistory(accountId).catch(() => {});
    }
    navigate("/record", { replace: true });
  };

  const togglePanel = (key: keyof PanelState) => {
    setPanelsOpen((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const bodyCue = isBodyPhase ? getBodyCue(phaseSecondsLeft) : "";
  const bodyRegionLabel =
    isBodyPhase && currentPhase?.bodyRegion
      ? BODY_REGION_LABELS[currentPhase.bodyRegion]
      : "";

  const primaryInstruction = positioning ? (setupHint ?? "Looks good.")
    : aligning ? (!inFrame && !checkStalled ? "Bring your face into view." : setupReady ? "Ready" : "Look at the flame.") : !isRunning && !sessionComplete ? "Place your screen at eye level." : sessionComplete
    ? ""
    : isBodyPhase || isGazePhase || isEyesClosedPhase || isIntegratePhase
    ? ""
    : isBreathPhase
    ? (currentPhase?.breathAction === "inhale" ? "Inhale" : "Exhale")
    : currentPhase?.instruction ?? "";

  // One cross-fade rhythm for ALL session text: 550ms out, swap, 550ms in
  // (1.1s total). Gentle enough that nothing flashes, quick enough that a
  // 4s inhale still shows its cue for most of the phase.
  const TEXT_FADE_HALF_MS = 550;
  const { displayed: shownBodyCue, opacity: bodyCueOpacity } = useCrossFadeText(
    bodyCue,
    TEXT_FADE_HALF_MS
  );
  const { displayed: shownBodyRegionLabel, opacity: bodyRegionLabelOpacity } =
    useCrossFadeText(bodyRegionLabel, TEXT_FADE_HALF_MS);
  const { displayed: shownPrimaryInstruction, opacity: primaryInstructionOpacity } =
    useCrossFadeText(primaryInstruction, TEXT_FADE_HALF_MS);

  const liveBlinkRatePerMinute = useMemo(() => {
    if (blinkRateHistory.length === 0) return 0;
    return blinkRateHistory[blinkRateHistory.length - 1];
  }, [blinkRateHistory]);

  const closureBurdenPercent = useMemo(() => {
    if (closureBurdenHistory.length === 0) return 0;
    return closureBurdenHistory[closureBurdenHistory.length - 1];
  }, [closureBurdenHistory]);

  // Recomputed on each 1s closure-history tick; reading the clock here is
  // intentional — the value is a rolling 30s window, not pure derived state.
  const recentLongClosures = useMemo(() => {
    // eslint-disable-next-line react-hooks/purity
    const now = performance.now();
    return longClosureTimesRef.current.filter((time) => now - time <= 30000).length;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closureBurdenHistory]);

  const validSignalCoveragePercent = useMemo(() => {
    const samples = recentEyeValidityRef.current;
    if (samples.length === 0) return 0;
    return (samples.filter(Boolean).length / samples.length) * 100;
  }, [eyeSnapshot, signalQuality]);

  const recentEyeOpennessWindow = useMemo(() => {
    return eyeOpennessHistory.slice(-20);
  }, [eyeOpennessHistory]);

  const eyeOpennessStd = useMemo(() => {
    return standardDeviation(recentEyeOpennessWindow);
  }, [recentEyeOpennessWindow]);

  const rawAttentionEstimate = useMemo(() => {
    const blinkPenalty = clamp(Math.max(0, liveBlinkRatePerMinute - 6) * 2.4, 0, 24);
    const closurePenalty = clamp(closureBurdenPercent * 1.35, 0, 34);
    const variabilityPenalty = clamp(eyeOpennessStd * 4200, 0, 18);
    const longClosurePenalty = clamp(recentLongClosures * 7, 0, 21);
    const coveragePenalty = clamp((100 - validSignalCoveragePercent) * 0.25, 0, 20);
    const qualityPenalty =
      signalQuality === "good" ? 0 : signalQuality === "fair" ? 6 : 12;

    return clamp(
      100 -
        blinkPenalty -
        closurePenalty -
        variabilityPenalty -
        longClosurePenalty -
        coveragePenalty -
        qualityPenalty,
      0,
      100
    );
  }, [
    liveBlinkRatePerMinute,
    closureBurdenPercent,
    eyeOpennessStd,
    recentLongClosures,
    validSignalCoveragePercent,
    signalQuality,
  ]);

  const liveEyeOpenness = eyeSnapshot?.facePresent ? eyeSnapshot.eyeOpenAvg : null;

  // Live heuristic attention estimate during gaze phases.
  useEffect(() => {
    if (!isRunning || !isGazePhase) {
      return;
    }

    const interval = window.setInterval(() => {
      if (recentEyeOpennessWindow.length < 6) {
        return;
      }

      if (signalQuality === "poor") {
        return;
      }

      setAttentionScore((previous) => {
        const blendWeight = signalQuality === "fair" ? 0.2 : 0.36;
        const nextDisplayed = Math.round(
          clamp(previous * (1 - blendWeight) + rawAttentionEstimate * blendWeight, 0, 100)
        );

        setAttentionHistory((prev) => {
          const next = [...prev, nextDisplayed];
          return next.slice(-60);
        });

        return nextDisplayed;
      });

      setAvgDrift(Number((closureBurdenPercent / 100).toFixed(2)));
      setAvgRecovery(
        Number((Math.max(0, 100 - validSignalCoveragePercent) / 100).toFixed(2))
      );
    }, 1000);

    return () => {
      window.clearInterval(interval);
    };
  }, [
    isRunning,
    isGazePhase,
    rawAttentionEstimate,
    signalQuality,
    blinkCountLive,
    closureBurdenPercent,
    validSignalCoveragePercent,
    recentEyeOpennessWindow,
    liveBlinkRatePerMinute,
  ]);


  return (
    // timeAware off: the session room is always the same room — the world
    // outside breathes with the day, the practice space doesn't.
    <MeditationBackground timeAware={false}>
      {/* Black backdrop for gaze phase — makes screen-blend on the diya
          video work perfectly (screen with black = pass-through). */}
      <div
        style={{
          position: "fixed",
          inset: 0,
          background: "#000",
          opacity: wantsBlackBackdrop ? 1 : 0,
          // Matches the diya's bloom-in duration so the two arrive together.
          transition: "opacity 2.4s ease-in-out",
          pointerEvents: "none",
          zIndex: 0,
        }}
      />
      <div
        className="page-shell mobile-stack session-room"
        style={{
          minHeight: "100dvh",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          padding: "20px 20px 32px",
          margin: "0 auto",
          position: "relative",
          zIndex: 1,
        }}
      >
        {trial && (isRunning || sessionComplete) && <SessionGazeReadout trial={trial} finished={showSummary} />}
        {showSummary ? (
          <ClosingScreen saved={saved} allowNote={!trial && elapsedSeconds >= MIN_SAVED_SECONDS} onDone={handleDone} />
        ) : (
          <>
            {/* In-session controls: pause + end-early, centred at the bottom. */}
            {isRunning && (
              <div
                className="session-controls"
                style={{
                  position: "fixed",
                  bottom: "calc(24px + env(safe-area-inset-bottom))",
                  right: "calc(24px + env(safe-area-inset-right))",
                  zIndex: 45,
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px",
                  alignItems: "flex-end",
                  pointerEvents: "auto",
                }}
              >
                <button
                  onClick={handleTogglePause}
                  aria-label={isPaused ? "Resume" : "Pause"}
                  style={{
                    background: "rgba(20, 16, 10, 0.65)",
                    border: "1px solid rgba(255,179,71,0.35)",
                    color: "rgba(245, 233, 218, 0.85)",
                    padding: "10px 28px",
                    borderRadius: "999px",
                    fontSize: "13px",
                    letterSpacing: "normal",
                    textTransform: "lowercase",
                    fontFamily: "inherit",
                    cursor: "pointer",
                    backdropFilter: "blur(8px)",
                    transition: "background 0.2s, color 0.2s, border-color 0.2s",
                    whiteSpace: "nowrap",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = "rgba(255,179,71,0.18)";
                    e.currentTarget.style.color = "rgba(255, 233, 200, 0.95)";
                    e.currentTarget.style.borderColor = "rgba(255,179,71,0.6)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = "rgba(20, 16, 10, 0.65)";
                    e.currentTarget.style.color = "rgba(245, 233, 218, 0.85)";
                    e.currentTarget.style.borderColor = "rgba(255,179,71,0.35)";
                  }}
                >
                  {isPaused ? "resume" : "pause"}
                </button>
                <button
                  onClick={handleEndEarly}
                  aria-label="End the sit early"
                  style={{
                    background: "transparent",
                    border: "none",
                    minHeight: "44px",
                    padding: "4px 12px",
                    color: "rgba(217, 203, 184, 0.72)",
                    fontSize: "14px",
                    textTransform: "lowercase",
                    fontFamily: "inherit",
                    cursor: "pointer",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.color = "rgba(245, 233, 218, 0.95)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.color = "rgba(217, 203, 184, 0.72)";
                  }}
                >
                  end early
                </button>
              </div>
            )}

            {/* Soft paused overlay — dims the screen and surfaces a quiet word. */}
            {isRunning && isPaused && (
              <div
                style={{
                  position: "fixed",
                  inset: 0,
                  background: "rgba(8, 6, 4, 0.62)",
                  backdropFilter: "blur(2px)",
                  zIndex: 38,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  pointerEvents: "none",
                  transition: "opacity 0.4s ease",
                }}
              >
                <div
                  style={{
                    fontSize: "15px",
                    letterSpacing: "0.4em",
                    paddingLeft: "0.4em",
                    textTransform: "uppercase",
                    color: "rgba(245, 233, 218, 0.7)",
                    fontFamily: '"Mukta", "DM Sans", sans-serif',
                    fontWeight: 300,
                  }}
                >
                  paused
                </div>
              </div>
            )}

            <div
              style={{
                width: "100%",
                maxWidth: "760px",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                textAlign: "center",
                minHeight: "78vh",
                justifyContent: "space-between",
                gap: "18px",
                paddingTop: "8px",
              }}
            >
              {/* Visual + text group. Text lives in a fixed-height slot at the
                  same position every phase; the visual centers in the space
                  below it — nothing shifts between phases. */}
              <div
                style={{
                  flex: 1,
                  width: "100%",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "flex-start",
                  // Anchor the text at the very top of the screen — it never
                  // competes with the visual, which centers in the space below.
                  paddingTop: "clamp(8px, 1.5vh, 16px)",
                }}
              >
                {/* --- Unified text slot ------------------------------------
                    One voice for the whole session: Mukta, one size
                    (clamp 24-30px), one tracking per case style. Hierarchy is
                    carried by WEIGHT only — primary cue w400, secondary w200.
                    No phase label row (removed: it was tiny and redundant).
                    Tracked text gets paddingLeft equal to the tracking so the
                    trailing letter-space doesn't skew centering. */}
                <div
                  className="session-words"
                  style={{
                    minHeight: "110px",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "flex-start",
                    gap: "14px",
                  }}
                >
                  {/* Body cue + region — same size, weight carries hierarchy. */}
                  <FadeWrapper active={isBodyPhase}>
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        gap: "12px",
                      }}
                    >
                      <div
                        style={{
                          fontSize: "clamp(24px, 2.6vw, 30px)",
                          fontFamily: '"Mukta", "DM Sans", sans-serif',
                          fontWeight: 400,
                          letterSpacing: "normal",
                          paddingLeft: 0,
                          textTransform: "none",
                          color: "rgba(245, 233, 218, 0.92)",
                          lineHeight: 1.3,
                          opacity: bodyCueOpacity,
                          transition: "opacity 0.55s ease",
                        }}
                      >
                        {shownBodyCue}
                      </div>
                      <div
                        style={{
                          fontSize: "clamp(24px, 2.6vw, 30px)",
                          fontFamily: '"Mukta", "DM Sans", sans-serif',
                          fontWeight: 400,
                          letterSpacing: "normal",
                          paddingLeft: 0,
                          textTransform: "none",
                          color: "#d4c3ad",
                          lineHeight: 1.3,
                          opacity: bodyRegionLabelOpacity,
                          transition: "opacity 0.55s ease",
                        }}
                      >
                        {shownBodyRegionLabel}
                      </div>
                    </div>
                  </FadeWrapper>

                  {/* Primary instruction — word cues (Inhale/Exhale) match the
                      body cue exactly; settle sentences keep sentence case. */}
                  <FadeWrapper active={!isBodyPhase && !!primaryInstruction}>
                    <div
                      style={{
                        fontSize: "clamp(24px, 2.6vw, 30px)",
                        fontFamily: '"Mukta", "DM Sans", sans-serif',
                        fontWeight: 400,
                        color: "rgba(245, 233, 218, 0.92)",
                        lineHeight: 1.45,
                        letterSpacing: "normal",
                        paddingLeft: 0,
                        textTransform: "none",
                        maxWidth: "30ch",
                        textAlign: "center",
                        opacity: primaryInstructionOpacity,
                        // Matches the useCrossFadeText half-duration — 550ms
                        // out, swap, 550ms in. Gentle without being sluggish.
                        transition: "opacity 0.55s ease",
                      }}
                    >
                      {shownPrimaryInstruction}
                    </div>
                  </FadeWrapper>

                  {/* Teaching whisper — first sit only, first gaze round only.
                      Teaches the tone vocabulary once; every later sit stays
                      silent here. */}
                  <TransientCue
                    active={isFirstSit && isRunning && currentPhase?.id === "gaze-1"}
                    text="Rest your gaze on the flame. A falling tone closes your eyes, a rising tone opens them."
                    visibleMs={9000}
                  />

                  {/* Open-awareness whisper — every sit. The one phase that
                      begins with nothing needs a single orienting line before
                      the silence takes over. */}
                  <TransientCue
                    active={isRunning && isIntegratePhase}
                    text="Close your eyes. A gong will mark the end."
                    visibleMs={6000}
                  />
                </div>
                {/* --- end text slot --- */}

                {/* Visual area — fills the space below the text slot and
                    centers the active visual so it sits in the same spot in
                    every phase. */}
                <div
                  style={{
                    flex: 1,
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                {/* Visual container — all layers stack absolutely at center via FadeWrappers
                    so cross-fades never push elements off-axis or overlap horizontally. */}
                <div
                  className="session-visual"
                  style={{
                    position: "relative",
                    width: "100%",
                    maxWidth: "620px",
                    // One stable minHeight across all phases so the container
                    // doesn't resize during cross-fades. Sized to the diya
                    // video's natural footprint so the layout doesn't feel
                    // sparse on wider screens.
                    minHeight: "clamp(280px, 42vh, 380px)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {/* The camera view. Shown as a mirror while getting into
                      position, then faded out and kept at one pixel: browsers
                      only deliver frames for a video that is on the page. */}
                  {(cameraStream || cameraState === "requesting") && (
                    <div className={`session-mirror session-mirror--${
                      positioning ? "position" : isRunning && isDebugMode ? "debug" : "hidden"
                    }${positioning && setupHint === null ? " session-mirror--good" : ""}`}>
                      <div className="session-mirror__glass">
                        <video ref={sessionVideoRef} aria-label="Your camera" aria-hidden={!positioning}
                          autoPlay muted playsInline />
                        <span className="session-mirror__outline" aria-hidden />
                      </div>
                      {/* Debug stats are kept behind ?debug=true only — pre-session
                          users see a clean preview, not a developer panel. */}
                      {isRunning && isDebugMode && (
                        <div
                          style={{
                            padding: "8px 10px",
                            fontSize: "11px",
                            color: "#F5E9DA",
                            textAlign: "left",
                            lineHeight: 1.45,
                            fontFamily: "monospace",
                          }}
                        >
                          <div>Camera: {cameraState}</div>
                          <div>Face: {faceStatus}</div>
                          {faceSnapshot?.facePresent && (
                            <div>
                              Conf: {Math.round(faceSnapshot.confidence * 100)}%
                              {faceSnapshot.centered ? " • centered" : " • off"}
                            </div>
                          )}
                          <div>Eyes: {eyeStatus}</div>
                          {eyeSnapshot?.facePresent && <div>Blinks: {blinkCountLive}</div>}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Single opacity transition, no nested FadeWrapper — otherwise
                      the wrapper's own opacity animation multiplies with this
                      one on breath→gaze and gaze→integrate, making the bloom
                      arrive muddier than a linear fade. The video element stays
                      mounted throughout; GazeFlame swaps to the next round's
                      footage in the dark of the eyes-closed hold. */}
                  <div
                    style={{
                      ...ABSOLUTE_CENTER_LAYER,
                      pointerEvents: "none",
                      ...(trial && showDiya ? { position: "fixed", inset: 0 } as const : {}),
                      opacity: showDiya ? 1 : 0,
                      transition: "opacity 2.4s ease-in-out",
                    }}
                  >
                    <div
                      style={{
                        position: "relative",
                        mixBlendMode: "screen",
                        lineHeight: 0,
                      }}
                    >
                      {/* Slow drifting warmth — keeps long gaze holds feeling alive
                          without competing with the flame. Two-layer setup so
                          the centering translate lives on the outer positioner
                          and the animation only pulses the inner glow (avoids
                          the "bloom stuck bottom-right" bug when the animation
                          hasn't yet applied its transform). */}
                      <div
                        aria-hidden
                        style={{
                          position: "absolute",
                          left: "50%",
                          top: "50%",
                          transform: "translate(-50%, -50%)",
                          width: "180%",
                          height: "180%",
                          pointerEvents: "none",
                        }}
                      >
                        <div
                          style={{
                            position: "absolute",
                            inset: 0,
                            borderRadius: "50%",
                            background:
                              "radial-gradient(circle, rgba(255,170,80,0.35) 0%, rgba(220,120,50,0.12) 35%, transparent 65%)",
                            filter: "blur(40px)",
                            animation: "gazeAmbientPulse 22s ease-in-out infinite",
                          }}
                        />
                      </div>
                      <GazeFlame
                        round={flameRound}
                        active={showDiya}
                        paused={isPaused || (!isRunning && !aligning)}
                        elapsedSec={(currentPhase?.durationSec ?? 0) - phaseSecondsLeft}
                        loop={aligning}
                      />
                    </div>
                  </div>

                  {/* No edge mask here — the figure must always be fully
                      visible, feet to head. */}
                  <FadeWrapper active={isBodyPhase} style={ABSOLUTE_CENTER_LAYER}>
                    <BodyGuideOverlay
                      activeRegion={currentPhase?.bodyRegion ?? "feet"}
                      phaseSecondsLeft={phaseSecondsLeft}
                    />
                  </FadeWrapper>

                  {/* Longer exit fade so the orb dissolves into the dark while
                      the diya blooms in — a true slow cross-fade rather than a
                      quick swap. */}
                  <FadeWrapper
                    active={isBreathPhase}
                    durationMs={1800}
                    style={ABSOLUTE_CENTER_LAYER}
                  >
                    <BreathGuide
                      action={currentPhase?.breathAction ?? "exhale"}
                      durationSec={currentPhase?.durationSec ?? 8}
                    />
                  </FadeWrapper>

                  <FadeWrapper active={!inSetup && (isSettlePhase || isIntegratePhase)} style={ABSOLUTE_CENTER_LAYER}>
                    <SettleHalo />
                  </FadeWrapper>

                  <FadeWrapper
                    active={isEyesClosedPhase || isIntegratePhase}
                    durationMs={1500}
                    style={ABSOLUTE_CENTER_LAYER}
                  >
                    <BrushstrokeEyes />
                  </FadeWrapper>
                </div>
                </div>
                {/* end visual area */}
              </div>{/* end centered group */}

              {isDebugMode && (
                <CollapsibleCard
                  title="Trend Graphs"
                  open={panelsOpen.graphs}
                  onToggle={() => togglePanel("graphs")}
                >
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                      gap: "10px",
                    }}
                  >
                    <TrendCard
                      title="Eye openness trend"
                      values={eyeOpennessHistory}
                      currentLabel={
                        liveEyeOpenness !== null ? `Current: ${liveEyeOpenness.toFixed(4)}` : "Current: —"
                      }
                      minLabel="0.000"
                      maxLabel="0.035"
                      minValue={0}
                      maxValue={0.035}
                    />

                    <TrendCard
                      title="Attention estimate trend"
                      values={attentionHistory}
                      currentLabel={`Current: ${attentionScore}`}
                      minLabel="0"
                      maxLabel="100"
                      minValue={0}
                      maxValue={100}
                      stroke="rgba(186, 216, 238, 0.9)"
                    />

                    <TrendCard
                      title="Blink rate trend"
                      values={blinkRateHistory}
                      currentLabel={`Current: ${liveBlinkRatePerMinute.toFixed(1)} / min`}
                      minLabel="0"
                      maxLabel="30"
                      minValue={0}
                      maxValue={30}
                      stroke="rgba(244, 196, 135, 0.92)"
                    />

                    <TrendCard
                      title="Closure burden trend"
                      values={closureBurdenHistory}
                      currentLabel={`Current: ${closureBurdenPercent.toFixed(1)}%`}
                      minLabel="0%"
                      maxLabel="100%"
                      minValue={0}
                      maxValue={100}
                      stroke="rgba(198, 214, 173, 0.92)"
                    />
                  </div>
                </CollapsibleCard>
              )}

              {!isRunning && !sessionComplete && (
                // With the flame up, the controls leave the layout so it sits
                // exactly where it will during the rounds.
                <div className={`session-start${aligning ? " session-start--flame" : ""}`}>
                  {positioning && (
                    <button type="button" className="session-setup-link" disabled={!inFrame} onClick={() => setSetupStep("flame")}>
                      Continue
                    </button>
                  )}
                  {aligning && (
                    <>
                      {setupSlow && <small role="status">{trial
                        ? "Hold still and keep looking at the flame, or check your position."
                        : "Hold still and keep looking at the flame, or just begin."}</small>}
                      <button type="button" className="session-setup-link" onClick={() => {
                        activeRecorder.recalibrate();
                        setGazeReady(false);
                        setTrialReady(false);
                        setSetupHint("Getting the camera ready…");
                        setSetupStep("position");
                      }}>
                        Check my position
                      </button>
                    </>
                  )}
                  {cameraStream && cannotCheck && !trial && (
                    <small role="status">The camera check couldn’t load. You can still begin, but this sit may not be measured.</small>
                  )}

                  {!cameraStream && !trial && (
                    <div className="session-camera-choice">
                      <button type="button" className="button-outline" disabled={cameraState === "requesting"}
                        onClick={() => void enableCamera()}>
                        {cameraState === "requesting" ? "Waiting for camera…" : "Enable camera"}
                      </button>
                      <small role="status">{cameraError ? `${cameraError}${cannotCheck ? " You can begin without it." : ""}`
                        : "Drishti checks you’re in view before you begin. Video stays on this device."}</small>
                    </div>
                  )}

                  {/* A tuning tool, not part of a normal sit: ?debug=true only. */}
                  {isDebugMode && !aligning && <label className="session-trial-toggle">
                    <input type="checkbox" checked={!!trial} disabled={cameraState === "requesting"}
                      onChange={e => {
                        setTrialReady(false);
                        if (e.target.checked) {
                          setTrial(new SessionGazeTrial());
                          void enableCamera();
                        } else {
                          setTrial(null);
                          disableCamera();
                        }
                      }} /> Gaze test
                  </label>}
                  {trial && !aligning && <small>{cameraError || (eyeStatus === "error" ? "Tracker could not load. Try again or turn off Gaze test."
                    : !("requestVideoFrameCallback" in HTMLVideoElement.prototype) ? "Use a current desktop browser to test gaze."
                    : "Test rounds stay in this tab. Turn off Gaze test to begin an ordinary sit.")}</small>}
                  {(cameraStream || trial || cannotCheck) && (
                    <button
                      className="button-outline"
                      disabled={!canBegin}
                      onClick={handleStart}
                    >
                      Begin
                    </button>
                  )}

                  {cameraStream && !trial && !aligning && (
                    <button type="button" className="session-setup-link" onClick={disableCamera}>
                      Turn off camera
                    </button>
                  )}
                  {!aligning && <SafetyNote className="session-safety" />}
                </div>
              )}
            </div>

            <div
              className={isDebugMode ? undefined : "session-progress"}
              style={{
                width: "100%",
                maxWidth: "760px",
                paddingTop: "10px",
                visibility: isRunning || isDebugMode ? undefined : "hidden",
              }}
            >
              <div
                style={{
                  width: "100%",
                  height: "2px",
                  borderRadius: "999px",
                  background: "rgba(255,255,255,0.06)",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width: "100%",
                    height: "100%",
                    borderRadius: "inherit",
                    background:
                      "linear-gradient(90deg, rgba(240,168,86,0.85), rgba(255,226,183,0.85))",
                    // scaleX animates on the compositor — no layout work per tick.
                    transform: `scaleX(${Math.max(0.02, overallProgress)})`,
                    transformOrigin: "left",
                    transition: isRunning
                      ? "transform 1s linear"
                      : "transform 0.35s ease",
                    boxShadow: "0 0 8px rgba(255,179,71,0.35)",
                    willChange: "transform",
                  }}
                />
              </div>

              {/* Debug scrubber — only visible at ?debug=true */}
              {isDebugMode && (
                <div style={{ marginTop: "12px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "rgba(255,255,255,0.35)", marginBottom: "4px", fontFamily: "monospace" }}>
                    <span>{Math.floor(elapsedSeconds / 60)}:{String(elapsedSeconds % 60).padStart(2, "0")}</span>

                    <span>{Math.floor(totalDuration / 60)}:{String(totalDuration % 60).padStart(2, "0")}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={totalDuration}
                    value={elapsedSeconds}
                aria-label="Session position"
                    onChange={(e) => scrubToElapsed(Number(e.target.value))}
                    style={{ width: "100%", accentColor: "#ffb347", cursor: "pointer" }}
                  />
                  <div style={{ display: "flex", fontSize: "10px", color: "rgba(255,255,255,0.2)", fontFamily: "monospace", marginTop: "2px", position: "relative", height: "14px" }}>
                    {(() => {
                      let acc = 0;
                      return script.map((phase, i) => {
                        const left = (acc / totalDuration) * 100;
                        acc += phase.durationSec;
                        return (
                          <span key={i} style={{ position: "absolute", left: `${left}%`, transform: "translateX(-50%)", whiteSpace: "nowrap" }}>
                            |
                          </span>
                        );
                      });
                    })()}
                  </div>
                  {/* Gaze tracking debug stats */}
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "rgba(255,179,71,0.7)", marginTop: "8px", fontFamily: "monospace" }}>
                    <span>streak: {debugGaze.summary?.streak ?? 0}s</span>
                    <span>longest: {debugGaze.summary?.longest ?? 0}s</span>
                    <span>stillness: {debugGaze.summary?.total ?? 0}s</span>
                    <span>readable: {debugGaze.summary?.readable ?? 0}s</span>
                    <span>blinks: {debugGaze.summary?.blinks ?? 0}</span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "rgba(180,220,160,0.6)", marginTop: "2px", fontFamily: "monospace" }}>
                    <span>
                      iris: {debugGaze.drift
                        ? `dx=${debugGaze.drift.dx.toFixed(3)} dy=${debugGaze.drift.dy.toFixed(3)}`
                        : "—"} (±{IRIS_TOLERANCE.toFixed(3)})
                    </span>
                    <span>
                      head: {debugGaze.drift
                        ? [debugGaze.drift.dyaw, debugGaze.drift.dpitch, debugGaze.drift.droll]
                            .map(a => `${(a * 180 / Math.PI).toFixed(1)}°`).join(" / ")
                        : "—"} (±{(HEAD_TOLERANCE * 180 / Math.PI).toFixed(1)}°)
                    </span>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </MeditationBackground>
  );
}
































