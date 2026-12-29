import * as THREE from 'three'
import { detail } from '../../core/detail.ts'

export const LAMPS = 9
/** One clock for everything that the water moves or lights. */
export const sea = { time: { value: 0 }, /** 1 by day; the light goes when the host stops. */ light: { value: 1 }, /** The hour outside, see `Night.tsx`: 1 when it is dark, and the red of sunrise and sunset. */ night: { value: 0 }, glow: { value: 0 }, /** The lanterns: how bright, and where they stand. */ lit: { value: 0 }, lamps: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4(0, -999, 0, 0)) }, /** What the eye follows, and by how much, from 0 to 1. */ watch: { value: new THREE.Vector4() } }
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

/** What the hour does to light: warm when the sun is low, and blue under the moon. */
const HOUR = /* glsl */ `uniform float uNight,uGlow;vec3 hour(vec3 moon){return mix(mix(vec3(1.),vec3(1.12,.86,.76),uGlow),moon,uNight);}`
const hours = { uNight: sea.night, uGlow: sea.glow }

/** Rock, wood and weeds dissolve where they would hide what the eye follows, and right before the eye. */
export const CUT = /* glsl */ `{vec3 d=uWatch.xyz-cameraPosition,q=vSea-cameraPosition;float l=max(1.,dot(d,d)),t=dot(q,d)/l,off=length(q-d*t),r=1.2+4.6*max(0.,t);
 float gone=max(uWatch.w*step(0.,t)*(1.-smoothstep(.8,.92,t))*(1.-smoothstep(r*.7,r,off)),1.-smoothstep(1.5,3.5,length(q)));
 if(gone>.01+.98*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))))discard;}`

/** Whether a face, as the ball round it, has anything that `CUT` may take away. */
const TOUCHED = /* glsl */ `attribute vec4 mid;uniform vec4 uWatch;bool touched(vec3 c,float r){vec3 d=uWatch.xyz-cameraPosition,q=c-cameraPosition;if(length(q)<3.5+r)return true;if(uWatch.w<=0.)return false;
 float l=max(1.,length(d)),t=dot(q,d)/(l*l),e=r/l;return t+e>0.&&t-e<.92&&length(q-d*t)-r<1.2+4.6*max(0.,t+e);}`
/**
 * A tablet leaves out what is hidden before it paints, but not with a material that dissolves. So with light detail such
 * faces are drawn by two materials: one for all that stay whole, one for the few that may have to go. Each skips those of the other.
 */
type Pass = 'whole' | 'going'
export type Halves = Record<Pass, THREE.Material>

