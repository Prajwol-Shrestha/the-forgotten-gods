/** Epilogue after an ending (GDD §17.4). Leaving ends the visit; others may walk the changed place. */
const M2_ENDINGS = ['release', 'keep', 'erase']
export function Epilogue({ epilogue, onWalk, onRestart }: { epilogue: { ending: string; title: string; paragraphs: string[] }; onWalk: () => void; onRestart: () => void }) {
  return (
    <div style={backdrop} role="dialog" aria-label={epilogue.title}>
      <article style={{ width: 'min(600px, 90%)', textAlign: 'center' }}>
        <h1 style={{ fontWeight: 'normal', fontSize: 30, letterSpacing: 1, margin: '0 0 22px' }}>{epilogue.title}</h1>
        {epilogue.paragraphs.map((p) => (
          <p key={p} style={{ lineHeight: 1.7, margin: '0 0 14px', fontSize: 18 }}>
            {p}
          </p>
        ))}
        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', marginTop: 26 }}>
          {epilogue.ending !== 'leave' && (
            <button type="button" style={btn} onClick={onWalk}>
              {M2_ENDINGS.includes(epilogue.ending) ? 'Walk Kethven' : 'Walk the village'}
            </button>
          )}
          <button type="button" style={btn} onClick={onRestart}>
            Start again
          </button>
        </div>
      </article>
    </div>
  )
}

const backdrop: React.CSSProperties = { position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#e8e4da', font: '16px Georgia, serif', background: 'rgba(6,7,10,0.94)', zIndex: 30 }
const btn: React.CSSProperties = { font: '15px Georgia, serif', padding: '8px 18px', color: '#e8e4da', background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(232,228,218,0.4)', cursor: 'pointer' }
