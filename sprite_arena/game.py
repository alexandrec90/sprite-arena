"""The window, the controls and the command line."""

import argparse
import random
import sys
from collections.abc import Sequence
from pathlib import Path

import pygame

from sprite_arena.library import Model, find_runs, load_models
from sprite_arena.render import SIZE, Renderer
from sprite_arena.world import World, make_world

TITLE = "Sprite Arena: WASD to walk, mouse to look, Shift to run, Esc to quit"
MOUSE_TURN = 0.0025  # radians per pixel of mouse movement
KEY_TURN = 2.4  # radians per second
FRAME_RATE = 60
FEWEST = 12


def parse_args(argv: Sequence[str] | None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(prog="sprite-arena", description=TITLE)
    parser.add_argument("--runs", type=Path, help="folder of models (default: sprite-bench's runs)")
    parser.add_argument("--models", help="only these, separated by commas")
    parser.add_argument("--count", type=int, help=f"creatures (default: {FEWEST}, or one a model)")
    args = parser.parse_args(argv)
    if args.count is not None and not 1 <= args.count <= 200:
        parser.error("--count must be from 1 to 200")
    return args


def axis(keys: Sequence[bool], plus: int, minus: int) -> int:
    return int(keys[plus]) - int(keys[minus])


def control(world: World, keys: Sequence[bool], mouse_x: float, dt: float) -> None:
    """Turn and walk the player from the keys held and how far the mouse went sideways."""
    turn = axis(keys, pygame.K_LEFT, pygame.K_RIGHT) * KEY_TURN * dt
    world.player.yaw += turn - mouse_x * MOUSE_TURN
    forward = axis(keys, pygame.K_w, pygame.K_s)
    right = axis(keys, pygame.K_d, pygame.K_a)
    world.move_player(forward, right, dt, run=keys[pygame.K_LSHIFT])


def wants_out(event: pygame.event.Event) -> bool:
    return event.type == pygame.QUIT or (
        event.type == pygame.KEYDOWN and event.key == pygame.K_ESCAPE
    )


def play(models: list[Model], count: int) -> None:
    rng = random.Random()  # noqa: S311 - decides where creatures wander, not a secret
    world = make_world({m.name: m.timings for m in models}, count, rng)
    pygame.init()
    try:
        screen = pygame.display.set_mode(SIZE, pygame.SCALED | pygame.RESIZABLE)
        pygame.display.set_caption(TITLE)
        pygame.mouse.set_visible(False)
        pygame.event.set_grab(True)
        renderer = Renderer({m.name: m for m in models})
        clock = pygame.time.Clock()
        pygame.mouse.get_rel()  # drop the jump from wherever the pointer was
        while not any(wants_out(event) for event in pygame.event.get()):
            dt = clock.tick(FRAME_RATE) / 1000
            control(world, pygame.key.get_pressed(), pygame.mouse.get_rel()[0], dt)
            world.step(dt)
            renderer.draw(screen, world)
            pygame.display.flip()
    finally:
        pygame.quit()


def main(argv: Sequence[str] | None = None) -> int:
    args = parse_args(argv)
    runs = args.runs or find_runs(Path(__file__))
    if runs is None:
        print("No sprite-bench checkout found beside this one; give --runs.", file=sys.stderr)
        return 1
    only = [name.strip() for name in args.models.split(",")] if args.models else None
    models, problems = load_models(runs, only)
    for problem in problems:
        print(f"Left out {problem}", file=sys.stderr)
    if not models:
        print(f"No animated models in {runs}.", file=sys.stderr)
        return 1
    print("Showing " + ", ".join(m.name for m in models))
    play(models, args.count or max(FEWEST, len(models)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
