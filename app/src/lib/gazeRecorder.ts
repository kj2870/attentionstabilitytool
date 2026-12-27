import { blinkBelow, calibrate, headDelta, ROUND, type Frame, type Gaze } from "./steadyMinute";

// Records gaze during a normal sit and scores it second by second.
// Every frame counts: a glance away anywhere in a second is noticed, not only
// one that happens to line up with a once-a-second check.

export const IRIS_TOLERANCE = 0.08; // eye widths
export const HEAD_TOLERANCE = 0.15; // radians, about 8.6 degrees

const SECOND = 1000;
const MIN_FRAMES = 3; // readable frames needed to judge a second
const MIN_READABLE = 0.5; // share of a second's frames that must be readable
const MIN_ON_TARGET = 0.8; // allows a brief landmark wobble
const BLINK_MIN = 40;
const BLINK_MAX = 500;
// The tone that opens the eyes sounds as a round begins, so the first moments
// are still eyes-closed. They are left out rather than scored as a miss.
const ARRIVAL_SECONDS = 3;
// Posture settles over the minutes before gazing. Each round looks for a steady
// hold near its start and re-centres on it, within limits.
const RECENTER_UNTIL = 8000;
const RECENTER_WINDOW = 3000;
const RECENTER_IRIS_LIMIT = 0.16;
const RECENTER_HEAD_LIMIT = 0.35;

export type SecondState = "held" | "moved" | "unreadable";
type Round = { frames: Frame[]; base: Gaze | null };

const irisDelta = (a: Gaze, b: Gaze) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

export const onTarget = (gaze: Gaze, base: Gaze) =>
  irisDelta(gaze, base) <= IRIS_TOLERANCE && headDelta(gaze, base) <= HEAD_TOLERANCE;

/** The resting position for one round: re-measured early on, else the earlier one. */
export function roundBaseline(frames: Frame[], previous: Gaze | null): Gaze | null {
  const last = frames.at(-1)?.at ?? 0;
  // With nothing to fall back on, accept the first steady hold of the round.
  const until = previous ? Math.min(last, RECENTER_UNTIL) : last;
  for (let end = RECENTER_WINDOW; end <= until; end += 250) {
    const found = calibrate(frames.filter(f => f.at >= end - RECENTER_WINDOW && f.at <= end));
    if (!found) continue;
    if (!previous) return found;
    if (irisDelta(found, previous) <= RECENTER_IRIS_LIMIT && headDelta(found, previous) <= RECENTER_HEAD_LIMIT) return found;
  }
  return previous;
}

/** Closures of 40–500 ms. A closure still in progress is not counted yet. */
export function findBlinks(frames: Frame[], base: Gaze) {
  const blinks: { start: number; end: number }[] = [];
  let closedAt: number | null = null;
  for (const { at, gaze } of frames) {
    if (!gaze) { closedAt = null; continue; }
    if (gaze.ear < blinkBelow(base)) closedAt ??= at;
    else if (closedAt !== null) {
      const length = at - closedAt;
      if (length >= BLINK_MIN && length <= BLINK_MAX) blinks.push({ start: closedAt, end: at });
      closedAt = null;
    }
  }
  return blinks;
}

export function scoreRound(frames: Frame[], base: Gaze | null, elapsed: number) {
  const seconds = Math.min(ROUND / SECOND, Math.floor((elapsed + 50) / SECOND));
  const blinks = base ? findBlinks(frames, base) : [];
  const buckets: Frame[][] = Array.from({ length: seconds }, () => []);
  for (const frame of frames) buckets[Math.floor(frame.at / SECOND)]?.push(frame);

  const states = buckets.map((bucket, i): SecondState => {
    const seen = bucket.flatMap(f => f.gaze ? [f.gaze] : []);
    if (!base || seen.length < MIN_FRAMES || seen.length < bucket.length * MIN_READABLE) return "unreadable";
    const from = i * SECOND, to = from + SECOND;
    if (blinks.some(b => b.start < to && b.end >= from)) return "moved";
    const open = seen.filter(g => g.ear >= blinkBelow(base));
    if (open.length < seen.length * MIN_ON_TARGET) return "moved";
    return open.filter(g => onTarget(g, base)).length >= open.length * MIN_ON_TARGET ? "held" : "moved";
  });

  const firstHeld = states.indexOf("held");
  const skip = firstHeld === -1 ? 0 : Math.min(firstHeld, ARRIVAL_SECONDS);
  return { states: states.slice(skip), blinks: blinks.filter(b => b.start >= skip * SECOND).length };
}

