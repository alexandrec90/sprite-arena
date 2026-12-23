import "./style.css";

import { GPUTimer } from "three/webgpu";

import { Clock } from "./clock.ts";
import { Input } from "./input.ts";
import { makeLevel } from "./level.ts";
import { loadModels } from "./load-models.ts";
import { timingsOf } from "./models.ts";
import { crowd, readOptions } from "./options.ts";
import { Physics } from "./physics.ts";
import { STEP, Simulation } from "./simulation.ts";
import { Stats } from "./stats.ts";
import { View } from "./view.ts";

const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = find<HTMLCanvasElement>("canvas");
const cover = find<HTMLButtonElement>("cover");
const readout = find("stats");

const CONTROLS = "WASD to walk, mouse to look, Shift to run, Esc to let go of the mouse";

function say(status: string, detail: string): void {
  find("status").textContent = status;
  find("detail").textContent = detail;
}

function stop(error: unknown): void {
  console.error(error);
  document.exitPointerLock();
  cover.hidden = false;
  cover.disabled = true;
  say("The game stopped", error instanceof Error ? error.message : String(error));
}

async function start(): Promise<void> {
  const options = readOptions(location.search);
  const [physics, models] = await Promise.all([
    Physics.load(),
    loadModels(import.meta.env.BASE_URL, options.models),
  ]);
  const level = makeLevel();
  const count = crowd(options.count, models.length);
  const cast = models.map(({ model }) => ({ name: model.name, timings: timingsOf(model) }));
  const game = new Simulation(physics, level, cast, count, Math.random);
  const view = new View(canvas, level, models, Math.max(1, count), {
    webgl: options.webgl,
    pixels: options.pixels,
  });
  await view.start();

  const input = new Input(
    canvas,
    (left, up) => game.look(left, up),
    (holding) => {
      cover.hidden = holding;
      say("Click to play", CONTROLS);
    },
  );
  cover.addEventListener("click", () => {
    input.hold().catch(() => say("Click to play", "The browser kept the mouse. Click again."));
  });
  cover.disabled = false;
  say("Click to play", models.length ? CONTROLS : "No models found: see the README");

  run(game, view, input, options.stats);
}

function run(game: Simulation, view: View, input: Input, timed: boolean): void {
  const clock = new Clock(STEP);
  const stats = new Stats();
  const timer = new GPUTimer(view.renderer);
  let gpu: number | null = null;
  let last = performance.now();
  readout.hidden = !timed;
  const frame = (now: number) => {
    const began = performance.now();
    const passed = now - last;
    last = now;
    const { intent } = input;
    for (let steps = clock.steps(passed / 1000); steps > 0; steps--) game.step(intent);
    const ruled = performance.now();
    if (!timed) {
      view.draw(game, clock.between);
      return;
    }
    timer.begin();
    view.draw(game, clock.between);
    // The answer comes some frames later, or never where the browser cannot tell.
    timer.end().then((result) => (gpu = result?.delta ?? null), console.warn);
    stats.add({ frame: passed, rules: ruled - began, draw: performance.now() - ruled, gpu });
    readout.textContent = stats.describe(view.backend, game.creatures.length);
  };
  view.renderer.setAnimationLoop((now: number) => {
    try {
      frame(now);
    } catch (error) {
      view.renderer.setAnimationLoop(null);
      stop(error);
    }
  });
}

start().catch(stop);
