/**
 * Fixed-step game loop (architecture §22.2).
 * Simulation always advances in STEP increments, independent of display rate.
 * After a freeze, at most MAX_STEPS run and the rest of the backlog is dropped,
 * so the game briefly slows down instead of spiralling.
 */
export const STEP = 1 / 60
export const MAX_FRAME_TIME = 0.25
export const MAX_STEPS = 5
const EPSILON = 1e-9

export interface StepClock {
  accumulator: number
  /** How many times the catch-up limit discarded backlog (dev diagnostics). */
  droppedBacklogs: number
}

export function createClock(): StepClock {
  return { accumulator: 0, droppedBacklogs: 0 }
}

/** Adds frame time to the clock and returns how many simulation steps to run now. */
export function planSteps(clock: StepClock, frameTime: number): number {
  clock.accumulator += Math.min(Math.max(frameTime, 0), MAX_FRAME_TIME)
  const due = Math.floor(clock.accumulator / STEP + EPSILON)
  if (due > MAX_STEPS) {
    clock.accumulator = 0
    clock.droppedBacklogs++
    return MAX_STEPS
  }
  clock.accumulator = Math.max(0, clock.accumulator - due * STEP)
  return due
}

/** Interpolation factor between the previous and current simulation state. */
export function alphaOf(clock: StepClock): number {
  return Math.min(clock.accumulator / STEP, 1)
}

export class Loop {
  readonly clock = createClock()
  private last = 0
  private handle = 0
  private running = false
  /** Steps run in the most recent frame (dev overlay). */
  lastSteps = 0
  /** CPU time of the most recent frame's simulate + render calls, ms (dev overlay). */
  lastCpuMs = 0

  constructor(
    private readonly simulate: (dt: number) => void,
    private readonly render: (alpha: number, frameTime: number) => void,
  ) {}

  start(): void {
    if (this.running) return
    this.running = true
    this.clock.accumulator = 0
    this.last = performance.now()
    this.handle = requestAnimationFrame(this.frame)
  }

  stop(): void {
    this.running = false
    cancelAnimationFrame(this.handle)
  }

  get isRunning(): boolean {
    return this.running
  }

  private frame = (now: number): void => {
    if (!this.running) return
    const t0 = performance.now()
    const frameTime = (now - this.last) / 1000
    this.last = now
    const steps = planSteps(this.clock, frameTime)
    for (let i = 0; i < steps; i++) this.simulate(STEP)
    this.lastSteps = steps
    this.render(alphaOf(this.clock), frameTime)
    this.lastCpuMs = performance.now() - t0
    this.handle = requestAnimationFrame(this.frame)
  }
}
