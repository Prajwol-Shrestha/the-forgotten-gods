import { useEffect, useState } from 'react'
import type { GameFacts } from '../content/facts'
import { endings, type Ending2 } from '../content/investigation'
import { RITE_STEPS, riteStepLabels, type RiteStep } from '../content/mission2'
import { markLabels, SLUICE_GATES, type Mark } from '../content/resonance'
import type { Facts } from '../game/facts'
import { marksFound, type Gates, type UseKind } from '../game/puzzles'
import type { Ending } from '../content/endings'

export interface Puzzles {
  trySetMarks(slots: (Mark | null)[]): boolean
  pullSluice(g: Gates): boolean
  trySetRite(steps: readonly (RiteStep | null)[]): boolean
  carryOut(ending: Ending): boolean
  carryOut2(ending: Ending2): boolean
  finish(ending: Ending): boolean
  finish2(ending: Ending2): boolean
  finishMission(): 1 | 2
  close(): void
}

const FINISH: [Ending, string][] = [
  ['funeral', 'Give the dead their funeral'],
  ['contain', 'Contain the rite'],
  ['break', 'Break the seal'],
  ['leave', 'Leave the village'],
]

const FINISH2: [Ending2, string][] = [
  ['release', 'Complete the road-stone name (release)'],
  ['keep', 'Finish the account stone (keep)'],
  ['erase', 'Cut the name from the stones (erase)'],
]

/** Puzzle and ending-action panels (mouse; Esc closes). */
export function Puzzle({ kind, facts, puzzles }: { kind: UseKind; facts: Facts<GameFacts>; puzzles: Puzzles }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.code === 'Escape' && puzzles.close()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [puzzles])
  return (
    <div style={backdrop} role="dialog" aria-label="Puzzle">
      <div style={sheet}>
        {kind === 'marks_door' && <MarksDoor facts={facts} puzzles={puzzles} />}
        {kind === 'sluice' && <Sluice facts={facts} puzzles={puzzles} />}
        {kind === 'seal' && (
          <Confirm
            title="The seal stone"
            text="A stone set deep in the pool, holding the rite closed. Pulling it would release every memory at once. This cannot be undone."
            action="Pull the seal stone"
            onConfirm={() => puzzles.carryOut('break')}
            puzzles={puzzles}
          />
        )}
        {kind === 'funeral' && (
          <Confirm
            title="The burial ground"
            text="You have names, and someone to lead the rites. The village could carve them and mourn their dead at last. This cannot be undone."
            action="Bring the names to the stones"
            onConfirm={() => puzzles.carryOut('funeral')}
            puzzles={puzzles}
          />
        )}
        {kind === 'leave' && (
          <Confirm
            title="The road out"
            text="You could leave Morhal now, and let it keep forgetting. That ends your time here."
            action="Leave the village"
            onConfirm={() => puzzles.carryOut('leave')}
            puzzles={puzzles}
          />
        )}
        {kind === 'rite_stones' && <RiteStones puzzles={puzzles} />}
        {kind === 'release' && (
          <Confirm
            title="The carter's road-stone"
            text="The four turning stones stand in the rite, and someone stands ready to say the words. Finish the carter's name on the shaved road-stone, and Kethven can hold his funeral and let him go. This cannot be undone."
            action="Complete the name on the road-stone"
            onConfirm={() => puzzles.carryOut2('release')}
            puzzles={puzzles}
          />
        )}
        {kind === 'keep' && (
          <Confirm
            title="The last panel of the account stone"
            text="The carver has admitted why he keeps the name. Finish the last blank panel, and the carter's name will be held whole in stone, never given to the road. This cannot be undone."
            action="Finish the last panel"
            onConfirm={() => puzzles.carryOut2('keep')}
            puzzles={puzzles}
          />
        )}
        {kind === 'erase' && (
          <Confirm
            title="The cut name"
            text="Cut the carter's name out of the bridge parapet and the account stone. The keeping stops; whether he is remembered is left to the living. This cannot be undone."
            action="Cut the name out of the stones"
            onConfirm={() => puzzles.carryOut2('erase')}
            puzzles={puzzles}
          />
        )}
        {kind === 'finish' && (
          <div>
            {puzzles.finishMission() === 2 ? (
              <>
                <h2 style={h2}>Finish Kethven</h2>
                <p style={p}>Skip ahead and end your time in Kethven. Pick how it ends:</p>
                {FINISH2.map(([e, label]) => (
                  <button key={e} type="button" style={{ ...btn, display: 'block', width: '100%', marginBottom: 8 }} onClick={() => puzzles.finish2(e)}>
                    {label}
                  </button>
                ))}
              </>
            ) : (
              <>
                <h2 style={h2}>Finish Morhal</h2>
                <p style={p}>Skip ahead and end your time in the village. Pick how it ends:</p>
                {FINISH.map(([e, label]) => (
                  <button key={e} type="button" style={{ ...btn, display: 'block', width: '100%', marginBottom: 8 }} onClick={() => puzzles.finish(e)}>
                    {label}
                  </button>
                ))}
              </>
            )}
          </div>
        )}
        <button type="button" style={{ ...btn, marginTop: 14 }} onClick={() => puzzles.close()}>
          {kind === 'leave' ? 'Stay (Esc)' : 'Step back (Esc)'}
        </button>
      </div>
    </div>
  )
}

