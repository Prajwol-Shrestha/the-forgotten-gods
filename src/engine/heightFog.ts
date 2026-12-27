import { Color, Fog, ShaderChunk } from 'three'

/**
 * Exponential height fog (D-54 B1): denser low down, thinning with altitude, so hollows
 * and the lake basin fill with mist while the treeline fades into the sky. Implemented by
 * patching three's fog chunks once (every built-in material picks it up); no new uniforms.
 *
 * Encoding (kept inside three's Fog so the renderer uploads it as usual):
 *   near = density per metre at the base height, far = -(height falloff per metre).
 * A plain Fog (far > 0) keeps three's linear behaviour, so interiors can still use it.
 */
export class HeightFog extends Fog {
  constructor(color: Color | number, density: number, falloff: number) {
    super(color, density, -Math.max(1e-4, falloff))
  }
  get density(): number {
    return this.near
  }
  set density(v: number) {
    this.near = v
  }
  get falloff(): number {
    return -this.far
  }
  set falloff(v: number) {
    this.far = -Math.max(1e-4, v)
  }
}

/** World height where the fog is densest (village ground is y = 0, lake ice -0.5). */
export const FOG_BASE_Y = -1.0

let installed = false

/** Installs the chunk patch. Call once before any material compiles. */
export function installHeightFog(): void {
  if (installed) return
  installed = true
  ShaderChunk.fog_pars_vertex = /* glsl */ `
#ifdef USE_FOG
  varying float vFogDepth;
  varying vec3 vFogWorld;
#endif
`
  ShaderChunk.fog_vertex = /* glsl */ `
#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  // World position from view space (works for instanced and skinned meshes too).
  vFogWorld = transpose( mat3( viewMatrix ) ) * ( mvPosition.xyz - viewMatrix[ 3 ].xyz );
#endif
`
  ShaderChunk.fog_pars_fragment = /* glsl */ `
#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  varying vec3 vFogWorld;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif
`
  ShaderChunk.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  #else
    float fogFactor;
    if ( fogFar < 0.0 ) {
      // Height fog: optical depth integrated along the view ray through density
      // d(y) = fogNear * exp(-falloff * (y - base)).
      float falloff = - fogFar;
      vec3 ray = vFogWorld - cameraPosition;
      float dist = length( ray );
      float dy = ray.y;
      float fc = exp( - falloff * ( cameraPosition.y - ${FOG_BASE_Y.toFixed(2)} ) );
      float k = abs( dy ) > 0.01 ? ( 1.0 - exp( - falloff * dy ) ) / ( falloff * dy ) : 1.0;
      fogFactor = 1.0 - exp( - fogNear * dist * fc * k );
    } else {
      fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
    }
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif
`
}