export type GazeSummary = {
  samples: number[];
  longest: number;
  total: number;
  streak: number;
  blinks: number;
  blinksPerMinute: number;
  readable: number;
};

export class GazeRecorder {
  protected calibration: Frame[] = [];
  protected nextAttempt = 0;
  protected baseline: Gaze | null = null;
  protected rounds = new Map<string, Round>();
  protected round = "";
  protected started = 0;
  protected elapsed = 0;
  protected collecting = false;
  protected latest = -Infinity;
  private finished = new Map<string, ReturnType<typeof scoreRound>>();

  get ready() { return this.baseline !== null; }

  /** Looks for three steady seconds. Call only while the flame is on screen. */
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

  /** Forgets the resting position, e.g. to check position again before starting. */
  recalibrate() {
    this.baseline = null;
    this.calibration = [];
    this.nextAttempt = 0;
  }

  protected canCollect() { return true; }

  setRound(id: string, collect: boolean, now: number) {
    if (this.collecting) {
      this.elapsed += now - this.started;
      this.rounds.get(this.round)?.frames.push({ at: this.elapsed, gaze: null });
    }
    if (id !== this.round) {
      const previous = this.rounds.get(this.round);
      if (previous) this.finished.set(this.round, this.score(previous, this.elapsed));
      this.round = id;
      this.elapsed = 0;
      if (id) {
        this.finished.delete(id);
        this.rounds.set(id, { frames: [], base: null });
      }
    }
    this.started = now;
    this.latest = -Infinity;
    this.collecting = Boolean(id && collect && this.canCollect());
  }

  /** Drops the current round after a jump, so it can be measured afresh. */
  seek() {
    this.round = "";
    this.collecting = false;
  }

  sample(now: number, gaze: Gaze | null) {
    if (!this.collecting) return;
    const at = this.elapsed + now - this.started;
    if (at < 0 || at > ROUND) return;
    this.rounds.get(this.round)?.frames.push({ at, gaze });
    this.latest = now;
  }

  private score(round: Round, elapsed: number) {
    round.base = roundBaseline(round.frames, this.baseline);
    return scoreRound(round.frames, round.base, elapsed);
  }

  /** Difference between the newest frame and the round's resting position. */
  drift() {
    const round = this.rounds.get(this.round);
    const gaze = round?.frames.at(-1)?.gaze;
    const base = round?.base ?? this.baseline;
    if (!gaze || !base) return null;
    return { dx: gaze.x - base.x, dy: gaze.y - base.y, dyaw: gaze.yaw - base.yaw,
      dpitch: gaze.pitch - base.pitch, droll: gaze.roll - base.roll };
  }

  /** Totals so far, or null when the camera saw too little to say anything. */
  summary(now: number): GazeSummary | null {
    const scores = [...this.rounds].map(([id, round]) => id === this.round
      ? this.score(round, this.elapsed + (this.collecting ? now - this.started : 0))
      : this.finished.get(id)).filter(s => s !== undefined);
    const states = scores.flatMap(s => s.states);
    const readable = states.filter(s => s !== "unreadable").length;
    if (readable === 0 || readable < states.length / 2) return null;
    let streak = 0, longest = 0, total = 0;
    for (const state of states) {
      streak = state === "held" ? streak + 1 : 0;
      longest = Math.max(longest, streak);
      if (state === "held") total++;
    }
    const blinks = scores.reduce((sum, s) => sum + s.blinks, 0);
    return { samples: states.map(s => s === "held" ? 1 : 0), longest, total, streak, blinks,
      blinksPerMinute: Number((blinks / readable * 60).toFixed(1)), readable };
  }
}
