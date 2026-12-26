import { describe, expect, test } from "vitest";

import { shapeLevel } from "./level-shape.ts";
import { type Solid, makeLevel, stairs } from "./level.ts";
import { Physics } from "./physics.ts";
import { TEXTURE_NAMES, TEXTURE_SIZE, hash, paintTexture } from "./textures.ts";

const cube: Solid = { texture: "crate", min: { x: 1, y: 2, z: 3 }, max: { x: 3, y: 3, z: 7 } };

const dot = (a: number[], b: number[]) => a.reduce((sum, value, i) => sum + value * b[i]!, 0);
const less = (a: number[], b: number[]) => a.map((value, i) => value - b[i]!);
const cross = (a: number[], b: number[]) => [
  a[1]! * b[2]! - a[2]! * b[1]!,
  a[2]! * b[0]! - a[0]! * b[2]!,
  a[0]! * b[1]! - a[1]! * b[0]!,
];

describe("shapeLevel", () => {
  test("every triangle looks outward and lies on the box", () => {
    const { positions, normals, indices } = shapeLevel([cube]).get("crate")!;
    const point = (i: number) => positions.slice(i * 3, i * 3 + 3);
    const middle = [2, 2.5, 5];
    expect(indices).toHaveLength(36);
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = indices.slice(i, i + 3).map(point) as [number[], number[], number[]];
      const normal = normals.slice(indices[i]! * 3, indices[i]! * 3 + 3);
      expect(dot(cross(less(b, a), less(c, a)), normal)).toBeGreaterThan(0);
      expect(dot(less(a, middle), normal)).toBeGreaterThan(0);
    }
    expect(new Set(positions.filter((_, i) => i % 3 === 0))).toEqual(new Set([1, 3]));
  });

  test("pictures keep their size: one repeat every two metres", () => {
    const { uvs } = shapeLevel([cube]).get("crate")!;
    expect(uvs.slice(0, 8)).toEqual([0, 0, 0, 0.5, 2, 0.5, 2, 0]);
  });

  test("leaves out the underside of what stands on the ground, and gathers by texture", () => {
    const standing = { ...cube, min: { ...cube.min, y: 0 } };
    const shapes = shapeLevel([standing, cube, { ...cube, texture: "brick" }]);
    expect(shapes.get("crate")!.indices).toHaveLength(30 + 36);
    expect(shapes.get("brick")!.indices).toHaveLength(36);
  });
});

test("stairs climb to their height, with a ramp over their edges", () => {
  const { steps, ramp } = stairs(5, -1, [0, 1], 2);
  expect(steps).toHaveLength(8);
  expect(Math.max(...ramp.map((corner) => corner.y))).toBe(2);
  expect(Math.max(...ramp.map((corner) => corner.x))).toBeCloseTo(5.4);
  expect(steps[0]!.max).toEqual({ x: 5, y: 0.25, z: 1 });
  expect(steps.at(-1)!.max.y).toBe(2);
  expect(steps.at(-1)!.min.x).toBeCloseTo(5 - 8 * 0.4);
});

test("the level's boxes are the right way round, and the start is clear", async () => {
  const { solids, start } = makeLevel();
  const physics = await Physics.load();
  for (const { min, max } of solids) {
    expect(max.x > min.x && max.y > min.y && max.z > min.z).toBe(true);
    physics.addBox({ min, max });
  }
  physics.step(1 / 60);
  expect(physics.isFree(start, 0.4, 1.8)).toBe(true);
  expect(physics.isFree({ x: 0, y: 0, z: 0 }, 0.4, 1.8)).toBe(false);
});

test("textures are solid, varied and the same every time", () => {
  expect(hash(3, 4)).toBe(hash(3, 4));
  for (const name of TEXTURE_NAMES) {
    const pixels = paintTexture(name);
    expect(pixels).toHaveLength(TEXTURE_SIZE ** 2 * 4);
    expect(pixels.every((value, i) => i % 4 !== 3 || value === 255)).toBe(true);
    expect(new Set(pixels).size).toBeGreaterThan(30);
    expect(paintTexture(name)).toEqual(pixels);
  }
});
