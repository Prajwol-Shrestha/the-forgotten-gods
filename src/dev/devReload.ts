import type { AssetCache } from '../engine/assets'
import type { CameraRig } from '../game/camera'
import { loadSave, serialiseSave } from '../game/save'
import { saveSchema, type Session } from '../game/session'

const RESUME_KEY = 'aethra.dev.resume'

/**
 * Dev-only live reloading (architecture §22.7).
 * - Dev resume: before a full reload, snapshot facts/zone/player/camera to
 *   sessionStorage; restore it on boot, so code edits land you where you were.
 * - GLB live reload: the dev server reports changed files under public/assets;
 *   the current zone is reloaded in place, keeping facts and position.
 * Returns true if a resume snapshot was applied (the caller skips its default zone).
 */
export async function installDevReload(session: Session, assets: AssetCache, rig: CameraRig): Promise<boolean> {
  const write = () => {
    try {
      const envelope = session.capture()
      sessionStorage.setItem(RESUME_KEY, JSON.stringify({ save: serialiseSave(envelope), yaw: rig.yaw, pitch: rig.pitch }))
    } catch {
      // Nothing loaded yet: nothing to resume.
    }
  }
  window.addEventListener('beforeunload', write)
  import.meta.hot?.on('vite:beforeFullReload', write)

  import.meta.hot?.on('aethra:asset-changed', async ({ path }: { path: string }) => {
    const url = `${import.meta.env.BASE_URL}${path}`
    assets.invalidate(url)
    console.info(`[dev] ${path} changed; reloading the current zone in place`)
    const { yaw, pitch } = rig
    await session.apply(session.capture())
    Object.assign(rig, { yaw, pitch })
  })

  const stored = sessionStorage.getItem(RESUME_KEY)
  sessionStorage.removeItem(RESUME_KEY)
  if (!stored) return false
  try {
    const { save, yaw, pitch } = JSON.parse(stored) as { save: string; yaw: number; pitch: number }
    const result = loadSave(save, saveSchema)
    if (!result.ok) throw new Error(result.message)
    await session.apply(result.envelope)
    Object.assign(rig, { yaw, pitch })
    console.info('[dev] resumed where you were')
    return true
  } catch (err) {
    console.warn('[dev] resume failed; starting fresh', err)
    return false
  }
}
