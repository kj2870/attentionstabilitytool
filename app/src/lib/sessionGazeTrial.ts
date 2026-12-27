import { GazeRecorder } from "./gazeRecorder";
import { scoreMinute } from "./steadyMinute";

// The optional "Gaze test": same recording, scored against one fixed baseline
// so rounds can be compared at different tolerances.
export class SessionGazeTrial extends GazeRecorder {
  protected canCollect() { return this.ready; }

  results(threshold: number, now: number) {
    const base = this.baseline;
    if (!base) return [];
    return [...this.rounds].sort(([a], [b]) => a.localeCompare(b)).map(([id, { frames }]) => {
      const score = scoreMinute(frames, base, threshold);
      return { id, ...score, live: id === this.round && this.collecting,
        state: now - this.latest > 250 ? "Tracking unavailable" : score.state };
    });
  }
}
