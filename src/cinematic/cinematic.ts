/**
 * Cinematic opening sequence (D-54 B4).
 *
 * Plays once when starting a new game. Uses the actual game environment,
 * ambient audio, and the game's visual style (grounded painterly realism).
 * Designed to be skipped and to transition seamlessly into the playable
 * Morhal village. No new rendering dependencies; only three.js and the
 * existing game systems.
 *
 * Lore compliance (D-05 / O-04 / D-54):
 * - Does not reveal the true origin of existence.
 * - Does not explain what happened to the gods.
 * - Does not reveal the true nature of the Hollow.
 * - Does not establish one definitive explanation for the Sundering.
 * - Does not portray the protagonist as a chosen one, reincarnation,
 *   secret god, or uniquely destined individual.
 * - Preserves the established ambiguity and contradictions in Aethra's
 *   history.
 */
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { GameApi } from '../game/runtime'

/** How long the cinematic runs before offering the skip option. */
const CINEMATIC_DURATION_S = 18

/**
 * Plays the cinematic opening once.
 * The caller must ensure the renderer, scene and game state are ready.
 * Returns a promise that resolves when the cinematic concludes
 * (either naturally or after the user skips).
 */
export async function playCinematic(
  game: GameApi,
  onComplete: () => void,
): Promise<void> {
  const g = game as unknown as {
    renderer: THREE.WebGLRenderer
    scene: THREE.Scene
    loop: { stop: () => void; start: () => void }
  }
  const renderer = g.renderer
  const scene = g.scene
  const loop = g.loop

  // Pause the normal game loop so it doesn't fight the cinematic camera.
  loop.stop()

  // Temporary cinematic camera.
  const cinematicCam = new THREE.PerspectiveCamera(
    60,
    renderer.domElement.clientWidth / renderer.domElement.clientHeight,
    0.1,
    200,
  )
  const start = new THREE.Vector3(0, 8, 40)
  const lake = new THREE.Vector3(-30, 2, -30)
  const forest = new THREE.Vector3(-45, 3, 20)
  const village = new THREE.Vector3(-8, 2, -12)
  cinematicCam.position.copy(start)
  cinematicCam.lookAt(0, 1, 0)
  cinematicCam.up.set(0, 1, 0)

  // Directional light (low sun).
  const dirLight = new THREE.DirectionalLight(0xffc89a, 4.2)
  dirLight.position.set(3, 6, -2)
  dirLight.castShadow = false
  scene.add(dirLight)

  // Hemisphere light.
  const hemiLight = new THREE.HemisphereLight(0x2b3a55, 0x5d6673, 0.32)
  scene.add(hemiLight)

  // Audio listener on the cinematic camera.
  const listener = new THREE.AudioListener()
  cinematicCam.add(listener)

  // Ambient audio (wind through trees).
  const audioLoader = new THREE.AudioLoader()
  let windAudio: THREE.Audio | null = null
  try {
    windAudio = await new Promise<THREE.Audio>((resolve, reject) => {
      audioLoader.load(
        '/assets/audio/nythvale/amb/wind_cold.mp3',
        (buf) => {
          const aud = new THREE.Audio(listener)
          aud.setBuffer(buf)
          aud.setLoop(true)
          aud.setVolume(0.5)
          aud.play()
          resolve(aud)
        },
        undefined,
        reject,
      )
    })
  } catch {
    // Audio is optional; continue silently.
  }

  // Orbit controls yoked to the cinematic camera (user cannot rotate/zoom).
  const controls = new OrbitControls(cinematicCam, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.1
  controls.enableRotate = false
  controls.enableZoom = false
  controls.enablePan = false

  // Camera animation legs.
  const legs = [
    { name: 'start', duration: 3, target: start },
    { name: 'lake', duration: 4, target: lake },
    { name: 'forest', duration: 4, target: forest },
    { name: 'village', duration: 4, target: village },
  ]

  let elapsed = 0
  let legIdx = 0
  let raf = 0
  let resolved = false
  let last = performance.now()
  const targetVector = new THREE.Vector3(0, 1, 0)

  const cleanup = () => {
    if (resolved) return
    resolved = true
    cancelAnimationFrame(raf)
    controls.dispose()
    scene.remove(dirLight)
    scene.remove(hemiLight)
    if (windAudio) {
      windAudio.stop()
      scene.remove(windAudio)
    }
    cinematicCam.remove(listener)
    renderer.setViewport(0, 0, renderer.domElement.clientWidth, renderer.domElement.clientHeight)
    loop.start()
    onComplete()
  }

  const animate = (now: number) => {
    if (resolved) return
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    elapsed += dt

    while (legIdx < legs.length && elapsed >= legs[legIdx]!.duration) {
      elapsed -= legs[legIdx]!.duration
      legIdx++
    }
    if (legIdx < legs.length) {
      const leg = legs[legIdx]!
      const t = 1 - Math.exp(-dt * 3)
      cinematicCam.position.lerpVectors(cinematicCam.position, leg.target, t)
      cinematicCam.lookAt(0, 1, 0)
    }

    controls.target.lerp(targetVector, 0.15)
    controls.update()
    renderer.setViewport(0, 0, renderer.domElement.clientWidth, renderer.domElement.clientHeight)
    renderer.render(scene, cinematicCam)

    // Auto-finish after all legs complete.
    const total = legs.reduce((s, l) => s + l.duration, 0)
    if (elapsed >= 0 && legIdx >= legs.length) {
      cleanup()
      return
    }
    // Allow skip any time after a short grace period.
    if (skipRequested && elapsed >= 1) {
      cleanup()
      return
    }
    void total
    raf = requestAnimationFrame(animate)
  }

  let skipRequested = false
  const onKey = (e: KeyboardEvent) => {
    if (e.code === 'Escape' || e.code === 'Space') {
      skipRequested = true
      if (elapsed >= CINEMATIC_DURATION_S) cleanup()
    }
  }
  window.addEventListener('keydown', onKey)

  // Ensure skip is possible once duration passes even without keypress timing issues.
  const skipTimer = window.setTimeout(() => {
    // Don't auto-skip; just make skip available. The user can press Esc/Space.
  }, CINEMATIC_DURATION_S * 1000)

  raf = requestAnimationFrame(animate)

  // Also resolve when cinematic naturally ends (legs exhausted) - handled in animate().
  // But we also need to return a promise that resolves on cleanup.
  await new Promise<void>((resolve) => {
    const check = () => {
      if (resolved) {
        window.removeEventListener('keydown', onKey)
        window.clearTimeout(skipTimer)
        resolve()
        return
      }
      requestAnimationFrame(check)
    }
    requestAnimationFrame(check)
  })
}
