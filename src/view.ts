/** Everything on screen: the level, the sky and the creatures, seen from the player's eyes. */
import {
  BufferGeometry,
  Color,
  DataTexture,
  DirectionalLight,
  Float32BufferAttribute,
  Fog,
  HemisphereLight,
  LinearMipmapLinearFilter,
  Mesh,
  MeshLambertMaterial,
  NearestFilter,
  PerspectiveCamera,
  RepeatWrapping,
  SRGBColorSpace,
  Scene,
  WebGPURenderer,
} from "three/webgpu";
import { color, mix, normalWorld } from "three/tsl";

import type { Cell } from "./atlas.ts";
import { shapeLevel } from "./level-shape.ts";
import type { Level } from "./level.ts";
import type { LoadedModel } from "./load-models.ts";
import { type Frame, seenAngle } from "./models.ts";
import type { Vec, Walker } from "./physics.ts";
import { EYE, type Simulation, headingOf } from "./simulation.ts";
import { SpriteBatch } from "./sprites.ts";
import { TEXTURE_SIZE, type TextureName, paintTexture } from "./textures.ts";

const HAZE = 0x3c2a34;
const ZENITH = 0x0e0c1c;
const FIELD_OF_VIEW = 65;

export interface ViewOptions {
  webgl: boolean;
  /** Screen pixels to each drawn one, across and down. */
  pixels: number;
}

/** Where a walker is between its last two steps. */
export function inBetween({ before, feet }: Pick<Walker, "before" | "feet">, share: number): Vec {
  const at = (axis: keyof Vec) => before[axis] + (feet[axis] - before[axis]) * share;
  return { x: at("x"), y: at("y"), z: at("z") };
}

function levelTexture(name: TextureName): DataTexture {
  const map = new DataTexture(paintTexture(name), TEXTURE_SIZE, TEXTURE_SIZE);
  map.colorSpace = SRGBColorSpace;
  map.wrapS = map.wrapT = RepeatWrapping;
  // Crisp pixels up close, smoothed far away, where they would shimmer.
  map.magFilter = NearestFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

function* levelMeshes(level: Level): Generator<Mesh> {
  for (const [name, shape] of shapeLevel(level.solids)) {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(shape.positions, 3));
    geometry.setAttribute("normal", new Float32BufferAttribute(shape.normals, 3));
    geometry.setAttribute("uv", new Float32BufferAttribute(shape.uvs, 2));
    geometry.setIndex(shape.indices);
    const mesh = new Mesh(geometry, new MeshLambertMaterial({ map: levelTexture(name) }));
    mesh.matrixAutoUpdate = false;
    yield mesh;
  }
}

interface Look {
  frames: Map<string, { frame: Frame; cells: Cell[] }[]>;
  batch: SpriteBatch;
}

export class View {
  readonly renderer: WebGPURenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.05, 200);
  private readonly looks = new Map<string, Look>();

  constructor(
    canvas: HTMLCanvasElement,
    level: Level,
    models: readonly LoadedModel[],
    most: number,
    private readonly options: ViewOptions,
  ) {
    this.renderer = new WebGPURenderer({
      canvas,
      forceWebGL: options.webgl,
      powerPreference: "high-performance",
    });
    this.camera.rotation.order = "YXZ";
    this.scene.fog = new Fog(HAZE, 12, 70);
    this.scene.backgroundNode = mix(color(HAZE), color(ZENITH), normalWorld.y.mul(1.6).clamp(0, 1));
    const sun = new DirectionalLight(new Color(1, 0.86, 0.72), 2);
    sun.position.set(5, 9, 3);
    this.scene.add(new HemisphereLight(0xc8c4e0, 0x5a4a44, 2.2), sun, ...levelMeshes(level));
    for (const { model, atlas } of models) {
      const batch = new SpriteBatch(atlas, most);
      const frames = new Map(
        [...model.clips].map(([name, clip]) => [
          name,
          clip.map((frame) => ({ frame, cells: frame.pictures.map((p) => atlas.cells.get(p.file)!) })),
        ]),
      );
      this.looks.set(model.name, { frames, batch });
      this.scene.add(batch.mesh);
    }
  }

  async start(): Promise<void> {
    await this.renderer.init();
    this.resize();
    addEventListener("resize", () => this.resize());
  }

  get backend(): string {
    return "isWebGPUBackend" in this.renderer.backend ? "WebGPU" : "WebGL2";
  }

  draw(game: Simulation, share: number): void {
    const eyes = inBetween(game.player, share);
    this.camera.position.set(eyes.x, eyes.y + EYE, eyes.z);
    this.camera.rotation.set(game.pitch, game.yaw, 0);
    for (const { batch } of this.looks.values()) batch.begin(game.yaw);
    for (const { model, heading, acting, walker } of game.creatures) {
      const look = this.looks.get(model)!;
      const { clip, frame } = acting.now;
      const { cells } = look.frames.get(clip)![frame]!;
      const feet = inBetween(walker, share);
      const toward = headingOf(eyes.x - feet.x, eyes.z - feet.z);
      look.batch.add(feet, cells[cells.length > 1 ? seenAngle(heading, toward) : 0]!);
    }
    for (const { batch } of this.looks.values()) batch.end();
    this.renderer.render(this.scene, this.camera);
  }

  private resize(): void {
    this.renderer.setPixelRatio(devicePixelRatio / this.options.pixels);
    this.renderer.setSize(innerWidth, innerHeight);
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
  }
}
