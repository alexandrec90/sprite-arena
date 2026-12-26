/** Packs a model's pictures into one texture, so that all its creatures draw in one call. */
import { WALK } from "./acting.ts";
import type { Model, Picture } from "./models.ts";

/** How tall every model stands, in metres, however many pixels it was drawn with. */
export const STANDING = 1.8;
/** Empty pixels around each picture, so that none shows at a neighbour's edge. */
const GAP = 1;

export interface Pixels {
  width: number;
  height: number;
  data: Uint8Array | Uint8ClampedArray;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Where a picture is in the atlas, from 0 to 1, and its size around the feet in metres. */
export interface Cell {
  u: number;
  v: number;
  du: number;
  dv: number;
  left: number;
  bottom: number;
  width: number;
  height: number;
}

export interface Atlas extends Pixels {
  cells: Map<string, Cell>;
}

/** The part of a picture that is not fully clear; one pixel when all of it is. */
export function trim({ width, height, data }: Pixels): Rect {
  let [left, top, right, bottom] = [width, height, -1, -1];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!data[(y * width + x) * 4 + 3]) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = y;
    }
  }
  if (right < 0) return { x: 0, y: 0, width: 1, height: 1 };
  return { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

/** Places for the sizes, in rows from the tallest down, and the power-of-two sheet needed. */
export function pack(sizes: readonly { width: number; height: number }[]) {
  const area = sizes.reduce((sum, s) => sum + (s.width + GAP) * (s.height + GAP), 0);
  const widest = Math.max(1, ...sizes.map((s) => s.width + GAP));
  const width = 2 ** Math.ceil(Math.log2(Math.max(widest, Math.sqrt(area))));
  const places: { x: number; y: number }[] = [];
  let [x, y, row] = [0, 0, 0];
  const order = sizes.map((_, i) => i).sort((a, b) => sizes[b]!.height - sizes[a]!.height);
  for (const i of order) {
    const size = sizes[i]!;
    if (x + size.width + GAP > width) [x, y, row] = [0, y + row, 0];
    places[i] = { x, y };
    x += size.width + GAP;
    row = Math.max(row, size.height + GAP);
  }
  return { width, height: 2 ** Math.ceil(Math.log2(Math.max(1, y + row))), places };
}

function copy(from: Pixels, part: Rect, to: Pixels, at: { x: number; y: number }): void {
  for (let row = 0; row < part.height; row++) {
    const start = ((part.y + row) * from.width + part.x) * 4;
    const pixels = from.data.subarray(start, start + part.width * 4);
    to.data.set(pixels, ((at.y + row) * to.width + at.x) * 4);
  }
}

export function makeAtlas(model: Model, images: ReadonlyMap<string, Pixels>): Atlas {
  const pictures = new Map<string, Picture>();
  for (const frame of [...model.clips.values()].flat()) {
    for (const picture of frame.pictures) pictures.set(picture.file, picture);
  }
  const parts = [...pictures.values()].map((picture) => {
    const image = images.get(picture.file);
    if (!image) throw new Error(`${model.name}: ${picture.file} is missing`);
    return { picture, image, part: trim(image) };
  });
  const { width, height, places } = pack(parts.map(({ part }) => part));
  const sheet = { width, height, data: new Uint8Array(width * height * 4) };

  const front = model.clips.get(WALK)![0]!.pictures[0]!;
  const top = parts.find(({ picture }) => picture.file === front.file)!.part.y;
  const metres = STANDING / Math.max(1, front.y - top);

  const cells = new Map<string, Cell>();
  parts.forEach(({ picture, image, part }, i) => {
    const at = places[i]!;
    copy(image, part, sheet, at);
    cells.set(picture.file, {
      u: at.x / width,
      v: at.y / height,
      du: part.width / width,
      dv: part.height / height,
      left: (part.x - picture.x) * metres,
      // Blood runs a few pixels below the feet, where the floor would hide it.
      bottom: Math.max(0, picture.y - part.y - part.height) * metres,
      width: part.width * metres,
      height: part.height * metres,
    });
  });
  return { ...sheet, cells };
}
