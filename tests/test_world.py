import itertools
import math
import random

import pytest

from sprite_arena.world import (
    ACTOR_RADIUS,
    LIE_SECONDS,
    PLAYER_RADIUS,
    PLAYER_SPEED,
    SHORTEST,
    WALK,
    Actor,
    Body,
    Performance,
    Player,
    Shown,
    World,
    gap,
    make_world,
    perform,
    walk,
)

TIMINGS = {
    "walk": (0.1,) * 8,
    "attack": (0.2, 0.05, 0.3),
    "pain": (0.15,),
    "death": (0.15,) * 6,
    "gib": (0.15,) * 6,
}
ONLY_WALK = {"walk": (0.1,) * 8}


def actor(x, y, heading):
    return Actor(x, y, ACTOR_RADIUS, "m", heading, Performance(ONLY_WALK, random.Random(1)))


def world(*actors, player=(0, -8), half=10):
    return World(half, Player(*player, PLAYER_RADIUS), random.Random(1), list(actors))


@pytest.mark.parametrize("fall", ["death", "gib"])
def test_a_fall_lies_still_then_plays_in_reverse(fall):
    shown = perform(fall, TIMINGS)
    assert [s.frame for s in shown] == [0, 1, 2, 3, 4, 5, 4, 3, 2, 1, 0]
    assert shown[5].seconds == pytest.approx(0.15 + LIE_SECONDS)


def test_a_one_frame_fall_does_not_repeat_itself():
    assert perform("death", {"death": (0.15,)}) == [Shown("death", 0, 0.15 + LIE_SECONDS)]


def test_an_attack_plays_once_at_its_own_times():
    assert [(s.frame, s.seconds) for s in perform("attack", TIMINGS)] == [
        (0, 0.2),
        (1, 0.05),
        (2, 0.3),
    ]


def test_a_very_short_animation_is_held_long_enough_to_see():
    assert sum(s.seconds for s in perform("pain", TIMINGS)) == pytest.approx(SHORTEST)


def test_walk_is_whole_cycles():
    shown = walk(TIMINGS, 1.0)
    assert [s.frame for s in shown] == [*range(8), *range(8)]


def test_every_animation_comes_up_with_walking_between_and_mostly_walking():
    performance = Performance(TIMINGS, random.Random(3))
    clips, walking = [], 0
    for _ in range(20 * 120):
        performance.advance(0.05)
        clips.append(performance.now.clip)
        walking += performance.walking
    acts = [name for name, _ in itertools.groupby(clips)]
    assert set(acts) == set(TIMINGS)
    assert all(WALK in pair for pair in itertools.pairwise(acts))
    others = [name for name in acts if name != WALK]
    assert set(others[:4]) == set(TIMINGS) - {WALK}
    assert walking > len(clips) / 2


def test_a_model_with_only_a_walk_keeps_walking():
    performance = Performance(ONLY_WALK, random.Random(1))
    for _ in range(1000):
        performance.advance(0.05)
        assert performance.walking


def test_gap_is_between_edges():
    assert gap(Body(0, 0, 1), Body(5, 0, 2)) == 2


def test_two_walking_into_each_other_turn_apart():
    a, b = actor(-1, 0, 0.0), actor(1, 0, math.pi)
    arena = world(a, b)
    for _ in range(60):
        arena.step(1 / 60)
    assert math.cos(a.heading) < 0 < math.cos(b.heading)
    assert gap(a, b) > 0.5


def test_a_creature_turns_away_from_the_player():
    a = actor(0, 0, 0.0)
    arena = world(a, player=(1.5, 0))
    for _ in range(90):
        arena.step(1 / 60)
    assert math.cos(a.heading) < 0
    assert gap(a, arena.player) > 0.5


def test_a_creature_turns_back_at_the_edge():
    a = actor(9, 0, 0.0)
    arena = world(a)
    for _ in range(90):
        arena.step(1 / 60)
        assert a.x <= 10 - ACTOR_RADIUS
    assert math.cos(a.heading) < 0


def test_only_walking_creatures_move():
    a = actor(0, 0, 0.0)
    a.performance = Performance(TIMINGS, random.Random(1))
    a.performance.queue = perform("attack", TIMINGS)
    a.performance.elapsed = 0
    world(a).step(0.05)
    assert (a.x, a.y) == (0, 0)


def test_touching_something_does_not_trap_the_creature():
    a, b = actor(0, 0, math.pi), actor(2 * ACTOR_RADIUS - 0.01, 0, 0.0)
    arena = world(a, b)
    assert arena.push(a, -0.1, 0) is None
    away = arena.push(a, 0.1, 0)
    assert away is not None
    assert away[0] < 0


@pytest.mark.parametrize(
    ("forward", "right", "expected"), [(1, 0, (0, 1)), (0, 1, (1, 0)), (-1, 0, (0, -1))]
)
def test_the_player_walks_the_way_they_look(forward, right, expected):
    arena = world(player=(0, 0))
    arena.move_player(forward, right, 0.05)
    step = PLAYER_SPEED * 0.05
    at = (arena.player.x, arena.player.y)
    assert at == pytest.approx((expected[0] * step, expected[1] * step))


def test_a_diagonal_is_no_faster():
    arena = world(player=(0, 0))
    arena.move_player(1, 1, 0.05)
    assert math.hypot(arena.player.x, arena.player.y) == pytest.approx(PLAYER_SPEED * 0.05)


def test_the_player_slides_around_a_creature():
    a = actor(0.1, 2, 0.0)
    arena = world(a, player=(0, 0))
    for _ in range(120):
        arena.move_player(1, 0, 1 / 60)
        assert gap(arena.player, a) > -1e-6
    assert arena.player.y > 2


def test_the_player_stays_on_the_floor():
    arena = world(player=(0, 0))
    for _ in range(600):
        arena.move_player(1, 1, 0.05, run=True)
    assert max(arena.player.x, arena.player.y) == 10 - PLAYER_RADIUS


@pytest.mark.parametrize("seed", range(3))
def test_nobody_ever_overlaps_in_a_crowd_with_the_player_barging_about(seed):
    rng = random.Random(seed)
    arena = make_world({"a": TIMINGS, "b": ONLY_WALK}, 25, rng)
    start = {id(a): (a.x, a.y) for a in arena.actors}
    for i in range(60 * 40):
        if i % 45 == 0:
            arena.player.yaw = rng.uniform(0, math.tau)
        arena.move_player(1, 0, 1 / 60, run=True)
        arena.step(1 / 60)
        everyone = [arena.player, *arena.actors]
        assert all(gap(a, b) > -1e-6 for a, b in itertools.combinations(everyone, 2))
        assert all(max(abs(b.x), abs(b.y)) <= arena.half for b in everyone)
    assert all(math.dist(start[id(a)], (a.x, a.y)) > 0 for a in arena.actors)


def test_make_world_shares_out_the_models():
    arena = make_world({"a": TIMINGS, "b": ONLY_WALK}, 5, random.Random(1))
    assert [a.model for a in arena.actors] == ["a", "b", "a", "b", "a"]
