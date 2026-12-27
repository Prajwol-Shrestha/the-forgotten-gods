import { useEffect } from 'react'
import type { ClueId } from '../content/investigation'
import type { DialogueView } from '../game/dialogue'

export interface Talk {
  choose(i: number): void
  present(clue: ClueId | null): void
  end(): void
}

/** Conversation panel: lines, numbered choices (mouse or 1–4), evidence picker. Esc leaves. */
export function Dialogue({ view, talk }: { view: DialogueView; talk: Talk }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Escape') talk.end()
      const n = Number(e.key)
      if (!view.present && n >= 1 && n <= view.choices.length) talk.choose(n - 1)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [view, talk])

  return (
    <div style={box} role="dialog" aria-label={`Conversation with ${view.role}`}>
      <div style={{ fontSize: 12, letterSpacing: 1, textTransform: 'uppercase', opacity: 0.6 }}>{view.role} · placeholder dialogue</div>
      {view.lines.map((l, i) => (
        <p key={i} style={{ margin: '6px 0', fontStyle: l.who === 'You' ? 'italic' : 'normal' }}>
          {l.text}
        </p>
      ))}
      {view.present ? (
        <div>
          <div style={{ fontSize: 13, opacity: 0.7, margin: '6px 0' }}>Present which clue?</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, maxHeight: 180, overflowY: 'auto' }}>
            {view.present.map((c) => (
              <button key={c.id} type="button" style={chip} onClick={() => talk.present(c.id)}>
                {c.title}
              </button>
            ))}
            <button type="button" style={{ ...chip, opacity: 0.7 }} onClick={() => talk.present(null)}>
              Never mind
            </button>
          </div>
        </div>
      ) : (
        <ol style={{ margin: '8px 0 0', padding: 0, listStyle: 'none' }}>
          {view.choices.map((c, i) => (
            <li key={c}>
              <button type="button" style={choice} onClick={() => talk.choose(i)}>
                <span style={{ opacity: 0.55, marginRight: 8 }}>{i + 1}.</span>
                {c}
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

const box: React.CSSProperties = { position: 'absolute', left: '50%', bottom: '5%', transform: 'translateX(-50%)', width: 'min(640px, 92%)', padding: '14px 20px', color: '#e8e4da', font: '17px Georgia, serif', background: 'rgba(10,12,18,0.82)', zIndex: 12 }
const choice: React.CSSProperties = { display: 'block', width: '100%', textAlign: 'left', padding: '5px 4px', border: 0, background: 'none', color: '#e8e4da', font: '16px Georgia, serif', cursor: 'pointer' }
const chip: React.CSSProperties = { padding: '4px 10px', font: '14px Georgia, serif', color: '#e8e4da', background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(232,228,218,0.35)', cursor: 'pointer' }