function MarksDoor({ facts, puzzles }: { facts: Facts<GameFacts>; puzzles: Puzzles }) {
  const found = marksFound(facts)
  const [slots, setSlots] = useState<(Mark | null)[]>(Array(6).fill(null))
  const [msg, setMsg] = useState<string | null>(null)
  const cycle = (i: number) => {
    setMsg(null)
    const options: (Mark | null)[] = [null, ...found]
    const next = options[(options.indexOf(slots[i]!) + 1) % options.length]!
    setSlots(slots.map((s, j) => (j === i ? next : s)))
  }
  const tryDoor = () => {
    if (puzzles.trySetMarks(slots)) puzzles.close()
    else {
      setMsg('The stones grind back to blank.')
      setSlots(Array(6).fill(null))
    }
  }
  return (
    <>
      <h2 style={h2}>Six stones above the inner door</h2>
      <p style={p}>Each turns to show a household mark. Marks you have found: {found.length ? found.map((m) => markLabels[m]).join(', ') : 'none yet'}.</p>
      <div style={{ display: 'flex', gap: 8, margin: '10px 0' }}>
        {slots.map((s, i) => (
          <button key={i} type="button" style={stone} onClick={() => cycle(i)} aria-label={`Stone ${i + 1}: ${s ? markLabels[s] : 'blank'}`}>
            {s ? markLabels[s].split(' ')[0] : '·'}
          </button>
        ))}
      </div>
      <button type="button" style={btn} onClick={tryDoor}>
        Press the door
      </button>
      <span aria-live="polite" style={{ marginLeft: 10, fontSize: 14 }}>
        {msg}
      </span>
    </>
  )
}

function RiteStones({ puzzles }: { puzzles: Puzzles }) {
  const [slots, setSlots] = useState<(RiteStep | null)[]>(Array(4).fill(null))
  const [msg, setMsg] = useState<string | null>(null)
  const cycle = (i: number) => {
    setMsg(null)
    const options: (RiteStep | null)[] = [null, ...RITE_STEPS]
    const next = options[(options.indexOf(slots[i]!) + 1) % options.length]!
    setSlots(slots.map((s, j) => (j === i ? next : s)))
  }
  const turn = () => {
    if (puzzles.trySetRite(slots)) puzzles.close()
    else {
      setMsg('The stones grind back to blank.')
      setSlots(Array(4).fill(null))
    }
  }
  return (
    <>
      <h2 style={h2}>The four turning stones</h2>
      <p style={p}>Four stones ring the shrine slab. Each turns to show one word of the road-stone rite. Set them in the order the rite is worked.</p>
      <div style={{ display: 'flex', gap: 8, margin: '10px 0' }}>
        {slots.map((s, i) => (
          <button key={i} type="button" style={runeStone} onClick={() => cycle(i)} aria-label={`Stone ${i + 1}: ${s ? riteStepLabels[s] : 'blank'}`}>
            {s ? riteStepLabels[s] : '·'}
          </button>
        ))}
      </div>
      <button type="button" style={btn} onClick={turn}>
        Turn the stones
      </button>
      <span aria-live="polite" style={{ marginLeft: 10, fontSize: 14 }}>
        {msg}
      </span>
    </>
  )
}

