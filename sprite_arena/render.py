"""Draw the floor and the creatures from the player's eyes."""

import math
from collections.abc import Mapping

import numpy as np
import pygame

from sprite_arena.library import ANGLES, Image, Model
from sprite_arena.world import Actor, Player, World

SIZE = (640, 360)
FIELD_OF_VIEW = math.radians(75)
EYE = 1.45
CREATURE_HEIGHT = 1.8  # every model stands this tall, however many pixels it was drawn with
NEAR = 0.15
FOG = 0.03 # how fast light falls off, per metre

SKY_TOP, SKY_LOW = (14, 12, 24), (74, 40, 44)
TILE_PIXELS = 32  # per metre
VOID = (22, 10, 12)


def facing(actor: Actor, player: Player) -> int:
    """Which of the eight angles is seen: 0 from the front, 2 when it faces screen-left."""
    toward = math.atan2(player.y - actor.y, player.x - actor.x)
    return round((toward - actor.heading) / (math.tau / ANGLES)) % ANGLES


def light(depth: float) -> float:
    return max(0.12, math.exp(-FOG * depth))


def make_tiles() -> np.ndarray:
    """A two-metre square of stone slabs, one metre each, in alternating shades."""
    size = 2 * TILE_PIXELS
    at = np.arange(size)
    slab = (at[:, None] // TILE_PIXELS + at[None, :] // TILE_PIXELS) % 2
    grain = np.random.default_rng(7).integers(-9, 10, (size, size))
    level = np.where(slab, 104, 84) + grain
    seam = at % TILE_PIXELS == 0
    level[seam, :] -= 34
    level[:, seam] -= 34
    return np.stack([level, level * 0.92, level * 0.84], axis=-1).astype(np.float32)


class Renderer:
    def __init__(self, models: Mapping[str, Model]) -> None:
        self.models = models
        self.width, self.height = SIZE
        self.horizon = self.height // 2
        self.focal = self.width / 2 / math.tan(FIELD_OF_VIEW / 2)
        self.tiles = make_tiles()
        rows = np.arange(self.height - self.horizon) + 0.5
        columns = np.arange(self.width) + 0.5 - self.width / 2
        self.depth = (EYE * self.focal / rows).astype(np.float32)[None, :]
        self.side = (columns[:, None] / self.focal).astype(np.float32) * self.depth
        self.shade = np.maximum(0.12, np.exp(-FOG * self.depth))[..., None]
        self.sky = pygame.Surface((self.width, self.horizon))
        for y in range(self.horizon):
            mix = y / self.horizon
            color = [round(a + (b - a) * mix) for a, b in zip(SKY_TOP, SKY_LOW, strict=True)]
            self.sky.fill(color, (0, y, self.width, 1))
        self.ground = pygame.Surface((self.width, self.height - self.horizon))

    def draw(self, target: pygame.Surface, world: World) -> None:
        target.blit(self.sky, (0, 0))
        self._floor(world)
        target.blit(self.ground, (0, self.horizon))
        cos, sin = math.cos(world.player.yaw), math.sin(world.player.yaw)
        seen = []
        for actor in world.actors:
            dx, dy = actor.x - world.player.x, actor.y - world.player.y
            depth = dx * cos + dy * sin
            if depth > NEAR:
                seen.append((depth, dx * sin - dy * cos, actor))
        for depth, side, actor in sorted(seen, key=lambda s: s[0], reverse=True):
            self._creature(target, world.player, actor, depth, side)

    def _floor(self, world: World) -> None:
        player = world.player
        cos, sin = math.cos(player.yaw), math.sin(player.yaw)
        x = player.x + self.depth * cos + self.side * sin
        y = player.y + self.depth * sin - self.side * cos
        size = len(self.tiles)
        column = np.floor(x * TILE_PIXELS).astype(np.int64) % size
        row = np.floor(y * TILE_PIXELS).astype(np.int64) % size
        colors = self.tiles[column, row]
        colors[(np.abs(x) > world.half) | (np.abs(y) > world.half)] = VOID
        pygame.surfarray.blit_array(self.ground, (colors * self.shade).astype(np.uint8))

    def _creature(
        self, target: pygame.Surface, player: Player, actor: Actor, depth: float, side: float
    ) -> None:
        model = self.models[actor.model]
        shown = actor.performance.now
        images = model.clips[shown.clip][shown.frame].images
        image = images[facing(actor, player) if len(images) > 1 else 0]
        zoom = self.focal / depth
        x = self.width / 2 + side * zoom
        y = self.horizon + EYE * zoom
        blit_scaled(target, image, (x, y), zoom * CREATURE_HEIGHT / model.height, light(depth))


def blit_scaled(
    target: pygame.Surface, image: Image, foot: tuple[float, float], scale: float, shade: float
) -> None:
    """Draw the image with its floor pixel at `foot`, scaling only the part on screen."""
    left, top = foot[0] - image.x * scale, foot[1] - image.y * scale
    width, height = image.surface.get_size()
    x0 = max(0, math.floor(-left / scale))
    y0 = max(0, math.floor(-top / scale))
    x1 = min(width, math.ceil((target.get_width() - left) / scale))
    y1 = min(height, math.ceil((target.get_height() - top) / scale))
    if x0 >= x1 or y0 >= y1:
        return
    part = image.surface.subsurface((x0, y0, x1 - x0, y1 - y0))
    size = max(1, round((x1 - x0) * scale)), max(1, round((y1 - y0) * scale))
    scaled = pygame.transform.scale(part, size)
    level = round(255 * shade)
    scaled.fill((level, level, level), special_flags=pygame.BLEND_RGB_MULT)
    target.blit(scaled, (round(left + x0 * scale), round(top + y0 * scale)))
