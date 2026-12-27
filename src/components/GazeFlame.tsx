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
  active: boolean; // true during gaze phases
  paused: boolean;
};

/**
 * Flame video for the gaze rounds. Every round starts from its first frame.
 * Clips run 60.6s for a 60s round and don't loop: the last frame holds under
 * the 2.4s fade-out, so there is never a visible jump.
 */
export default function GazeFlame({ round, active, paused }: GazeFlameProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const src = ROUND_VIDEOS[(round - 1) % ROUND_VIDEOS.length];

  // Rewind when a round begins, but not on resume from pause.
  useEffect(() => {
    if (active && videoRef.current) videoRef.current.currentTime = 0;
  }, [active, round]);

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
