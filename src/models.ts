/**
 * Models as sprite-bench exports them: `offsets.json` and the PNGs it names, each a name, a
 * frame letter, then the angle: 1-8, or 0 for a frame that serves every angle.
 */
import { type Timings, WALK } from "./acting.ts";

export const ANGLES = 8;
/** For exports made before frames had their own times. */
const DEFAULT_MS = 150;

export interface Picture {
  file: string;
  /** The pixel that stands on the floor. */
  x: number;
  y: number;
}

export interface Frame {
  /** One, or one for each angle. */
  pictures: Picture[];
  seconds: number;
}

export interface Model {
  name: string;
  clips: Map<string, Frame[]>;
}

interface Entry {
  animation: string;
  x: number;
  y: number;
  ms?: number;
}

function isEntry(value: unknown): value is Entry {
  const entry = value as Entry | null;
  return (
    typeof entry?.animation === "string" &&
    typeof entry.x === "number" &&
    typeof entry.y === "number" &&
    (entry.ms === undefined || typeof entry.ms === "number")
  );
}

function toFrame(letter: string, found: Map<number, [string, Entry]>): Frame {
  const angles = [...found.keys()].sort((a, b) => a - b);
  const complete = angles.join() === "0" || angles.join() === "1,2,3,4,5,6,7,8";
  if (!complete) throw new Error(`frame ${letter} has angles ${angles.join()}, not 0 or 1-8`);
  const entries = angles.map((angle) => found.get(angle)!);
  return {
    pictures: entries.map(([file, { x, y }]) => ({ file, x, y })),
    seconds: Math.max(1, entries[0]![1].ms ?? DEFAULT_MS) / 1000,
  };
}

export function parseModel(name: string, offsets: unknown): Model {
  const grouped = new Map<string, Map<string, Map<number, [string, Entry]>>>();
  for (const [file, entry] of Object.entries(offsets ?? {}).sort(([a], [b]) => (a < b ? -1 : 1))) {
    const [, letter, angle] = /(.)(\d)\.png$/.exec(file) ?? [];
    if (!letter || !angle || !isEntry(entry)) throw new Error(`${name}: bad entry for ${file}`);
    const letters = grouped.get(entry.animation) ?? new Map();
    grouped.set(entry.animation, letters);
    letters.set(letter, (letters.get(letter) ?? new Map()).set(Number(angle), [file, entry]));
  }
  if (!grouped.size) throw new Error(`${name}: no animations`);
  const clips = new Map<string, Frame[]>();
  for (const [animation, letters] of grouped) {
    clips.set(animation, [...letters].map(([letter, found]) => toFrame(letter, found)));
  }
  if (!clips.has(WALK)) clips.set(WALK, [standing(clips)]);
  return { name, clips };
}

/** The frame to glide about in for a model that was exported without a walk. */
function standing(clips: Map<string, Frame[]>): Frame {
  const all = [...clips.values()];
  return (all.find(([first]) => first!.pictures.length > 1) ?? all[0]!)[0]!;
}

export function timingsOf(model: Model): Timings {
  return new Map([...model.clips].map(([name, frames]) => [name, frames.map((f) => f.seconds)]));
}

/** Which of the eight angles is seen: 0 from the front, 2 when it faces screen-left. */
export function seenAngle(heading: number, towardViewer: number): number {
  const turns = Math.round((towardViewer - heading) / ((2 * Math.PI) / ANGLES));
  return ((turns % ANGLES) + ANGLES) % ANGLES;
}
