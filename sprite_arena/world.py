"""Who is where, what they are playing, and what happens when they bump. No drawing here.

Angles are radians, counter-clockwise, with 0 along +x. Distances are metres.
"""

import math
import random
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field

WALK = "walk"
# These leave the creature on the floor, so it has to play them backwards to get up.
FALLS = frozenset({"death", "gib"})

WALK_SPEED = 1.4
WALK_SECONDS = (3.0, 7.0)
LIE_SECONDS = 1.5
# A one-frame animation such as pain would otherwise be over before it is seen.
SHORTEST = 0.45

ACTOR_RADIUS = 0.45
PLAYER_RADIUS = 0.4
PLAYER_SPEED = 3.5
RUN_FACTOR = 2.0

# How far either side of "straight away from it" a creature may turn after a bump.
TURN_SPREAD = math.radians(70)
LOOK_AHEAD = 0.6
MAX_STEP = 0.05

# Seconds each frame of each animation stays on screen.
Timings = Mapping[str, Sequence[float]]


@dataclass(frozen=True)
class Shown:
    """One frame on screen for a while."""

    clip: str
    frame: int
    seconds: float


def perform(clip: str, timings: Timings) -> list[Shown]:
    """An animation once through; a fall also lies still and then plays in reverse."""
    frames = [Shown(clip, i, s) for i, s in enumerate(timings[clip])]
    last = frames[-1]
    if clip in FALLS:
        lying = Shown(clip, last.frame, last.seconds + LIE_SECONDS)
        return [*frames[:-1], lying, *reversed(frames[:-1])]
    missing = SHORTEST - sum(f.seconds for f in frames)
    if missing > 0:
        frames[-1] = Shown(clip, last.frame, last.seconds + missing)
    return frames


def walk(timings: Timings, seconds: float) -> list[Shown]:
    """Whole walk cycles, for at least `seconds`."""
    cycle = [Shown(WALK, i, s) for i, s in enumerate(timings[WALK])]
    return cycle * max(1, math.ceil(seconds / sum(f.seconds for f in cycle)))


class Performance:
    """Walks, plays another animation, walks again. Every animation comes up before a repeat."""

    def __init__(self, timings: Timings, rng: random.Random) -> None:
        self.timings = timings
        self.rng = rng
        self.bag: list[str] = []
        self.queue = walk(timings, rng.uniform(*WALK_SECONDS))
        # Start partway in, so creatures sharing a model do not march in step.
        self.elapsed = 0.0
        self.advance(rng.uniform(0, WALK_SECONDS[0]))

    @property
    def now(self) -> Shown:
        return self.queue[0]

    @property
    def walking(self) -> bool:
        return self.now.clip == WALK

    def advance(self, dt: float) -> None:
        self.elapsed += dt
        while self.elapsed >= self.now.seconds:
            self.elapsed -= self.now.seconds
            finished = self.queue.pop(0)
            if not self.queue:
                self.queue = self._next(finished.clip)

    def _next(self, finished: str) -> list[Shown]:
        if finished == WALK:
            if not self.bag:
                self.bag = [name for name in self.timings if name != WALK]
                self.rng.shuffle(self.bag)
            if self.bag:
                return perform(self.bag.pop(), self.timings)
        return walk(self.timings, self.rng.uniform(*WALK_SECONDS))


@dataclass
class Body:
    x: float
    y: float
    radius: float


@dataclass
class Player(Body):
    yaw: float = math.pi / 2


@dataclass
class Actor(Body):
    model: str
    heading: float
    performance: Performance


def gap(a: Body, b: Body) -> float:
    """Distance between their edges; negative when they overlap."""
    return math.hypot(a.x - b.x, a.y - b.y) - a.radius - b.radius


