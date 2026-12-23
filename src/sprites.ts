/**
 * Draws all the creatures that share a model in one call.
 *
 * Each is an upright rectangle square to the camera, turned in the shader. Its pixels are
 * either solid or absent, so depth sorts them out and nothing has to be drawn in order.
 */
import {
  DataTexture,
  DoubleSide,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  MeshBasicNodeMaterial,
  SRGBColorSpace,
  Sphere,
  Vector3,
  BufferAttribute,
} from "three/webgpu";
import { attribute, positionGeometry, texture, uniform, varying, vec2, vec3 } from "three/tsl";

import type { Atlas, Cell } from "./atlas.ts";
import type { Vec } from "./physics.ts";

export function atlasTexture(atlas: Atlas): DataTexture {
  // Three.js uses the nearest pixel for a data texture, which keeps the pixels crisp.
  const map = new DataTexture(atlas.data as Uint8Array<ArrayBuffer>, atlas.width, atlas.height);
  map.colorSpace = SRGBColorSpace;
  map.needsUpdate = true;
  return map;
}

export class SpriteBatch {
  readonly mesh: Mesh;
  private readonly geometry = new InstancedBufferGeometry();
  private readonly feet: InstancedBufferAttribute;
  private readonly size: InstancedBufferAttribute;
  private readonly place: InstancedBufferAttribute;
  /** The camera's right-hand side, level with the floor. */
  private readonly right = uniform(new Vector3(1, 0, 0));
  private used = 0;

  constructor(atlas: Atlas, most: number) {
    const corners = new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]);
    this.geometry.setAttribute("position", new BufferAttribute(corners, 3));
    this.geometry.setIndex([0, 1, 2, 0, 2, 3]);
    this.geometry.boundingSphere = new Sphere(new Vector3(), Infinity);
    this.feet = this.addPerSprite("feet", 3, most);
    this.size = this.addPerSprite("size", 4, most);
    this.place = this.addPerSprite("place", 4, most);
    this.mesh = new Mesh(this.geometry, this.makeMaterial(atlas));
    this.mesh.frustumCulled = false;
  }

  /** Start a frame. `yaw` is the camera's. */
  begin(yaw: number): void {
    this.right.value.set(Math.cos(yaw), 0, -Math.sin(yaw));
    this.used = 0;
  }

  add(feet: Vec, cell: Cell): void {
    const i = this.used++;
    this.feet.setXYZ(i, feet.x, feet.y, feet.z);
    this.size.setXYZW(i, cell.left, cell.bottom, cell.width, cell.height);
    this.place.setXYZW(i, cell.u, cell.v, cell.du, cell.dv);
  }

  end(): void {
    this.geometry.instanceCount = this.used;
    this.mesh.visible = this.used > 0;
    for (const attribute of [this.feet, this.size, this.place]) attribute.needsUpdate = true;
  }

  private addPerSprite(name: string, parts: number, most: number): InstancedBufferAttribute {
    const values = new InstancedBufferAttribute(new Float32Array(most * parts), parts);
    values.setUsage(DynamicDrawUsage);
    this.geometry.setAttribute(name, values);
    return values;
  }

  private makeMaterial(atlas: Atlas): MeshBasicNodeMaterial {
    const corner = positionGeometry.xy;
    const size = attribute<"vec4">("size", "vec4");
    const place = attribute<"vec4">("place", "vec4");
    const across = size.x.add(corner.x.mul(size.z));
    const up = size.y.add(corner.y.mul(size.w));
    const at = varying(
      vec2(
        place.x.add(corner.x.mul(place.z)),
        place.y.add(corner.y.oneMinus().mul(place.w)),
      ),
    );
    const material = new MeshBasicNodeMaterial({ side: DoubleSide, alphaTest: 0.5 });
    material.positionNode = attribute<"vec3">("feet", "vec3")
      .add(this.right.mul(across))
      .add(vec3(0, up, 0));
    material.colorNode = texture(atlasTexture(atlas), at);
    return material;
  }
}
