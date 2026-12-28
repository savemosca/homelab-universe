import * as THREE from 'three'
import { useStore } from '../../core/store.ts'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { waterGlsl, wavesGlsl } from '../world.ts'
import { Afloat } from './afloat.ts'
import { afloatGlsl, castGlsl, chanceGlsl, fullVertex } from './glsl.ts'
import { Traced, type Water } from './traced.ts'

/** The city stands still, `ink` is the city as a drawing, and in a world `afloat` everything moves. */
export type Kind = 'city' | 'ink' | 'afloat'

/** Meshes whose light comes from rays are on this layer too, to be drawn alone. */
const LAYER = 9, WATER = 10
/** How many frames are averaged: while all is still, and while something moves. */
const CALM = 96, STIRRED = 8, AFLOAT = 24

/** What the rays found, for the shaders that draw the picture: `tSea` is what stands in the water, and how much light is left on it. */
export const lit = { tSea: { value: null as THREE.Texture | null }, tOn: { value: 0 }, tSize: { value: new THREE.Vector2(1, 1) }, tLight: { value: null as THREE.Texture | null }, tGlow: { value: null as THREE.Texture | null }, /** What reaches a place from all sides is known, not only how open it is. */ tDeep: { value: 0 }, /** Light comes from a star, and the lamp of the scene is only there to see by. */ tStar: { value: 0 } }

type Lit = THREE.MeshStandardMaterial | THREE.MeshPhongMaterial | THREE.MeshBasicMaterial
/**
 * Teaches a material to take its shadows, its dark corners and the glow of what shines from the rays. Without them it is
 * what it was. A material with a shader of its own finds `RAYS`, and in `tSeen` how much sun a place has and how open it is.
 */
function teach(m: Lit, afloat: boolean) {
  if (m.userData.taught) return
  m.userData.taught = true
  const before = m.onBeforeCompile, key = m.customProgramCacheKey()
  m.onBeforeCompile = (s, gl) => {
    before.call(m, s, gl)
    Object.assign(s.uniforms, lit)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#define RAYS
        #include <common>
        uniform float tOn,tDeep,tStar; uniform vec2 tSize; uniform sampler2D tLight,tGlow; vec2 tSeen=vec2(1.); vec3 tWarm=vec3(0.);
        void tLook(){
          if(tOn<.5) return;
          // The rays drew no smooth edges: of the four nearest answers, those from this surface count.
          vec2 at=gl_FragCoord.xy/tSize*vec2(textureSize(tLight,0))-.5; ivec2 low=ivec2(floor(at)),top=textureSize(tLight,0)-1; float all=0.,deep=1./gl_FragCoord.w; tSeen=vec2(0.);
          for(int i=0;i<4;i++){
            ivec2 q=clamp(low+ivec2(i&1,i>>1),ivec2(0),top); vec4 s=texelFetch(tLight,q,0); vec2 near=1.-abs(vec2(q)-at);
            float w=(max(near.x*near.y,0.)+.001)*(s.z>0.?exp(-abs(s.z-deep)*9.)+1e-5:1e-9);
            tSeen+=s.xy*w; tWarm+=texelFetch(tGlow,q,0).rgb*w; all+=w;
          }
          tSeen/=all; tWarm/=all;
          ${afloat ? '// Seen through a cliff that dissolves, or beside a fin that beats: nothing is known here.\n          float sure=smoothstep(1e-4,2e-3,all); tSeen=mix(vec2(1.),tSeen,sure); tWarm*=sure;' : ''}
        }`)
      // The name stays, so that three.js calls this instead of looking at its own map.
      .replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n#define getShadow(a,b,c,d,e,f) (tOn>.5?tSeen.x:getShadow(a,b,c,d,e,f))')
      .replace('#include <lights_fragment_begin>', 'tLook();\n#include <lights_fragment_begin>')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        ${afloat ? 'if(tOn>.5){float s=tStar>.5?mix(.5,1.,tSeen.y):tSeen.x; reflectedLight.directDiffuse*=s; reflectedLight.directSpecular*=s;}' : ''}`)
      .replace('#include <aomap_fragment>', m instanceof THREE.MeshBasicMaterial
        // A wash of thin ink, as on the drawings of architects: what is written on it stays clear.
        ? '#include <aomap_fragment>\ntLook(); reflectedLight.indirectDiffuse*=mix(vec3(.62,.72,.88),vec3(1.),tSeen.x)*mix(vec3(.7,.78,.9),vec3(1.),tSeen.y);'
        : '#include <aomap_fragment>\nif(tOn>.5) reflectedLight.indirectDiffuse=tDeep>.5?tWarm*diffuseColor.rgb:reflectedLight.indirectDiffuse*tSeen.y+tWarm*diffuseColor.rgb;')
  }
  m.customProgramCacheKey = () => `${key}/rays`
  m.needsUpdate = true
}

