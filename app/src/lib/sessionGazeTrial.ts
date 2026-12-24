import { calibrate, ROUND, scoreMinute, type Frame, type Gaze } from "./steadyMinute";

export class SessionGazeTrial {
  private calibration: Frame[] = [];
  private nextAttempt = 0;
  private baseline: Gaze | null = null;
  private rounds = new Map<string, Frame[]>();
  private round = "";
  private started = 0;
  private elapsed = 0;
  private collecting = false;
  private latest = -Infinity;

  get ready() { return this.baseline !== null; }

  calibrateFrame(now: number, gaze: Gaze | null) {
    if (this.baseline) return;
    this.calibration = this.calibration.filter(frame => now - frame.at <= 3000);
    this.calibration.push({ at: now, gaze });
    if (now >= this.nextAttempt) {
      this.nextAttempt = now + 250;
      this.baseline = calibrate(this.calibration);
      if (this.baseline) this.calibration = [];
    }
  }

  setRound(id: string, collect: boolean, now: number) {
    if (this.collecting) {
      this.elapsed += now - this.started;
      this.rounds.get(this.round)?.push({ at: this.elapsed, gaze: null });
    }
    if (id !== this.round) {
      this.round = id;
      this.elapsed = 0;
      if (id) this.rounds.set(id, []);
    }
    this.started = now;
    this.latest = -Infinity;
    this.collecting = Boolean(id && collect && this.ready);
  }

  seek() {
    this.round = "";
    this.collecting = false;
  }

  sample(now: number, gaze: Gaze | null) {
    if (!this.collecting) return;
    const at = this.elapsed + now - this.started;
    if (at < 0 || at > ROUND) return;
    this.rounds.get(this.round)?.push({ at, gaze });
    this.latest = now;
  }

  results(threshold: number, now: number) {
    const base = this.baseline;
    if (!base) return [];
    return [...this.rounds].sort(([a], [b]) => a.localeCompare(b)).map(([id, frames]) => {
      const score = scoreMinute(frames, base, threshold);
      return { id, ...score, live: id === this.round && this.collecting,
        state: now - this.latest > 250 ? "Tracking unavailable" : score.state };
    });
  }
}
