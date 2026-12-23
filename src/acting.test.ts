import { expect, test } from "vitest";

import { Acting, LIE_SECONDS, SHORTEST, type Timings, perform, walk } from "./acting.ts";
import { seeded } from "./test/seeded.ts";

const TIMINGS: Timings = new Map([
  ["walk", Array(8).fill(0.1)],
  ["attack", [0.2, 0.05, 0.3]],
  ["pain", [0.15]],
  ["death", Array(6).fill(0.15)],
  ["gib", Array(6).fill(0.15)],
]);

test.each(["death", "gib"])("%s lies still, then plays in reverse to get up", (fall) => {
  const shown = perform(fall, TIMINGS);
  expect(shown.map((s) => s.frame)).toEqual([0, 1, 2, 3, 4, 5, 4, 3, 2, 1, 0]);
  expect(shown[5]!.seconds).toBeCloseTo(0.15 + LIE_SECONDS);
});

test("an attack plays once at its own times", () => {
  expect(perform("attack", TIMINGS).map((s) => [s.frame, s.seconds])).toEqual([
    [0, 0.2],
    [1, 0.05],
    [2, 0.3],
  ]);
});

test("a very short animation is held long enough to see", () => {
  const shown = perform("pain", TIMINGS);
  expect(shown).toHaveLength(1);
  expect(shown[0]!.seconds).toBeCloseTo(SHORTEST);
});

test("an animation without frames is an error", () => {
  expect(() => perform("dance", TIMINGS)).toThrow("dance");
});

test("a walk is whole cycles", () => {
  expect(walk(TIMINGS, 1).map((s) => s.frame)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2, 3, 4, 5, 6, 7]);
});

test("it mostly walks, and plays every animation before repeating one", () => {
  const acting = new Acting(TIMINGS, seeded(3));
  const acts: string[] = [];
  let walking = 0;
  const steps = 120 * 60;
  for (let i = 0; i < steps; i++) {
    acting.advance(1 / 60);
    walking += Number(acting.walking);
    if (acts.at(-1) !== acting.now.clip) acts.push(acting.now.clip);
  }
  const others = acts.filter((name) => name !== "walk");
  expect(new Set(others.slice(0, 4)).size).toBe(4);
  expect(acts.every((name, i) => i === 0 || (name === "walk") !== (acts[i - 1] === "walk"))).toBe(true);
  expect(walking / steps).toBeGreaterThan(0.6);
});

test("a model with only a walk keeps walking", () => {
  const acting = new Acting(new Map([["walk", [0.1, 0.1]]]), seeded(1));
  for (let i = 0; i < 3000; i++) {
    acting.advance(1 / 60);
    expect(acting.walking).toBe(true);
  }
});
