/** How fast the game runs, averaged over the last couple of seconds. */

export interface Sample {
  /** Milliseconds since the frame before, and spent on the rules and on drawing. */
  frame: number;
  rules: number;
  draw: number;
  /** Milliseconds the GPU took, or null where the browser does not say. */
  gpu: number | null;
}

const KEPT = 120;

const mean = (values: number[]) =>
  values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);

export class Stats {
  private samples: Sample[] = [];

  add(sample: Sample): void {
    this.samples.push(sample);
    if (this.samples.length > KEPT) this.samples.shift();
  }

  /** The averages, and the frame time that all but one frame in twenty came in under. */
  get summary(): Sample & { slow: number } {
    const frames = this.samples.map((s) => s.frame).sort((a, b) => a - b);
    const gpu = this.samples.map((s) => s.gpu).filter((ms) => ms !== null);
    return {
      frame: mean(frames),
      rules: mean(this.samples.map((s) => s.rules)),
      draw: mean(this.samples.map((s) => s.draw)),
      gpu: gpu.length ? mean(gpu) : null,
      slow: frames[Math.floor(frames.length * 0.95)] ?? 0,
    };
  }

  describe(backend: string, creatures: number): string {
    const { frame, slow, rules, draw, gpu } = this.summary;
    const ms = (value: number | null) => (value === null ? "unknown" : `${value.toFixed(2)} ms`);
    return [
      `${backend}, ${creatures} creatures`,
      `${frame ? Math.round(1000 / frame) : 0} fps, slow frames ${ms(slow)}`,
      `rules ${ms(rules)}, drawing ${ms(draw)}, GPU ${ms(gpu)}`,
    ].join("\n");
  }
}
