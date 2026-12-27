// All durations are milliseconds on a monotonic clock. Only fresh video frames
// belong in a trace. No camera image or landmark mesh is retained.
export type Gaze = { x: number; y: number; yaw: number; pitch: number; roll: number; ear: number };
export type Frame = { at: number; gaze: Gaze | null };
export const ROUND = 60_000;
const maxGap = 200;
const minimumCoverage = 45_000;
const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return (sorted[mid] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2;
};

// How far closed counts as a blink, relative to this person's own open eyes.
export const blinkBelow = (base: Gaze) => Math.max(0.1, base.ear * 0.65);

export function calibrate(samples: Frame[]): Gaze | null {
  // Naturally narrow eyes can rest near 0.15, so judge blinks against the
  // person's own median rather than a fixed idea of "open".
  const seen = samples.filter((s): s is Frame & { gaze: Gaze } => !!s.gaze);
  if (seen.length < 15) return null;
  const openLevel = median(seen.map(s => s.gaze.ear));
  if (openLevel < 0.13) return null; // eyes shut
  const valid = seen.filter(s => s.gaze.ear >= openLevel * 0.65);
  const covered = valid.reduce((sum, sample, i) => {
    const dt = i ? sample.at - valid[i - 1].at : 0;
    return sum + (dt <= maxGap ? dt : 0);
  }, 0);
  if (valid.length < 15 || covered < 2_000) return null;
  const center = (key: keyof Gaze) => median(valid.map(s => s.gaze[key]));
  const base = { x: center('x'), y: center('y'), yaw: center('yaw'), pitch: center('pitch'), roll: center('roll'), ear: center('ear') };
  const close = valid.filter(({ gaze }) =>
    Math.max(Math.abs(gaze.x - base.x), Math.abs(gaze.y - base.y)) <= 0.08 &&
    headDelta(gaze, base) <= 0.12);
  return close.length >= valid.length * 0.8 ? base : null;
}

export function headDelta(a: Gaze, b: Gaze) {
  return Math.max(Math.abs(a.yaw - b.yaw), Math.abs(a.pitch - b.pitch), Math.abs(a.roll - b.roll));
}

export function scoreMinute(frames: Frame[], base: Gaze, threshold: number) {
  let readable = 0, steady = 0, excursion = 0;
  let previousTime = -Infinity, reopenAt = 0;
  let previousReadable = false, onTarget = false;
  let state: 'Steady' | 'Away' | 'Blink' | 'Tracking unavailable' = 'Tracking unavailable';
  for (const { at, gaze } of frames) {
    if (at < 0 || at > ROUND || at <= previousTime) continue;
    const dt = at - previousTime;
    previousTime = at;
    const blink = gaze !== null && gaze.ear < blinkBelow(base);
    if (blink) reopenAt = at + 100;
    if (!gaze || blink || at < reopenAt) {
      state = gaze ? 'Blink' : 'Tracking unavailable';
      previousReadable = false;
      onTarget = false;
      excursion = 0;
      continue;
    }
    const inside = Math.max(Math.abs(gaze.x - base.x), Math.abs(gaze.y - base.y)) <= threshold &&
      headDelta(gaze, base) <= 0.15;
    if (previousReadable && dt <= maxGap) {
      readable += dt;
      if (inside) {
        // Restore a brief excursion only if it was bounded by on-target frames.
        if (onTarget) steady += dt + excursion;
        excursion = 0;
      } else if (onTarget) {
        excursion += dt;
        if (excursion >= 120) { onTarget = false; excursion = 0; }
      }
    } else {
      onTarget = false;
      excursion = 0;
    }
    if (inside) onTarget = true;
    state = onTarget ? 'Steady' : 'Away';
    previousReadable = true;
  }
  return { readable, steady, state, secondsPerMinute: readable >= minimumCoverage ? 60 * steady / readable : null };
}
