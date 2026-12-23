"""Load the animated models sprite-bench exported.

A model is a folder with `sprites/offsets.json` and the PNGs it names: a name, a frame
letter, then the angle, 1-8, or 0 for a frame that serves every angle.
"""

import json
from dataclasses import dataclass
from pathlib import Path

import pygame

from sprite_arena.world import WALK

ANGLES = 8
DEFAULT_MS = 150  # exports made before frames had their own times


class BadModel(Exception):
    """The folder does not hold a complete model."""


@dataclass(frozen=True)
class Image:
    surface: pygame.Surface
    x: int  # the pixel standing on the floor
    y: int


@dataclass(frozen=True)
class Frame:
    images: tuple[Image, ...]  # one, or one per angle
    seconds: float


@dataclass(frozen=True)
class Model:
    name: str
    clips: dict[str, tuple[Frame, ...]]
    height: int  # pixels from the floor to the top of the head, standing

    @property
    def timings(self) -> dict[str, tuple[float, ...]]:
        return {name: tuple(f.seconds for f in clip) for name, clip in self.clips.items()}


def find_runs(start: Path) -> Path | None:
    """The `runs` folder of the sprite-bench checkout beside this one, or beside a parent."""
    for parent in start.resolve().parents:
        runs = parent / "sprite-bench" / "runs"
        if runs.is_dir():
            return runs
    return None


def _frame(folder: Path, files: dict[int, tuple[str, dict]]) -> Frame:
    if sorted(files) not in ([0], list(range(1, ANGLES + 1))):
        raise BadModel(f"angles {sorted(files)} are not 0 or 1-{ANGLES}")
    images = []
    for _, (file, entry) in sorted(files.items()):
        surface = pygame.image.load(folder / file)
        images.append(Image(surface, int(entry["x"]), int(entry["y"])))
    first = next(iter(files.values()))[1]
    return Frame(tuple(images), max(1, first.get("ms", DEFAULT_MS)) / 1000)


def _standing(clips: dict[str, tuple[Frame, ...]]) -> Frame:
    """The frame to glide about in for a model that was exported without a walk."""
    turning = [clip for clip in clips.values() if len(clip[0].images) > 1]
    return (turning or list(clips.values()))[0][0]


def load_model(folder: Path) -> Model:
    sprites = folder / "sprites"
    grouped: dict[str, dict[str, dict[int, tuple[str, dict]]]] = {}
    try:
        offsets = json.loads((sprites / "offsets.json").read_text(encoding="utf-8"))
        for file, entry in sorted(offsets.items()):
            stem = Path(file).stem
            letters = grouped.setdefault(entry["animation"], {})
            letters.setdefault(stem[-2], {})[int(stem[-1])] = (file, entry)
        clips = {
            name: tuple(_frame(sprites, files) for _, files in sorted(letters.items()))
            for name, letters in grouped.items()
        }
    except (OSError, ValueError, LookupError, TypeError, AttributeError, pygame.error) as error:
        raise BadModel(f"{folder.name}: {error}") from error
    except BadModel as error:
        raise BadModel(f"{folder.name}: {error}") from error
    if not clips:
        raise BadModel(f"{folder.name}: no animations")
    if WALK not in clips:
        clips[WALK] = (_standing(clips),)
    front = clips[WALK][0].images[0]
    height = front.y - front.surface.get_bounding_rect().top
    return Model(folder.name, clips, max(1, height))


def load_models(runs: Path, only: list[str] | None = None) -> tuple[list[Model], list[str]]:
    """Every model under `runs`, and why any was left out."""
    models, problems = [], []
    for offsets in sorted(runs.glob("*/sprites/offsets.json")):
        folder = offsets.parent.parent
        if only and folder.name not in only:
            continue
        try:
            models.append(load_model(folder))
        except BadModel as error:
            problems.append(str(error))
    found = {m.name for m in models} | {p.split(":")[0] for p in problems}
    problems += [f"{name}: not found" for name in only or [] if name not in found]
    return models, problems