const target = (type: THREE.TextureDataType, depthBuffer: boolean, count = 2) => new THREE.WebGLRenderTarget(1, 1, { count, type, depthBuffer, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false })
const shader = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: fullVertex, fragmentShader, uniforms, depthTest: false, depthWrite: false })

/**
 * Light by rays, next to a picture drawn as ever. For every pixel of land and buildings: is the way to the sun free, and what
 * stands around? Two rays a frame, averaged over many frames, then smoothed where there were few.
 */
export class Live {
  private seen = [target(THREE.FloatType, true, 3), target(THREE.FloatType, true, 3)]
  private light = [target(THREE.HalfFloatType, false), target(THREE.HalfFloatType, false)]
  private calm = [target(THREE.HalfFloatType, false), target(THREE.HalfFloatType, false)]
  private quad = new FullScreenQuad()
  private turn = 0
  private frame = 0
  private version = 0
  private stirred = 0
  private before = new THREE.Matrix4()
  private now = new THREE.Matrix4()
  private shadows?: THREE.WebGLRenderer
  private heap: Traced | Afloat
  private ask: THREE.ShaderMaterial
  /** For a photo: all frames count, and light goes on from surface to surface. */
  private photo: boolean
  /** A photo that takes the chip too long for each step is told in fewer points, so that the page stays awake. */
  private grain = 1
  private late = 0
  private last = 0
  /** Pictures that went into this one. */
  get done() { return this.frame }

