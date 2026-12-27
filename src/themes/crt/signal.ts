import { Effect, EffectAttribute } from 'postprocessing'
import { Uniform, type WebGLRenderer, type WebGLRenderTarget } from 'three'

const DURATION = 0.6
/** How far the corners of the glass curve away. */
export const BULGE = 0.035
/** Distance between scan lines, in CSS pixels. The interface draws the same lines, see crt.css. */
const PITCH = 3
/** Set while the tube is on: pointer and labels then follow the curved picture. */
export const glass = { on: false, side: 1 }
/** A window wider than 16:9 has glass as tall as itself: its sides curve by no more than those of 16:9 would. */
export const sideOf = (width: number, height: number) => Math.min(1, (16 / 9) * (height / width))

/** What part of the flat picture is under a point of the glass; both in -1..1 from the centre. */
export function unbend(u: number, v: number): [number, number] {
  const k = glass.on ? BULGE * (u * u + v * v - 1) : 0
  return [u * (1 + k * glass.side), v * (1 + k)]
}
/** Where a point of the flat picture appears on the glass. */
export function bend(x: number, y: number): [number, number] {
  let u = x, v = y
  if (glass.on) for (let i = 0; i < 5; i++) { const k = BULGE * (Math.min(4, u * u + v * v) - 1); u = x / (1 + k * glass.side); v = y / (1 + k) }
  return [u, v]
}

/**
 * A colour tube: curved glass, guns that miss each other towards the corners, colour that smears more than
 * light, a beam that widens with brightness, mains hum, noise, and lost sync on demand.
 */
export class Tube extends Effect {
  private left = 0
  on = true
  still = false

  constructor() {
    super('Tube', /* glsl */ `
      uniform float uForce,uOn,uPitch,uStill,uSide;
      float r1(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      vec3 at(vec2 p){return min(texture2D(inputBuffer,clamp(p,0.,1.)).rgb,vec3(4.));}
      void mainImage(const in vec4 inputColor,const in vec2 uv,out vec4 outputColor){
        vec2 c=uv*2.-1.;
        float edge=dot(c,c);
        if(uOn<.5){outputColor=vec4(inputColor.rgb*(1.-.16*edge),inputColor.a);return;}
        vec2 p=c*(1.+${BULGE.toFixed(4)}*(edge-1.)*vec2(uSide,1.))*.5+.5;
        float t=time*(1.-uStill);
        if(uForce>0.){
          float band=floor(p.y*42.);
          p.x+=(r1(vec2(band,floor(time*24.)))-.5)*step(.45,r1(vec2(band+7.,floor(time*18.))))*.14*uForce;
          p.y=fract(p.y+uForce*uForce*.22);
        }
        float line=(1.-uv.y)*resolution.y/uPitch;
        // The horizontal hold of an old set is never perfect.
        p.x+=(r1(vec2(floor(line),floor(t*30.)))-.5)*.0003*(1.-uStill);
        float w=uPitch*.4/resolution.x;
        vec2 dx=vec2(w,0.),miss=c*edge*.0009+vec2(.0003,0.);
        vec3 mid=vec3(at(p+miss).r,at(p).g,at(p-miss).b);
        vec3 sides=vec3(at(p+miss-dx).r+at(p+miss+dx).r,at(p-dx).g+at(p+dx).g,at(p-miss-dx).b+at(p-miss+dx).b);
        vec3 sharp=mid*.74+sides*.13;
        vec3 wide=(mid+at(p-dx*5.)+at(p-dx*2.5)+at(p+dx*2.5)+at(p+dx*5.))*.2;
        const vec3 Y=vec3(.299,.587,.114);
        // Light keeps its edges; colour is carried with less detail.
        vec3 col=max(vec3(0.),sharp+((wide-dot(wide,Y))-(sharp-dot(sharp,Y)))*.5);
        float light=clamp(dot(pow(col,vec3(.4545)),Y),0.,1.);
        // The beam: a thin line in the dark, touching its neighbours in the light.
        float d=abs(fract(line)-.5)*2.;
        float beam=exp(-d*d*mix(1.7,.35,light));
        col*=beam*1.24;
        col*=1.+(1.-uStill)*(.04*sin(uv.y*5.-t*1.9)+.01*sin(t*61.));
        col+=(r1(uv*resolution+fract(t)*91.)-.5)*(.008*(1.-uStill)+.2*uForce);
        // Thick glass: darker corners, and a lamp reflected at the top left.
        col*=1.-.2*edge;
        col+=vec3(.55,.72,1.)*.007*smoothstep(1.2,0.,length(c-vec2(-.75,.95)));
        outputColor=vec4(max(col,vec3(0.)),1.);
      }`, {
      attributes: EffectAttribute.CONVOLUTION,
      uniforms: new Map([['uForce', new Uniform(0)], ['uOn', new Uniform(1)], ['uPitch', new Uniform(PITCH)], ['uStill', new Uniform(0)], ['uSide', new Uniform(1)]]),
    })
  }

  /** A moment of lost sync. */
  start() { this.left = DURATION }

  override setSize(width: number, height: number) { this.uniforms.get('uSide')!.value = glass.side = sideOf(width, height) }

  override update(renderer: WebGLRenderer, _input: WebGLRenderTarget, dt = 0) {
    this.left = Math.max(0, this.left - dt)
    const u = this.uniforms
    u.get('uForce')!.value = (this.left / DURATION) ** 1.5
    u.get('uOn')!.value = Number(this.on)
    u.get('uStill')!.value = Number(this.still)
    u.get('uPitch')!.value = PITCH * renderer.getPixelRatio()
  }
}
