import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { SessionFaceLandmarker, type EyeMetricsSnapshot } from "../lib/faceLandmarks";
import { calibrate, ROUND, scoreMinute, type Frame, type Gaze } from "../lib/steadyMinute";
import diya from "../assets/brass-diya.webp";
import "./GazeTestPage.css";

type Phase = "idle" | "starting" | "calibrating" | "running" | "done";
function measurement(s: EyeMetricsSnapshot | null): Gaze | null {
  if (!s?.facePresent || !s.irisAvailable || !s.headPoseAvailable) return null;
  const gaze = { x: s.irisX, y: s.irisY, ear: s.earAvg, yaw: s.headYaw, pitch: s.headPitch, roll: s.headRoll };
  return Object.values(gaze).every(Number.isFinite) ? gaze : null;
}

export default function GazeTestPage() {
  const video = useRef<HTMLVideoElement>(null);
  const release = useRef<(() => void) | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [message, setMessage] = useState("");
  const [threshold, setThreshold] = useState(0.08);
  const [elapsed, setElapsed] = useState(0);
  const [base, setBase] = useState<Gaze | null>(null);
  const [frames, setFrames] = useState<Frame[]>([]);
  const [fresh, setFresh] = useState(false);
  const active = phase === "starting" || phase === "calibrating" || phase === "running";
  const score = base && scoreMinute(frames, base, threshold);

  useEffect(() => {
    function hidden() {
      if (!document.hidden || !release.current) return;
      release.current();
      setPhase("idle");
      setMessage("Test stopped when the tab was hidden. Start again when you’re ready.");
    }
    document.addEventListener("visibilitychange", hidden);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      release.current?.();
    };
  }, []);

  async function start() {
    const el = video.current;
    if (!el || release.current) return;
    let stopped = false, callback = 0, timer = 0;
    let stream: MediaStream | undefined;
    const detector = new SessionFaceLandmarker();
    const stop = () => {
      stopped = true;
      window.clearInterval(timer);
      if (callback) el.cancelVideoFrameCallback(callback);
      stream?.getTracks().forEach(track => track.stop());
      el.srcObject = null;
      detector.close();
      release.current = null;
    };
    release.current = stop;
    const fail = (text: string) => {
      if (stopped) return;
      stop();
      setPhase("idle");
      setMessage(text);
    };
    setPhase("starting");
    setElapsed(0);
    setFresh(false);
    setBase(null);
    setFrames([]);
    setMessage("");
    try {
      if (!navigator.mediaDevices?.getUserMedia || !el.requestVideoFrameCallback)
        throw new Error("Open this page in a current desktop browser over HTTPS or localhost.");
      stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
      if (stopped) { stream.getTracks().forEach(track => track.stop()); return; }
      stream.getVideoTracks()[0].onended = () => fail("Camera disconnected. Reconnect it and try again.");
      el.srcObject = stream;
      await el.play();
      if (stopped) return;
      await detector.init();
      if (stopped) { detector.close(); return; }
      const calibrationStart = performance.now();
      let roundStart: number | null = null;
      const calibration: Frame[] = [], trace: Frame[] = [];
      setPhase("calibrating");
      function capture(now: number) {
        if (stopped) return;
        try {
          const gaze = measurement(detector.detect(el!));
          if (roundStart === null) {
            calibration.push({ at: now - calibrationStart, gaze });
            if (now - calibrationStart >= 3_000) {
              const center = calibrate(calibration);
              if (!center) { fail("Calibration was unclear. Face the camera in even light and look at the flame, then retry."); return; }
              setBase(center);
              roundStart = now;
              trace.push({ at: 0, gaze });
              setPhase("running");
            }
          } else if (now - roundStart <= ROUND) {
            trace.push({ at: now - roundStart, gaze });
          }
          callback = el!.requestVideoFrameCallback(capture);
        } catch { fail("Camera tracking stopped. Start a new test to retry."); }
      }
      callback = el.requestVideoFrameCallback(capture);
      timer = window.setInterval(() => {
        const now = performance.now();
        if (roundStart === null) {
          if (now - calibrationStart > 5_000) fail("No usable camera frames arrived. Check your webcam and try again.");
          return;
        }
        const time = Math.min(ROUND, now - roundStart);
        setElapsed(time);
        setFrames(trace.slice());
        setFresh(time - (trace.at(-1)?.at ?? -Infinity) < 250);
        if (time >= ROUND) { stop(); setPhase("done"); }
      }, 200);
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Check camera permission and your internet connection.";
      fail("Couldn’t start the test. " + detail);
    }
  }

  return <main className="gaze-test">
    <Link to="/">Back to Drishti</Link>
    <h1>Gaze test</h1>
    <p>Look at the tip of the flame for calibration. During the minute, blink normally and try looking to one side for five seconds. Camera readings stay in this tab.</p>
    <div className="gaze-target"><img src={diya} alt="Flame to rest your gaze on" /></div>
    <video ref={video} autoPlay playsInline muted hidden />
    <p className="gaze-status" role="status">{message || ({
      idle: "Ready to calibrate", starting: "Starting camera and loading tracker…",
      calibrating: "Calibrating · keep looking at the flame",
      running: fresh ? score?.state : "Waiting for camera frames", done: "Minute complete · camera off"
    })[phase]}</p>
    <div className="gaze-controls">
      {active ? <button onClick={() => { release.current?.(); setPhase("idle"); setMessage("Test stopped."); }}>Stop test</button>
        : <button onClick={start}>{phase === "done" ? "Test again" : "Start webcam test"}</button>}
      <label>Iris tolerance · {threshold.toFixed(3)}
        <input type="range" min="0.02" max="0.20" step="0.005" value={threshold}
          onChange={e => setThreshold(Number(e.target.value))} /></label>
    </div>
    <p>Lower is stricter. Adjust the slider after a round to rescore the same minute.</p>
    {(phase === "running" || phase === "done") && score && <>
      <dl>
        <div><dt>Round time</dt><dd>{Math.floor(elapsed / 1000)} / 60 s</dd></div>
        <div><dt>Readable time</dt><dd>{(score.readable / 1000).toFixed(1)} s</dd></div>
        <div><dt>Steady seconds per readable minute</dt><dd>{score.secondsPerMinute?.toFixed(1) ?? "—"}</dd></div>
      </dl>
      {score.secondsPerMinute === null && <p>{phase === "done" ? "Too little tracking data for a score." : "Score appears after 45 readable seconds."}</p>}
    </>}
  </main>;
}
