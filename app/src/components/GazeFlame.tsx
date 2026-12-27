import { useEffect, useRef } from "react";
import { ROUND_VIDEOS } from "../lib/flameVideos";
import still from "../assets/flame/still.webp";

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

  const playingRef = useRef(false);
  useEffect(() => { playingRef.current = active && !paused; }, [active, paused]);

  // Phones in Low Power Mode won't start a video without a tap. Begin is a tap,
  // and starting it once there is enough for the rest of the sit.
  useEffect(() => {
    const allow = () => {
      const video = videoRef.current;
      if (!video?.paused) return;
      video.play().then(() => { if (!playingRef.current) video.pause(); }).catch(() => {});
    };
    window.addEventListener("click", allow, true);
    return () => window.removeEventListener("click", allow, true);
  }, []);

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
      // Shown if the video can't load or play, so there is always a flame.
      poster={still}
      loop={loop}
      muted
      playsInline
      style={{
        width: "min(clamp(240px, 38vw, 360px), 54dvh)",
        filter: "brightness(0.95) contrast(1.28)",
        // Adds its light to the glow behind it. Without this the video's own
        // dark area covers the glow and shows as a black square.
        mixBlendMode: "screen",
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
