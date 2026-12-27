import { useState } from 'react'
import type { SaveSlots, SlotId } from '../game/save'

export interface Saves {
  slots: SaveSlots
  save(slot: SlotId): void
  load(slot: SlotId): Promise<string[]>
}

const SLOTS: { id: SlotId; label: string }[] = [
  { id: 'auto', label: 'Autosave (doors)' },
  { id: 'manual1', label: 'Slot 1' },
  { id: 'manual2', label: 'Slot 2' },
  { id: 'manual3', label: 'Slot 3' },
]

/** Pause-menu saves: save, load, export to a file, import from one (architecture §13). */
export function SaveMenu({ saves }: { saves: Saves }) {
  const [, refresh] = useState(0)
  const [message, setMessage] = useState<string | null>(null)
  const run = (f: () => void | Promise<unknown>, done: string) => {
    Promise.resolve()
      .then(f)
      .then(() => {
        setMessage(done)
        refresh((n) => n + 1)
      })
      .catch((e: Error) => setMessage(e.message))
  }
  const exportSlot = (id: SlotId) => {
    const text = saves.slots.export(id)
    if (!text) return
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    a.download = `aethra-${id}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  const importSlot = (id: SlotId, file: File | undefined) => {
    if (!file) return
    void file.text().then((text) => {
      const problem = saves.slots.import(id, text)
      setMessage(problem ?? 'Imported.')
      refresh((n) => n + 1)
    })
  }

  return (
    <section style={panel} aria-label="Saves" onClick={(e) => e.stopPropagation()}>
      <table style={{ borderCollapse: 'collapse', width: '100%' }}>
        <tbody>
          {SLOTS.map(({ id, label }) => {
            const info = saves.slots.info(id)
            return (
              <tr key={id}>
                <td style={cell}>{label}</td>
                <td style={{ ...cell, opacity: 0.7, fontSize: 13 }}>{info ? `${info.zoneId} · ${new Date(info.savedAt).toLocaleString()}` : 'Empty'}</td>
                <td style={cell}>
                  {id !== 'auto' && <button type="button" style={btn} onClick={() => run(() => saves.save(id), 'Saved.')}>Save</button>}
                  <button type="button" style={btn} disabled={!info} onClick={() => run(() => saves.load(id), 'Loaded. Click above to resume.')}>Load</button>
                  <button type="button" style={btn} disabled={!info} onClick={() => exportSlot(id)}>Export</button>
                  {id !== 'auto' && (
                    <label style={btn}>
                      Import
                      <input type="file" accept="application/json,.json" hidden onChange={(e) => importSlot(id, e.target.files?.[0])} />
                    </label>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <div aria-live="polite" style={{ minHeight: 20, fontSize: 13, marginTop: 6 }}>{message}</div>
    </section>
  )
}

const panel: React.CSSProperties = { width: 'min(640px, 92%)', padding: '12px 16px', color: '#e8e4da', font: '15px Georgia, serif', background: 'rgba(10,12,18,0.85)', border: '1px solid rgba(232,228,218,0.25)', cursor: 'default' }
const cell: React.CSSProperties = { padding: '5px 8px', borderBottom: '1px solid rgba(232,228,218,0.12)', whiteSpace: 'nowrap' }
const btn: React.CSSProperties = { display: 'inline-block', marginRight: 6, padding: '3px 9px', font: '13px Georgia, serif', color: '#e8e4da', background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(232,228,218,0.35)', cursor: 'pointer' }
