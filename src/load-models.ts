/** Fetches models and unpacks their pictures, which only a browser can do. */
import { type Atlas, type Pixels, makeAtlas } from "./atlas.ts";
import { type Model, parseModel } from "./models.ts";

export interface LoadedModel {
  model: Model;
  atlas: Atlas;
}

async function get(url: string): Promise<Response> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: the server answered ${response.status}`);
  return response;
}

async function readPixels(url: string): Promise<Pixels> {
  const blob = await (await get(url)).blob();
  const image = await createImageBitmap(blob, {
    premultiplyAlpha: "none",
    colorSpaceConversion: "none",
  });
  const { width, height } = image;
  const context = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true })!;
  context.drawImage(image, 0, 0);
  image.close();
  return { width, height, data: context.getImageData(0, 0, width, height).data };
}

async function loadModel(base: string, name: string): Promise<LoadedModel> {
  const folder = `${base}models/${encodeURIComponent(name)}`;
  const model = parseModel(name, await (await get(`${folder}/offsets.json`)).json());
  const files = new Set([...model.clips.values()].flat().flatMap((f) => f.pictures.map((p) => p.file)));
  const images = await Promise.all(
    [...files].map(async (file) => [file, await readPixels(`${folder}/${file}`)] as const),
  );
  return { model, atlas: makeAtlas(model, new Map(images)) };
}

/** Every model, or only those named. One that cannot be read is left out, with a warning. */
export async function loadModels(base: string, only: readonly string[]): Promise<LoadedModel[]> {
  const names = (await (await get(`${base}models/index.json`)).json()) as string[];
  const wanted = only.length ? names.filter((name) => only.includes(name)) : names;
  const loaded = await Promise.allSettled(wanted.map((name) => loadModel(base, name)));
  return loaded.flatMap((result) => {
    if (result.status === "fulfilled") return [result.value];
    console.warn("Left out a model:", result.reason);
    return [];
  });
}
