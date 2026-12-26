/**
 * The game's rules, in fixed steps. Knows nothing of drawing.
 *
 * Headings are radians, turning left as they grow; 0 looks along -z, as a camera does.
 */
import { Acting, type Random, type Timings, between } from "./acting.ts";
import type { Level } from "./level.ts";
import type { Physics, Vec, Walker } from "./physics.ts";

export const STEP = 1 / 60;

export const CREATURE = { radius: 0.45, height: 1.8 } as const;
const PLAYER = { radius: 0.4, height: 1.8 } as const;
export const EYE = 1.6;
export const WALK_SPEED = 1.4;
export const PLAYER_SPEED = 4.5;
const RUN_FACTOR = 1.8;
const MAX_PITCH = (89 * Math.PI) / 180;

/** Getting less than this share of the way it meant to go counts as being stopped. */
const STOPPED = 0.8;
/** How far either side of straight away a creature may turn. */
const TURN_SPREAD = (70 * Math.PI) / 180;

export interface Intent {
  /** From -1 to 1. */
  forward: number;
  right: number;
  run: boolean;
}

export interface Cast {
  name: string;
  timings: Timings;
}

export interface Creature {
  model: string;
  heading: number;
  acting: Acting;
  walker: Walker;
}

export function direction(heading: number): { x: number; z: number } {
  return { x: -Math.sin(heading), z: -Math.cos(heading) };
}

export function headingOf(x: number, z: number): number {
  return Math.atan2(-x, -z);
}

export class Simulation {
  readonly creatures: Creature[] = [];
  readonly player: Walker;
  yaw = 0;
  pitch = 0;

  constructor(
    private readonly physics: Physics,
    level: Level,
    cast: readonly Cast[],
    count: number,
    private readonly random: Random,
  ) {
    for (const solid of level.solids) if (!solid.ghost) physics.addBox(solid);
    for (const ramp of level.ramps) physics.addHull(ramp);
    this.player = physics.addWalker(level.start, PLAYER.radius, PLAYER.height);
    physics.step(STEP);
    for (let i = 0; cast.length && i < count; i++) {
      this.addCreature(cast[i % cast.length]!, this.findRoom(level));
    }
  }

  look(left: number, up: number): void {
    this.yaw += left;
    this.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, this.pitch + up));
  }

  step(intent: Intent): void {
    this.movePlayer(intent);
    for (const creature of this.creatures) {
      creature.acting.advance(STEP);
      if (creature.acting.walking) this.wander(creature);
      else if (!creature.walker.grounded) this.physics.move(creature.walker, 0, 0, STEP);
      else this.physics.rest(creature.walker);
    }
    this.physics.step(STEP);
  }

  addCreature({ name, timings }: Cast, feet: Vec, heading = between(this.random, 0, 2 * Math.PI)) {
    const walker = this.physics.addWalker(feet, CREATURE.radius, CREATURE.height);
    const creature = { model: name, heading, acting: new Acting(timings, this.random), walker };
    this.creatures.push(creature);
    // So that whoever is placed next sees this one.
    this.physics.step(STEP);
    return creature;
  }

  private findRoom({ spawn }: Level): Vec {
    for (let tries = 0; tries < 1000; tries++) {
      const feet = {
        x: between(this.random, spawn.min.x, spawn.max.x),
        y: spawn.min.y,
        z: between(this.random, spawn.min.z, spawn.max.z),
      };
      if (this.physics.isFree(feet, CREATURE.radius + 0.15, CREATURE.height)) return feet;
    }
    throw new Error("the level has no room for this many creatures");
  }

  private movePlayer({ forward, right, run }: Intent): void {
    const length = Math.hypot(forward, right);
    const speed = length ? (PLAYER_SPEED * (run ? RUN_FACTOR : 1)) / Math.max(1, length) : 0;
    const ahead = direction(this.yaw);
    const x = (ahead.x * forward - ahead.z * right) * speed;
    const z = (ahead.z * forward + ahead.x * right) * speed;
    this.physics.move(this.player, x, z, STEP);
  }

  private wander(creature: Creature): void {
    const ahead = direction(creature.heading);
    const { walker } = creature;
    const moved = this.physics.move(walker, ahead.x * WALK_SPEED, ahead.z * WALK_SPEED, STEP);
    const progress = moved.x * ahead.x + moved.z * ahead.z;
    if (!moved.away || progress > STOPPED * WALK_SPEED * STEP) return;
    const spread = between(this.random, -TURN_SPREAD, TURN_SPREAD);
    creature.heading = headingOf(moved.away.x, moved.away.z) + spread;
  }
}
