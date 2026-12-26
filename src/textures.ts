/** The level's pixel textures, drawn in code: 64 pixels square, repeating every two metres. */

export const TEXTURE_SIZE = 64;
export const TEXTURE_METRES = 2;

type Color = readonly [number, number, number];
/** The colour at a pixel, given steady noise from 0 to 1 for that pixel. */
type Painter = (x: number, y: number, noise: number) => Color;

const shade = (color: Color, by: number): Color => [color[0] * by, color[1] * by, color[2] * by];

/** Noise that depends only on where it is asked for. */
export function hash(x: number, y: number): number {
  let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}

/** Lit along the top and left of each tile and dark along the other two sides. */
function bevel(x: number, y: number, width: number, height: number): number {
  if (x === width - 1 || y === height - 1) return 0.55;
  return x === 0 || y === 0 ? 1.18 : 1;
}

const PAINTERS = {
  brick(x, y, noise) {
    const row = Math.floor(y / 8);
    const along = (x + (row % 2) * 8) % TEXTURE_SIZE;
    const tint = 0.8 + 0.3 * hash(Math.floor(along / 16), row);
    return shade([134, 74, 58], tint * bevel(along % 16, y % 8, 16, 8) * (0.88 + 0.2 * noise));
  },
  slabs(x, y, noise) {
    const tint = 0.85 + 0.2 * hash(Math.floor(x / 32), Math.floor(y / 32) + 9);
    return shade([112, 108, 102], tint * bevel(x % 32, y % 32, 32, 32) * (0.86 + 0.22 * noise));
  },
  metal(x, y, noise) {
    const rivet = x % 32 > 2 && x % 32 < 5 && y % 16 > 2 && y % 16 < 5;
    const lit = rivet ? 1.45 : bevel(x % 32, y % 16, 32, 16);
    return shade([84, 96, 106], lit * (0.92 + 0.12 * noise));
  },
  planks(x, y, noise) {
    const board = Math.floor(x / 16);
    const grain = 0.8 + 0.35 * hash(x, Math.floor((y + board * 11) / 9));
    return shade([124, 90, 56], (x % 16 === 15 ? 0.5 : grain) * (0.94 + 0.1 * noise));
  },
  crate(x, y, noise) {
    const [u, v] = [x % 48, y % 48];
    const frame = Math.min(u, v, 47 - u, 47 - v) < 6 || Math.abs(u - v) < 4;
    const lit = frame ? 1.2 : 0.75 + 0.15 * hash(Math.floor(u / 7), 3);
    return shade([142, 106, 62], lit * (0.88 + 0.18 * noise));
  },
} satisfies Record<string, Painter>;

export type TextureName = keyof typeof PAINTERS;
export const TEXTURE_NAMES = Object.keys(PAINTERS) as TextureName[];

export function paintTexture(name: TextureName): Uint8Array<ArrayBuffer> {
  const pixels = new Uint8Array(TEXTURE_SIZE * TEXTURE_SIZE * 4);
  for (let y = 0; y < TEXTURE_SIZE; y++) {
    for (let x = 0; x < TEXTURE_SIZE; x++) {
      const color = PAINTERS[name](x, y, hash(x, y));
      const at = (y * TEXTURE_SIZE + x) * 4;
      for (let i = 0; i < 3; i++) pixels[at + i] = Math.min(255, Math.round(color[i]!));
      pixels[at + 3] = 255;
    }
  }
  return pixels;
}
