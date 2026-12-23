import { describe, expect, it } from "vitest";
import { calibrate, scoreMinute, type Frame, type Gaze } from "./steadyMinute";

const center: Gaze = { x: 0.5, y: 0.5, yaw: 0, pitch: 0, roll: 0, ear: 0.3 };
function trace(sample: (ms: number) => Gaze | null, step = 50, end = 60_000): Frame[] {
  return Array.from({ length: Math.floor(end / step) + 1 }, (_, i) => ({ at: i * step, gaze: sample(i * step) }));
}
describe("steady seconds per readable minute", () => {
  it("reports a full minute at different camera frame rates", () => {
    for (const step of [25, 50, 100]) {
      expect(scoreMinute(trace(() => center, step), center, .08).secondsPerMinute).toBe(60);
    }
  });
  it("counts sustained iris and head departures as readable time away", () => {
    for (const away of [{ x: .7 }, { pitch: .2 }]) {
      const result = scoreMinute(trace(t => t >= 20_000 && t < 25_000 ? { ...center, ...away } : center), center, .08);
      expect(result.secondsPerMinute).toBeCloseTo(55, 0);
      expect(result.readable).toBe(60_000);
    }
  });
  it("ignores an isolated spike, but rescores sustained deviations at a tighter tolerance", () => {
    const frames = trace(t => t === 8_000 || (t >= 20_000 && t < 25_000) ? { ...center, x: .56 } : center);
    expect(scoreMinute(frames, center, .08).secondsPerMinute).toBe(60);
    expect(scoreMinute(frames, center, .04).secondsPerMinute).toBeCloseTo(55, 0);
  });
  it("excludes blinks, reopening, missing landmarks and intervals without frames", () => {
    const frames = trace(t => t < 1_000 ? null : t < 2_000 ? { ...center, ear: .06 } : center)
      .filter(s => s.at < 10_000 || s.at >= 15_000);
    const result = scoreMinute(frames, center, .08);
    expect(result.readable).toBeLessThan(53_000);
    expect(result.secondsPerMinute).toBe(60);
  });
  it("distinguishes a real zero from inadequate coverage", () => {
    expect(scoreMinute(trace(() => ({ ...center, roll: .3 })), center, .08).secondsPerMinute).toBe(0);
    expect(scoreMinute(trace(t => t < 16_000 ? null : center), center, .08).secondsPerMinute).toBeNull();
  });
  it("accepts a consistent baseline and rejects unstable or sparse calibration", () => {
    expect(calibrate(trace(() => center, 50, 3000))).toEqual(center);
    expect(calibrate(trace(t => ({ ...center, x: t < 1500 ? .2 : .8 }), 50, 3000))).toBeNull();
    expect(calibrate(trace(() => center, 300, 3000))).toBeNull();
  });
});
