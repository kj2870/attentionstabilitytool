import type { EyeMetricsSnapshot } from "./faceLandmarks";

// One plain hint at a time for getting settled in front of the camera.
// Checks run from "can't see you" to fine adjustments. null means all good.
type Pose = Pick<EyeMetricsSnapshot, "facePresent" | "faceCenterX" | "faceCenterY" | "faceHeight" | "headYaw" | "headRoll">;

export function framingHint(face: Pose | null, light: number | null): string | null {
  const dark = light !== null && light < 45; // mean brightness, 0–255
  if (!face?.facePresent) return dark ? "Find a little more light." : "Bring your face into view.";
  if (dark) return "Find a little more light.";
  if (face.faceHeight < 0.25) return "Move a little closer.";
  if (face.faceHeight > 0.8) return "Move back a little.";
  if (Math.abs(face.faceCenterX - 0.5) > 0.17) return "Move toward the center.";
  if (face.faceCenterY < 0.3) return "Tilt the screen back a little.";
  if (face.faceCenterY > 0.75) return "Tilt the screen forward a little.";
  if (Math.abs(face.headYaw) > 0.35) return "Face the screen.";
  if (Math.abs(face.headRoll) > 0.25) return "Level your head.";
  return null;
}

/** The whole face is in the picture. Looser than the hints, which also ask for
 *  a good spot: this one decides whether a sit may begin. */
export function faceInFrame(face: Pose | null): boolean {
  if (!face?.facePresent) return false;
  const top = face.faceCenterY - face.faceHeight / 2;
  const bottom = face.faceCenterY + face.faceHeight / 2;
  return face.faceHeight >= 0.12 && top > -0.05 && bottom < 1.05
    && Math.abs(face.faceCenterX - 0.5) < 0.35;
}

/** Holds a hint steady until a new one has lasted long enough to be real. */
export class SteadyHint {
  private shown: string | null | undefined;
  private waiting: string | null = null;
  private since = 0;

  next(now: number, hint: string | null): string | null {
    if (this.shown === undefined) this.shown = hint;
    if (hint === this.shown) this.waiting = null;
    if (hint !== this.shown) {
      const key = hint ?? "";
      if (this.waiting !== key) { this.waiting = key; this.since = now; }
      else if (now - this.since >= 500) { this.shown = hint; this.waiting = null; }
    }
    return this.shown;
  }
}
