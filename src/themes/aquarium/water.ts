import * as THREE from 'three'
import { detail } from '../../core/detail.ts'

/** One clock for everything that the water moves or lights. */
export const sea = { time: { value: 0 }, /** 1 by day; the light goes when the host stops. */ light: { value: 1 }, /** What the eye follows, and by how much, from 0 to 1. */ watch: { value: new THREE.Vector4() } }
export const HAZE = '#0a5a7c'

/** The net of light that waves throw on what lies below. Clamped: one NaN turns the frame black once bloom is on. */
const NET = /* glsl */ `
// A face smaller than a pixel has no direction, and normalize() would make a NaN of it.
vec3 unit(vec3 v){return v/max(1e-9,length(v));}
float net(vec2 uv,float t){vec2 p=mod(uv*6.28318,6.28318)-250.,i=p;float c=1.;
 for(int n=0;n<3;n++){float s=t*(1.-3.5/float(n+1));i=p+vec2(cos(s-i.x)+sin(s+i.y),sin(s-i.y)+cos(s+i.x));
  c+=1./max(1e-4,length(vec2(p.x*.005/max(1e-3,abs(sin(i.x+s))),p.y*.005/max(1e-3,abs(cos(i.y+s))))));}
 c=1.17-pow(max(0.,c/3.),1.4);return clamp(pow(abs(c),8.),0.,1.);}`
const NOISE = /* glsl */ `
float h21(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}`

/** Rock, wood and weeds dissolve where they would hide what the eye follows, and right before the eye. */
const CUT = /* glsl */ `{vec3 d=uWatch.xyz-cameraPosition,q=vSea-cameraPosition;float l=max(1.,dot(d,d)),t=dot(q,d)/l,off=length(q-d*t),r=1.2+4.6*max(0.,t);
 float gone=max(uWatch.w*step(0.,t)*(1.-smoothstep(.8,.92,t))*(1.-smoothstep(r*.7,r,off)),1.-smoothstep(1.5,3.5,length(q)));
 if(gone>.01+.98*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))))discard;}`

/** Under water everything is lit twice: by the day above, and by the net. `sway` lets weeds bend with the current. */
export function wet<T extends THREE.MeshStandardMaterial>(m: T, sway = false, cut = false): T {
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = sea.time; s.uniforms.uLight = sea.light; s.uniforms.uWatch = sea.watch
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vSea;uniform float uTime;${sway ? 'attribute vec3 sway;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${sway ? 'transformed.xz+=vec2(sin(uTime*.7+position.x*.9+position.y*.5),cos(uTime*.55+position.z*.8+position.y*.4))*sway.x;' : ''}`)
      .replace('#include <fog_vertex>', '#include <fog_vertex>\n{vec4 q=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nq=instanceMatrix*q;\n#endif\nvSea=(modelMatrix*q).xyz;}')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vSea;uniform float uTime,uLight;uniform vec4 uWatch;${NET}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${cut ? CUT : ''}`)
      .replace('#include <opaque_fragment>', `outgoingLight*=.25+.75*uLight;outgoingLight*=mix(vec3(.96,1.,1.),vec3(.36,.84,1.),clamp(1.-exp(-length(cameraPosition-vSea)*.014),0.,1.));${detail.light ? '' : '{vec3 up=unit(cross(dFdx(vSea),dFdy(vSea)));outgoingLight+=diffuseColor.rgb*vec3(.85,1.1,1.)*(net(vSea.xz*.045+vSea.y*.012,uTime*.55)+.35*net(vSea.zx*.13,uTime*.7))*max(0.,up.y)*1.5*uLight\n#ifdef RAYS\n*tSeen.x\n#endif\n;}'}\n#include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => `aquarium-wet-${sway}-${cut}-${detail.light}`
  return m
}
export const stone = () => wet(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, side: THREE.DoubleSide }), false, true)
/** Bronze: still a little bright. */
export const alloy = () => wet(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.42, metalness: 0.3 }))
export const ground = () => wet(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, side: THREE.DoubleSide }))
/** It hides something, so it never dissolves. */
export const veil = () => wet(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.7, side: THREE.DoubleSide }), true)
export const weed = () => wet(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.7, side: THREE.DoubleSide }), true, true)

/** Each animal has a material of its own, for its stroke and its light; all share one program. */
export function skin() {
  const uniforms = { uPhase: { value: 0 }, uDim: { value: 0 }, uTime: sea.time, uLight: sea.light }
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.5, side: THREE.DoubleSide })
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float paint;attribute vec3 sway;uniform float uPhase;varying float vPaint;varying vec3 vSea;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPaint=paint;transformed+=sway*sin(uPhase+position.z*4.5);')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvSea=(modelMatrix*vec4(transformed,1.)).xyz;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vPaint;varying vec3 vSea;uniform float uDim,uTime,uLight;${NET}`)
      // Bellies, eyes and stripes keep their own colour; the rest takes that of the group.
      .replace('#include <color_fragment>', 'diffuseColor.rgb=mix(vColor.rgb,diffuse*vColor.rgb,vPaint);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance=diffuseColor.rgb*emissiveIntensityOf;'.replace('emissiveIntensityOf', 'emissive.r'))
      .replace('#include <opaque_fragment>', `{vec3 up=unit(cross(dFdx(vSea),dFdy(vSea)));vec3 v=normalize(cameraPosition-vSea);
        outgoingLight*=.35+.65*uLight;outgoingLight*=mix(vec3(1.),vec3(.4,.86,1.),clamp(1.-exp(-length(cameraPosition-vSea)*.012),0.,1.));outgoingLight+=diffuseColor.rgb*${detail.light ? '0.' : 'net(vSea.xz*.07,uTime*.55)'}*max(0.,up.y)*1.3*uLight
        #ifdef RAYS
        *tSeen.x
        #endif
        ;
        outgoingLight+=vec3(.25,.75,.9)*pow(1.-clamp(abs(dot(up,v)),0.,1.),3.)*.35*uLight;outgoingLight=mix(outgoingLight,vec3(.012,.09,.13),uDim);}\n#include <opaque_fragment>`)
  }
  material.customProgramCacheKey = () => `aquarium-skin-${detail.light}`
  return { material, uniforms }
}

