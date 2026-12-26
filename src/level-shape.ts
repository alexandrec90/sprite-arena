/** Turns the level's boxes into triangles, gathered by texture so each texture is one draw. */
import type { Solid } from "./level.ts";
import { TEXTURE_METRES, type TextureName } from "./textures.ts";

export interface Shape {
  positions: number[];
  normals: number[];
  uvs: number[];
  indices: number[];
}

type Triple = readonly [number, number, number];

/** A side of a box: which way it looks, and which ways its picture runs right and down. */
const SIDES: readonly { normal: Triple; right: Triple; down: Triple }[] = [
  { normal: [1, 0, 0], right: [0, 0, -1], down: [0, -1, 0] },
  { normal: [-1, 0, 0], right: [0, 0, 1], down: [0, -1, 0] },
  { normal: [0, 0, 1], right: [1, 0, 0], down: [0, -1, 0] },
  { normal: [0, 0, -1], right: [-1, 0, 0], down: [0, -1, 0] },
  { normal: [0, 1, 0], right: [1, 0, 0], down: [0, 0, 1] },
  { normal: [0, -1, 0], right: [1, 0, 0], down: [0, 0, -1] },
];

const CORNERS = [[0, 0], [0, 1], [1, 1], [1, 0]] as const;

function addSide(shape: Shape, solid: Solid, side: (typeof SIDES)[number]): void {
  const min = [solid.min.x, solid.min.y, solid.min.z];
  const max = [solid.max.x, solid.max.y, solid.max.z];
  const first = shape.positions.length / 3;
  for (const [u, v] of CORNERS) {
    for (let axis = 0; axis < 3; axis++) {
      // Along its own axis a corner is at one end; along the others `u` or `v` says which.
      const toward = side.normal[axis]! + side.right[axis]! * (u * 2 - 1) + side.down[axis]! * (v * 2 - 1);
      shape.positions.push(toward > 0 ? max[axis]! : min[axis]!);
    }
    shape.normals.push(...side.normal);
    const span = (way: Triple) => way.reduce((sum, w, i) => sum + Math.abs(w) * (max[i]! - min[i]!), 0);
    shape.uvs.push((u * span(side.right)) / TEXTURE_METRES, (v * span(side.down)) / TEXTURE_METRES);
  }
  shape.indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
}

export function shapeLevel(solids: readonly Solid[]): Map<TextureName, Shape> {
  const shapes = new Map<TextureName, Shape>();
  for (const solid of solids) {
    const shape = shapes.get(solid.texture) ?? { positions: [], normals: [], uvs: [], indices: [] };
    shapes.set(solid.texture, shape);
    for (const side of SIDES) {
      const buried = side.normal[1] === -1 && solid.min.y <= 0;
      if (!buried) addSide(shape, solid, side);
    }
  }
  return shapes;
}
