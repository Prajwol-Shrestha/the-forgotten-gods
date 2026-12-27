import {
  DEFAULT_BINDINGS,
  PAD_BUTTONS,
  type Action,
  type Bindings,
} from "./bindings";

/** Gamepad feel: stick deadzone and right-stick look speed (pixels of mouse movement per second). */
export const padTuning = { deadzone: 0.2, lookSpeed: 1100 };

/**
 * Keyboard + mouse → actions (rebindable via `bindings`). Mouse movement accumulates while pointer lock is
 * active and is consumed once per rendered frame by the camera.
 */
export class Input {
  private readonly keys = new Set<string>();
  private readonly pressed = new Set<string>();
  private lookX = 0;
  private lookY = 0;
  private padButtons: boolean[] = [];
  private padMove = { x: 0, y: 0 };
  private padTime = -1;
  /** False while a UI panel owns the keyboard. */
  enabled = true;
  bindings: Bindings = DEFAULT_BINDINGS;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    signal: AbortSignal,
  ) {
    const opts = { signal };
    window.addEventListener(
      "keydown",
      (e) => {
        if (!e.repeat) this.pressed.add(e.code);
        this.keys.add(e.code);
      },
      opts,
    );
    window.addEventListener("keyup", (e) => this.keys.delete(e.code), opts);
    // Mouse buttons bind like keys ("Mouse0" left, "Mouse2" right), only while playing.
    document.addEventListener(
      "mousedown",
      (e) => {
        if (!this.pointerLocked) return;
        this.pressed.add(`Mouse${e.button}`);
        this.keys.add(`Mouse${e.button}`);
      },
      opts,
    );
    document.addEventListener(
      "mouseup",
      (e) => this.keys.delete(`Mouse${e.button}`),
      opts,
    );
    document.addEventListener(
      "contextmenu",
      (e) => this.pointerLocked && e.preventDefault(),
      opts,
    );
    window.addEventListener("blur", () => this.keys.clear(), opts);
    document.addEventListener(
      "mousemove",
      (e) => {
        if (!this.pointerLocked) return;
        this.lookX += e.movementX;
        this.lookY += e.movementY;
      },
      opts,
    );
  }

  get pointerLocked(): boolean {
    return document.pointerLockElement === this.canvas;
  }

  requestPointerLock(): void {
    // Rejected during the browser's re-lock cooldown; the pause screen then offers a click.
    void Promise.resolve(this.canvas.requestPointerLock()).catch(() => {});
  }

  /** Whether any key or pad button bound to `action` is held. */
  down(action: Action): boolean {
    if (!this.enabled) return false;
    return (
      this.bindings[action].some((c) => this.keys.has(c)) ||
      (PAD_BUTTONS[action] ?? []).some((b) => this.padButtons[b])
    );
  }

  /** Movement intent in camera space: x = right, y = forward, each in [-1, 1]. */
  move(): { x: number; y: number } {
    const x = Number(this.down("right")) - Number(this.down("left"));
    const y = Number(this.down("forward")) - Number(this.down("back"));
    if (x || y || !this.enabled) return { x, y };
    return this.padMove; // analog: partial tilt walks slower
  }

  /**
   * Reads the first connected gamepad (call once per rendered frame, while playing):
   * new button presses, left stick → move, right stick → look.
   * ponytail: menus and dialogue choices still need mouse/keyboard; add focus navigation if pad-only play matters.
   */
  pollGamepad(now = performance.now()): void {
    const dt =
      this.padTime < 0 ? 0 : Math.min(0.1, (now - this.padTime) / 1000);
    this.padTime = now;
    const pad =
      typeof navigator.getGamepads === "function"
        ? [...navigator.getGamepads()].find((p) => p?.connected)
        : null;
    if (!pad || !this.pointerLocked) {
      this.padButtons = [];
      this.padMove = { x: 0, y: 0 };
      return;
    }
    const buttons = pad.buttons.map((b) => b.pressed);
    for (const [action, list] of Object.entries(PAD_BUTTONS)) {
      if (list.some((b) => buttons[b] && !this.padButtons[b]))
        this.pressed.add(`pad:${action}`);
    }
    this.padButtons = buttons;
    const dz = (v: number) =>
      Math.abs(v) < padTuning.deadzone
        ? 0
        : (v - Math.sign(v) * padTuning.deadzone) / (1 - padTuning.deadzone);
    const [lx = 0, ly = 0, rx = 0, ry = 0] = pad.axes;
    this.padMove = { x: dz(lx), y: -dz(ly) };
    this.lookX += dz(rx) * padTuning.lookSpeed * dt;
    this.lookY += dz(ry) * padTuning.lookSpeed * dt;
  }

  get run(): boolean {
    return this.down("run");
  }

  /** True once if a key bound to `action` was pressed this frame. */
  consumePress(action: Action): boolean {
    let hit = false;
    for (const c of this.bindings[action]) hit = this.pressed.delete(c) || hit;
    hit = this.pressed.delete(`pad:${action}`) || hit;
    return hit && this.enabled;
  }

  /** Called after each rendered frame: presses nobody consumed are dropped, never replayed later. */
  endFrame(): void {
    this.pressed.clear();
  }

  /** Returns and clears accumulated mouse movement in pixels. */
  consumeLook(): { x: number; y: number } {
    const look = {
      x: this.enabled ? this.lookX : 0,
      y: this.enabled ? this.lookY : 0,
    };
    this.lookX = 0;
    this.lookY = 0;
    return look;
  }
}