/** Under water everything is lit twice: by the day above, and by the net. `sway` lets weeds bend with the current. */
/** The lanterns, worked out at the corners of a shape: nine of them for each pixel are too much for a tablet. */
const BY_CORNER = `vLamp=vec3(0.);if(uLit>.01)for(int i=0;i<${LAMPS};i++){vec3 d=uLamps[i].xyz-vSea;float l=dot(d,d);vLamp+=vec3(1.,.72,.42)*uLamps[i].w*uLit*.7*22./(2.5+l);}`
export function wet<T extends THREE.MeshStandardMaterial>(m: T, sway = false, cut = false, shine = false, pass?: Pass): T {
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = sea.time; s.uniforms.uLight = sea.light; s.uniforms.uWatch = sea.watch; s.uniforms.uNight = sea.night; s.uniforms.uGlow = sea.glow; s.uniforms.uLit = sea.lit; s.uniforms.uLamps = sea.lamps
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vSea;uniform float uTime;${sway ? 'attribute vec3 sway;' : ''}${detail.light ? `varying vec3 vLamp;uniform float uLit;uniform vec4 uLamps[${LAMPS}];` : ''}${pass ? TOUCHED : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${sway ? 'transformed.xz+=vec2(sin(uTime*.7+position.x*.9+position.y*.5),cos(uTime*.55+position.z*.8+position.y*.4))*sway.x;' : ''}`)
      .replace('#include <fog_vertex>', '#include <fog_vertex>\n{vec4 q=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nq=instanceMatrix*q;\n#endif\nvSea=(modelMatrix*q).xyz;}' + (detail.light ? BY_CORNER : '') + (pass ? `if(${pass === 'whole' ? '' : '!'}touched((modelMatrix*vec4(mid.xyz,1.)).xyz,mid.w))gl_Position=vec4(2.,2.,2.,1.);` : ''))
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vSea;uniform float uTime,uLight,uLit;uniform vec4 uWatch,uLamps[${LAMPS}];${detail.light ? 'varying vec3 vLamp;' : ''}${NET}${HOUR}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${cut && pass !== 'whole' ? CUT : ''}`)
      .replace('#include <opaque_fragment>', `outgoingLight*=(.25+.75*uLight)*hour(vec3(.5,.66,.95));outgoingLight*=mix(vec3(.96,1.,1.),vec3(.36,.84,1.),clamp(1.-exp(-length(cameraPosition-vSea)*.014),0.,1.));${detail.light ? '' : '{vec3 up=unit(cross(dFdx(vSea),dFdy(vSea)));outgoingLight+=diffuseColor.rgb*vec3(.85,1.1,1.)*(net(vSea.xz*.045+vSea.y*.012,uTime*.55)+.35*net(vSea.zx*.13,uTime*.7))*max(0.,up.y)*1.5*uLight*hour(vec3(.1,.16,.3))\n#ifdef RAYS\n*tSeen.x\n#endif\n;}'}
      if(uLit>.01){${detail.light ? 'outgoingLight+=diffuseColor.rgb*vLamp;' : `vec3 up=unit(cross(dFdx(vSea),dFdy(vSea)));for(int i=0;i<${LAMPS};i++){vec3 d=uLamps[i].xyz-vSea;float l=dot(d,d);outgoingLight+=diffuseColor.rgb*vec3(1.,.72,.42)*uLamps[i].w*uLit*(.35+.65*abs(dot(up,d))/sqrt(l+.01))*22./(2.5+l);}`}
      ${shine ? '{float most=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)),least=min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b));outgoingLight+=diffuseColor.rgb*smoothstep(.45,.85,(most-least)/max(.01,most))*uLit*(.8+.25*sin(uTime*.6+vSea.x*.5+vSea.z*.8));}' : ''}}\n#include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => `aquarium-wet-${sway}-${cut}-${shine}-${detail.light}-${pass}`
  return m
}
export const stone = (pass?: Pass) => wet(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, side: THREE.DoubleSide }), false, true, false, pass)
/** Corals, which shine by themselves at night. */
export const coral = (pass?: Pass) => wet(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, side: THREE.DoubleSide }), false, true, true, pass)
export const halved = (make: (pass: Pass) => THREE.Material): Halves => ({ whole: make('whole'), going: make('going') })
/** Bronze: still a little bright. */
export const alloy = () => wet(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.42, metalness: 0.3 }))
export const ground = () => wet(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, side: THREE.DoubleSide }))
/** It hides something, so it never dissolves. */
export const veil = () => wet(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.7, side: THREE.DoubleSide }), true)
export const weed = () => wet(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.7, side: THREE.DoubleSide }), true, true)

/** Each animal has a material of its own, for its stroke and its light; all share one program. With `many`, each copy says these itself. */
export function skin(many = false) {
  const uniforms = { uPhase: { value: 0 }, uDim: { value: 0 }, uTime: sea.time, uLight: sea.light, uNight: sea.night, uGlow: sea.glow }
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.5, side: THREE.DoubleSide })
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float paint;attribute vec3 sway;varying float vPaint;varying vec3 vSea;' + (many ? 'attribute vec3 hue,life;varying vec3 vHue,vLife;' : 'uniform float uPhase;'))
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvPaint=paint;transformed+=sway*sin(${many ? 'life.x' : 'uPhase'}+position.z*4.5);${many ? 'vHue=hue;vLife=life;' : ''}`)
      .replace('#include <fog_vertex>', `#include <fog_vertex>\nvSea=(modelMatrix*${many ? 'instanceMatrix*' : ''}vec4(transformed,1.)).xyz;`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vPaint;varying vec3 vSea;uniform float uTime,uLight;${many ? 'varying vec3 vHue,vLife;' : 'uniform float uDim;'}${NET}${HOUR}`)
      // Bellies, eyes and stripes keep their own colour; the rest takes that of the group.
      .replace('#include <color_fragment>', `diffuseColor.rgb=mix(vColor.rgb,${many ? 'vHue' : 'diffuse'}*vColor.rgb,vPaint);`)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance=diffuseColor.rgb*${many ? 'vLife.z' : 'emissive.r'};`)
      .replace('#include <opaque_fragment>', `{vec3 up=unit(cross(dFdx(vSea),dFdy(vSea)));vec3 v=normalize(cameraPosition-vSea);
        // An animal is an app: at night it keeps its colour, and stands out from the water.
        outgoingLight*=(.35+.65*uLight)*hour(vec3(1.02,1.1,1.22));outgoingLight*=mix(vec3(1.),vec3(.4,.86,1.),clamp(1.-exp(-length(cameraPosition-vSea)*.012),0.,1.));outgoingLight+=diffuseColor.rgb*${detail.light ? '0.' : 'net(vSea.xz*.07,uTime*.55)'}*max(0.,up.y)*1.3*uLight*hour(vec3(.2,.28,.42))
        #ifdef RAYS
        *tSeen.x
        #endif
        ;
        outgoingLight+=vec3(.25,.75,.9)*pow(1.-clamp(abs(dot(up,v)),0.,1.),3.)*.35*uLight;outgoingLight=mix(outgoingLight,vec3(.012,.09,.13),${many ? 'vLife.y' : 'uDim'});}\n#include <opaque_fragment>`)
  }
  material.customProgramCacheKey = () => `aquarium-skin-${many}-${detail.light}`
  return { material, uniforms }
}

