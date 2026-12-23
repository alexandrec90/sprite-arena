import { describe, expect, test } from "vitest";

import type { Timings } from "./acting.ts";
import { type Level, type Solid, makeLevel, stairs } from "./level.ts";
import { Physics, type Vec, type Walker } from "./physics.ts";
import {
  CREATURE,
  type Intent,
  PLAYER_SPEED,
  STEP,
  Simulation,
  WALK_SPEED,
  direction,
  headingOf,
} from "./simulation.ts";
import { seeded } from "./test/seeded.ts";

const WALKING: Timings = new Map([["walk", [0.1, 0.1]]]);
const ALL: Timings = new Map([
  ["walk", Array(8).fill(0.1)],
  ["attack", [0.2, 0.05, 0.3]],
  ["death", Array(6).fill(0.15)],
]);
const STILL: Intent = { forward: 0, right: 0, run: false };
const AHEAD: Intent = { forward: 1, right: 0, run: false };

const floor: Solid = { texture: "slabs", min: { x: -20, y: -1, z: -20 }, max: { x: 20, y: 0, z: 20 } };
const wall: Solid = { texture: "brick", min: { x: -5, y: 0, z: -6 }, max: { x: 5, y: 3, z: -5 } };

async function play(solids = [floor], start: Vec = { x: 0, y: 0, z: 0 }, ramps: Vec[][] = []) {
  const level: Level = { solids, ramps, start, spawn: { min: start, max: start } };
  return new Simulation(await Physics.load(), level, [], 0, seeded(1));
}

function run(game: Simulation, seconds: number, intent = STILL): void {
  for (let i = 0; i < seconds / STEP; i++) game.step(intent);
}

const gap = (a: Walker, b: Walker) => Math.hypot(a.feet.x - b.feet.x, a.feet.z - b.feet.z);

test("a heading and its direction are the same thing", () => {
  expect(direction(0)).toEqual({ x: -0, z: -1 });
  for (const heading of [-3, -1, 0.5, 2]) {
    const { x, z } = direction(heading);
    expect(headingOf(x, z)).toBeCloseTo(heading);
  }
});

describe("the player", () => {
  test.each([
    ["forward", { forward: 1, right: 0 }, 0, -1],
    ["back", { forward: -1, right: 0 }, 0, 1],
    ["right", { forward: 0, right: 1 }, 1, 0],
    ["left", { forward: 0, right: -1 }, -1, 0],
  ])("walks %s", async (_, keys, x, z) => {
    const game = await play();
    run(game, 1, { ...keys, run: false });
    expect(game.player.feet.x).toBeCloseTo(x * PLAYER_SPEED, 1);
    expect(game.player.feet.z).toBeCloseTo(z * PLAYER_SPEED, 1);
  });

  test("walks where they look, no faster on a diagonal", async () => {
    const game = await play();
    game.look(Math.PI / 2, 0);
    run(game, 1, { forward: 1, right: 1, run: false });
    const { x, z } = game.player.feet;
    expect(Math.hypot(x, z)).toBeCloseTo(PLAYER_SPEED, 1);
    expect(x).toBeCloseTo(z);
    expect(x).toBeLessThan(-1);
  });

  test("runs faster", async () => {
    const game = await play();
    run(game, 1, { ...AHEAD, run: true });
    expect(-game.player.feet.z).toBeGreaterThan(PLAYER_SPEED * 1.5);
  });

  test("cannot look past straight up or down", async () => {
    const game = await play();
    game.look(0, 9);
    expect(game.pitch).toBeLessThan(Math.PI / 2);
    game.look(0, -99);
    expect(game.pitch).toBeGreaterThan(-Math.PI / 2);
  });

  test("is stopped by a wall and slides along it", async () => {
    const game = await play([floor, wall]);
    run(game, 3, AHEAD);
    expect(game.player.feet.z).toBeGreaterThan(-4.6);
    game.look(-Math.PI / 4, 0);
    run(game, 1, AHEAD);
    expect(game.player.feet.x).toBeGreaterThan(2);
    expect(game.player.feet.z).toBeGreaterThan(-4.65);
  });

  test("climbs stairs and falls off the far side", async () => {
    const { steps, ramp } = stairs(-2, -1, [-2, 2], 2);
    const game = await play([floor, ...steps], { x: 0, y: 0, z: 0 }, [ramp]);
    game.look(Math.PI / 2, 0);
    let highest = 0;
    for (let i = 0; i < 3 / STEP; i++) {
      const { y } = game.player.feet;
      game.step(AHEAD);
      expect(game.player.feet.y - y).toBeLessThan(0.08); // No jerk from step to step.
      highest = Math.max(highest, game.player.feet.y);
    }
    expect(highest).toBeCloseTo(2, 1);
    expect(game.player.feet.x).toBeLessThan(-6);
    expect(game.player.feet.y).toBeCloseTo(0, 1);
  });

  test("walks around a creature, never through it", async () => {
    const game = await play();
    const { walker } = game.addCreature({ name: "m", timings: ALL }, { x: 0.1, y: 0, z: -3 }, 0);
    game.creatures.length = 0; // It stands there without a will of its own.
    for (let i = 0; i < 3 / STEP; i++) {
      game.step(AHEAD);
      expect(gap(game.player, walker)).toBeGreaterThan(0.84);
    }
    expect(game.player.feet.z).toBeLessThan(-4);
  });
});

