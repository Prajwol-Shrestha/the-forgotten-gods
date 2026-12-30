import { useEffect, useState } from 'react'
import { credits } from '../content/credits'
import type { Settings, SettingsStore } from '../game/settings'
import { SaveMenu, type Saves } from './SaveMenu'

type Page = 'main' | 'saves' | 'settings' | 'credits'

/** Title and pause menus (Stage 8): begin/continue/resume, saves, settings, credits. */
export function Menu({ mode, onBegin, saves, settings }: { mode: 'start' | 'paused'; onBegin: () => void; saves: Saves; settings: SettingsStore }) {
  const [page, setPage] = useState<Page>('main')
  const hasAuto = saves.slots.info('auto') !== null
  const continueGame = () => void saves.load('auto').then(onBegin, () => onBegin())
  return (
    <div style={backdrop}>
      <h1 style={{ fontWeight: 'normal', fontSize: 34, letterSpacing: 4, margin: 0 }}>AETHRA</h1>
      <div style={{ opacity: 0.7, letterSpacing: 2, marginBottom: 18 }}>{mode === 'start' ? 'The Forgotten Gods' : 'Paused'}</div>
      {page === 'main' && (
        <nav style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'stretch', minWidth: 220 }}>
          <button type="button" style={btn} onClick={onBegin} autoFocus>
            {mode === 'start' ? 'Begin' : 'Resume'}
          </button>
          {mode === 'start' && hasAuto && (
            <button type="button" style={btn} onClick={continueGame}>
              Continue (autosave)
            </button>
          )}
          <button type="button" style={btn} onClick={() => setPage('saves')}>
            Saves
          </button>
          <button type="button" style={btn} onClick={() => setPage('settings')}>
            Settings
          </button>
          <button type="button" style={btn} onClick={() => setPage('credits')}>
            Credits
          </button>
          <p style={{ opacity: 0.55, fontSize: 13, maxWidth: 420, textAlign: 'center', lineHeight: 1.5 }}>
            WASD move · Shift run · mouse look · E interact · F lantern · Q (hold) echo · J journal · B board · left/right click strike · Space dodge · V first person · K finish village · Esc pause
          </p>
        </nav>
      )}
      {page === 'saves' && <SaveMenu saves={saves} />}
      {page === 'settings' && <SettingsPanel store={settings} />}
      {page === 'credits' && (
        <section style={panel}>
          {credits.map((c) => (
            <div key={c.section} style={{ marginBottom: 12 }}>
              <h2 style={{ fontWeight: 'normal', fontSize: 17, margin: '0 0 4px' }}>{c.section}</h2>
              {c.lines.map((l) => (
                <p key={l} style={{ margin: '2px 0', fontSize: 14, opacity: 0.85 }}>
                  {l}
                </p>
              ))}
            </div>
          ))}
        </section>
      )}
      {page !== 'main' && (
        <button type="button" style={{ ...btn, marginTop: 12 }} onClick={() => setPage('main')}>
          Back
        </button>
      )}
    </div>
  )
}

function SettingsPanel({ store }: { store: SettingsStore }) {
  const [s, setS] = useState<Settings>({ ...store.value })
  useEffect(() => store.watch((v) => setS({ ...v })), [store])
  const range = (key: 'sensitivity' | 'master' | 'ambience' | 'sfx' | 'music' | 'distortion' | 'textScale', label: string, min: number, max: number, step: number) => (
    <label style={row}>
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={s[key]} onChange={(e) => store.set(key, Number(e.target.value))} />
      <span style={{ width: 38, textAlign: 'right', opacity: 0.7 }}>{s[key].toFixed(key === 'textScale' || key === 'sensitivity' ? 1 : 2)}</span>
    </label>
  )
  return (
    <section style={panel} aria-label="Settings">
      <label style={row}>
        <span>Difficulty</span>
        <select value={s.difficulty} onChange={(e) => store.set('difficulty', e.target.value as Settings['difficulty'])} style={{ font: 'inherit' }}>
          <option value="story">Story (enemies don't pursue)</option>
          <option value="normal">Normal</option>
          <option value="hard">Hard</option>
        </select>
      </label>
      {range('sensitivity', 'Mouse sensitivity', 0.3, 2.5, 0.1)}
      <label style={row}>
        <span>Invert vertical look</span>
        <input type="checkbox" checked={s.invertY} onChange={(e) => store.set('invertY', e.target.checked)} />
      </label>
      {range('master', 'Master volume', 0, 1, 0.05)}
      {range('ambience', 'Ambience volume', 0, 1, 0.05)}
      {range('sfx', 'Effects volume', 0, 1, 0.05)}
      {range('music', 'Music volume', 0, 1, 0.05)}
      {range('distortion', 'Echo distortion', 0, 1, 0.05)}
      {range('textScale', 'Text size', 0.8, 1.6, 0.1)}
      <label style={row}>
        <span>High contrast text</span>
        <input type="checkbox" checked={s.highContrast} onChange={(e) => store.set('highContrast', e.target.checked)} />
      </label>
    </section>
  )
}

const backdrop: React.CSSProperties = { position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, color: '#e8e4da', font: '16px Georgia, serif', background: 'rgba(10, 12, 18, 0.72)', zIndex: 20 }
const btn: React.CSSProperties = { font: '16px Georgia, serif', padding: '8px 18px', color: '#e8e4da', background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(232,228,218,0.4)', cursor: 'pointer' }
const panel: React.CSSProperties = { width: 'min(560px, 92%)', padding: '14px 18px', background: 'rgba(10,12,18,0.85)', border: '1px solid rgba(232,228,218,0.25)' }
const row: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 12, justifyContent: 'space-between', padding: '5px 0' }
