import * as THREE from 'three'
import { detail } from '../../core/detail.ts'

/** Where the star stands, seen from the ground of one planet. */
export interface Daylight { uSun: { value: THREE.Vector3 }; /** 0 without a star, or for those who switch this off. */ uShine: { value: number }; /** Light left at night. */ uFloor: { value: number } }
export const daylight = (): Daylight => ({ uSun: { value: new THREE.Vector3(0, 0, 1) }, uShine: { value: 0 }, uFloor: { value: 0.4 } })
const NIGHT = /* glsl */ 'uniform vec3 uSun;uniform float uShine;float nightAt(vec3 p){return uShine*smoothstep(-.08,.16,-dot(normalize(p),uSun));}'

/** The side turned away from the star is darker, all colours by the same share: a country keeps its hue at night. */
function shaded<M extends THREE.Material>(material: M, day: Daylight, more?: M['onBeforeCompile']) {
  material.onBeforeCompile = (s, renderer) => {
    more?.(s, renderer)
    Object.assign(s.uniforms, day)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGlobe;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlobe=position;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vGlobe;uniform float uFloor;${NIGHT}`)
      .replace('#include <opaque_fragment>', `float dark=nightAt(vGlobe);
#ifdef RAYS
if(tOn>.5) dark=max(dark,uShine*(1.-tSeen.x));
#endif
outgoingLight*=mix(1.+.14*uShine,uFloor,dark);\n#include <opaque_fragment>`)
  }
  material.customProgramCacheKey = () => `${material.type}/${!!more}/daylight`
  return material
}
export const planetMaterial = (day: Daylight) => shaded(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.82, metalness: 0.02 }), day)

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
        ${detail.light ? '// Forty-eight noises for each pixel made it dearer than all planets together. The second bends the first, as before.\n        float a=n3(p*3.6+vec3(t,-t,t*.6)+n3(p*2.+t)*1.4)*.8+.1;' : 'float a=fbm(p*3.2+vec3(t,-t,t*.6)+fbm(p*2.+t)*1.4);'}
        float cells=smoothstep(.42,.62,a);
        // Clamped: a negative base gives NaN, and bloom spreads it over the frame.
        float rim=pow(1.-clamp(dot(normalize(vN),normalize(vV)),0.,1.),2.2);
        vec3 hot=mix(uColor,vec3(1.),.42*min(1.,uHeat*2.5));vec3 deep=uColor*vec3(.92,.72,.72);
        vec3 c=mix(deep,hot,cells)+uColor*rim*.8;
        gl_FragColor=vec4(c*1.12,1.);
        #include <colorspace_fragment>
      }`,
  })

/** Water that the ground is seen through, with small waves that catch the light. */
export const waterMaterial = (color: string, glow: number | undefined, day: Daylight) => {
  const time = { value: 0 }
  const material = new THREE.MeshPhongMaterial({ color, emissive: color, emissiveIntensity: 0.1 + (glow ?? 0), specular: '#cfe6ff', shininess: 38, transparent: true, opacity: 0.74 })
  material.userData.time = time
  // Waves cost sixteen noises for each pixel.
  if (detail.light) return shaded(material, day)
  return shaded(material, day, (s) => {
    s.uniforms.uTime = time
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSea;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSea=position;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vSea;uniform float uTime;${snoise}
      float waves(vec3 p){return n3(p*17.+vec3(uTime*.35,uTime*.2,0.))+.5*n3(p*39.-vec3(0.,uTime*.5,uTime*.3));}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {float w=waves(vSea);vec3 g=vec3(waves(vSea+vec3(.012,0.,0.)),waves(vSea+vec3(0.,.012,0.)),waves(vSea+vec3(0.,0.,.012)))-w;normal=normalize(normal-g*.8);diffuseColor.rgb*=.82+.28*w;}`)
  })
}

/** Lamps on the ground, lit where it is night. */
export const townMaterial = (day: Daylight) =>
  new THREE.ShaderMaterial({
    uniforms: { ...day, uScale: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float dim;uniform float uScale;varying float vL;${NIGHT}void main(){float a=fract(sin(dot(position,vec3(12.98,78.23,37.71)))*43758.54);
      vL=dim*smoothstep(a*.7,a*.7+.3,nightAt(position));vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(24.*uScale,uScale*max(3.,length(modelViewMatrix[0].xyz)*210./-m.z));}`,
    fragmentShader: 'varying float vL;void main(){float r=length(gl_PointCoord-.5)*2.;float g=exp(-r*3.6)*(1.-smoothstep(.6,1.,r))*.8+exp(-r*r*22.)*1.3;gl_FragColor=vec4(vec3(1.,.76,.42)*g*vL,1.);\n#include <colorspace_fragment>\n}',
  })

/** `uAway` points away from the star: the air shines on the side of the day. */
export const airMaterial = () =>
  new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color() }, uPower: { value: 0.6 }, uAway: { value: new THREE.Vector3() } },
    vertexShader: vertex,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor,uAway;uniform float uPower;varying vec3 vN;varying vec3 vV;varying vec3 vP;
      void main(){float d=clamp(dot(-vN,vV),0.,1.);float a=pow(smoothstep(0.,.62,d),2.4)*(1.-.75*dot(normalize(vP),uAway));gl_FragColor=vec4(uColor*uPower*a,a*uPower);
#include <colorspace_fragment>
}`,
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
