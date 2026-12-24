import type { EyeMetricsSnapshot } from "./faceLandmarks";
import type { Gaze } from "./steadyMinute";

export function measurement(s: EyeMetricsSnapshot | null): Gaze | null {
  if (!s?.facePresent || !s.irisAvailable || !s.headPoseAvailable) return null;
  const gaze = { x: s.irisX, y: s.irisY, ear: s.earAvg, yaw: s.headYaw, pitch: s.headPitch, roll: s.headRoll };
  return Object.values(gaze).every(Number.isFinite) ? gaze : null;
}
