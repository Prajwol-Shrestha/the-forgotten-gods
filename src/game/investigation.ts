import { clues, conclusions, HINT_AFTER_FAILURES, mainQuest, mainQuest2, type ClueId, type ConclusionDef, type ConclusionId, type SubQuestion } from '../content/investigation'
import type { GameFacts } from '../content/facts'
import type { Input } from '../engine/input'
import type { EventBus } from './events'
import type { FactEvents, Facts } from './facts'
import type { PlayerSystem } from './player'
import type { Game, System } from './runtime'

type F = Facts<GameFacts>
const DEFS = conclusions as Record<ConclusionId, ConclusionDef>

export type ConnectResult =
  | { kind: 'new'; id: ConclusionId; tentative: boolean }
  | { kind: 'known'; id: ConclusionId }
  | { kind: 'none' }

/** The conclusion whose route is exactly this clue set (order-free), if any. */
export function matchConclusion(selected: readonly ClueId[]): ConclusionId | null {
  const set = new Set(selected)
  for (const [id, def] of Object.entries(DEFS) as [ConclusionId, ConclusionDef][]) {
    if (def.routes.some((r) => r.length === set.size && r.every((c) => set.has(c)))) return id
  }
  return null
}

export const isOverturned = (facts: F, id: ConclusionId): boolean =>
  (DEFS[id].overturnedBy ?? []).some((o) => facts.get(`conclusion.${o as ConclusionId}`))

/**
 * Evidence board "Connect" (systems §7.2). Only found clues count. A miss
 * costs nothing but feeds the hint ladder.
 */
export function connect(facts: F, selected: readonly ClueId[]): ConnectResult {
  const id = selected.every((c) => facts.get(`clue.${c}`)) ? matchConclusion(selected) : null
  if (!id) {
    facts.set('board.failed', facts.get('board.failed') + 1, 'board')
    return { kind: 'none' }
  }
  if (facts.get(`conclusion.${id}`)) return { kind: 'known', id }
  facts.set(`conclusion.${id}`, true, 'board')
  return { kind: 'new', id, tentative: DEFS[id].overturnedBy !== undefined && !isOverturned(facts, id) }
}

export const foundClues = (facts: F): ClueId[] => (Object.keys(clues) as ClueId[]).filter((c) => facts.get(`clue.${c}`))

export const reachedConclusions = (facts: F): ConclusionId[] =>
  (Object.keys(conclusions) as ConclusionId[]).filter((c) => facts.get(`conclusion.${c}`))

function questQuestions(quest: { parts: readonly SubQuestion[] }, facts: F) {
  const hintsOn = facts.get('board.failed') >= HINT_AFTER_FAILURES
  return quest.parts
    .filter((p) => !p.when || facts.evaluate(p.when))
    .map((p) => ({ question: p.question, answer: facts.get(`conclusion.${p.answeredBy}`) ? DEFS[p.answeredBy].title : null, hint: p.hint, hintShown: hintsOn }))
}

/** Journal questions, derived (never stored). Mission 2's appear once Kethven is reached. */
export function journalQuestions(facts: F) {
  const m1 = questQuestions(mainQuest, facts)
  return facts.get('m2.arrived') ? [...m1, ...questQuestions(mainQuest2, facts)] : m1
}

/** Journal grouped by quest, for the notebook headings. */
export function journalSections(facts: F): { question: string; parts: ReturnType<typeof questQuestions> }[] {
  const sections = [{ question: mainQuest.question, parts: questQuestions(mainQuest, facts) }]
  if (facts.get('m2.arrived')) sections.push({ question: mainQuest2.question, parts: questQuestions(mainQuest2, facts) })
  return sections
}

/** "Clue recorded" / "Conclusion" notifications from fact changes. */
export function watchDiscoveries(events: EventBus<FactEvents<GameFacts>>, notify: (text: string) => void): () => void {
  return events.on('fact:changed', ({ key, value }) => {
    if (value !== true) return
    const [kind, id] = key.split('.') as [string, string]
    if (kind === 'clue') notify(`Clue recorded: ${clues[id as ClueId].title}`)
    if (kind === 'conclusion') notify(`Conclusion: ${DEFS[id as ConclusionId].title}`)
  })
}

/** Opens the journal (J) and evidence board (B) from play. */
export class NotebookSystem implements System {
  readonly name = 'notebook'
  constructor(
    private readonly game: Game,
    private readonly input: Input,
    private readonly player: PlayerSystem,
  ) {}

  update(): void {
    if (this.player.frozen) return
    if (this.input.consumePress('journal')) this.game.openPanel('journal')
    else if (this.input.consumePress('board')) this.game.openPanel('board')
  }
}
