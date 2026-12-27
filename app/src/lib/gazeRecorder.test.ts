import { describe, expect, it } from "vitest";
import { findBlinks, GazeRecorder } from "./gazeRecorder";
import type { Gaze } from "./steadyMinute";

const FLAME: Gaze = { x: 0.5, y: 0.46, yaw: 0, pitch: 0, roll: 0, ear: 0.3 };

// Repeatable noise, so a failure can be replayed.
function random(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}
type Look = (ms: number) => Gaze | null;

function person(look: Look, { seed = 1, noise = 0.012 } = {}): Look {
  const r = random(seed);
  const n = () => (r() + r() + r() - 1.5) * noise;
  return ms => {
    const g = look(ms);
    return g && { x: g.x + n(), y: g.y + n(), yaw: g.yaw + n(), pitch: g.pitch + n(), roll: g.roll + n(), ear: g.ear + n() };
  };
}
function setup(recorder: GazeRecorder, look: Look = () => FLAME, fps = 30) {
  for (let t = 0; t <= 4000 && !recorder.ready; t += 1000 / fps) recorder.calibrateFrame(t, look(t));
  return recorder;
}
function sit(recorder: GazeRecorder, rounds: Look[], { fps = 30, seconds = 60 } = {}) {
  let now = 100_000;
  rounds.forEach((look, i) => {
    recorder.setRound(`gaze-${i + 1}`, true, now);
    for (let t = 1000 / fps / 2; t < seconds * 1000; t += 1000 / fps) recorder.sample(now + t, look(t));
    now += seconds * 1000;
    recorder.setRound("", true, now);
    now += 12_000;
  });
  return recorder.summary(now);
}
const blinkAt = (...times: number[]): Look => ms => times.some(t => ms >= t && ms < t + 150) ? { ...FLAME, ear: 0.08 } : FLAME;

describe("gaze recorder", () => {
  it("credits a steady gaze in full, at any usable camera speed", () => {
    for (const fps of [6, 10, 15, 30, 60]) {
      for (const seed of [1, 2, 3, 4, 5]) {
        const result = sit(setup(new GazeRecorder(), person(() => FLAME, { seed }), fps), [person(() => FLAME, { seed: seed + 9 })], { fps });
        expect(result).toMatchObject({ longest: 60, total: 60, blinks: 0 });
      }
    }
  });

  it("notices a glance away wherever it falls within a second", () => {
    for (const offset of [0, 100, 300, 500]) {
      const look: Look = ms => ms >= 20_000 + offset && ms < 20_500 + offset ? { ...FLAME, x: 0.68 } : FLAME;
      expect(sit(setup(new GazeRecorder()), [person(look)])).toMatchObject({ total: 59, longest: 39 });
    }
  });

  it("notices looking up, looking to the side and turning the head", () => {
    for (const away of [{ y: 0.33 }, { x: 0.36 }, { yaw: 0.3 }, { pitch: -0.3 }, { roll: 0.3 }]) {
      const look: Look = ms => ms >= 30_000 && ms < 40_000 ? { ...FLAME, ...away } : FLAME;
      expect(sit(setup(new GazeRecorder()), [person(look)])).toMatchObject({ total: 50, longest: 30 });
    }
  });

  it("counts every blink and ends the streak at each one", () => {
    const result = sit(setup(new GazeRecorder()), [person(blinkAt(10_300, 25_300, 25_700, 45_300))]);
    expect(result).toMatchObject({ blinks: 4, total: 57, longest: 19, blinksPerMinute: 4 });
  });

  it("does not call a long closure a blink, or credit it as steady", () => {
    const look: Look = ms => ms >= 20_000 && ms < 25_000 ? { ...FLAME, ear: 0.08 } : FLAME;
    expect(sit(setup(new GazeRecorder()), [look])).toMatchObject({ blinks: 0, total: 55 });
  });

  it("works for naturally narrow eyes", () => {
    const narrow = { ...FLAME, ear: 0.16 };
    const recorder = setup(new GazeRecorder(), person(() => narrow));
    expect(recorder.ready).toBe(true);
    expect(sit(recorder, [person(() => narrow)])).toMatchObject({ total: 60, blinks: 0 });
  });

  it("carries a streak across rounds, allowing time to open the eyes", () => {
    const opening: Look = ms => ms < 1800 ? { ...FLAME, ear: 0.07 } : FLAME;
    const result = sit(setup(new GazeRecorder()), [person(() => FLAME), person(opening), person(opening)]);
    expect(result).toMatchObject({ longest: 176, total: 176 });
  });

  it("re-centres when posture has shifted since setup", () => {
    const slouched = { ...FLAME, y: 0.55, pitch: 0.2 };
    expect(sit(setup(new GazeRecorder()), [person(() => slouched)])).toMatchObject({ total: 60 });
  });

  it("does not re-centre on something far from the flame", () => {
    const elsewhere = { ...FLAME, yaw: 0.6 };
    expect(sit(setup(new GazeRecorder()), [person(() => elsewhere)])).toMatchObject({ total: 0, longest: 0 });
  });

  it("measures a sit that began without setup", () => {
    expect(sit(new GazeRecorder(), [person(() => FLAME)])).toMatchObject({ total: 60 });
  });

  it("reports nothing, rather than zero, when the camera could not see", () => {
    expect(sit(new GazeRecorder(), [() => null])).toBeNull();
    expect(sit(setup(new GazeRecorder()), [ms => ms < 15_000 ? FLAME : null])).toBeNull();
    expect(new GazeRecorder().summary(0)).toBeNull();
  });

  it("breaks the streak while the face is out of view", () => {
    const look: Look = ms => ms >= 20_000 && ms < 24_000 ? null : FLAME;
    expect(sit(setup(new GazeRecorder()), [look])).toMatchObject({ total: 56, longest: 36 });
  });

  it("leaves pauses out", () => {
    const recorder = setup(new GazeRecorder());
    recorder.setRound("gaze-1", true, 0);
    for (let t = 10; t < 30_000; t += 33) recorder.sample(t, FLAME);
    recorder.setRound("gaze-1", false, 30_000);
    recorder.sample(50_000, { ...FLAME, x: 0.9 });
    recorder.setRound("gaze-1", true, 90_000);
    for (let t = 10; t < 30_000; t += 33) recorder.sample(90_000 + t, FLAME);
    recorder.setRound("", true, 120_000);
    expect(recorder.summary(120_000)).toMatchObject({ total: 60, longest: 60 });
  });

  it("will not calibrate on closed or wandering eyes", () => {
    expect(setup(new GazeRecorder(), () => ({ ...FLAME, ear: 0.07 })).ready).toBe(false);
    expect(setup(new GazeRecorder(), ms => ({ ...FLAME, x: 0.5 + 0.2 * Math.sin(ms / 400) })).ready).toBe(false);
  });

  it("ignores a one-frame flicker and an unfinished closure", () => {
    const frames = [0, 33, 66, 99, 132, 165].map((at, i) => ({ at, gaze: { ...FLAME, ear: i === 1 || i === 5 ? 0.05 : 0.3 } }));
    expect(findBlinks(frames, FLAME)).toHaveLength(0);
  });
});
