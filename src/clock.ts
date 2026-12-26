/** Turns uneven frames into even steps, so the game runs alike on every screen. */
export class Clock {
  private owed = 0;

  constructor(
    private readonly step: number,
    /** After a stall, such as a hidden tab, drop time rather than race to catch up. */
    private readonly most = 5,
  ) {}

  /** How many steps to run for a frame that took this long. */
  steps(seconds: number): number {
    this.owed = Math.min(this.owed + seconds, this.most * this.step);
    // A hair of slack, so a frame of exactly one step is not lost to rounding.
    const due = Math.floor(this.owed / this.step + 1e-6);
    this.owed = Math.max(0, this.owed - due * this.step);
    return due;
  }

  /** How far it is into the next step, from 0 to 1, for drawing in between. */
  get between(): number {
    return this.owed / this.step;
  }
}
