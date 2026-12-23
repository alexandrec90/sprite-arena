import math
import random
import time
from collections import defaultdict
from pathlib import Path

import pygame
import pytest

from sprite_arena import game
from sprite_arena.library import find_runs, load_model, load_models
from sprite_arena.render import SIZE, Renderer
from sprite_arena.world import Player, World, make_world

REPO_ROOT = Path(__file__).resolve().parent.parent


def held(*keys):
    return defaultdict(bool, dict.fromkeys(keys, True))


def test_axis():
    assert game.axis(held(1), 1, 2) == 1
    assert game.axis(held(2), 1, 2) == -1
    assert game.axis(held(1, 2), 1, 2) == 0


@pytest.mark.parametrize(
    ("key", "x", "y"),
    [(pygame.K_w, 0, 1), (pygame.K_s, 0, -1), (pygame.K_a, -1, 0), (pygame.K_d, 1, 0)],
)
def test_wasd(key, x, y):
    world = World(10, Player(0, 0, 0.4), random.Random(1))
    game.control(world, held(key), 0, 0.05)
    length = math.hypot(world.player.x, world.player.y)
    assert (world.player.x / length, world.player.y / length) == pytest.approx((x, y))


def test_the_mouse_and_arrows_turn_the_same_way():
    world = World(10, Player(0, 0, 0.4, yaw=0), random.Random(1))
    game.control(world, held(), 100, 0.05)
    assert world.player.yaw < 0
    world.player.yaw = 0
    game.control(world, held(pygame.K_RIGHT), 0, 0.05)
    assert world.player.yaw < 0


def test_wants_out():
    assert game.wants_out(pygame.event.Event(pygame.QUIT))
    assert game.wants_out(pygame.event.Event(pygame.KEYDOWN, key=pygame.K_ESCAPE))
    assert not game.wants_out(pygame.event.Event(pygame.KEYDOWN, key=pygame.K_w))


@pytest.mark.parametrize("count", ["0", "201"])
def test_a_silly_count_is_refused(count):
    with pytest.raises(SystemExit):
        game.parse_args(["--count", count])


def test_main_without_models_says_so(tmp_path, capsys):
    assert game.main(["--runs", str(tmp_path)]) == 1
    assert "No animated models" in capsys.readouterr().err


def test_main_without_sprite_bench_says_so(monkeypatch, capsys):
    monkeypatch.setattr(game, "find_runs", lambda _: None)
    assert game.main([]) == 1
    assert "--runs" in capsys.readouterr().err


def test_play_runs_until_the_window_is_closed(make_model, monkeypatch):
    model = load_model(make_model("demon", {"walk": (2, True), "death": (2, False)}))
    turns = iter([[], [], [pygame.event.Event(pygame.QUIT)]])
    monkeypatch.setattr(pygame.event, "get", lambda: next(turns))
    game.play([model], 3)
    assert next(turns, None) is None
    assert not pygame.get_init()


def test_main_plays_the_models_asked_for(make_model, tmp_path, monkeypatch, capsys):
    make_model("demon", {"walk": (2, True)})
    make_model("ghost", {"walk": (2, True)})
    played = []
    monkeypatch.setattr(game, "play", lambda models, count: played.append((models, count)))
    assert game.main(["--runs", str(tmp_path), "--models", "ghost"]) == 0
    assert [([m.name for m in models], count) for models, count in played] == [(["ghost"], 12)]
    assert "Showing ghost" in capsys.readouterr().out


@pytest.mark.local
def test_the_real_models_play_smoothly():
    """Every model in sprite-bench on this PC loads, and frames come fast enough.

    Leaves `logs/arena.png`, three moments one above the other, to look at.
    """
    runs = find_runs(Path(game.__file__))
    assert runs is not None, "no sprite-bench checkout beside this one"
    models, problems = load_models(runs)
    assert models
    assert problems == []
    world = make_world({m.name: m.timings for m in models}, 12, random.Random(5))
    renderer = Renderer({m.name: m for m in models})
    sheet = pygame.Surface((SIZE[0], SIZE[1] * 3))
    frames = 0
    spent = 0.0
    for moment in range(3):
        for _ in range(180):
            world.step(1 / 60)
            began = time.perf_counter()
            renderer.draw(sheet.subsurface((0, SIZE[1] * moment, *SIZE)), world)
            spent += time.perf_counter() - began
            frames += 1
    (REPO_ROOT / "logs").mkdir(exist_ok=True)
    pygame.image.save(sheet, REPO_ROOT / "logs" / "arena.png")
    assert spent / frames < 1 / 60, f"{1000 * spent / frames:.1f} ms a frame"
