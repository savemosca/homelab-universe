import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { waterGlsl } from '../world.ts'
import { castGlsl, chanceGlsl, fullVertex } from './glsl.ts'
import { Traced, type Water } from './traced.ts'

/** Paths per pixel of a finished photo. */
export const PATHS = 600
const SIGNS = 11

/**
 * A photo by path tracing: light goes from surface to surface, as it does in a room. The scene is held still while it
 * develops. What is written on roofs, and cables, are signs and not things: they are drawn over it as they always look.
 */
export class Photo {
  done = 0
  private heap = new Traced(true)
  private quad = new FullScreenQuad()
  private sum: THREE.WebGLRenderTarget[]
  private signs: THREE.WebGLRenderTarget
  private tile = 0
  /** The picture is done in squares, so that the page never waits long for the graphics chip. */
  private cut = 3
  private last = 0
  private paths: THREE.ShaderMaterial
  private show: THREE.ShaderMaterial

  constructor(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, width: number, height: number) {
    const make = (type: THREE.TextureDataType, samples: number) => new THREE.WebGLRenderTarget(width, height, { type, samples, depthBuffer: samples > 0, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
    this.sum = [make(THREE.FloatType, 0), make(THREE.FloatType, 0)]
    this.signs = make(THREE.HalfFloatType, 4)
    this.heap.update(scene)
    const { sea } = this.heap, waves = (sea?.userData.water as Water | undefined)?.material.uniforms
    // Copies: the hour goes on while the photo keeps its own.
    const held = waves && Object.fromEntries(['uReach', 'uLean', 'uDay', 'uTime', 'uDeep', 'uShallow', 'uFar'].map((k) => [k, { value: (waves[k].value as THREE.Color).clone?.() ?? waves[k].value }]))
    this.paths = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: fullVertex, depthTest: false, depthWrite: false,
      uniforms: {
        ...this.heap.uniforms, ...(held ?? { uReach: { value: 1 }, uLean: { value: 0 }, uDay: { value: 0 }, uTime: { value: 0 }, uDeep: { value: new THREE.Color() }, uShallow: { value: new THREE.Color() }, uFar: { value: new THREE.Color() } }),
        uBack: { value: scene.background instanceof THREE.Color ? scene.background.clone() : new THREE.Color(0) }, uMiddle: { value: new THREE.Vector2(sea?.position.x ?? 0, sea?.position.z ?? 0) },
        uSum: { value: null }, uTurn: { value: 0 }, uSize: { value: new THREE.Vector2(width, height) },
        uEye: { value: camera.matrixWorld.clone() }, uLens: { value: camera.projectionMatrixInverse.clone() },
      },
      fragmentShader: `${castGlsl}${chanceGlsl}${waterGlsl}
        out vec4 oSum;
        uniform sampler2D uSum,uLamps; uniform int uLampCount; uniform uint uTurn; uniform vec2 uSize,uMiddle; uniform vec3 uBack; uniform mat4 uEye,uLens;
        /** One of the street lamps near by, the nearer the likelier. */
        vec3 lamplight(vec3 o,vec3 n){
          float all=0.,mine=0.; vec3 to=vec3(0.),color=vec3(0.);
          for(int i=0;i<uLampCount;i++){
            vec3 l=texelFetch(uLamps,ivec2(0,i),0).xyz-o; float d2=dot(l,l); if(d2>9.) continue;
            float w=max(dot(n,l),0.)/(sqrt(d2)*(d2+.04))*(1.-d2/9.); if(w<=0.) continue;
            all+=w; if(chance().x*all<w){mine=w;to=l;color=texelFetch(uLamps,ivec2(1,i),0).rgb;}
          }
          if(mine<=0.) return vec3(0.);
          // Its own bulb is on the way: only what stands before it counts.
          uvec4 f; vec3 fn,b; float side,dist,far=length(to);
          if(bvhIntersectFirstHit(uBvh,o,to/far,f,fn,b,side,dist)&&dist<far-.12) return vec3(0.);
          return color*all*.35;
        }
        vec3 path(vec3 o,vec3 d){
          vec3 light=vec3(0.),k=vec3(1.); bool plain=true;
          for(int i=0;i<7;i++){
            Hit s; if(!follow(o,d,0.,s)) return light+k*(plain?uBack:skyLight(d));
            if(s.kind==3){
              if(s.n.y<0.) s.n=-s.n;
              float away=farOut(s.at.xz-uMiddle); vec3 v=-d,m=mirror(s.n),c=water(s.at,s.n,v),up=s.at+vec3(0.,.03,0.);
              if(blocked(up,towardsSun(uSunDir,chance()))) c*=.6;
              float f=min(1.,shine(m,v)*2.)*(1.-away);
              light+=k*mix(mix(c,uFar,away),vec3(0.),f); k*=f;
              if(f<.004||!plain) return light;
              o=up; d=reflect(d,m); d.y=max(d.y,.02); d=normalize(d); continue;
            }
            light+=k*(i==0?s.glow:min(s.glow,vec3(3.)));
            if(max(s.albedo.r,max(s.albedo.g,s.albedo.b))<=0.) return light;
            k*=s.albedo; o=s.at+s.n*.012;
            vec3 sun=towardsSun(uSunDir,chance()); float up=dot(s.n,sun);
            if(up>0.&&!blocked(o,sun)) light+=k*uSun*.31831*up;
            if(i<3) light+=k*lamplight(o,s.n)*.31831;
            plain=false; d=scattered(s.n,chance());
            // Paths that carry little end early, and the others stand in for them.
            if(i>1){float go=clamp(max(k.r,max(k.g,k.b)),.05,1.); if(chance().x>go) return light; k/=go;}
          }
          return light;
        }
        void main(){
          ivec2 px=ivec2(gl_FragCoord.xy); sow(uvec2(px),uTurn);
          vec4 to=uLens*vec4((gl_FragCoord.xy-.5+chance())/uSize*2.-1.,.5,1.);
          vec3 c=path(uEye[3].xyz,normalize((uEye*vec4(to.xyz/to.w,0.)).xyz));
          // One number that is none would stay in the sum for ever.
          if(any(isnan(c))||any(isinf(c))) c=vec3(0.);
          oSum=texelFetch(uSum,px,0)*(uTurn==0u?0.:1.)+vec4(min(c,vec3(12.)),1.);
        }`,
    })
    this.show = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: fullVertex, depthTest: false, depthWrite: false, uniforms: { uSum: { value: null }, uSigns: { value: this.signs.texture } },
      fragmentShader: `out vec4 oColor; uniform sampler2D uSum,uSigns;
        void main(){ ivec2 px=ivec2(gl_FragCoord.xy); vec4 s=texelFetch(uSum,px,0),sign=texelFetch(uSigns,px,0); oColor=vec4(s.rgb/max(s.a,1.)*(1.-min(sign.a,1.))+sign.rgb,1.); }`,
    })
    this.write(gl, scene, camera)
  }

  /** The signs alone, hidden by what stands before them. */
  private write(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    const solids = this.heap.meshes, own = solids.map((m) => m.material), dark = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }), marked: THREE.Object3D[] = [...solids]
    scene.traverseVisible((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined
      if ((o instanceof THREE.Line || (o instanceof THREE.Mesh && m instanceof THREE.MeshBasicMaterial)) && m?.transparent) marked.push(o)
    })
    for (const o of marked) o.layers.enable(SIGNS)
    for (const m of solids) (m as THREE.Mesh).material = dark
    const { background } = scene, layers = camera.layers.mask, old = gl.getRenderTarget(), auto = gl.autoClear, color = gl.getClearColor(new THREE.Color()), alpha = gl.getClearAlpha(), shadows = gl.shadowMap.autoUpdate
    gl.shadowMap.autoUpdate = false
    gl.autoClear = true
    gl.setClearColor(0, 0)
    scene.background = null
    camera.layers.set(SIGNS)
    gl.setRenderTarget(this.signs)
    gl.render(scene, camera)
    gl.setRenderTarget(old)
    camera.layers.mask = layers
    scene.background = background
    gl.setClearColor(color, alpha)
    gl.autoClear = auto
    gl.shadowMap.autoUpdate = shadows
    solids.forEach((m, i) => { (m as THREE.Mesh).material = own[i] })
    for (const o of marked) o.layers.disable(SIGNS)
    dark.dispose()
  }

  /** One more square, then the picture as far as it has come. False while there is nothing to see yet. */
  render(gl: THREE.WebGLRenderer, to: THREE.WebGLRenderTarget | null) {
    if (this.done < PATHS) {
      const [from, into] = this.sum, { width, height } = into, now = performance.now(), took = now - this.last, x = this.tile % this.cut, y = Math.floor(this.tile / this.cut)
      const at = [0, 1].map((i) => Math.floor((width * (x + i)) / this.cut)), up = [0, 1].map((i) => Math.floor((height * (y + i)) / this.cut)), auto = gl.autoClear
      this.last = now
      this.paths.uniforms.uSum.value = from.texture
      this.paths.uniforms.uTurn.value = this.done
      into.scissorTest = true
      into.scissor.set(at[0], up[0], at[1] - at[0], up[1] - up[0])
      this.quad.material = this.paths
      gl.autoClear = false
      gl.setRenderTarget(into)
      this.quad.render(gl)
      gl.autoClear = auto
      this.slow = took > 45 ? this.slow + 1 : 0
      this.quick = took < 22 ? this.quick + 1 : 0
      if (++this.tile === this.cut ** 2) {
        this.tile = 0
        this.done++
        this.sum.reverse()
        if (this.slow > 1 && this.cut < 12) this.cut++
        else if (this.quick >= Math.min(8, this.cut ** 2) && this.cut > 1) this.cut--
      }
    }
    if (!this.done) return false
    this.show.uniforms.uSum.value = this.sum[0].texture
    this.quad.material = this.show
    gl.setRenderTarget(to)
    this.quad.render(gl)
    return true
  }
  private slow = 0
  private quick = 0

  dispose() {
    for (const t of [...this.sum, this.signs]) t.dispose()
    this.paths.dispose(); this.show.dispose(); this.quad.dispose(); this.heap.dispose()
  }
}