const flat = 'varying vec3 vP;varying vec2 vUv2;void main(){vP=(modelMatrix*vec4(position,1.)).xyz;vUv2=uv;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}'
/** The far glass, seen through all that water: this is what the bay fades into. */
export const glassMaterial = (low: number, high: number) => new THREE.ShaderMaterial({
  uniforms: { uTime: sea.time, uLight: sea.light, ...hours, uLow: { value: low }, uHigh: { value: high } }, side: THREE.BackSide, vertexShader: flat,
  fragmentShader: `uniform float uTime,uLow,uHigh,uLight;varying vec3 vP;varying vec2 vUv2;${NOISE}${HOUR}
    void main(){float y=clamp((vP.y-uLow)/(uHigh-uLow),0.,1.);vec3 c=mix(vec3(.0025,.035,.058),vec3(.003,.081,.141),smoothstep(0.,.45,y));c=mix(c,vec3(.02,.33,.42),smoothstep(.4,1.,y));
      float shafts=${detail.light ? '(.5+.4*sin((vP.x+vP.z)*.28+(1.-y)*9.+uTime*.2))*(.5+.4*sin((vP.x-vP.z)*.61-uTime*.17+4.))' : 'n2(vec2((vP.x+vP.z)*.09+(1.-y)*3.,uTime*.12))*n2(vec2((vP.x-vP.z)*.21,uTime*.09+4.))'};
      gl_FragColor=vec4((c+vec3(.05,.3,.32)*shafts*y*y*.8)*hour(vec3(.3,.34,.55))*(.2+.8*uLight)+vec3(.62,.2,.06)*pow(y,1.4)*uGlow*(1.-uNight)*uLight,1.);
      #include <colorspace_fragment>
    }`,
})
/** The surface from below: a mirror that breaks, with the lamp behind it. */
export const surfaceMaterial = () => new THREE.ShaderMaterial({
  uniforms: { uTime: sea.time, uLight: sea.light, ...hours }, side: THREE.DoubleSide, transparent: true, vertexShader: flat,
  fragmentShader: `uniform float uTime,uLight;varying vec3 vP;varying vec2 vUv2;${NET}${NOISE}${HOUR}
    void main(){float n=n2(vP.xz*.09+uTime*.15)*.6+n2(vP.xz*.23-uTime*.2)*.4,far=smoothstep(20.,150.,length(vP.xz-cameraPosition.xz)),k=${detail.light ? '.06' : 'net(vP.xz*.018+n*.05,uTime*.5)'};
      vec3 c=mix(vec3(.03,.36,.46),vec3(.35,.95,.95),smoothstep(.45,.8,n)*.55+k*.8);c=mix(c,vec3(.02,.33,.42),far*.85)*hour(vec3(.14,.2,.4));
      // The tank stands in a room: a low sun and the moon come in through its two windows, which the waves break.
      vec2 q=vP.xz+(vec2(n,n2(vP.zx*.2+uTime*.17))-.5)*7.;q.x=abs(q.x-4.)-25.;q.y+=36.;
      vec2 e=smoothstep(vec2(13.,15.),vec2(10.,11.),abs(q))*(.25+.75*smoothstep(.3,1.3,abs(q)));float pane=e.x*e.y,round=exp(-dot(q,q)*.0035);
      c+=vec3(1.15,.4,.12)*uGlow*(1.-uNight)*(.3+.9*pane+.4*round)*(.5+n)+vec3(.5,.66,.9)*uNight*(pane*.55+round*.12);
      gl_FragColor=vec4(c*(.2+.8*uLight),.94);
      #include <colorspace_fragment>
    }`,
})
/**
 * Small waves that wash against the foot of the lighthouse, all in closed form of the one clock. They come from the front and the left. The wall throws them back, so that the
 * water heaps up before it; they bend round it and meet, weaker, behind. Foam has a slower clock than water: it runs out from the wall, tears into lace, and the next one finds it there.
 * `wash.x` is 0 for water and 1 for the wall, where `wash.y` goes from -1, bubbles below the surface, to 1, the edge of what climbs up. `uFoot` is how wide the tower is, at a corner.
 */
