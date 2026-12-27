import { describe, expect, it } from "vitest";
import { EyelidState } from "./eyelids";
import { computeEAR, computeIrisPosition } from "./faceLandmarks";
import { framingHint, SteadyHint } from "./framing";

// An eye 40 px wide and 12 px tall, iris slightly left of and below the middle.
const eye = [[100, 100], [112, 94], [128, 94], [140, 100], [128, 106], [112, 106], [116, 102]].map(([x, y]) => ({ x, y }));
const tilt = (degrees: number) => eye.map(p => {
  const a = degrees * Math.PI / 180, x = p.x - 120, y = p.y - 100;
  return { x: 120 + x * Math.cos(a) - y * Math.sin(a), y: 100 + x * Math.sin(a) + y * Math.cos(a) };
});

describe("eye geometry", () => {
  it("is unchanged by head tilt", () => {
    const level = computeIrisPosition(eye, 6, 0, 3);
    for (const degrees of [-15, 8, 20]) {
      const tilted = computeIrisPosition(tilt(degrees), 6, 0, 3);
      expect(tilted.x).toBeCloseTo(level.x, 6);
      expect(tilted.y).toBeCloseTo(level.y, 6);
      expect(computeEAR(tilt(degrees), [0, 1, 2, 3, 4, 5])).toBeCloseTo(0.3, 6);
    }
  });
  it("reads the same direction whichever corner comes first", () => {
    expect(computeIrisPosition(eye, 6, 0, 3)).toEqual(computeIrisPosition(eye, 6, 3, 0));
    expect(level().x).toBeLessThan(0.5);
    expect(level().y).toBeGreaterThan(0.5);
  });
  it("reports missing landmarks", () => {
    expect(computeIrisPosition([], 6, 0, 3).available).toBe(false);
  });
});
function level() { return computeIrisPosition(eye, 6, 0, 3); }

describe("eyelid state", () => {
  const run = (open: number, closed: number) => {
    const lids = new EyelidState();
    const seen: string[] = [];
    for (let t = 0; t < 5000; t += 33) seen.push(lids.next(t, t >= 3000 && t < 3150 ? closed : open));
    return seen.filter((s, i) => s === "closed" && seen[i - 1] === "open").length;
  };
  it("sees one blink for wide and narrow eyes alike", () => {
    expect(run(0.35, 0.1)).toBe(1);
    expect(run(0.17, 0.07)).toBe(1);
  });
  it("still knows closed from open after a twelve-second rest", () => {
    const lids = new EyelidState();
    for (let t = 0; t < 2000; t += 33) lids.next(t, 0.3);
    for (let t = 2000; t < 14_000; t += 33) lids.next(t, 0.08);
    expect(lids.next(14_000, 0.08)).toBe("closed");
    expect(lids.next(14_033, 0.3)).toBe("open");
  });
});

describe("camera setup hints", () => {
  const good = { facePresent: true, faceCenterX: 0.5, faceCenterY: 0.5, faceHeight: 0.45, headYaw: 0, headRoll: 0 };
  it("gives one hint, most important first", () => {
    expect(framingHint(good, 110)).toBeNull();
    expect(framingHint(null, 110)).toMatch(/into view/);
    expect(framingHint(null, 20)).toMatch(/light/);
    expect(framingHint({ ...good, faceHeight: 0.15, faceCenterX: 0.9 }, 110)).toMatch(/closer/);
    expect(framingHint({ ...good, faceCenterX: 0.8 }, 110)).toMatch(/center/);
    expect(framingHint({ ...good, headRoll: 0.4 }, 110)).toMatch(/Level/);
  });
  it("does not flicker", () => {
    const steady = new SteadyHint();
    expect(steady.next(0, "a")).toBe("a");
    expect(steady.next(200, null)).toBe("a");
    expect(steady.next(400, "a")).toBe("a");
    expect(steady.next(600, null)).toBe("a");
    expect(steady.next(1200, null)).toBeNull();
  });
});
