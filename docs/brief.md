# Brief

## Purpose

Show the models made in [sprite-bench](https://github.com/alexandrec90/sprite-bench) the way
a game would: from eye level, at every angle and distance, moving among each other.

## Scope

In: walking around a flat floor in first person; creatures that wander, play all their
animations and never pass through each other or the player.

Out for now: weapons, health, walls, sound, levels, looking up and down.

## How creatures behave

- They mostly walk. Between walks they play one other animation, drawn from a shuffled bag,
  so each one comes up before any repeats.
- After `death` they lie still, then play it backwards to get up. `gib` works the same way.
- Every creature is a circle on the floor. One about to walk into another, the player or the
  edge turns to a random heading leading away. Bodies on the floor stay solid, so nobody is
  standing in one when it gets up.
- The player slides around creatures rather than stopping dead.

## Decisions

| Decision | Reason |
| --- | --- |
| Python and pygame-ce | Same toolchain as sprite-bench, no web stack, and the behaviour is testable without a window |
| Models are read from sprite-bench's `runs/`, never copied here | A new export shows up at the next start |
| Every model stands equally tall | Exports differ in pixel height, which says nothing about size |
| A model exported without a walk glides in its first turning frame | It can still be shown |
| Behaviour (`world.py`) knows nothing about drawing (`render.py`) | Collisions are tested by running a crowd for thousands of steps |

## Open questions

- Should a model carry its real size, so a quadruped is not as tall as a humanoid?
- Should older versions of the same creature be left out by default?

## Milestones

1. Walk among every exported model. Done.
2. Pick what comes next after playing it: a way to trigger animations, or walls.
