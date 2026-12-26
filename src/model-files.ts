/**
 * Vite plugin that puts sprite-bench's models under `/models/`: read from its `runs`
 * folder while developing, copied into the site by a build.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";

import type { Plugin } from "vite";

const FILE = /^[\w-]+\.(png|json)$/;

/** The `runs` folder of the sprite-bench checkout beside this one, or beside a parent. */
export function findRuns(start: string): string | undefined {
  for (let folder = start; ; folder = dirname(folder)) {
    const runs = join(dirname(folder), "sprite-bench", "runs");
    if (existsSync(runs)) return runs;
    if (dirname(folder) === folder) return undefined;
  }
}

export function listModels(runs: string | undefined): string[] {
  if (!runs || !existsSync(runs)) return [];
  return readdirSync(runs)
    .filter((name) => existsSync(join(runs, name, "sprites", "offsets.json")))
    .sort();
}

/** What `/models/<path>` holds, or undefined for anything that is not part of a model. */
export function readModelFile(runs: string | undefined, path: string): Buffer | undefined {
  if (path === "index.json") return Buffer.from(JSON.stringify(listModels(runs)));
  const [name, file, ...rest] = path.split("/");
  if (!runs || !name || !file || rest.length || !FILE.test(file)) return undefined;
  if (!listModels(runs).includes(name)) return undefined;
  const full = join(runs, name, "sprites", file);
  return existsSync(full) ? readFileSync(full) : undefined;
}

export function modelFiles(runs: string | undefined): Plugin {
  return {
    name: "model-files",
    configureServer(server) {
      server.middlewares.use("/models", (request, response) => {
        const path = decodeURIComponent((request.url ?? "").split("?")[0]!.slice(1));
        const body = readModelFile(runs, path);
        response.statusCode = body ? 200 : 404;
        response.setHeader("Content-Type", path.endsWith(".png") ? "image/png" : "application/json");
        response.end(body);
      });
    },
    generateBundle() {
      const paths = listModels(runs).flatMap((name) =>
        readdirSync(join(runs!, name, "sprites"))
          .filter((file) => FILE.test(file))
          .map((file) => `${name}/${file}`),
      );
      for (const path of ["index.json", ...paths]) {
        this.emitFile({
          type: "asset",
          fileName: `models/${path}`,
          source: readModelFile(runs, path)!,
        });
      }
    },
  };
}
