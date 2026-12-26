import { describe, expect, test } from "vitest";

import { type Pixels, STANDING, makeAtlas, pack, trim } from "./atlas.ts";
import { parseModel, seenAngle, timingsOf } from "./models.ts";

/** Entries for one animation: a letter each frame, turning through eight angles or not. */
function entries(animation: string, letters: string, turning: boolean, ms?: number) {
  const angles = turning ? [1, 2, 3, 4, 5, 6, 7, 8] : [0];
  return Object.fromEntries(
    [...letters].flatMap((letter) =>
      angles.map((angle) => [`MONS${letter}${angle}.png`, { animation, x: 5, y: 9, ms }]),
    ),
  );
}

describe("parseModel", () => {
  test("reads frames, angles and times in order", () => {
    const model = parseModel("demon", {
      ...entries("death", "CD", false, 200),
      ...entries("walk", "AB", true, 100),
    });
    const walk = model.clips.get("walk")!;
    expect(walk).toHaveLength(2);
    expect(walk[1]!.pictures.map((p) => p.file)).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map((n) => `MONSB${n}.png`));
    expect(model.clips.get("death")![0]!.pictures).toEqual([{ file: "MONSC0.png", x: 5, y: 9 }]);
    expect(timingsOf(model).get("death")).toEqual([0.2, 0.2]);
  });

  test("gives an export without times the usual one", () => {
    expect(timingsOf(parseModel("old", entries("walk", "A", true))).get("walk")).toEqual([0.15]);
  });

  test("glides in the first turning frame without a walk, or in what there is", () => {
    const turning = parseModel("g", { ...entries("death", "A", false), ...entries("attack", "BC", true) });
    expect(turning.clips.get("walk")).toEqual([turning.clips.get("attack")![0]]);
    const flat = parseModel("f", entries("death", "AB", false));
    expect(flat.clips.get("walk")).toEqual([flat.clips.get("death")![0]]);
  });

  test.each([
    ["nothing", null, "no animations"],
    ["no entries", {}, "no animations"],
    ["a bad entry", { "MONSA0.png": { x: 1 } }, "bad entry"],
    ["a bad name", { "notes.txt": { animation: "walk", x: 1, y: 1 } }, "bad entry"],
    ["a missing angle", { "MONSA3.png": { animation: "walk", x: 1, y: 1 } }, "angles 3"],
  ])("refuses %s", (_, offsets, message) => {
    expect(() => parseModel("bad", offsets)).toThrow(message);
  });
});

test.each([
  ["facing the viewer", 0, 0],
  ["nearly facing the viewer", 20, 0],
  ["facing screen-left", -90, 2],
  ["facing away", 180, 4],
  ["facing screen-right", 90, 6],
])("%s", (_, degrees, angle) => {
  // The creature is straight ahead of a viewer looking along -z, so the way back is +z.
  const toward = Math.PI;
  expect(seenAngle(toward + (degrees * Math.PI) / 180, toward)).toBe(angle);
});

/** Clear, but for a solid rectangle of one colour. */
function picture(width: number, height: number, [x, y, w, h]: number[], red = 255): Pixels {
  const data = new Uint8Array(width * height * 4);
  for (let row = y!; row < y! + h!; row++) {
    for (let column = x!; column < x! + w!; column++) data.set([red, 0, 0, 255], (row * width + column) * 4);
  }
  return { width, height, data };
}

test("trim finds the solid part", () => {
  expect(trim(picture(10, 12, [2, 3, 4, 5]))).toEqual({ x: 2, y: 3, width: 4, height: 5 });
  expect(trim(picture(10, 12, [0, 0, 0, 0]))).toEqual({ x: 0, y: 0, width: 1, height: 1 });
});

test("pack keeps everything on the sheet and apart", () => {
  const sizes = Array.from({ length: 60 }, (_, i) => ({ width: 5 + ((i * 7) % 40), height: 9 + ((i * 13) % 50) }));
  const { width, height, places } = pack(sizes);
  expect(Math.log2(width) % 1).toBe(0);
  expect(Math.log2(height) % 1).toBe(0);
  const used = new Set<number>();
  sizes.forEach((size, i) => {
    const { x, y } = places[i]!;
    expect(x + size.width).toBeLessThanOrEqual(width);
    expect(y + size.height).toBeLessThanOrEqual(height);
    for (let a = x; a < x + size.width; a++) {
      for (let b = y; b < y + size.height; b++) {
        expect(used.has(b * width + a)).toBe(false);
        used.add(b * width + a);
      }
    }
  });
});

describe("makeAtlas", () => {
  const model = parseModel("m", {
    "MONSA0.png": { animation: "walk", x: 5, y: 11 },
    "MONSB0.png": { animation: "death", x: 5, y: 11 },
  });
  const images = new Map([
    ["MONSA0.png", picture(10, 14, [3, 2, 4, 9], 10)],
    ["MONSB0.png", picture(10, 14, [1, 10, 8, 3], 20)],
  ]);

  test("stands every model equally tall, with its feet on the floor", () => {
    const cell = makeAtlas(model, images).cells.get("MONSA0.png")!;
    expect(cell.bottom).toBe(0);
    expect(cell.height).toBeCloseTo(STANDING);
    expect(cell.left).toBeCloseTo((-2 * STANDING) / 9);
  });

  test("lifts what runs below the feet up onto the floor", () => {
    expect(makeAtlas(model, images).cells.get("MONSB0.png")!.bottom).toBe(0);
  });

  test("copies each picture to where its cell says", () => {
    const { cells, width, height, data } = makeAtlas(model, images);
    for (const [file, red] of [["MONSA0.png", 10], ["MONSB0.png", 20]] as const) {
      const { u, v, du, dv } = cells.get(file)!;
      const corner = (x: number, y: number) => data[(Math.round(y * height) * width + Math.round(x * width)) * 4];
      expect(corner(u, v)).toBe(red);
      expect(corner(u + du - 1 / width, v + dv - 1 / height)).toBe(red);
    }
  });

  test("says which picture is missing", () => {
    expect(() => makeAtlas(model, new Map())).toThrow("MONSA0.png");
  });
});
