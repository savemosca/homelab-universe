import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { fullVertex } from './rays/glsl.ts'

/** Both steps expect a picture between 0 and 1, as an eye would grade it. Lamps are brighter: they come back out as they went in. */
const grade = `
  vec3 packed_(vec3 c){c=max(c,vec3(0.));return sqrt(c/(1.+max(c.r,max(c.g,c.b))));}
  vec3 unpacked(vec3 c){c=clamp(c,0.,1.);c*=c;return c/max(1.-max(c.r,max(c.g,c.b)),.02);}`

/**
 * AMD FidelityFX Super Resolution 1.0, written again in GLSL after `ffx_fsr1.h`.
 * Copyright (c) 2021 Advanced Micro Devices, Inc. All rights reserved. MIT licence, see ASSETS.md.
 *
 * It runs on the graphics chips of every maker. DLSS, XeSS and MetalFX do not: a browser gives a page no way to them.
 */
export class Upscaler {
  readonly small = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
  private large = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
  private quad = new FullScreenQuad()
  private make = (fragmentShader: string, map: THREE.Texture) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: fullVertex, fragmentShader, uniforms: { uMap: { value: map }, uSize: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false })

  /** Edge adaptive: looks which way an edge runs, and stretches the kernel along it. */
  private enlarge = this.make(`out vec4 oColor; uniform sampler2D uMap; uniform vec2 uSize; ${grade}
    ivec2 top; ivec2 base;
    vec3 at(int x,int y){return packed_(texelFetch(uMap,clamp(base+ivec2(x,y),ivec2(0),top),0).rgb);}
    float luma(vec3 c){return c.g+.5*(c.r+c.b);}
    void edge(inout vec2 dir,inout float len,float w,float a,float b,float c,float d,float e){
      float x=d-b,y=e-a,lx=clamp(abs(x)/max(max(abs(d-c),abs(c-b)),1e-5),0.,1.),ly=clamp(abs(y)/max(max(abs(e-c),abs(c-a)),1e-5),0.,1.);
      dir+=vec2(x,y)*w; len+=(lx*lx+ly*ly)*w;
    }
    void tap(inout vec3 sum,inout float all,vec2 off,vec2 dir,vec2 len,float lob,float clp,vec3 c){
      vec2 v=vec2(dot(off,dir),dot(off,vec2(-dir.y,dir.x)))*len; float d2=min(dot(v,v),clp),b=.4*d2-1.,a=lob*d2-1.;
      float w=(1.5625*b*b-.5625)*a*a; sum+=c*w; all+=w;
    }
    void main(){
      top=textureSize(uMap,0)-1; vec2 pp=gl_FragCoord.xy/uSize*vec2(top+1)-.5; base=ivec2(floor(pp)); pp=fract(pp);
      vec3 b=at(0,-1),c=at(1,-1),e=at(-1,0),f=at(0,0),g=at(1,0),h=at(2,0),i=at(-1,1),j=at(0,1),k=at(1,1),l=at(2,1),n=at(0,2),o=at(1,2);
      float bL=luma(b),cL=luma(c),eL=luma(e),fL=luma(f),gL=luma(g),hL=luma(h),iL=luma(i),jL=luma(j),kL=luma(k),lL=luma(l),nL=luma(n),oL=luma(o);
      vec2 dir=vec2(0.); float len=0.;
      edge(dir,len,(1.-pp.x)*(1.-pp.y),bL,eL,fL,gL,jL); edge(dir,len,pp.x*(1.-pp.y),cL,fL,gL,hL,kL);
      edge(dir,len,(1.-pp.x)*pp.y,fL,iL,jL,kL,nL); edge(dir,len,pp.x*pp.y,gL,jL,kL,lL,oL);
      float r=dot(dir,dir); dir=r<1./32768.?vec2(1.,0.):dir/sqrt(r);
      len*=.5; len*=len;
      float stretch=1./max(abs(dir.x),abs(dir.y)); vec2 len2=vec2(1.+(stretch-1.)*len,1.-.5*len);
      float lob=.5-.29*len,clp=1./lob,all=0.; vec3 sum=vec3(0.);
      #define T(x,y,s) tap(sum,all,vec2(x,y)-pp,dir,len2,lob,clp,s);
      T(0,-1,b) T(1,-1,c) T(-1,1,i) T(0,1,j) T(0,0,f) T(-1,0,e) T(1,1,k) T(2,1,l) T(2,0,h) T(1,0,g) T(1,2,o) T(0,2,n)
      oColor=vec4(clamp(sum/all,min(min(f,g),min(j,k)),max(max(f,g),max(j,k))),1.);
    }`, this.small.texture)

  /** Sharpens as far as the neighbours allow without a halo. */
  private sharpen = this.make(`out vec4 oColor; uniform sampler2D uMap; uniform vec2 uSize; ${grade}
    vec3 at(int x,int y){return texelFetch(uMap,clamp(ivec2(gl_FragCoord.xy)+ivec2(x,y),ivec2(0),textureSize(uMap,0)-1),0).rgb;}
    void main(){
      vec3 b=at(0,-1),d=at(-1,0),e=at(0,0),f=at(1,0),h=at(0,1),low=min(min(b,d),min(f,h)),high=max(max(b,d),max(f,h));
      vec3 a=min(low,e)/max(4.*high,vec3(1e-4)),z=(1.-max(high,e))/min(4.*low-4.,vec3(-1e-4)),l=max(-a,z);
      float lobe=max(-.1875,min(max(l.r,max(l.g,l.b)),0.))*.87;
      oColor=vec4(unpacked((lobe*(b+d+f+h)+e)/(4.*lobe+1.)),1.);
    }`, this.large.texture)

  setSize(width: number, height: number, scale: number) {
    const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale))
    if (this.small.width !== w || this.small.height !== h) this.small.setSize(w, h)
    if (this.large.width !== width || this.large.height !== height) this.large.setSize(width, height)
  }

  /** From the small picture to a large one. */
  render(gl: THREE.WebGLRenderer, to: THREE.WebGLRenderTarget | null) {
    for (const [m, into] of [[this.enlarge, this.large], [this.sharpen, to]] as const) {
      ;(m.uniforms.uSize.value as THREE.Vector2).set(this.large.width, this.large.height)
      this.quad.material = m
      gl.setRenderTarget(into)
      this.quad.render(gl)
    }
  }

  dispose() { this.small.dispose(); this.large.dispose(); this.enlarge.dispose(); this.sharpen.dispose(); this.quad.dispose() }
}
