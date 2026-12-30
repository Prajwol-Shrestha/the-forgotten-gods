import { BoxGeometry, Mesh, MeshStandardMaterial, Vector3 } from 'three'
import type { GameFacts } from '../content/facts'
import { endings, m2Endings, type Ending2 } from '../content/investigation'
import { riteSolved, type RiteStep } from '../content/mission2'
import { barriers, MARKS, PROCESSION, SLUICE_GATES, SLUICE_SOLUTION, type Mark } from '../content/resonance'
import type { Facts } from './facts'
import { kethvenArrival, roadExit, roadExitDestination, type Ending } from '../content/endings'
import type { PlayerSystem } from './player'
import type { Game, System, Zone } from './runtime'

type F = Facts<GameFacts>
export type UseKind = 'marks_door' | 'sluice' | 'seal' | 'funeral' | 'leave' | 'rite_stones' | 'release' | 'keep' | 'erase' | 'finish'
export type Gates = Record<(typeof SLUICE_GATES)[number], boolean>

export const marksFound = (facts: F): Mark[] => MARKS.filter((m) => facts.get(`mark.${m}`))

/** Household-marks door: the six stones must show the procession order. */
export const marksSolved = (slots: readonly (Mark | null)[]): boolean => PROCESSION.every((m, i) => slots[i] === m)

export const sluiceSolved = (g: Gates): boolean => SLUICE_GATES.every((k) => g[k] === SLUICE_SOLUTION[k])

/** Kethven's four turning stones: sets `m2.puzzle_rite` when the road-stone rite is in order. */
export function solveRite(f: F, steps: readonly (RiteStep | null)[]): boolean {
  if (!riteSolved(steps)) return false
  f.set('m2.puzzle_rite', true, 'puzzle')
  return true
}

const _p = new Vector3()

/**
 * Puzzles and ending actions behind `use` interactables, and the sanctuary
 * barriers they open (greybox: a solid-looking door or water you are turned back from).
 */
export class PuzzleSystem implements System {
  readonly name = 'puzzles'
  private shown: { id: string; mesh: Mesh; box: (typeof barriers)[number] }[] = []
  private zoneId = ''
  private traveling = false

  constructor(
    private readonly game: Game,
    private readonly facts: F,
    private readonly player: PlayerSystem,
    /** Called when an ending action is carried out. */
    private readonly onEnding: (ending: Ending) => void,
    /** Zone travel requested by an ending/road handoff (main wires this to Session.travel). */
    private readonly onTravel?: (zone: 'kethven', spawn?: string) => void,
    /** Called when a Mission 2 ending action is carried out. */
    private readonly onEnding2?: (ending: Ending2) => void,
  ) {}

  open(kind: UseKind): void {
    this.player.frozen = true
    this.game.setPuzzle(kind)
    this.game.openPanel('puzzle')
  }

  close(): void {
    this.player.frozen = false
    this.game.setPuzzle(null)
    if (this.game.hud.getSnapshot().mode === 'puzzle') this.game.closePanel()
  }

  trySetMarks(slots: (Mark | null)[]): boolean {
    if (!marksSolved(slots)) return false
    this.facts.set('puzzle.marks_open', true, 'puzzle')
    this.game.notify('The stones settle. The inner door swings open.')
    return true
  }

  pullSluice(g: Gates): boolean {
    if (!sluiceSolved(g)) return false
    this.facts.set('puzzle.sluice_drained', true, 'puzzle')
    this.game.notify('Water roars away below. The foot of the stair drains.')
    return true
  }

  trySetRite(steps: readonly (RiteStep | null)[]): boolean {
    if (!solveRite(this.facts, steps)) return false
    this.game.notify('The four stones settle into line. Something in the shrine eases.')
    return true
  }

  /** Ending actions; each checks its own requirement (GDD §17.4). */
  carryOut(ending: Ending): boolean {
    if (this.facts.get('ending') !== '' || !this.facts.evaluate(endings[ending])) return false
    this.facts.set('ending', ending, 'ending')
    this.close()
    this.onEnding(ending)
    return true
  }

