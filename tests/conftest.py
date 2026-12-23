"""No test opens a window, and models are drawn here rather than taken from sprite-bench."""

import json
import os

import pytest

os.environ["SDL_VIDEODRIVER"] = "dummy"
os.environ["SDL_AUDIODRIVER"] = "dummy"

import pygame


@pytest.fixture
def make_model(tmp_path):
    """Write a model folder: `{animation: (frames, turning)}`, 20x40 px, feet at row 35."""

    def make(name, animations, ms=100):
        sprites = tmp_path / name / "sprites"
        sprites.mkdir(parents=True)
        offsets = {}
        letters = iter("ABCDEFGHIJKLMNOPQRSTUVWXYZ")
        for animation, (frames, turning) in animations.items():
            for _ in range(frames):
                letter = next(letters)
                for angle in range(1, 9) if turning else (0,):
                    surface = pygame.Surface((20, 40), pygame.SRCALPHA)
                    # Red says which angle it is, so a test can tell what was drawn.
                    surface.fill((angle * 30, 200, 0, 255), (5, 5, 10, 30))
                    file = f"MONS{letter}{angle}.png"
                    pygame.image.save(surface, sprites / file)
                    offsets[file] = {"animation": animation, "x": 10, "y": 35}
                    if ms is not None:
                        offsets[file]["ms"] = ms
        (sprites / "offsets.json").write_text(json.dumps(offsets), encoding="utf-8")
        return tmp_path / name

    return make
