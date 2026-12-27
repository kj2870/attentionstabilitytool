import { useEffect, useRef } from "react";

// Each gaze round has its own footage so the flame never moves the same way
// twice in a row. Five rounds play as 1, 2, 3, 1, 2.
const ROUND_VIDEOS = [
  "/diya-round-1.mp4",
  "/diya-round-2.mp4",
  "/diya-round-3.mp4",
];

type GazeFlameProps = {
  round: number; // 1-based gaze round
  active: boolean; // true while the flame should be on screen
  paused: boolean;
  elapsedSec: number; // seconds into the current round
  loop?: boolean; // open-ended holds, e.g. calibration before the sit
};

// Larger gaps than this mean the session was scrubbed or the tab was asleep.
const RESYNC_GAP_SEC = 3;

/**
 * Flame video for the gaze rounds. Every round starts from its first frame.
 * Clips run 60.6s for a 60s round and don't loop during rounds: the last frame holds under
 * the 2.4s fade-out, so there is never a visible jump.
 */
export default function GazeFlame({
  round,
  active,
  paused,
  elapsedSec,
  loop = false,
}: GazeFlameProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const src = ROUND_VIDEOS[(round - 1) % ROUND_VIDEOS.length];

  // Rewind when a round begins, but not on resume from pause.
  useEffect(() => {
    if (active && videoRef.current) videoRef.current.currentTime = 0;
  }, [active, round]);

  // Follow the round timer after a scrub, so a long rewind can't leave the
  // flame holding on its last frame.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !active || loop) return;
    if (Math.abs(video.currentTime - elapsedSec) > RESYNC_GAP_SEC) {
      video.currentTime = elapsedSec;
      if (!paused) void video.play().catch(() => {});
    }
  }, [active, loop, elapsedSec, paused]);

  // The flame rests while the session is paused, staying in step with the
  // round timer. It keeps moving through the fade-out after a round ends.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (paused) {
      video.pause();
    } else if (active) {
      void video.play().catch(() => {
        // Autoplay blocked (e.g. iOS Low Power Mode) — the still frame remains.
      });
    }
  }, [active, paused, src]);

  return (
    <video
      ref={videoRef}
      src={src}
      preload="auto"
      loop={loop}
      muted
      playsInline
      style={{
        width: "clamp(240px, 38vw, 360px)",
        filter: "brightness(0.88) contrast(1.6)",
        pointerEvents: "none",
        display: "block",
        // Edge feathering. The video's compressed near-black
        // isn't pure #000, so an unmasked frame reads as a
        // faint square against the backdrop. A single radial
        // mask can't hug a rectangle (the mid-edges always
        // leak), so instead: two axis-aligned linear fades
        // INTERSECTED — each frame edge dissolves along its
        // own axis and the corners get a natural double-fade.
        // The diya sits inside the fully-opaque middle band.
        WebkitMaskImage:
          "linear-gradient(to right, transparent 0%, black 18%, black 82%, transparent 100%), linear-gradient(to bottom, transparent 0%, black 15%, black 85%, transparent 100%)",
        maskImage:
          "linear-gradient(to right, transparent 0%, black 18%, black 82%, transparent 100%), linear-gradient(to bottom, transparent 0%, black 15%, black 85%, transparent 100%)",
        WebkitMaskComposite: "source-in",
        maskComposite: "intersect",
      }}
    />
  );
}
