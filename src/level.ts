/**
 * The level as data: textured boxes, which the physics and the drawing both read.
 *
 * A walled yard. In the middle a platform with stairs up two sides, a bridge from it over
 * open floor to a ledge along the north wall, and a roofed room in one corner.
 */
import type { Box, Vec } from "./physics.ts";
import type { TextureName } from "./textures.ts";

export interface Solid extends Box {
  texture: TextureName;
  /** Seen but not felt, because a ramp stands in for it. */
  ghost?: boolean;
}

export interface Level {
  solids: Solid[];
  /** Felt but not seen: the corners of each. */
  ramps: Vec[][];
  start: Vec;
  /** Creatures appear at random places on this stretch of floor. */
  spawn: Box;
}

const HALF = 20;
/** High enough to walk under the bridge. */
const DECK = 2.5;
const RISE = 0.25;
const TREAD = 0.4;

function box(texture: TextureName, x: Range, y: Range, z: Range): Solid {
  return {
    texture,
    min: { x: x[0], y: y[0], z: z[0] },
    max: { x: x[1], y: y[1], z: z[1] },
  };
}
type Range = readonly [number, number];

/**
 * Steps climbing from `foot` along x (`toward` is 1 or -1) up to `height`.
 *
 * The steps are only drawn. What is walked on is a ramp along their edges, so that going
 * up is as smooth as walking on the level.
 */
export function stairs(foot: number, toward: 1 | -1, z: Range, height: number) {
  const count = Math.round(height / RISE);
  const at = (steps: number) => foot + toward * steps * TREAD;
  const steps = Array.from({ length: count }, (_, i): Solid => {
    const x = [Math.min(at(i), at(i + 1)), Math.max(at(i), at(i + 1))] as const;
    return { ...box("metal", x, [0, (i + 1) * RISE], z), ghost: true };
  });
  const outline = [
    [at(-1), 0],
    [at(count - 1), height],
    [at(count), height],
    [at(count), 0],
  ] as const;
  return { steps, ramp: z.flatMap((side) => outline.map(([x, y]) => ({ x, y, z: side }))) };
}

const STAIRS = [
  stairs(-4 - (DECK / RISE) * TREAD, 1, [-1.5, 1.5], DECK),
  stairs(4 + (DECK / RISE) * TREAD, -1, [-1.5, 1.5], DECK),
];

function yard(): Solid[] {
  const wall = [0, 5] as const;
  const [low, high] = [-HALF, HALF];
  return [
    box("slabs", [low, high], [-1, 0], [low, high]),
    box("brick", [low - 1, high + 1], wall, [low - 1, low]),
    box("brick", [low - 1, high + 1], wall, [high, high + 1]),
    box("brick", [low - 1, low], wall, [low, high]),
    box("brick", [high, high + 1], wall, [low, high]),
  ];
}

function deck(): Solid[] {
  return [
    box("metal", [-4, 4], [0, DECK], [-3, 3]),
    ...STAIRS.flatMap(({ steps }) => steps),
    box("planks", [-1, 1], [DECK - 0.25, DECK], [-17, -3]),
    box("slabs", [-12, 12], [0, DECK], [-HALF, -17]),
  ];
}

function room(): Solid[] {
  return [
    box("brick", [9, 9.5], [0, 3], [9, 13]),
    box("brick", [9, 9.5], [0, 3], [15.5, HALF]),
    box("brick", [9, 9.5], [2.4, 3], [13, 15.5]),
    box("brick", [9.5, HALF], [0, 3], [9, 9.5]),
    box("planks", [8.8, HALF], [3, 3.25], [8.8, HALF]),
  ];
}

function clutter(): Solid[] {
  const pillars = [-12, 12].flatMap((x) =>
    [-9, 5].map((z) => box("brick", [x - 0.75, x + 0.75], [0, 5], [z - 0.75, z + 0.75])),
  );
  return [
    ...pillars,
    box("crate", [-16, -14.5], [0, 1.5], [12, 13.5]),
    box("crate", [-14.4, -12.9], [0, 1.5], [12.3, 13.8]),
    box("crate", [-15.3, -13.8], [1.5, 3], [12.2, 13.7]),
    box("crate", [14, 15.5], [0, 1.5], [-13, -11.5]),
  ];
}

export function makeLevel(): Level {
  return {
    solids: [...yard(), ...deck(), ...room(), ...clutter()],
    ramps: STAIRS.map(({ ramp }) => ramp),
    start: { x: 0, y: 0, z: 17 },
    spawn: { min: { x: -19, y: 0, z: -16 }, max: { x: 19, y: 0, z: 13 } },
  };
}