@dataclass
class World:
    half: float  # the floor runs from -half to half both ways
    player: Player
    rng: random.Random
    actors: list[Actor] = field(default_factory=list)

    def step(self, dt: float) -> None:
        dt = min(dt, MAX_STEP)
        for actor in self.actors:
            actor.performance.advance(dt)
            if actor.performance.walking:
                self._walk(actor, WALK_SPEED * dt)

    def push(self, body: Body, x: float, y: float) -> tuple[float, float] | None:
        """Which way whatever is at (x, y) pushes the body back, or None when it is free.

        Only what the move gets closer to counts, so touching something never traps it.
        """
        reach = self.half - body.radius
        out_x = -math.copysign(1, x) if abs(x) > reach and abs(x) > abs(body.x) else 0.0
        out_y = -math.copysign(1, y) if abs(y) > reach and abs(y) > abs(body.y) else 0.0
        blocked = bool(out_x or out_y)
        for other in (self.player, *self.actors):
            if other is body:
                continue
            after = math.hypot(x - other.x, y - other.y)
            before = math.hypot(body.x - other.x, body.y - other.y)
            if after < body.radius + other.radius and after < before:
                blocked = True
                out_x += (body.x - other.x) / before
                out_y += (body.y - other.y) / before
        return (out_x, out_y) if blocked else None

    def _walk(self, actor: Actor, distance: float) -> None:
        x = actor.x + math.cos(actor.heading) * distance
        y = actor.y + math.sin(actor.heading) * distance
        push = self.push(actor, x, y)
        if push is None:
            actor.x, actor.y = x, y
        else:
            actor.heading = self._turn(actor, math.atan2(push[1], push[0]))

    def _turn(self, actor: Actor, away: float) -> float:
        """A random heading leading off, preferring one with room to walk."""
        for _ in range(12):
            heading = away + self.rng.uniform(-TURN_SPREAD, TURN_SPREAD)
            x = actor.x + math.cos(heading) * LOOK_AHEAD
            y = actor.y + math.sin(heading) * LOOK_AHEAD
            if self.push(actor, x, y) is None:
                return heading
        return away

    def move_player(self, forward: float, right: float, dt: float, run: bool = False) -> None:
        """Walk the player, sliding around whatever is in the way."""
        length = math.hypot(forward, right)
        if not length:
            return
        player = self.player
        distance = PLAYER_SPEED * (RUN_FACTOR if run else 1) * min(dt, MAX_STEP) / length
        cos, sin = math.cos(player.yaw), math.sin(player.yaw)
        start = player.x, player.y
        player.x += (forward * cos + right * sin) * distance
        player.y += (forward * sin - right * cos) * distance
        for _ in range(3):
            for actor in self.actors:
                overlap = -gap(player, actor)
                if overlap > 0:
                    angle = math.atan2(player.y - actor.y, player.x - actor.x)
                    player.x += math.cos(angle) * overlap
                    player.y += math.sin(angle) * overlap
            reach = self.half - player.radius
            player.x = max(-reach, min(reach, player.x))
            player.y = max(-reach, min(reach, player.y))
        if any(gap(player, actor) < -1e-6 for actor in self.actors):
            player.x, player.y = start


def make_world(models: Mapping[str, Timings], count: int, rng: random.Random) -> World:
    """Share `count` creatures out among the models and scatter them clear of each other."""
    half = max(9.0, 2.2 * math.sqrt(count))
    world = World(half, Player(0, 1.5 - half, PLAYER_RADIUS), rng)
    names = list(models)
    reach = half - ACTOR_RADIUS
    for i in range(count):
        name = names[i % len(names)]
        heading = rng.uniform(-math.pi, math.pi)
        actor = Actor(0, 0, ACTOR_RADIUS, name, heading, Performance(models[name], rng))
        while True:
            actor.x, actor.y = rng.uniform(-reach, reach), rng.uniform(-reach, reach)
            if all(gap(actor, other) > 0.3 for other in (world.player, *world.actors)):
                break
        world.actors.append(actor)
    return world
