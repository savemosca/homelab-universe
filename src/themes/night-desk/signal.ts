import { Effect } from 'postprocessing'
import { Uniform, type WebGLRenderer, type WebGLRenderTarget } from 'three'

const DURATION = 0.55

/** A burst of lost sync: lines slide sideways and static covers the picture. */
export class SignalTear extends Effect {
  private left = 0

  constructor() {
    super('SignalTear', /* glsl */ `
      uniform float uForce;
      float r1(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void mainUv(inout vec2 uv){
        if(uForce<=0.)return;
        float band=floor(uv.y*34.);
        float slip=(r1(vec2(band,floor(time*24.)))-.5)*step(.45,r1(vec2(band+7.,floor(time*18.))));
        uv.x=clamp(uv.x+slip*.16*uForce,0.,1.);
      }
      void mainImage(const in vec4 inputColor,const in vec2 uv,out vec4 outputColor){
        float grain=r1(floor(uv*resolution/3.)+floor(time*40.));
        outputColor=vec4(inputColor.rgb+vec3(grain*.14*uForce),inputColor.a);
      }`, { uniforms: new Map([['uForce', new Uniform(0)]]) })
  }

  start() { this.left = DURATION }

  override update(_r: WebGLRenderer, _i: WebGLRenderTarget, dt = 0) {
    this.left = Math.max(0, this.left - dt)
    this.uniforms.get('uForce')!.value = (this.left / DURATION) ** 1.5
  }
}