  /** Mission 2 ending actions; each checks its own requirement (docs/MISSION2_DESIGN.md). */
  carryOut2(ending: Ending2): boolean {
    if (this.facts.get('m2.ending') !== '' || !this.facts.evaluate(m2Endings[ending])) return false
    this.facts.set('m2.ending', ending, 'ending')
    this.close()
    this.onEnding2?.(ending)
    return true
  }

  /** K shortcut: end the village on any ending, skipping its requirement. */
  finish(ending: Ending): boolean {
    if (this.facts.get('ending') !== '') return false
    this.facts.set('ending', ending, 'ending')
    this.close()
    this.onEnding(ending)
    return true
  }

  /** K shortcut in Kethven: end Mission 2 on any ending, skipping its requirement. */
  finish2(ending: Ending2): boolean {
    if (this.facts.get('m2.ending') !== '') return false
    this.facts.set('m2.ending', ending, 'ending')
    this.close()
    this.onEnding2?.(ending)
    return true
  }

  /** Which mission's endings the K skip panel should offer. */
  finishMission(): 1 | 2 {
    return this.zoneId === 'kethven' ? 2 : 1
  }

  enterZone(zone: Zone): void {
    this.zoneId = zone.id
    this.traveling = false
    if (zone.id === 'kethven') {
      const first = !this.facts.get('m2.arrived')
      this.facts.set('m2.arrived', true, 'travel')
      // Mission 2 grants Echo on arrival if the traveller does not already carry it.
      const echoFresh = !this.facts.get('echo.granted')
      if (echoFresh) this.facts.set('echo.granted', true, 'travel')
      if (first) {
        const notice = kethvenArrival(this.facts.get('ending'))
        this.game.notify(echoFresh ? `${notice} The relic answers this place; hold Q to listen for echoes.` : notice)
      }
    }
    for (const b of barriers.filter((x) => x.zone === zone.id)) {
      const size = b.max.map((v, i) => v - b.min[i]!) as [number, number, number]
      const water = b.look === 'water'
      const mat = new MeshStandardMaterial({ color: water ? 0x1c3446 : 0x3a3630, roughness: water ? 0.2 : 0.95, transparent: water, opacity: water ? 0.8 : 1 })
      const mesh = new Mesh(new BoxGeometry(...size), mat)
      mesh.position.set((b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2)
      mesh.name = `barrier_${b.id}`
      zone.root.add(mesh)
      zone.disposer.trackObject(mesh)
      this.shown.push({ id: b.id, mesh, box: b })
    }
  }

  exitZone(): void {
    this.shown = []
  }

  update(): void {
    const c = this.player.controller
    if (!c) return
    _p.copy(c.position).setY(c.position.y + 0.9)
    const canFinish = this.zoneId === 'kethven' ? this.facts.get('m2.ending') === '' : this.facts.get('ending') === ''
    if (this.game.input.consumePress('finish') && canFinish && !this.player.frozen && this.game.hud.getSnapshot().mode === 'explore') this.open('finish')
    // The road out of Morhal: before Mission 1 ends it turns the traveller back and asks
    // (GDD §17.4); after any ending it carries on north to Kethven (Mission 2 handoff).
    const { min: rmin, max: rmax, back } = roadExit
    if (this.zoneId === roadExit.zone && !this.player.frozen && _p.x > rmin[0] && _p.x < rmax[0] && _p.z > rmin[2] && _p.z < rmax[2]) {
      if (roadExitDestination(this.facts.get('ending')) === 'leave') {
        c.teleport(new Vector3(back[0], back[1], back[2]), back[3])
        this.open('leave')
      } else if (!this.traveling) {
        this.traveling = true
        this.onTravel?.('kethven', 'default')
      }
    }
    for (const s of this.shown) {
      const open = this.facts.evaluate(s.box.open)
      s.mesh.visible = !open
      if (open) continue
      const { min, max } = s.box
      if (_p.x > min[0] && _p.x < max[0] && _p.y > min[1] && _p.y < max[1] && _p.z > min[2] && _p.z < max[2]) {
        const [x, y, z, facing] = s.box.back
        c.teleport(new Vector3(x, y, z), facing)
        this.game.notify(s.box.blocked)
      }
    }
  }
}
