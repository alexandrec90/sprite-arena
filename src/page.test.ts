/** The small pieces around the game: time, options, keys, readout and the model files. */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, test } from "vitest";

import { Clock } from "./clock.ts";
import { intentOf } from "./input.ts";
import { findRuns, listModels, readModelFile } from "./model-files.ts";
import { crowd, readOptions } from "./options.ts";
import { Stats } from "./stats.ts";

describe("Clock", () => {
  test("runs the same number of steps at any frame rate", () => {
    for (const rate of [30, 60, 75, 144, 240]) {
      const clock = new Clock(1 / 60);
      let steps = 0;
      for (let i = 0; i < rate * 10; i++) steps += clock.steps(1 / rate);
      expect(Math.abs(steps - 600)).toBeLessThanOrEqual(1);
    }
  });

  test("says how far it is into the next step", () => {
    const clock = new Clock(0.1);
    expect(clock.steps(0.125)).toBe(1);
    expect(clock.between).toBeCloseTo(0.25);
  });

  test("does not race to catch up after a stall", () => {
    expect(new Clock(1 / 60).steps(30)).toBe(5);
  });
});

describe("options", () => {
  test("are the usual ones without any", () => {
    expect(readOptions("")).toEqual({ count: null, models: [], webgl: false, pixels: 1, stats: false });
  });

  test("are read from the address", () => {
    expect(readOptions("?count=50&models=a,%20b&webgl&pixels=3&stats")).toEqual({
      count: 50,
      models: ["a", "b"],
      webgl: true,
      pixels: 3,
      stats: true,
    });
  });

  test("ignore a silly count and cap a huge one", () => {
    expect(readOptions("?count=-3").count).toBeNull();
    expect(readOptions("?count=many").count).toBeNull();
    expect(readOptions("?count=99999").count).toBe(1000);
  });

  test("show every model at least once unless told how many", () => {
    expect(crowd(null, 3)).toBe(12);
    expect(crowd(null, 20)).toBe(20);
    expect(crowd(2, 20)).toBe(2);
    expect(crowd(5, 0)).toBe(0);
  });
});

test("keys held become where to go", () => {
  expect(intentOf(new Set(["KeyW", "KeyD", "ShiftLeft"]))).toEqual({ forward: 1, right: 1, run: true });
  expect(intentOf(new Set(["KeyS", "KeyA"]))).toEqual({ forward: -1, right: -1, run: false });
  expect(intentOf(new Set(["KeyW", "KeyS"]))).toEqual({ forward: 0, right: 0, run: false });
});

test("the readout averages recent frames", () => {
  const stats = new Stats();
  expect(stats.describe("WebGPU", 0)).toContain("0 fps");
  expect(stats.describe("WebGPU", 0)).toContain("GPU unknown");
  for (let i = 0; i < 500; i++) stats.add({ frame: i < 300 ? 100 : 10, rules: 1, draw: 2, gpu: 3 });
  expect(stats.summary).toEqual({ frame: 10, rules: 1, draw: 2, gpu: 3, slow: 10 });
  expect(stats.describe("WebGPU", 7)).toBe(
    "WebGPU, 7 creatures\n100 fps, slow frames 10.00 ms\nrules 1.00 ms, drawing 2.00 ms, GPU 3.00 ms",
  );
});

describe("model files", () => {
  let root: string;
  let runs: string;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "arena-"));
    runs = join(root, "sprite-bench", "runs");
    mkdirSync(join(runs, "demon", "sprites"), { recursive: true });
    mkdirSync(join(runs, "comparison"));
    writeFileSync(join(runs, "demon", "sprites", "offsets.json"), "{}");
    writeFileSync(join(runs, "secret.json"), "{}");
  });
  afterEach(() => rmSync(root, { recursive: true }));

  test("are found beside this checkout or beside a parent of it", () => {
    expect(findRuns(join(root, "sprite-arena"))).toBe(runs);
    expect(findRuns(join(root, "sprite-arena", ".claude", "worktrees", "one"))).toBe(runs);
  });

  test("are listed only where there are sprites", () => {
    expect(listModels(runs)).toEqual(["demon"]);
    expect(listModels(undefined)).toEqual([]);
    expect(readModelFile(runs, "index.json")!.toString()).toBe('["demon"]');
    expect(readModelFile(undefined, "index.json")!.toString()).toBe("[]");
  });

  test("are served, and nothing else is", () => {
    expect(readModelFile(runs, "demon/offsets.json")!.toString()).toBe("{}");
    for (const path of ["demon/none.png", "../secret.json", "demon/../../secret.json", "demon", "", "x/offsets.json"]) {
      expect(readModelFile(runs, path)).toBeUndefined();
    }
  });
});
