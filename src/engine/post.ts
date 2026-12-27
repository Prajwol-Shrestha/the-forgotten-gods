import { HalfFloatType, Vector2, WebGLRenderTarget, type Camera, type Data3DTexture, type Scene, type WebGLRenderer } from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { LUTPass } from 'three/addons/postprocessing/LUTPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js'

/** Final touch: vignette and film grain (display space, after AA so grain isn't treated as edges). */
const FinishShader = {
  name: 'FinishShader',
  uniforms: { tDiffuse: { value: null }, vignette: { value: 0.25 }, grain: { value: 0.03 }, time: { value: 0 } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float vignette, grain, time;
    varying vec2 vUv;
    float hash( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) + time ) * 43758.5453 ); }
    void main() {
      vec4 c = texture2D( tDiffuse, vUv );
      vec2 q = vUv - 0.5;
      c.rgb *= 1.0 - vignette * smoothstep( 0.2, 0.8, dot( q, q ) * 2.2 );
      c.rgb += ( hash( vUv * 1000.0 ) - 0.5 ) * grain;
      gl_FragColor = c;
    }`,
}

export interface PostSettings {
  enabled: boolean
  aa: boolean
  vignette: number
  grain: number
}

/**
 * Post-processing chain (D-54 B1), three's own addons only:
 * scene (HDR, half float) → tone mapping + sRGB (OutputPass, renderer.toneMapping)
 * → grade (LUTPass) → SMAA → vignette/grain. `enabled: false` renders straight to screen (A/B).
 */
export class PostPipeline {
  readonly settings: PostSettings = { enabled: true, aa: true, vignette: 0.25, grain: 0.03 }
  private readonly composer: EffectComposer
  private readonly renderPass: RenderPass
  private readonly lut = new LUTPass({})
  private readonly smaa = new SMAAPass()
  private readonly finish = new ShaderPass(FinishShader)
  private readonly size = new Vector2()
  private ratio = 0

  constructor(private readonly renderer: WebGLRenderer, scene: Scene, camera: Camera) {
    const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType })
    this.composer = new EffectComposer(renderer, target)
    this.renderPass = new RenderPass(scene, camera)
    this.composer.addPass(this.renderPass)
    this.composer.addPass(new OutputPass())
    this.composer.addPass(this.lut)
    this.composer.addPass(this.smaa)
    this.composer.addPass(this.finish)
  }

  setGrade(lut: Data3DTexture | null): void {
    if (this.lut.lut && this.lut.lut !== lut) this.lut.lut.dispose()
    this.lut.lut = lut as Data3DTexture
    this.lut.enabled = lut !== null
  }

  render(time: number): void {
    const s = this.settings
    if (!s.enabled) {
      this.renderer.render(this.renderPass.scene, this.renderPass.camera)
      return
    }
    // Follow the renderer's size (window resizes, benchmark resolution).
    this.renderer.getSize(this.size)
    const ratio = this.renderer.getPixelRatio()
    const w = this.composer.renderTarget1.width / Math.max(this.ratio, 1e-6)
    if (ratio !== this.ratio || Math.round(w) !== this.size.x || this.composer.renderTarget1.height !== Math.round(this.size.y * ratio)) {
      this.ratio = ratio
      this.composer.setPixelRatio(ratio)
      this.composer.setSize(this.size.x, this.size.y)
    }
    this.smaa.enabled = s.aa
    this.finish.uniforms.vignette!.value = s.vignette
    this.finish.uniforms.grain!.value = s.grain
    this.finish.uniforms.time!.value = time % 100
    this.composer.render()
  }

  dispose(): void {
    this.lut.lut?.dispose()
    this.composer.dispose()
  }
}
