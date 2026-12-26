/** What the page's address asks for, such as `?count=100&stats`. */

export interface Options {
  count: number | null;
  models: string[];
  webgl: boolean;
  pixels: number;
  stats: boolean;
}

const MOST = 1000;
const FEWEST = 12;

function whole(value: string | null, most: number): number | null {
  const number = Number(value);
  return value && Number.isInteger(number) && number >= 1 ? Math.min(number, most) : null;
}

export function readOptions(search: string): Options {
  const query = new URLSearchParams(search);
  return {
    count: whole(query.get("count"), MOST),
    models: (query.get("models") ?? "").split(",").map((s) => s.trim()).filter(Boolean),
    webgl: query.has("webgl"),
    pixels: whole(query.get("pixels"), 16) ?? 1,
    stats: query.has("stats"),
  };
}

/** How many creatures to show: as asked, or enough for every model to appear. */
export function crowd(count: number | null, models: number): number {
  return models ? (count ?? Math.max(FEWEST, models)) : 0;
}
