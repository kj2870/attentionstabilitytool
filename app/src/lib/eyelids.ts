// Tells open from closed eyes by comparing each frame with how open this
// person's eyes usually are, so distance and eye shape don't matter.
export class EyelidState {
  private open = 0;
  private last = 0;
  private closed = false;

  next(now: number, ear: number): "open" | "closed" {
    const dt = Math.min(1000, Math.max(0, now - this.last));
    this.last = now;
    if (this.open === 0) this.open = ear;
    // Learn quickly while opening, and very slowly downwards, so a blink or a
    // long eyes-closed rest can't redefine "open".
    const settle = ear > this.open ? 200 : this.closed ? 120_000 : 10_000;
    this.open += (ear - this.open) * (1 - Math.exp(-dt / settle));
    // Separate thresholds stop a half-closed eye from flickering between states.
    if (ear < Math.max(0.1, this.open * 0.65)) this.closed = true;
    else if (ear > this.open * 0.78) this.closed = false;
    return this.closed ? "closed" : "open";
  }

  reset() {
    this.open = 0;
    this.closed = false;
  }
}