const SURF = /* glsl */ `uniform float uFoot;const float K=.785,T=2.9;const vec2 D=vec2(.42,-.907);
  // How far a wave has come when it gets here, by way of the shoulders for what lies behind the tower.
  float path(vec2 p,float d){vec2 n=normalize(p);float f=dot(n,-D);return mix(dot(p,D)+uFoot,uFoot*acos(clamp(f,-1.,1.))+d,smoothstep(0.,.85,-f)*exp(-.32*d));}
  float weather(vec2 p){return smoothstep(-.5,.8,dot(normalize(p),-D));}
  float big(float n){return .55+.45*h21(vec2(mod(n,89.),3.));}
  float swell(vec2 p,float d){float w=weather(p),t=uTime*6.28318/T,in1=dot(p,D)+uFoot;
    return .13*(.5+.5*w)*cos(t-K*path(p,d))+.11*w*exp(-.5*d)*cos(t-K*(in1+2.*d))+.035*cos(uTime*3.7-1.1*(p.x*.8+p.y*.6));}`
export const surfMaterial = () => new THREE.ShaderMaterial({
  uniforms: { uTime: sea.time, uLight: sea.light, uFoot: { value: 1 }, ...hours }, side: THREE.DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false,
  vertexShader: `uniform float uTime;attribute vec2 wash;varying vec3 vP;varying vec2 vQ,vW;varying float vD,vH;${NOISE}${SURF}
    void main(){vec3 p=position;p.xz*=uFoot;float d=wash.x>.5?0.:position.y;vec2 n=normalize(p.xz);p.xz+=n*d;p.y=0.;
      // The plane of the water covers what is lower than itself, so that a trough is where it lies almost flat.
      float rim=1.-smoothstep(4.,8.,d),h=.03+rim*max(0.,swell(p.xz,d)+.16);
      if(wash.x>.5){float q=uTime/T-path(p.xz,0.)*K/6.28318+.06,c=floor(q),t=fract(q)*T,w=weather(p.xz);
        float run=(.12+.95*w*big(c))*smoothstep(0.,.35,t)*(1.-smoothstep(.35,2.2,t))*(.5+n2(p.xz*1.3+c*3.1));
        p.y=wash.y>0.?h+wash.y*(.07+run):wash.y*(.35+.7*n2(p.xz*1.9+uTime*.3)*(.4+.6*w));h=run;}
      vQ=p.xz;vD=d;vW=wash;vH=h;vec4 m=modelMatrix*vec4(p,1.);vP=m.xyz;gl_Position=projectionMatrix*viewMatrix*m;}`,
  fragmentShader: `uniform float uTime,uLight;varying vec3 vP;varying vec2 vQ,vW;varying float vD,vH;${NOISE}${HOUR}${SURF}
    // What one wave leaves, b seconds after it struck: whole at first, then threads round holes that grow.
    float left(float b,float c,float w){vec2 q=vQ*1.7-normalize(vQ)*b*.6+c*3.7;float turn=n2(q*.7+uTime*.06),v=n2(q+1.6*turn),z=n2(q*2.3-1.3*turn+9.),l=min(abs(v-.5),abs(z-.5)*.8+.02),aa=max(fwidth(l),.04),old=smoothstep(.3,2.2,b);
      float reach=(.8+3.4*w*big(c))*(1.-exp(-b*1.1)),torn=(n2(vQ*1.3+c*5.)-.5)*1.9+(n2(vQ*4.1)-.5)*.5;
      return (1.-smoothstep(reach-.35,reach+.1,vD+torn))*smoothstep(0.,.15,b)*1.15*exp(-b/3.2)*(1.-smoothstep(3.8,5.8,b))*mix(.95,1.35*(1.-smoothstep(.13-.018*b,.13-.018*b+aa,l)),old);}
    void main(){float w=weather(vQ),below=step(cameraPosition.y,vP.y+.05),far=smoothstep(30.,170.,distance(vP,cameraPosition)),foam,glass=0.;vec3 deep=vec3(.05,.42,.5);
      if(vW.x<.5){float q=uTime/T-path(vQ,vD)*K/6.28318*exp(-vD)-.05,c=floor(q),b=fract(q)*T,edge=1.-smoothstep(4.,7.5,vD);
        foam=(.3+.7*w)*(left(b,c,w)+left(b+T,c-1.,w));
        foam=max(foam,(1.-smoothstep(.05,.2+.45*n2(vQ*2.6+uTime*.35),vD))*(.45+.4*w))*edge;
        vec3 n=normalize(cross(dFdx(vP),dFdy(vP)));n*=n.y<0.?-1.:1.;float slope=dot(n.xz,D);glass=min(.6,abs(slope)*2.6)*edge;deep=slope<0.?vec3(.55,.97,.98):vec3(.01,.2,.3);
      }else if(vW.y>0.){
        // Its edge is spray, torn finer than the corners of the skirt; under it water runs down in streaks.
        float y=vW.y+(n2(vQ*5.+vP.y*2.)-.5)*.45+(n2(vQ*13.-uTime*.6)-.5)*.3,streak=smoothstep(.42,.72,n2(vec2((vQ.x+vQ.y*.7)*4.5,vP.y*1.3+uTime*.9)));
        foam=max(smoothstep(.3,.75,y)*.85,streak*.6)*(1.-smoothstep(.84,.98,y))*smoothstep(.02,.3,vH)+(1.-smoothstep(0.,.45,y))*.7;glass=.62*smoothstep(.02,.2,vH)*(1.-smoothstep(.7,.95,y));deep=vec3(.22,.68,.74);
      }else foam=pow(max(0.,1.+vW.y),1.5)*(.35+.4*w)*smoothstep(.2,.7,n2(vec2((vQ.x-vQ.y*.7)*4.,vP.y*1.4-uTime*.5))+.45*(1.+vW.y));
      foam=clamp(foam,0.,1.);
      // The lamp is right above: by night this foam is the palest thing on the water, but not white.
      vec3 dusk=vec3(.14,.2,.4),white=mix(vec3(.9,1.,1.),vec3(.62,.93,.93),below)*hour(vec3(.5,.72,.85)),col=mix(deep*hour(dusk),white,foam/max(.001,max(foam,glass)));
      gl_FragColor=vec4(mix(col,vec3(.02,.33,.42)*hour(dusk),far*below*.4)*(.2+.8*uLight),max(foam*mix(.96,.8,below),glass));
      #include <colorspace_fragment>
    }`,
})
/** A shaft of light: a sheet that is bright above and gone below. */
export const shaftMaterial = () => new THREE.ShaderMaterial({
  uniforms: { uTime: sea.time, uLight: sea.light, ...hours }, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: flat,
  fragmentShader: `uniform float uTime,uLight;varying vec3 vP;varying vec2 vUv2;${NOISE}${HOUR}
    void main(){float x=clamp(vUv2.x,0.,1.),y=clamp(vUv2.y,0.,1.),seed=floor(vP.z*.05);float rays=${detail.light ? '(.5+.4*sin(x*27.+seed*2.3+uTime*.35))*(.5+.4*sin(x*71.-seed+sin(uTime*.23)*2.))' : 'n2(vec2(x*9.+seed,uTime*.16+seed))*n2(vec2(x*23.-seed,uTime*.23))'};
      float near=smoothstep(8.,30.,length(vP-cameraPosition));
      gl_FragColor=vec4(vec3(.22,.75,.78)*rays*pow(y,1.6)*smoothstep(0.,.18,x)*smoothstep(1.,.82,x)*near*uLight*hour(vec3(.16,.2,.42))*mix(vec3(1.),vec3(1.9,.85,.5),uGlow*(1.-uNight))*${detail.light ? '.2' : '.55'},1.);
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
