import { useEffect, useState } from 'react'
import { clues, conclusions, type ClueId, type ConclusionId } from '../content/investigation'
import type { GameFacts } from '../content/facts'
import type { Facts } from '../game/facts'
import { connect, foundClues, isOverturned, journalSections, reachedConclusions } from '../game/investigation'
import type { Panel } from '../game/runtime'

type F = Facts<GameFacts>

/** Journal (Questions, Clues) and evidence board. Keyboard: J / B switch, Esc closes. */
export function Notebook({ panel, facts, onSwitch, onClose }: { panel: Panel; facts: F; onSwitch: (p: Panel) => void; onClose: () => void }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Escape') onClose()
      else if (e.code === 'KeyJ') (panel === 'journal' ? onClose : () => onSwitch('journal'))()
      else if (e.code === 'KeyB') (panel === 'board' ? onClose : () => onSwitch('board'))()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [panel, onClose, onSwitch])

  return (
    <div style={backdrop} role="dialog" aria-label={panel === 'journal' ? 'Journal' : 'Evidence board'}>
      <div style={sheet}>
        <nav style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
          <Tab active={panel === 'journal'} onClick={() => onSwitch('journal')} label="Journal (J)" />
          <Tab active={panel === 'board'} onClick={() => onSwitch('board')} label="Evidence board (B)" />
          <span style={{ flex: 1 }} />
          <button type="button" style={tabStyle(false)} onClick={onClose}>
            Close (Esc)
          </button>
        </nav>
        {panel === 'journal' ? <Journal facts={facts} /> : <Board facts={facts} />}
      </div>
    </div>
  )
}

function Journal({ facts }: { facts: F }) {
  const [asked, setAsked] = useState<Set<string>>(new Set())
  const found = foundClues(facts)
  return (
    <div style={columns}>
      <section style={{ flex: 1 }}>
        {journalSections(facts).map((s) => (
          <div key={s.question} style={{ marginBottom: 16 }}>
            <h2 style={h2}>{s.question}</h2>
            <ul style={list}>
              {s.parts.map((q) => (
                <li key={q.question} style={{ marginBottom: 10 }}>
                  <div style={{ opacity: q.answer ? 0.6 : 1 }}>{q.question}</div>
                  {q.answer ? (
                    <div style={answer}>{q.answer}</div>
                  ) : q.hintShown || asked.has(q.question) ? (
                    <div style={hintText}>{q.hint}</div>
                  ) : (
                    <button type="button" style={linkButton} onClick={() => setAsked(new Set(asked).add(q.question))}>
                      Hint
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
      <section style={{ flex: 1 }}>
        <h2 style={h2}>Clues ({found.length})</h2>
        {found.length === 0 && <p style={hintText}>Nothing recorded yet. Inspect and read what you find.</p>}
        <ul style={list}>
          {found.map((c) => (
            <li key={c} style={{ marginBottom: 8 }}>
              <strong style={{ fontWeight: 'normal' }}>{clues[c].title}</strong> <span style={typeTag}>{clues[c].type}</span>
              <div style={{ opacity: 0.8, fontSize: 14 }}>{clues[c].text}</div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

function Board({ facts }: { facts: F }) {
  const [selected, setSelected] = useState<ClueId[]>([])
  const [message, setMessage] = useState<string | null>(null)
  const found = foundClues(facts)
  const toggle = (c: ClueId) => {
    setMessage(null)
    setSelected((s) => (s.includes(c) ? s.filter((x) => x !== c) : s.length < 3 ? [...s, c] : s))
  }
  const onConnect = () => {
    const r = connect(facts, selected)
    if (r.kind === 'none') setMessage("These don't seem connected.")
    else if (r.kind === 'known') setMessage(`You already concluded this: ${conclusions[r.id].title}.`)
    else setMessage(`${r.tentative ? 'A tentative conclusion' : 'Conclusion'}: ${conclusions[r.id].title}.`)
    setSelected([])
  }
  return (
    <div style={columns}>
      <section style={{ flex: 2 }}>
        <h2 style={h2}>Choose two or three clues, then connect them</h2>
        {found.length < 2 && <p style={hintText}>Find more clues first.</p>}
        <div style={grid}>
          {found.map((c) => (
            <button key={c} type="button" aria-pressed={selected.includes(c)} onClick={() => toggle(c)} style={card(selected.includes(c))}>
              <span>{clues[c].title}</span>
              <span style={typeTag}>{clues[c].type}</span>
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 12 }}>
          <button type="button" disabled={selected.length < 2} onClick={onConnect} style={{ ...tabStyle(true), opacity: selected.length < 2 ? 0.4 : 1 }}>
            Connect
          </button>
          <span aria-live="polite">{message}</span>
        </div>
      </section>
      <section style={{ flex: 1 }}>
        <h2 style={h2}>Conclusions</h2>
        <ul style={list}>
          {reachedConclusions(facts).map((id: ConclusionId) => {
            const over = isOverturned(facts, id)
            const tentative = 'overturnedBy' in conclusions[id]
            return (
              <li key={id} style={{ marginBottom: 8, textDecoration: over ? 'line-through' : 'none', opacity: over ? 0.5 : 1 }}>
                {conclusions[id].title}
                {tentative && <span style={typeTag}>{over ? 'overturned' : 'tentative'}</span>}
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}

function Tab({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick} style={tabStyle(active)} aria-current={active}>
      {label}
    </button>
  )
}

const ink = '#2b2620'
const backdrop: React.CSSProperties = { position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(10,12,18,0.72)', zIndex: 10 }
const sheet: React.CSSProperties = { width: 'min(920px, 94%)', maxHeight: '86%', overflowY: 'auto', padding: '20px 26px', color: ink, font: '16px Georgia, serif', background: '#e9e1cf', boxShadow: '0 10px 40px rgba(0,0,0,0.5)' }
const columns: React.CSSProperties = { display: 'flex', gap: 28, alignItems: 'flex-start' }
const h2: React.CSSProperties = { margin: '0 0 10px', fontWeight: 'normal', fontSize: 19 }
const list: React.CSSProperties = { listStyle: 'none', margin: 0, padding: 0 }
const answer: React.CSSProperties = { fontStyle: 'italic', fontSize: 14 }
const hintText: React.CSSProperties = { fontSize: 14, opacity: 0.7, fontStyle: 'italic' }
const typeTag: React.CSSProperties = { marginLeft: 6, fontSize: 11, textTransform: 'uppercase', letterSpacing: 1, opacity: 0.55 }
const linkButton: React.CSSProperties = { border: 0, padding: 0, background: 'none', color: ink, opacity: 0.6, textDecoration: 'underline', cursor: 'pointer', font: '13px Georgia, serif' }
const grid: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 8 }
const tabStyle = (active: boolean): React.CSSProperties => ({ font: '14px Georgia, serif', padding: '5px 12px', color: ink, background: active ? 'rgba(43,38,32,0.14)' : 'transparent', border: '1px solid rgba(43,38,32,0.4)', cursor: 'pointer' })
const card = (on: boolean): React.CSSProperties => ({ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4, padding: '10px 12px', textAlign: 'left', font: '15px Georgia, serif', color: ink, background: on ? '#d6c9a8' : '#f3ecdc', border: on ? '2px solid #6b5a3a' : '1px solid rgba(43,38,32,0.3)', cursor: 'pointer' })
