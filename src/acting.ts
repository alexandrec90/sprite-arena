/** Which frame of which animation a creature shows, and what it does next. */

export const WALK = "walk";
/** These leave the creature on the floor, so it plays them backwards to get up. */
const FALLS = new Set(["death", "gib"]);

const WALK_SECONDS = [3, 7] as const;
export const LIE_SECONDS = 1.5;
/** A one-frame animation such as pain would otherwise be over before it is seen. */
export const SHORTEST = 0.45;

/** A number from 0 up to 1, as `Math.random` gives. */
export type Random = () => number;
/** Seconds each frame of each animation stays on screen. */
export type Timings = ReadonlyMap<string, readonly number[]>;

export interface Shown {
  clip: string;
  frame: number;
  seconds: number;
}

export function between(random: Random, low: number, high: number): number {
  return low + (high - low) * random();
}

function once(clip: string, timings: Timings): Shown[] {
  const seconds = timings.get(clip);
  if (!seconds?.length) throw new Error(`no frames for ${clip}`);
  return seconds.map((s, frame) => ({ clip, frame, seconds: s }));
}

const total = (frames: Shown[]) => frames.reduce((sum, f) => sum + f.seconds, 0);

/** An animation once through; a fall also lies still and then plays in reverse. */
export function perform(clip: string, timings: Timings): Shown[] {
  const frames = once(clip, timings);
  const last = frames.pop()!;
  if (FALLS.has(clip)) {
    const lying = { ...last, seconds: last.seconds + LIE_SECONDS };
    return [...frames, lying, ...frames.toReversed()];
  }
  const missing = Math.max(0, SHORTEST - total(frames) - last.seconds);
  return [...frames, { ...last, seconds: last.seconds + missing }];
}

/** Whole walk cycles, for at least `seconds`. */
export function walk(timings: Timings, seconds: number): Shown[] {
  const cycle = once(WALK, timings);
  const times = Math.max(1, Math.ceil(seconds / total(cycle)));
  return Array.from({ length: times }, () => cycle).flat();
}

/** Walks, plays another animation, walks again. Each one comes up before any repeats. */
export class Acting {
  private bag: string[] = [];
  private queue: Shown[];
  private at = 0;
  private elapsed = 0;

  constructor(
    private readonly timings: Timings,
    private readonly random: Random,
  ) {
    this.queue = this.walkOn();
    // Start partway in, so creatures sharing a model do not march in step.
    this.advance(between(random, 0, WALK_SECONDS[0]));
  }

  get now(): Shown {
    return this.queue[this.at]!;
  }

  get walking(): boolean {
    return this.now.clip === WALK;
  }

  advance(seconds: number): void {
    this.elapsed += seconds;
    while (this.elapsed >= this.now.seconds) {
      this.elapsed -= this.now.seconds;
      if (this.at + 1 < this.queue.length) this.at += 1;
      else this.play(this.walking ? this.draw() : this.walkOn());
    }
  }

  play(queue: Shown[]): void {
    this.queue = queue;
    this.at = 0;
  }

  private walkOn(): Shown[] {
    return walk(this.timings, between(this.random, ...WALK_SECONDS));
  }

  private draw(): Shown[] {
    if (!this.bag.length) this.bag = [...this.timings.keys()].filter((name) => name !== WALK);
    if (!this.bag.length) return this.walkOn();
    const [clip] = this.bag.splice(Math.floor(this.random() * this.bag.length), 1);
    return perform(clip!, this.timings);
  }
}