const flat = 'varying vec3 vP;varying vec2 vUv2;void main(){vP=(modelMatrix*vec4(position,1.)).xyz;vUv2=uv;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}'
/** The far glass, seen through all that water: this is what the bay fades into. */
export const glassMaterial = (low: number, high: number) => new THREE.ShaderMaterial({
  uniforms: { uTime: sea.time, uLight: sea.light, uLow: { value: low }, uHigh: { value: high } }, side: THREE.BackSide, vertexShader: flat,
  fragmentShader: `uniform float uTime,uLow,uHigh,uLight;varying vec3 vP;varying vec2 vUv2;${NOISE}
    void main(){float y=clamp((vP.y-uLow)/(uHigh-uLow),0.,1.);vec3 c=mix(vec3(.0025,.035,.058),vec3(.003,.081,.141),smoothstep(0.,.45,y));c=mix(c,vec3(.02,.33,.42),smoothstep(.4,1.,y));
      float shafts=n2(vec2((vP.x+vP.z)*.09+(1.-y)*3.,uTime*.12))*n2(vec2((vP.x-vP.z)*.21,uTime*.09+4.));
      gl_FragColor=vec4((c+vec3(.05,.3,.32)*shafts*y*y*.8)*(.2+.8*uLight),1.);
      #include <colorspace_fragment>
    }`,
})
/** The surface from below: a mirror that breaks, with the lamp behind it. */
export const surfaceMaterial = () => new THREE.ShaderMaterial({
  uniforms: { uTime: sea.time, uLight: sea.light }, side: THREE.DoubleSide, transparent: true, vertexShader: flat,
  fragmentShader: `uniform float uTime,uLight;varying vec3 vP;varying vec2 vUv2;${NET}${NOISE}
    void main(){float n=n2(vP.xz*.09+uTime*.15)*.6+n2(vP.xz*.23-uTime*.2)*.4,far=smoothstep(20.,150.,length(vP.xz-cameraPosition.xz)),k=net(vP.xz*.018+n*.05,uTime*.5);
      vec3 c=mix(vec3(.03,.36,.46),vec3(.35,.95,.95),smoothstep(.45,.8,n)*.55+k*.8);c=mix(c,vec3(.02,.33,.42),far*.85);
      gl_FragColor=vec4(c*(.2+.8*uLight),.94);
      #include <colorspace_fragment>
    }`,
})
/** A shaft of light: a sheet that is bright above and gone below. */
export const shaftMaterial = () => new THREE.ShaderMaterial({
  uniforms: { uTime: sea.time, uLight: sea.light }, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: flat,
  fragmentShader: `uniform float uTime,uLight;varying vec3 vP;varying vec2 vUv2;${NOISE}
    void main(){float x=clamp(vUv2.x,0.,1.),y=clamp(vUv2.y,0.,1.),seed=floor(vP.z*.05);float rays=n2(vec2(x*9.+seed,uTime*.16+seed))*n2(vec2(x*23.-seed,uTime*.23));
      float near=smoothstep(8.,30.,length(vP-cameraPosition));
      gl_FragColor=vec4(vec3(.22,.75,.78)*rays*pow(y,1.6)*smoothstep(0.,.18,x)*smoothstep(1.,.82,x)*near*uLight*${detail.light ? '.26' : '.55'},1.);
      #include <colorspace_fragment>
    }`,
})
/** Memory in use, as light round a shoal; the dark gap is free. */
export const ringMaterial = () => new THREE.ShaderMaterial({
  uniforms: { uRatio: { value: 0 }, uColor: { value: new THREE.Color() }, uTime: sea.time, uDim: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vertexShader: 'varying vec2 vP;void main(){vP=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform float uRatio,uTime,uDim;uniform vec3 uColor;varying vec2 vP;
    void main(){float r=length(vP),w=fwidth(r)+.001,a=atan(vP.x,-vP.y)/6.28318+.5;
      float band=smoothstep(1.13-w,1.13,r)*(1.-smoothstep(1.2,1.2+w,r)),glow=exp(-pow((r-1.165)*13.,2.))*.45,on=step(a,uRatio);
      float run=pow(max(0.,sin((a*3.-uTime*.12)*6.28318)),12.);
      gl_FragColor=vec4(mix(vec3(.01,.05,.07),uColor*(1.+run*.8),on)*(1.-uDim*.8),mix(band*.7,max(band,glow),on)*(1.-uDim*.6));
      #include <colorspace_fragment>
    }`,
})
/** Soft light with a shape of its own, for things that shine. */
export function glowMaterial(fragment: string) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPower: { value: 0 }, uColor: { value: new THREE.Color('#ffffff') } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vP;void main(){vP=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float uTime,uPower;uniform vec3 uColor;varying vec2 vP;${NOISE}float sq(float x){return x*x;}
      void main(){vec3 c=vec3(0.);${fragment}gl_FragColor=vec4(max(vec3(0.),c)*uPower,1.);
        #include <colorspace_fragment>
      }`,
  })
}
