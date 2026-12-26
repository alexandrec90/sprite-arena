/** The keyboard and the mouse, while the page holds the mouse. */
import type { Intent } from "./simulation.ts";

const MOUSE_TURN = 0.0022; // radians for each pixel of mouse movement

/** Keys go by position, so WASD is the same four keys on any keyboard layout. */
export function intentOf(held: ReadonlySet<string>): Intent {
  const axis = (plus: string[], minus: string[]) =>
    Number(plus.some((key) => held.has(key))) - Number(minus.some((key) => held.has(key)));
  return {
    forward: axis(["KeyW", "ArrowUp"], ["KeyS", "ArrowDown"]),
    right: axis(["KeyD", "ArrowRight"], ["KeyA", "ArrowLeft"]),
    run: held.has("ShiftLeft") || held.has("ShiftRight"),
  };
}

export class Input {
  private readonly held = new Set<string>();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    look: (left: number, up: number) => void,
    onHold: (holding: boolean) => void,
  ) {
    document.addEventListener("pointerlockchange", () => {
      this.held.clear();
      onHold(this.holding);
    });
    document.addEventListener("mousemove", (event) => {
      if (this.holding) look(-event.movementX * MOUSE_TURN, -event.movementY * MOUSE_TURN);
    });
    addEventListener("keydown", (event) => {
      if (!this.holding) return;
      this.held.add(event.code);
      if (!event.ctrlKey && !event.metaKey && !event.code.startsWith("F")) event.preventDefault();
    });
    addEventListener("keyup", (event) => this.held.delete(event.code));
    addEventListener("blur", () => this.held.clear());
  }

  get holding(): boolean {
    return document.pointerLockElement === this.canvas;
  }

  get intent(): Intent {
    return intentOf(this.held);
  }

  /** Take the mouse. Throws when the browser refuses, as it does just after Escape. */
  async hold(): Promise<void> {
    try {
      // Straight from the mouse, without the acceleration the system adds.
      await this.canvas.requestPointerLock({ unadjustedMovement: true });
    } catch (error) {
      if ((error as DOMException).name !== "NotSupportedError") throw error;
      await this.canvas.requestPointerLock();
    }
  }
}