function Sluice({ facts, puzzles }: { facts: Facts<GameFacts>; puzzles: Puzzles }) {
  const [gates, setGates] = useState<Gates>({ lake: true, well: false, pool: false })
  const [msg, setMsg] = useState<string | null>(null)
  const drained = facts.get('puzzle.sluice_drained')
  const canContain = facts.evaluate(endings.contain)
  return (
    <>
      <h2 style={h2}>The sluice gates</h2>
      <p style={p}>Scratched beside the levers: "shut the lake, open the rest to empty the stair."</p>
      <div style={{ display: 'flex', gap: 10, margin: '10px 0' }}>
        {SLUICE_GATES.map((g) => (
          <button key={g} type="button" style={stone} aria-pressed={gates[g]} onClick={() => setGates({ ...gates, [g]: !gates[g] })}>
            {g}
            <br />
            <span style={{ fontSize: 12 }}>{gates[g] ? 'open' : 'shut'}</span>
          </button>
        ))}
      </div>
      {!drained && (
        <button type="button" style={btn} onClick={() => setMsg(puzzles.pullSluice(gates) ? 'The water drains away.' : 'Water churns, and settles again.')}>
          Pull the lever
        </button>
      )}
      {drained && <p style={p}>The stair below has drained.</p>}
      {canContain && (
        <div style={{ marginTop: 14, paddingTop: 10, borderTop: '1px solid rgba(43,38,32,0.25)' }}>
          <p style={p}>The records describe a sequence that would cut the lake off from the pools for good. The forgetting would stop spreading, and the drowned would stay forgotten. This cannot be undone.</p>
          <button type="button" style={btn} onClick={() => puzzles.carryOut('contain')}>
            Close the gates as the records describe
          </button>
        </div>
      )}
      <span aria-live="polite" style={{ marginLeft: 10, fontSize: 14 }}>
        {msg}
      </span>
    </>
  )
}

function Confirm({ title, text, action, onConfirm }: { title: string; text: string; action: string; onConfirm: () => void; puzzles: Puzzles }) {
  return (
    <>
      <h2 style={h2}>{title}</h2>
      <p style={p}>{text}</p>
      <button type="button" style={btn} onClick={onConfirm}>
        {action}
      </button>
    </>
  )
}

const ink = '#2b2620'
const backdrop: React.CSSProperties = { position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(10,12,18,0.6)', zIndex: 10 }
const sheet: React.CSSProperties = { width: 'min(560px, 92%)', padding: '20px 26px', color: ink, font: '16px Georgia, serif', background: '#e9e1cf', boxShadow: '0 10px 40px rgba(0,0,0,0.5)' }
const h2: React.CSSProperties = { margin: '0 0 8px', fontWeight: 'normal', fontSize: 20 }
const p: React.CSSProperties = { margin: '6px 0', lineHeight: 1.5 }
const btn: React.CSSProperties = { font: '15px Georgia, serif', padding: '6px 14px', color: ink, background: 'rgba(43,38,32,0.1)', border: '1px solid rgba(43,38,32,0.45)', cursor: 'pointer' }
const stone: React.CSSProperties = { width: 64, height: 64, font: '22px Georgia, serif', color: '#e8e4da', background: '#4a463f', border: '2px solid #2b2620', cursor: 'pointer' }
const runeStone: React.CSSProperties = { ...stone, width: 78, padding: 4, fontSize: 16, lineHeight: 1.15 }
