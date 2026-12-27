import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three'

/** Sky colours in linear HDR (before tone mapping), from the zone's look data. */
export interface SkySettings {
  zenith: number
  horizon: number
  ground: number
  /** Glow around the sun (colour × intensity). */
  sunGlow: number
  sunGlowIntensity: number
  /** 0..1 faint high cloud streaks. */
  clouds: number
}

/**
 * Gradient sky dome with sun glow and soft cloud streaks (D-54 B1). One draw call,
 * follows the camera, renders behind everything. The horizon colour should match the fog colour.
 */
export class SkyDome extends Mesh<SphereGeometry, ShaderMaterial> {
  constructor() {
    super(
      new SphereGeometry(1, 32, 16),
      new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        depthTest: false,
        fog: false,
        uniforms: {
          zenith: { value: new Color() },
          horizon: { value: new Color() },
          ground: { value: new Color() },
          sunGlow: { value: new Color() },
          sunDir: { value: new Vector3(0, 1, 0) },
          clouds: { value: 0 },
          time: { value: 0 },
        },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = normalize( position );
            vec4 p = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
            gl_Position = p.xyww; // at the far plane
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 zenith, horizon, ground, sunGlow, sunDir;
          uniform float clouds, time;
          varying vec3 vDir;
          float hash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
          float noise( vec2 p ) {
            vec2 i = floor( p ), f = fract( p );
            vec2 u = f * f * ( 3.0 - 2.0 * f );
            return mix( mix( hash( i ), hash( i + vec2( 1, 0 ) ), u.x ), mix( hash( i + vec2( 0, 1 ) ), hash( i + vec2( 1, 1 ) ), u.x ), u.y );
          }
          void main() {
            vec3 d = normalize( vDir );
            float h = d.y;
            vec3 col = h > 0.0 ? mix( horizon, zenith, pow( smoothstep( 0.0, 1.0, h ), 0.55 ) ) : mix( horizon, ground, smoothstep( 0.0, 0.25, - h ) );
            float s = max( dot( d, sunDir ), 0.0 );
            col += sunGlow * ( pow( s, 8.0 ) * 0.6 + pow( s, 64.0 ) * 1.5 ) * smoothstep( -0.05, 0.05, h );
            if ( clouds > 0.0 && h > 0.0 ) {
              vec2 uv = d.xz / ( h + 0.15 ) * 1.6 + vec2( time * 0.004, 0.0 );
              float n = noise( uv * vec2( 1.0, 3.0 ) ) * 0.6 + noise( uv * vec2( 2.3, 6.0 ) ) * 0.4;
              float c = smoothstep( 0.55, 0.85, n ) * clouds * smoothstep( 0.0, 0.25, h );
              col = mix( col, mix( horizon, sunGlow, 0.25 ) * 1.1, c * 0.5 );
            }
            gl_FragColor = vec4( col, 1.0 );
          }`,
      }),
    )
    this.frustumCulled = false
    this.renderOrder = -1000
    this.name = 'SkyDome'
  }

  apply(s: SkySettings, sunDir: Vector3): void {
    const u = this.material.uniforms
    u.zenith!.value.set(s.zenith)
    u.horizon!.value.set(s.horizon)
    u.ground!.value.set(s.ground)
    u.sunGlow!.value.set(s.sunGlow).multiplyScalar(s.sunGlowIntensity)
    u.sunDir!.value.copy(sunDir)
    u.clouds!.value = s.clouds
  }

  /** Keeps the dome centred on the camera; scale stays inside the far plane. */
  follow(camera: { position: Vector3; far: number }, time: number): void {
    this.position.copy(camera.position)
    this.scale.setScalar(camera.far * 0.9)
    this.material.uniforms.time!.value = time
  }
}
