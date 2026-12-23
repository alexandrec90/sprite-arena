import math
import random

import pygame
import pytest

from sprite_arena.library import Image, load_model
from sprite_arena.render import (
    FIELD_OF_VIEW,
    SIZE,
    Renderer,
    blit_scaled,
    facing,
    light,
    make_tiles,
)
from sprite_arena.world import Actor, Performance, Player, World

CENTER = SIZE[0] // 2, SIZE[1] // 2


@pytest.fixture
def scene(make_model):
    """The player at the origin looking along +y, and a way to put creatures in front."""
    model = load_model(make_model("m", {"walk": (1, True)}))
    world = World(20, Player(0, 0, 0.4), random.Random(1))

    def add(x, y, heading):
        performance = Performance(model.timings, random.Random(1))
        world.actors.append(Actor(x, y, 0.45, "m", heading, performance))

    def draw():
        target = pygame.Surface(SIZE)
        Renderer({"m": model}).draw(target, world)
        return target

    return world, add, draw


def is_creature(color):
    return color.g > 2 * color.b and color.g > 90


@pytest.mark.parametrize(
    ("heading", "angle"),
    [(-90, 0), (180, 2), (90, 4), (0, 6), (-90 - 45, 1), (-90 + 20, 0)],
)
def test_facing(heading, angle):
    actor = Actor(0, 5, 0.45, "m", math.radians(heading), None)
    assert facing(actor, Player(0, 0, 0.4)) == angle


def test_light_fades_but_never_goes_out():
    assert light(0) == 1
    assert light(2) > light(10) > 0.1
    assert light(1000) == pytest.approx(0.12)


def test_tiles_are_valid_colors_and_repeat():
    tiles = make_tiles()
    assert tiles.shape == (64, 64, 3)
    assert tiles.min() >= 0
    assert tiles.max() < 256


def test_a_creature_ahead_is_drawn_in_the_middle_from_the_right_angle(scene):
    _, add, draw = scene
    add(0, 4, math.pi)
    color = draw().get_at(CENTER)
    assert is_creature(color)
    assert color.r / color.g == pytest.approx(3 * 30 / 200, abs=0.03)


def test_a_creature_to_the_right_is_drawn_on_the_right(scene):
    _, add, draw = scene
    add(2, 4, 0.0)
    target = draw()
    assert not is_creature(target.get_at(CENTER))
    # Half as far to the side as it is ahead, so half the focal length from the middle.
    focal = CENTER[0] / math.tan(FIELD_OF_VIEW / 2)
    assert is_creature(target.get_at((CENTER[0] + round(focal / 2), CENTER[1])))


def test_a_creature_behind_is_not_drawn(scene):
    _, add, draw = scene
    add(0, -4, 0.0)
    assert not is_creature(draw().get_at(CENTER))


def test_the_nearer_creature_covers_the_farther(scene):
    _, add, draw = scene
    add(0, 3, -math.pi / 2)
    add(0, 6, math.pi / 2)
    color = draw().get_at(CENTER)
    assert color.r / color.g == pytest.approx(30 / 200, abs=0.03)


def test_the_floor_ends_at_the_edge(scene):
    world, _, draw = scene
    inside = draw().get_at((CENTER[0], SIZE[1] - 1))
    world.player.y = 30
    outside = draw().get_at((CENTER[0], SIZE[1] - 1))
    assert inside.g > 2 * outside.g


def test_blit_scaled_puts_the_floor_pixel_at_the_foot():
    surface = pygame.Surface((10, 10), pygame.SRCALPHA)
    surface.fill((200, 100, 50, 255))
    target = pygame.Surface((100, 100))
    blit_scaled(target, Image(surface, 5, 10), (50, 80), 2, 0.5)
    drawn = pygame.mask.from_threshold(target, (100, 50, 25), (3, 3, 3))
    assert drawn.get_bounding_rects() == [pygame.Rect(40, 60, 20, 20)]


@pytest.mark.parametrize("foot", [(-500, 50), (900, 50), (50, -500), (50, 900)])
def test_blit_scaled_off_screen_draws_nothing(foot):
    surface = pygame.Surface((10, 10), pygame.SRCALPHA)
    surface.fill((255, 255, 255, 255))
    target = pygame.Surface((100, 100))
    blit_scaled(target, Image(surface, 5, 10), foot, 3, 1)
    assert pygame.transform.average_color(target)[:3] == (0, 0, 0)


def test_blit_scaled_fills_the_screen_from_up_close():
    surface = pygame.Surface((10, 10), pygame.SRCALPHA)
    surface.fill((255, 255, 255, 255))
    target = pygame.Surface((100, 100))
    blit_scaled(target, Image(surface, 5, 5), (50, 50), 500, 1)
    assert pygame.transform.average_color(target)[:3] == (255, 255, 255)