describe("a creature", () => {
  const at = (x: number, z: number) => ({ x, y: 0, z });
  const walker = { name: "m", timings: WALKING };

  test("walks the way it heads", async () => {
    const game = await play([floor], at(10, 10));
    const creature = game.addCreature(walker, at(0, 0), Math.PI / 2);
    run(game, 2);
    expect(creature.walker.feet.x).toBeCloseTo(-2 * WALK_SPEED, 1);
    expect(creature.heading).toBe(Math.PI / 2);
  });

  test("stands still while it does anything but walk", async () => {
    const game = await play([floor], at(10, 10));
    const creature = game.addCreature({ name: "m", timings: ALL }, at(0, 0), 0);
    run(game, 0.5);
    creature.acting.play([{ clip: "attack", frame: 0, seconds: 9 }]);
    const { z } = creature.walker.feet;
    run(game, 1);
    expect(creature.walker.feet.z).toBe(z);
    expect(creature.walker.before.z).toBe(z);
  });

  test("turns back from a wall", async () => {
    const game = await play([floor, wall], at(10, 10));
    const creature = game.addCreature(walker, at(0, -3.5), 0);
    run(game, 2);
    expect(direction(creature.heading).z).toBeGreaterThan(0);
  });

  test("turns back from an edge too low to walk under", async () => {
    const low: Solid = { ...wall, min: { ...wall.min, y: 1.75 } };
    const game = await play([floor, low], at(10, 10));
    const creature = game.addCreature(walker, at(0, -3.5), 0);
    run(game, 2);
    expect(direction(creature.heading).z).toBeGreaterThan(0);
  });

  test("turns away from another, and so does the other", async () => {
    const game = await play([floor], at(10, 10));
    const a = game.addCreature(walker, at(-1, 0), headingOf(1, 0));
    const b = game.addCreature(walker, at(1, 0), headingOf(-1, 0));
    run(game, 1.5);
    expect(direction(a.heading).x).toBeLessThan(0);
    expect(direction(b.heading).x).toBeGreaterThan(0);
    expect(gap(a.walker, b.walker)).toBeGreaterThan(1.2);
  });

  test("turns away from the player", async () => {
    const game = await play([floor], at(0, 0));
    const creature = game.addCreature(walker, at(-2, 0), headingOf(1, 0));
    run(game, 2);
    expect(direction(creature.heading).x).toBeLessThan(0);
  });
});

describe("a crowd in the real level", () => {
  test.each([1, 2, 3])("never overlaps, gets stuck or leaves the level (seed %i)", async (seed) => {
    const random = seeded(seed);
    const level = makeLevel();
    const cast = [
      { name: "a", timings: ALL },
      { name: "b", timings: WALKING },
    ];
    const game = new Simulation(await Physics.load(), level, cast, 60, random);
    expect(game.creatures.map((c) => c.model).slice(0, 3)).toEqual(["a", "b", "a"]);
    const everyone = [game.player, ...game.creatures.map((c) => c.walker)];
    const from = everyone.map((w) => ({ ...w.feet }));
    const far = everyone.map(() => 0);
    const worst = { overlap: 0, sunk: 0, outside: 0, at: "" };
    const note = (kind: "overlap" | "sunk" | "outside", amount: number, step: number, a: Walker) => {
      if (amount <= Math.max(0.05, worst[kind])) return;
      worst[kind] = amount;
      worst.at += `${kind} ${amount.toFixed(3)} at step ${step}: ${JSON.stringify(a.feet)}\n`;
    };
    for (let i = 0; i < 30 / STEP; i++) {
      if (i % 40 === 0) game.look(random() * 6, 0);
      game.step({ forward: 1, right: 0, run: true });
      everyone.forEach((a, j) => {
        const { x, y, z } = a.feet;
        far[j] = Math.max(far[j]!, Math.hypot(x - from[j]!.x, z - from[j]!.z));
        note("sunk", -y, i, a);
        // Running at a wall, 13 cm a step, may press a few of them into it for a moment.
        note("outside", Math.max(Math.abs(x), Math.abs(z)) - 19.65, i, a);
        for (let k = j + 1; k < everyone.length; k++) {
          const b = everyone[k]!;
          if (Math.abs(y - b.feet.y) > 0.5) continue;
          const touching = CREATURE.radius + (j === 0 ? 0.4 : CREATURE.radius);
          note("overlap", touching - gap(a, b), i, a);
        }
      });
    }
    expect(worst.at).toBe("");
    const stuck = everyone.filter((_, j) => far[j]! < 1).map((w) => w.feet);
    expect(stuck).toEqual([]);
  });

  test("a level without room for them says so", async () => {
    const level = makeLevel();
    level.spawn = { min: { x: 0, y: 0, z: 0 }, max: { x: 1, y: 0, z: 1 } };
    const cast = [{ name: "b", timings: WALKING }];
    const physics = await Physics.load();
    expect(() => new Simulation(physics, level, cast, 9, seeded(1))).toThrow("no room");
  });
});
