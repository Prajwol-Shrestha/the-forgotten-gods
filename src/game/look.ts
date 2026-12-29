import { Color, EquirectangularReflectionMapping, Fog, HemisphereLight, MathUtils, PMREMGenerator, PointLight, Vector3, type Texture } from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { zones, type ZoneLook } from '../content/zones'
import { gradeLUT } from '../engine/grade'
import { HeightFog } from '../engine/heightFog'
import type { PostPipeline } from '../engine/post'
import { SkyDome } from '../engine/sky'
import { SUN } from './sun'
import type { Game, System, Zone } from './runtime'

const DEFAULT_SUN = SUN.direction.clone()

/** Sun direction (towards the sun) from elevation and azimuth (0° = north/-z, 90° = east/+x). */
export function sunDirection(elevationDeg: number, azimuthDeg: number, out = new Vector3()): Vector3 {
  const el = MathUtils.degToRad(elevationDeg)
  const az = MathUtils.degToRad(azimuthDeg)
  return out.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el))
}

/**
 * Applies a zone's look (D-54 B1): image-based lighting, sun, sky dome, height fog,
 * colour grade, pooled warm interior lights, post settings. Everything comes from
 * `zones.ts`, so new zones and buildings reuse it without per-object tweaks.
 */
export class LookSystem implements System {
  readonly name = 'look'
  readonly sky = new SkyDome()
  private readonly pmrem: PMREMGenerator
  private readonly envCache = new Map<string, Promise<Texture>>()
  private look: ZoneLook | null = null
  private zone: Zone | null = null
  private warm: PointLight[] = []
  private warmBase = 0
  private time = 0
  private envOutside = 1
  private envNow = 1

  constructor(
    private readonly game: Game,
    private readonly post: PostPipeline,
  ) {
    this.pmrem = new PMREMGenerator(game.renderer)
    this.sky.visible = false
    game.scene.add(this.sky)
  }

  private environment(file: string): Promise<Texture> {
    let p = this.envCache.get(file)
    if (!p) {
      p = new HDRLoader().loadAsync(`${import.meta.env.BASE_URL}assets/hdri/${file}.hdr`).then((hdr) => {
        hdr.mapping = EquirectangularReflectionMapping
        const env = this.pmrem.fromEquirectangular(hdr).texture
        hdr.dispose()
        return env
      })
      this.envCache.set(file, p)
    }
    return p
  }

  enterZone(zone: Zone): void {
    this.zone = zone
    const look = (zones as Record<string, { look?: ZoneLook }>)[zone.id]?.look ?? null
    this.look = look
    const { scene, renderer } = this.game
    if (!look) {
      SUN.direction.copy(DEFAULT_SUN)
      this.sky.visible = false
      this.post.setGrade(null)
      return
    }
    renderer.toneMappingExposure = look.exposure
    zone.root.traverse((o) => {
      if ((o as HemisphereLight).isHemisphereLight) (o as HemisphereLight).intensity *= look.hemi
    })

    // Sun: direction drives the shadow box (SunSystem) and the sky glow.
    if (look.sun) {
      sunDirection(look.sun.elevationDeg, look.sun.azimuthDeg, SUN.direction)
      if (zone.sun) {
        zone.sun.color.set(look.sun.color)
        zone.sun.intensity = look.sun.intensity
      }
    } else SUN.direction.copy(DEFAULT_SUN)

    // Sky dome replaces the flat background; fog matches its horizon.
    this.sky.visible = !!look.sky
    if (look.sky) {
      this.sky.apply(look.sky, SUN.direction)
      scene.background = null
    } else scene.background = new Color(look.fog.color)
    const f = look.fog
    scene.fog = 'density' in f ? new HeightFog(f.color, f.density, f.falloff) : new Fog(f.color, f.near, f.far)

    // Image-based lighting.
    scene.environment = null
    if (look.hdri) {
      const h = look.hdri
      this.envOutside = h.intensity
      this.envNow = h.intensity
      scene.environmentIntensity = h.intensity
      scene.environmentRotation.set(0, MathUtils.degToRad(h.rotationDeg), 0)
      void this.environment(h.file).then((env) => {
        if (this.zone === zone) scene.environment = env
      })
    }

    this.post.setGrade(gradeLUT(look.grade))
    this.post.settings.vignette = look.post.vignette
    this.post.settings.grain = look.post.grain

    // Warm lights: a fixed pool (constant light count = no shader recompiles), moved to
    // the nearest LIGHT_ hearth anchors each frame (interior-volume centres as fallback).
    this.warm = []
    const wl = look.warmLights
    if (wl) {
      this.warmBase = wl.intensity
      for (let i = 0; i < wl.count; i++) {
        const l = new PointLight(wl.color, wl.intensity, wl.distance, 2)
        l.castShadow = false
        zone.root.add(l)
        this.warm.push(l)
      }
    }
  }

  exitZone(): void {
    this.zone = null
    this.look = null
    this.warm = [] // owned by zone.root, disposed with it
    this.game.scene.environment = null
  }

  render(_alpha: number, frameTime: number): void {
    this.time += frameTime
    const cam = this.game.camera
    if (this.sky.visible) this.sky.follow(cam, this.time)
    const zone = this.zone
    const look = this.look
    if (!zone || !look) return

    // Interiors: less sky light (no baked occlusion yet), eased like eye adaptation.
    const inside = zone.cameraVolumes.some((v) => v.profile === 'interior' && v.box.containsPoint(cam.position))
    const target = this.envOutside * (inside ? (look.interiorEnv ?? 1) : 1)
    this.envNow += (target - this.envNow) * Math.min(1, frameTime * 3)
    this.game.scene.environmentIntensity = this.envNow

    if (this.warm.length) {
      let sources: Vector3[]
      if (zone.lights.length) {
        sources = zone.lights.map((light) => light.position)
      } else {
        sources = zone.cameraVolumes.filter((v) => v.profile === 'interior').map((v) => {
          const p = v.box.getCenter(new Vector3())
          p.y = v.box.min.y + 1.1
          return p
        })
      }
      sources.sort((a, b) => a.distanceToSquared(cam.position) - b.distanceToSquared(cam.position))
      this.warm.forEach((l, i) => {
        const near = sources[i]
        l.visible = !!near
        if (!near) {
          l.intensity = 0
          return
        }
        l.position.copy(near)
        const flicker = 1 + 0.07 * Math.sin(this.time * 13 + i * 3.1) + 0.05 * Math.sin(this.time * 7.3 + i)
        l.intensity = this.warmBase * flicker
      })
    }
  }
}
