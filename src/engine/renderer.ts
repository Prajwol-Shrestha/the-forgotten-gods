import { AgXToneMapping, PCFSoftShadowMap, SRGBColorSpace, WebGLRenderer } from 'three'

export interface RenderSettings {
  /** Cap on device pixel ratio; Retina screens would otherwise quadruple the pixels. */
  maxPixelRatio: number
  shadows: boolean
}

export function createRenderer(settings: RenderSettings): WebGLRenderer {
  const renderer = new WebGLRenderer({ antialias: false, powerPreference: 'high-performance' })
  renderer.outputColorSpace = SRGBColorSpace
  renderer.toneMapping = AgXToneMapping // D-54: no ACES hue shift; the zone grade sets the look
  renderer.shadowMap.enabled = settings.shadows
  renderer.shadowMap.type = PCFSoftShadowMap
  renderer.domElement.style.display = 'block'
  applyPixelRatio(renderer, settings.maxPixelRatio)
  return renderer
}

export function applyPixelRatio(renderer: WebGLRenderer, maxPixelRatio: number): void {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, maxPixelRatio))
}