  private surface = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide,
    uniforms: { uWas: { value: new THREE.Matrix4() }, uMoved: { value: false } },
    vertexShader: `uniform mat4 uWas; uniform bool uMoved; out vec3 vAt,vWas; out float vDeep;
      void main(){ vec4 p=vec4(position,1.);
        #ifdef USE_INSTANCING
        p=instanceMatrix*p;
        #endif
        vWas=(uMoved?uWas*p:modelMatrix*p).xyz; p=modelMatrix*p; vAt=p.xyz; p=viewMatrix*p; vDeep=-p.z; gl_Position=projectionMatrix*p; }`,
    fragmentShader: `layout(location=0) out vec4 oAt; layout(location=1) out vec4 oN; layout(location=2) out vec4 oWas; in vec3 vAt,vWas; in float vDeep;
      void main(){ vec3 n=normalize(cross(dFdx(vAt),dFdy(vAt))); if(dot(n,cameraPosition-vAt)<0.) n=-n; oAt=vec4(vAt,vDeep); oN=vec4(n,1.); oWas=vec4(vWas,1.); }`,
  })

  constructor(kind: Kind, photo = false) {
    this.photo = photo
    this.heap = kind === 'afloat' ? new Afloat(photo ? undefined : () => !useStore.getState().moving) : new Traced(false, kind === 'ink')
    const afloat = kind === 'afloat', far = afloat ? 'uOpen' : '1.'
    this.ask = shader(`${afloat ? afloatGlsl : castGlsl}${chanceGlsl}
    layout(location=0) out vec4 oLight; layout(location=1) out vec4 oGlow;
    uniform sampler2D uAt,uN,uWas,uAtBefore,uLight,uGlow; uniform mat4 uBefore; uniform uint uFrame; uniform bool uFresh; uniform float uKeep,uFoot;
    ${afloat && photo ? `vec3 wander(vec3 o,vec3 n){
      vec3 light=vec3(0.),k=vec3(1.),d=scattered(n,chance());
      for(int i=0;i<4;i++){
        Hit h; if(!follow(o,d,1e9,h)) return light+k*skyLight(d);
        light+=k*min(h.glow,vec3(3.)); k*=h.albedo; o=h.at+h.n*uLift;
        vec3 sun=towardsSun(sunFrom(o),chance()); float up=dot(h.n,sun);
        if(up>0.&&!blocked(o,sun)) light+=k*uSun*.31831*up;
        d=scattered(h.n,chance());
      }
      return light;
    }` : ''}
    void main(){
      ivec2 px=ivec2(gl_FragCoord.xy); vec4 p=texelFetch(uAt,px,0);
      if(p.a<=0.){oLight=vec4(1.,1.,0.,0.);oGlow=vec4(0.);return;}
      vec3 n=texelFetch(uN,px,0).xyz,o=p.xyz+n*uLift,to=sunFrom(o);
      sow(uvec2(px),uFrame);
      // Where was this place in the last picture, and was it seen there?
      vec3 stood=texelFetch(uWas,px,0).xyz; vec4 q=uBefore*vec4(stood,1.),old=vec4(1.,1.,0.,0.); vec2 uv=q.xy/q.w*.5+.5; ivec2 was=ivec2(floor(uv*vec2(textureSize(uAt,0))));
      if(!uFresh&&all(greaterThanEqual(uv,vec2(0.)))&&all(lessThan(uv,vec2(1.)))){ vec4 at=texelFetch(uAtBefore,was,0); if(at.a>0.&&distance(at.xyz,stood)<uFoot*p.a) old=texelFetch(uLight,was,0); }
      // What is known already is asked in turns: the sun in one picture, all around in the next.
      bool turns=${afloat && !photo}&&old.a>3.5,sunny=!turns||(uFrame&1u)==0u,around=!turns||!sunny;
      float k=min(old.a+1.,uKeep),part=turns?min(1.,2./k):1./k; vec4 light=vec4(old.xy,p.a,k); vec3 glow=old.a>0.?texelFetch(uGlow,was,0).rgb:vec3(0.); Hit h;
      if(sunny) light.x=mix(old.x,${afloat ? 'dot(n,to)<=0.?0.:' : ''}dot(n,to)>0.&&blocked(o,towardsSun(to,chance()))?0.:1.,part);
      if(around){
        float open=1.; vec3 shine=vec3(0.);
        if(follow(o,scattered(n,chance()),${far},h)){ open=smoothstep(0.,uOpen,h.d); shine=min(h.glow,vec3(3.)); }
        ${afloat && photo ? 'shine=min(wander(o,n),vec3(6.)); if(any(isnan(shine))) shine=vec3(0.);' : ''}
        light.y=mix(old.y,open,part); glow=mix(glow,shine,part);
      }
      oLight=light; oGlow=vec4(glow,1.);
    }`, { ...this.heap.uniforms, uAt: { value: null }, uN: { value: null }, uWas: { value: null }, uAtBefore: { value: null }, uLight: { value: null }, uGlow: { value: null }, uBefore: { value: this.before }, uFrame: { value: 0 }, uFresh: { value: true }, uKeep: { value: CALM }, uFoot: { value: 0 } })
  }

  private smooth = shader(`layout(location=0) out vec4 oLight; layout(location=1) out vec4 oGlow;
    uniform sampler2D uAt,uN,uLight,uGlow; uniform int uStep; uniform float uFine;
    void main(){
      ivec2 px=ivec2(gl_FragCoord.xy),top=textureSize(uAt,0)-1; vec4 p=texelFetch(uAt,px,0),mid=texelFetch(uLight,px,0);
      if(p.a<=0.){oLight=mid;oGlow=vec4(0.);return;}
      vec3 n=texelFetch(uN,px,0).xyz; vec2 light=vec2(0.); vec3 glow=vec3(0.); float all=0.,sure=0.,few=1.-smoothstep(4.,64.,mid.a);
      for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){
        ivec2 q=clamp(px+ivec2(x,y)*uStep,ivec2(0),top); vec4 at=texelFetch(uAt,q,0); if(at.a<=0.) continue;
        float w=exp(-.35*float(x*x+y*y))*exp(-abs(dot(n,at.xyz-p.xyz))*30.)*step(.9,dot(n,texelFetch(uN,q,0).xyz));
        vec4 l=texelFetch(uLight,q,0);
        // A shadow that is certain keeps its edge.
        float s=w*(x==0&&y==0?1.:few); w*=x==0&&y==0?1.:mix(1.,few,uFine);
        light+=vec2(l.x*s,l.y*w); sure+=s; glow+=texelFetch(uGlow,q,0).rgb*w; all+=w;
      }
      oLight=vec4(light/vec2(max(sure,1e-6),max(all,1e-6)),mid.zw); oGlow=vec4(glow/max(all,1e-6),1.);
    }`, { uAt: { value: null }, uN: { value: null }, uLight: { value: null }, uGlow: { value: null }, uStep: { value: 1 }, uFine: { value: 0 } })

  /** Islands and lit windows stand in the water, and their shadows lie on it. */
  private sea = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
  private surf?: THREE.ShaderMaterial
  private reflect(water: THREE.ShaderMaterial) {
    if (this.surf?.userData.of === water) return this.surf
    this.surf?.dispose()
    this.surf = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms: { ...water.uniforms, ...this.heap.uniforms }, userData: { of: water },
      vertexShader: `${wavesGlsl} out vec3 vP; out vec2 vC; void main(){ vP=waves((modelMatrix*vec4(position,1.)).xyz); vC=position.xz; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
      fragmentShader: `${waterGlsl}${castGlsl} in vec3 vP; in vec2 vC; out vec4 oSea;
        void main(){
          vec3 n=normalize(cross(dFdx(vP),dFdy(vP))); if(n.y<0.) n=-n;
          oSea=vec4(0.,0.,0.,1.); if(farOut(vC)>.99) return;
          vec3 v=normalize(cameraPosition-vP),m=mirror(n),d=reflect(-v,m),o=vP+vec3(0.,.03,0.); d.y=max(d.y,.02); Hit hit;
          float left=blocked(o,uSunDir)?.68:1.,f=min(1.,shine(m,v)*2.);
          oSea=follow(o,normalize(d),.35,hit)?vec4(plainly(hit)*f,left*(1.-f)):vec4(0.,0.,0.,left);
        }`,
    })
    return this.surf
  }

  /** Before the picture is drawn, in the size it will have. */
  render(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, width: number, height: number, sparing = false) {
    const now = performance.now()
    this.late = this.photo && this.frame > 2 && now - this.last > 90 ? this.late + 1 : 0
    this.last = now
    if (this.late > 3 && this.grain > 0.4) { this.grain *= 0.7; this.late = this.frame = 0 }
    const { heap } = this, afloat = heap instanceof Afloat, films = afloat ? heap.films : []
    heap.update(scene)
    if (!heap.uniforms.uReady.value) return void (lit.tOn.value = 0)
    const solids: THREE.Mesh[] = [...heap.meshes, ...films]
    for (const m of solids) { m.layers.enable(LAYER); teach(m.material as Lit, afloat) }
    // What rays tell is soft: on a dense screen, one for every point of the window is enough. A picture to be scaled up has fewer still.
    const k = Math.min(1, 1 / gl.getPixelRatio()) * (this.photo ? this.grain : (sparing ? 0.6 : 1) * (afloat ? 0.8 : 1)), w = Math.max(1, Math.round(width * k)), h = Math.max(1, Math.round(height * k))
    if (this.seen[0].width !== w || this.seen[0].height !== h) for (const t of [...this.seen, ...this.light, ...this.calm, this.sea]) t.setSize(w, h)
    this.stirred = heap.version !== this.version ? 20 : Math.max(0, this.stirred - 1)
    this.version = heap.version

    const { background, overrideMaterial } = scene, layers = camera.layers.mask, old = gl.getRenderTarget(), auto = gl.autoClear, color = gl.getClearColor(new THREE.Color()), alpha = gl.getClearAlpha()
    const here = this.turn, there = (this.turn = 1 - here), seen = this.seen[there], light = this.light[there]
    gl.shadowMap.autoUpdate = false
    this.shadows = gl
    gl.autoClear = true
    gl.setClearColor(0, 0)
    scene.background = null
    scene.overrideMaterial = this.surface
    camera.layers.set(LAYER)
    gl.setRenderTarget(seen)
    // Each thing says where it was, so that what is known about its light can be found again.
    const { uWas, uMoved } = this.surface.uniforms, own = solids.map((m) => m.onBeforeRender)
    uMoved.value = afloat
    if (afloat) for (const m of solids) m.onBeforeRender = () => { (uWas.value as THREE.Matrix4).copy(heap.before(m)); this.surface.uniformsNeedUpdate = true }
    gl.render(scene, camera)
    if (afloat) { solids.forEach((m, i) => { m.onBeforeRender = own[i] }); heap.remember() }
    if (!afloat && heap.sea) {
      // First the land, unseen, so that no ray is cast from water behind it; then the water.
      const { sea } = heap, paint = sea.material
      sea.material = this.reflect((sea.userData.water as Water).material)
      sea.layers.enable(WATER)
      gl.setClearColor(0, 1)
      gl.setRenderTarget(this.sea)
      this.surface.colorWrite = false
      gl.render(scene, camera)
      this.surface.colorWrite = true
      scene.overrideMaterial = null
      camera.layers.set(WATER)
      gl.autoClear = false
      gl.render(scene, camera)
      sea.material = paint
    }
    camera.layers.mask = layers
    scene.background = background
    scene.overrideMaterial = overrideMaterial

    const draw = (m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget) => { this.quad.material = m; gl.setRenderTarget(to); this.quad.render(gl) }
    const a = this.ask.uniforms
    a.uAt.value = seen.textures[0]; a.uN.value = seen.textures[1]; a.uWas.value = seen.textures[2]; a.uAtBefore.value = this.seen[here].textures[0]
    a.uLight.value = this.light[here].textures[0]; a.uGlow.value = this.light[here].textures[1]
    a.uFrame.value = this.frame++
    a.uFresh.value = this.frame === 1
    a.uKeep.value = this.photo ? 1e4 : afloat ? AFLOAT : this.stirred ? STIRRED : CALM
    a.uFoot.value = (3 * 2 * Math.tan((camera.fov * Math.PI) / 360)) / h
    draw(this.ask, light)
    this.before.copy(this.now.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const s = this.smooth.uniforms
    s.uAt.value = seen.textures[0]; s.uN.value = seen.textures[1]; s.uFine.value = Number(this.photo)
    ;[3, 1].forEach((step, i) => {
      const from = i ? this.calm[0] : light
      s.uLight.value = from.textures[0]; s.uGlow.value = from.textures[1]; s.uStep.value = step
      draw(this.smooth, this.calm[i])
    })
    gl.setRenderTarget(old)
    gl.setClearColor(color, alpha)
    gl.autoClear = auto
    lit.tOn.value = 1
    lit.tDeep.value = Number(afloat && this.photo)
    lit.tStar.value = afloat ? heap.uniforms.uStar.value : 0
    lit.tSea.value = !afloat && heap.sea ? this.sea.texture : null
    lit.tSize.value.set(width, height)
    lit.tLight.value = this.calm[1].textures[0]
    lit.tGlow.value = this.calm[1].textures[1]
  }

  /** The materials go back to the shadows of three.js. */
  dispose() {
    lit.tOn.value = 0
    lit.tLight.value = lit.tGlow.value = lit.tSea.value = null
    if (this.shadows) this.shadows.shadowMap.autoUpdate = true
    for (const t of [...this.seen, ...this.light, ...this.calm, this.sea]) t.dispose()
    for (const m of [this.surface, this.ask, this.smooth]) m.dispose()
    this.surf?.dispose()
    this.quad.dispose()
    this.heap.dispose()
  }
}
