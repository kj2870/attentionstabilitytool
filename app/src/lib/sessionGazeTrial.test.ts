import { describe, expect, it } from "vitest";
import { SessionGazeTrial } from "./sessionGazeTrial";
const center = { x: .5, y: .5, ear: .3, yaw: 0, pitch: 0, roll: 0 };
function ready() {
  const trial = new SessionGazeTrial();
  for (let t = 0; t <= 3000; t += 50) trial.calibrateFrame(t, center);
  return trial;
}
describe("in-session gaze trials", () => {
  it("excludes pauses and closed-eye phases and keeps rounds separate", () => {
    const trial = ready();
    expect(trial.ready).toBe(true);
    trial.setRound("gaze-1", true, 4000);
    for (let t = 4000; t < 34000; t += 50) trial.sample(t, center);
    trial.setRound("gaze-1", false, 34000);
    trial.sample(40000, null);
    trial.setRound("gaze-1", true, 44000);
    for (let t = 44000; t < 74000; t += 50) trial.sample(t, center);
    trial.setRound("", false, 74000);
    trial.sample(75000, center);
    trial.setRound("gaze-2", true, 86000);
    const [first, second] = trial.results(.08, 86000);
    expect(first.readable).toBe(59850);
    expect(first.secondsPerMinute).toBe(60);
    expect(second.secondsPerMinute).toBeNull();
  });
  it("drops old samples on a replay and rescores the same frames", () => {
    const trial = ready();
    trial.setRound("gaze-1", true, 4000);
    for (let t = 4000; t <= 64000; t += 50) trial.sample(t, { ...center, x: .56 });
    expect(trial.results(.08, 64000)[0].secondsPerMinute).toBe(60);
    expect(trial.results(.04, 64000)[0].secondsPerMinute).toBe(0);
    trial.seek();
    trial.setRound("gaze-1", true, 65000);
    expect(trial.results(.08, 65300)[0].readable).toBe(0);
    expect(trial.results(.08, 65300)[0].state).toBe("Tracking unavailable");
  });
});
