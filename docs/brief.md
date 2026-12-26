# Brief

## Purpose

Show the models made in [sprite-bench](https://github.com/alexandrec90/sprite-bench) the way
a game would: from eye level, at every angle and distance, moving among each other. It runs
in a browser and is meant to grow into a game with 3D levels in pixelated textures and
sprite creatures.

## Scope

In: one small level with walls, pillars, stairs, a platform and a bridge; walking around it
with full mouselook; creatures that wander, play all their animations and never pass through
each other, the player or the level.

Out for now: weapons, health, sound, moving platforms.

## How creatures behave

- They mostly walk. Between walks they play one other animation, drawn from a shuffled bag,
  so each one comes up before any repeats.
- After `death` they lie still, then play it backwards to get up. `gib` works the same way.
- One that walks into another, the player or a wall turns to a random heading leading away
  from what it touched. Bodies on the floor stay solid, so nobody is standing in one when it
  gets up.
- The player slides along creatures and walls rather than stopping dead.

## Decisions

| Decision | Reason |
| --- | --- |
| TypeScript in the browser, not Python | An early Python version compiled for the browser took about 21 ms a frame with 12 creatures at 640x360 |
| Three.js with its WebGPU renderer | One set of shaders runs on WebGPU and falls back to WebGL2, without writing both by hand |
| Rapier for physics from the start | Levels, stairs and later moving platforms need a real engine, and swapping one in later means rewriting movement |
| Walkers move sideways, then down, as two separate moves | Moved both ways at once, Rapier lost some steps and reported the floor instead of the wall that was hit |
| Stairs are drawn as steps but walked on as a ramp | Climbing step by step was slow and jerky |
| On the ground, only the level holds a walker up | Brushing past somebody could otherwise push one into the floor |
| All of a model's frames share one texture and one draw call | Drawing cost hardly changes with the number of creatures |
| The game runs 60 fixed steps a second and drawing blends between them | It plays the same at any frame rate |
| Models are read from sprite-bench's `runs/`, never committed here | A new export shows up when the page is reloaded |
| Every model stands equally tall | Exports differ in pixel height, which says nothing about size |
| A model exported without a walk glides in its first turning frame | It can still be shown |
| The rules (`simulation.ts`) know nothing about drawing (`view.ts`) | Collisions are tested by running a crowd for thousands of steps |

## Speed

Measured 2026-12-23 on the development PC in headless Chrome at 1904x985 with the frame rate
uncapped, a few seconds each:

| Creatures | WebGPU | WebGL2 |
| --- | --- | --- |
| 12 | 440 fps | 427 fps |
| 200 | 236 fps | 380 fps |
| 300 | 274 fps | 233 fps |
| 500 | 14 to 121 fps | 34 to 106 fps |

Runs vary, so small differences between the two mean nothing. Drawing took 1 to 3 ms a frame
throughout. At 500 the level is packed and the collision rules take nearly all the time:
that is what to improve first if a crowd that size is ever wanted.

## Open questions

- Should a model carry its real size, so a quadruped is not as tall as a humanoid?
- Should older versions of the same creature be left out by default?

## Milestones

1. Walk among every exported model in a small 3D level. Done.
2. Pick what comes next after playing it: a moving platform, a bigger level, or a way to
   trigger animations.
