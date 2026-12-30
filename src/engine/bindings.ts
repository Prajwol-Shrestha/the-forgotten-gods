/**
 * Rebindable action map (architecture §8.2). Pure data and functions; Input
 * reads it, settings persist it under its own key (survives new games, §6.1).
 */
export const ACTIONS = ['forward', 'back', 'left', 'right', 'run', 'inspect', 'interact', 'lantern', 'journal', 'board', 'echo', 'light', 'heavy', 'dodge', 'view', 'finish'] as const
export type Action = (typeof ACTIONS)[number]
export type Bindings = Record<Action, string[]>

/** KeyboardEvent.code values (layout-independent: WASD stays put on AZERTY). */
export const DEFAULT_BINDINGS: Bindings = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  run: ['ShiftLeft', 'ShiftRight'],
  inspect: ['KeyC'],
  interact: ['KeyE'],
  lantern: ['KeyF'],
  journal: ['KeyJ'],
  board: ['KeyB'],
  echo: ['KeyQ'],
  light: ['Mouse0'],
  heavy: ['Mouse2'],
  dodge: ['Space'],
  view: ['KeyV'],
  finish: ['KeyK'],
}

/**
 * Gamepad buttons per action (W3C "standard" mapping indices: 0 A, 1 B, 2 X, 3 Y,
 * 4 LB, 5 RB, 6 LT, 7 RT, 8 Back, 9 Start, 10 LS, 11 RS, 12–15 d-pad). Fixed, not rebindable.
 * Sticks: left moves, right looks.
 */
export const PAD_BUTTONS: Partial<Record<Action, number[]>> = {
  interact: [0],
  dodge: [1],
  light: [2, 5],
  heavy: [3, 7],
  lantern: [4],
  echo: [6],
  run: [10],
  inspect: [11],
  journal: [8],
  board: [13],
  view: [12],
}

export const BINDINGS_KEY = 'aethra.settings.bindings'

/** Assigns `code` as the primary key for `action`, removing it from any other action. */
export function rebind(bindings: Bindings, action: Action, code: string): Bindings {
  const next = {} as Bindings
  for (const a of ACTIONS) next[a] = bindings[a].filter((c) => c !== code)
  next[action] = [code, ...next[action]]
  return next
}

/** Merges saved bindings over the defaults; anything malformed is ignored with a warning. */
export function parseBindings(text: string | null): { bindings: Bindings; warnings: string[] } {
  const bindings = structuredClone(DEFAULT_BINDINGS)
  const warnings: string[] = []
  if (!text) return { bindings, warnings }
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { bindings, warnings: ['saved key bindings were unreadable; using defaults'] }
  }
  for (const [action, codes] of Object.entries((raw ?? {}) as Record<string, unknown>)) {
    if (!(ACTIONS as readonly string[]).includes(action)) {
      warnings.push(`ignored unknown action "${action}"`)
    } else if (Array.isArray(codes) && codes.length > 0 && codes.every((c) => typeof c === 'string')) {
      bindings[action as Action] = codes as string[]
    } else {
      warnings.push(`ignored invalid binding for "${action}"`)
    }
  }
  return { bindings, warnings }
}
