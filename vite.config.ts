/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from "vite";

import { findRuns, modelFiles } from "./src/model-files.ts";

// 5173 plus this project's slot, 21, in devkit's `ports.toml`.
const DEV_PORT = 5194;

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, import.meta.dirname, ""), ...process.env };
  return {
    plugins: [modelFiles(env.SPRITE_RUNS || findRuns(import.meta.dirname))],
    // Refuse to start rather than move to another port and leave the usual one showing
    // some other checkout's game. Set VITE_PORT to run two at once.
    server: { port: Number(env.VITE_PORT) || DEV_PORT, strictPort: true },
    // Three.js and Rapier are most of it, and the game cannot start without either.
    build: { chunkSizeWarningLimit: 6000 },
  };
});
