/**
 * The Rapier physics world. Everything solid is a collider in it, and whoever walks is a
 * capsule moved by Rapier's character controller, which handles walls, steps and falling.
 */
import RAPIER from "@dimforge/rapier3d-compat";

/** Metres, y up. */
export interface Vec {
  x: number;
  y: number;
  z: number;
}

export interface Box {
  min: Vec;
  max: Vec;
}

export interface Moved {
  /** How far it got sideways. */
  x: number;
  z: number;
  /** Straight off whatever stood in the way, or null when nothing did. */
  away: { x: number; z: number } | null;
}

const GRAVITY = 20;
const FASTEST_FALL = 30;
const STEP_HEIGHT = 0.35;
/** Kept between a walker and everything else, so rounding never presses them together. */
const SKIN = 0.02;
/** Off the floor by this much while moving sideways, so as not to scrape along it. */
const LIFT = 0.005;
/** What faces up by more than this is a slope or a step's edge, not a wall. */
const SLOPE = 0.3;

/** Rapier's collision groups: what something is in the high half, what it meets in the low. */
const WALKERS = 0x0002_ffff;
const ALL_BUT_WALKERS = 0xffff_fffd;

export class Walker {
  /** Where the feet are, and where they were a step ago, to draw in between. */
  readonly feet: Vec;
  readonly before: Vec;
  grounded = false;
  fall = 0;

  constructor(
    readonly body: RAPIER.RigidBody,
    readonly collider: RAPIER.Collider,
    readonly middle: number,
  ) {
    const { x, y, z } = body.translation();
    this.feet = { x, y: y - middle, z };
    this.before = { ...this.feet };
  }
}

export class Physics {
  private readonly world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
  private readonly sideways = this.world.createCharacterController(SKIN);
  private readonly down = this.world.createCharacterController(SKIN);

  static async load(): Promise<Physics> {
    await RAPIER.init();
    return new Physics();
  }

  private constructor() {
    this.sideways.enableAutostep(STEP_HEIGHT, 0.15, false);
    this.sideways.setMaxSlopeClimbAngle(Math.PI / 4);
    this.down.enableSnapToGround(STEP_HEIGHT);
  }

  /** A solid with no dents, given by its corners. */
  addHull(corners: readonly Vec[]): void {
    const points = new Float32Array(corners.flatMap(({ x, y, z }) => [x, y, z]));
    const hull = RAPIER.ColliderDesc.convexHull(points);
    if (!hull) throw new Error("these corners enclose nothing");
    this.world.createCollider(hull);
  }

  addBox({ min, max }: Box): void {
    const half = [(max.x - min.x) / 2, (max.y - min.y) / 2, (max.z - min.z) / 2] as const;
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(...half).setTranslation(
        min.x + half[0],
        min.y + half[1],
        min.z + half[2],
      ),
    );
  }

  addWalker(feet: Vec, radius: number, height: number): Walker {
    const middle = height / 2 + SKIN;
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(feet.x, feet.y + middle, feet.z),
    );
    const collider = this.world.createCollider(
      RAPIER.ColliderDesc.capsule(height / 2 - radius, radius).setCollisionGroups(WALKERS),
      body,
    );
    return new Walker(body, collider, middle);
  }

  /** Whether a capsule standing there would touch anything. True after `step` has run. */
  isFree(feet: Vec, radius: number, height: number): boolean {
    const shape = new RAPIER.Capsule(height / 2 - radius, radius);
    const at = { x: feet.x, y: feet.y + height / 2 + SKIN, z: feet.z };
    return this.world.intersectionWithShape(at, { x: 0, y: 0, z: 0, w: 1 }, shape) === null;
  }

  /**
   * Walk at a velocity for one step: slide along walls, climb, fall when in the air.
   *
   * Sideways first and then down. Asked for both at once, the controller now and then
   * catches on level floor and goes nowhere, and reports the floor instead of the wall.
   */
  move(walker: Walker, x: number, z: number, seconds: number): Moved {
    const { feet, before } = walker;
    Object.assign(before, feet);
    this.shift(this.sideways, walker, { x: x * seconds, y: LIFT, z: z * seconds });
    const moved = { x: feet.x - before.x, z: feet.z - before.z, away: this.away() };
    this.world.propagateModifiedBodyPositionsToColliders();

    const falling = walker.grounded ? 0 : walker.fall;
    walker.fall = Math.min(FASTEST_FALL, falling + GRAVITY * seconds);
    const down = { x: 0, y: -LIFT - walker.fall * seconds, z: 0 };
    // On the ground, brushing past somebody must not disturb where the floor is.
    this.shift(this.down, walker, down, walker.grounded ? ALL_BUT_WALKERS : undefined);
    walker.grounded = this.down.computedGrounded();
    return moved;
  }

  private shift(
    controller: RAPIER.KinematicCharacterController,
    walker: Walker,
    by: Vec,
    groups?: number,
  ): void {
    controller.computeColliderMovement(walker.collider, by, undefined, groups);
    const { x, y, z } = controller.computedMovement();
    const { feet } = walker;
    feet.x += x;
    feet.y += y;
    feet.z += z;
    walker.body.setTranslation({ x: feet.x, y: feet.y + walker.middle, z: feet.z }, true);
  }

  /** Stay put, for one step. */
  rest(walker: Walker): void {
    Object.assign(walker.before, walker.feet);
  }

  step(seconds: number): void {
    this.world.timestep = seconds;
    this.world.step();
  }

  private away(): Moved["away"] {
    let x = 0;
    let z = 0;
    let blocked = false;
    for (let i = 0; i < this.sideways.numComputedCollisions(); i++) {
      const normal = this.sideways.computedCollision(i)?.normal1;
      if (!normal || normal.y > SLOPE) continue;
      blocked = true;
      x += normal.x;
      z += normal.z;
    }
    return blocked ? { x, z } : null;
  }
}
