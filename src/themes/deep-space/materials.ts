import * as THREE from 'three'
import type { Status } from '../../../shared/universe.ts'

export const statusColor: Record<Status, string> = {
  healthy: '#5fb8ff', degraded: '#ff9d1f', down: '#ff2a1a', dormant: '#bfe6ff', unknown: '#8b95a5',
}
export const moonColor: Record<Status, string> = {
  healthy: '#f3e6cc', degraded: '#ffb038', down: '#ff4a3a', dormant: '#9ecbe8', unknown: '#a8adb3',
}

export const planetMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.82, metalness: 0.02 })

const snoise = /* glsl */ `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return n3(p)*.55+n3(p*2.1)*.28+n3(p*4.3)*.17;}`

const vertex = /* glsl */ `
varying vec3 vN;varying vec3 vV;varying vec3 vP;
void main(){vP=position;vN=normalize(normalMatrix*normal);vec4 m=modelViewMatrix*vec4(position,1.);vV=normalize(-m.xyz);gl_Position=projectionMatrix*m;}`

export const starMaterial = (color: string) =>
  new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(color) }, uHeat: { value: 0.3 } },
    vertexShader: vertex,
    fragmentShader: /* glsl */ `
      uniform float uTime;uniform vec3 uColor;uniform float uHeat;varying vec3 vN;varying vec3 vV;varying vec3 vP;${snoise}
      void main(){
        vec3 p=normalize(vP);float t=uTime*(.05+uHeat*.12);
        float a=fbm(p*3.2+vec3(t,-t,t*.6)+fbm(p*2.+t)*1.4);
        float cells=smoothstep(.42,.62,a);
        // Clamped: a negative base gives NaN, and bloom spreads it over the frame.
        float rim=pow(1.-clamp(dot(normalize(vN),normalize(vV)),0.,1.),2.2);
        vec3 hot=mix(uColor,vec3(1.),.42);vec3 deep=uColor*vec3(.92,.72,.72);
        vec3 c=mix(deep,hot,cells)+uColor*rim*.8;
        gl_FragColor=vec4(c*1.12,1.);
      }`,
  })

export const airMaterial = () =>
  new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color() }, uPower: { value: 0.6 } },
    vertexShader: vertex,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;uniform float uPower;varying vec3 vN;varying vec3 vV;varying vec3 vP;
      void main(){float d=clamp(dot(-vN,vV),0.,1.);float a=pow(smoothstep(0.,.62,d),2.4);gl_FragColor=vec4(uColor*uPower*a,a*uPower);}`,
    side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })

function canvasTexture(size: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  draw(canvas.getContext('2d')!)
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

let glow: THREE.CanvasTexture | undefined
export const glowTexture = () => (glow ??= canvasTexture(256, (c) => {
  const g = c.createRadialGradient(128, 128, 0, 128, 128, 128)
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.42)')
  g.addColorStop(0.6, 'rgba(255,255,255,.1)'); g.addColorStop(1, 'rgba(255,255,255,0)')
  c.fillStyle = g; c.fillRect(0, 0, 256, 256)
}))

let cloud: THREE.CanvasTexture | undefined
export const cloudTexture = () => (cloud ??= canvasTexture(256, (c) => {
  let s = 7
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 46; i++) {
    const a = r() * 6.28, d = r() * 70, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, w = 14 + r() * 38
    const g = c.createRadialGradient(x, y, 0, x, y, w)
    g.addColorStop(0, 'rgba(255,255,255,.15)'); g.addColorStop(1, 'rgba(255,255,255,0)')
    c.fillStyle = g; c.fillRect(0, 0, 256, 256)
  }
}))

const flags = new Map<string, THREE.CanvasTexture>()
/** White cloth with the app icon, or its initial until the icon arrives. */
export function flagTexture(name: string, icon: string | undefined): THREE.CanvasTexture {
  const key = `${icon ?? ''}|${name}`
  const known = flags.get(key)
  if (known) return known
  const canvas = document.createElement('canvas')
  canvas.width = 384; canvas.height = 256
  const c = canvas.getContext('2d')!
  const cloth = () => { c.fillStyle = '#fbf8f0'; c.fillRect(0, 0, 384, 256) }
  cloth()
  c.fillStyle = '#1b2430'; c.font = "800 150px 'Figtree Variable', sans-serif"; c.textAlign = 'center'; c.textBaseline = 'middle'
  c.fillText(name.slice(0, 1).toUpperCase(), 192, 138)
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  // Disposing a texture still in use is safe: three uploads it again.
  if (flags.size >= 400) { const [oldest, old] = flags.entries().next().value!; old.dispose(); flags.delete(oldest) }
  flags.set(key, t)
  if (icon) {
    const img = new Image()
    img.onload = () => {
      const k = Math.min(230 / (img.naturalWidth || 230), 176 / (img.naturalHeight || 176))
      const w = (img.naturalWidth || 176) * k, h = (img.naturalHeight || 176) * k
      cloth(); c.drawImage(img, 192 - w / 2, 128 - h / 2, w, h); t.needsUpdate = true
    }
    img.src = icon
  }
  return t
}
