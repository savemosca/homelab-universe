import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { waterGlsl, wavesGlsl } from '../world.ts'
import { castGlsl, chanceGlsl, fullVertex } from './glsl.ts'
import { Traced, type Water } from './traced.ts'

/** The heap of the picture on screen. */
export const traced = new Traced()

/** Meshes whose light comes from rays are on this layer too, to be drawn alone. */
const LAYER = 9, WATER = 10
/** How many frames are averaged: while all is still, and while something moves. */
const CALM = 96, STIRRED = 8

/** What the rays found, for the shaders that draw the picture: `tSea` is what stands in the water, and how much light is left on it. */
export const lit = { tSea: { value: null as THREE.Texture | null }, tOn: { value: 0 }, tSize: { value: new THREE.Vector2(1, 1) }, tLight: { value: null as THREE.Texture | null }, tGlow: { value: null as THREE.Texture | null } }

/** Teaches a material to take its shadows, its dark corners and the glow of the windows from the rays. Without them it is what it was. */
function teach(m: THREE.MeshStandardMaterial) {
  if (m.userData.taught) return
  m.userData.taught = true
  const before = m.onBeforeCompile, key = m.customProgramCacheKey()
  m.onBeforeCompile = (s, gl) => {
    before.call(m, s, gl)
    Object.assign(s.uniforms, lit)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float tOn; uniform vec2 tSize; uniform sampler2D tLight,tGlow; vec2 tSeen=vec2(1.); vec3 tWarm=vec3(0.);')
      // The name stays, so that three.js calls this instead of looking at its own map.
      .replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n#define getShadow(a,b,c,d,e,f) (tOn>.5?tSeen.x:getShadow(a,b,c,d,e,f))')
      .replace('#include <lights_fragment_begin>', `
        if(tOn>.5){
          // The rays drew no smooth edges: of the four nearest answers, those from this surface count.
          vec2 at=gl_FragCoord.xy/tSize*vec2(textureSize(tLight,0))-.5; ivec2 low=ivec2(floor(at)),top=textureSize(tLight,0)-1; float all=0.; tSeen=vec2(0.);
          for(int i=0;i<4;i++){
            ivec2 q=clamp(low+ivec2(i&1,i>>1),ivec2(0),top); vec4 s=texelFetch(tLight,q,0); vec2 near=1.-abs(vec2(q)-at);
            float w=(max(near.x*near.y,0.)+.001)*(s.z>0.?exp(-abs(s.z-vViewPosition.z)*9.)+1e-5:1e-9);
            tSeen+=s.xy*w; tWarm+=texelFetch(tGlow,q,0).rgb*w; all+=w;
          }
          tSeen/=all; tWarm/=all;
        }
        #include <lights_fragment_begin>`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nif(tOn>.5) reflectedLight.indirectDiffuse=reflectedLight.indirectDiffuse*tSeen.y+tWarm*diffuseColor.rgb;')
  }
  m.customProgramCacheKey = () => `${key}/rays`
  m.needsUpdate = true
}

const target = (type: THREE.TextureDataType, depthBuffer: boolean) => new THREE.WebGLRenderTarget(1, 1, { count: 2, type, depthBuffer, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false })
const shader = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: fullVertex, fragmentShader, uniforms, depthTest: false, depthWrite: false })

/**
 * Light by rays, next to a picture drawn as ever. For every pixel of land and buildings: is the way to the sun free, and what
 * stands around? Two rays a frame, averaged over many frames, then smoothed where there were few.
 */
export class Live {
  private seen = [target(THREE.FloatType, true), target(THREE.FloatType, true)]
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

  private surface = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide,
    vertexShader: `out vec3 vAt; out float vDeep;
      void main(){ vec4 p=vec4(position,1.);
        #ifdef USE_INSTANCING
        p=instanceMatrix*p;
        #endif
        p=modelMatrix*p; vAt=p.xyz; p=viewMatrix*p; vDeep=-p.z; gl_Position=projectionMatrix*p; }`,
    fragmentShader: `layout(location=0) out vec4 oAt; layout(location=1) out vec4 oN; in vec3 vAt; in float vDeep;
      void main(){ vec3 n=normalize(cross(dFdx(vAt),dFdy(vAt))); if(dot(n,cameraPosition-vAt)<0.) n=-n; oAt=vec4(vAt,vDeep); oN=vec4(n,1.); }`,
  })

  private ask = shader(`${castGlsl}${chanceGlsl}
    layout(location=0) out vec4 oLight; layout(location=1) out vec4 oGlow;
    uniform sampler2D uAt,uN,uAtBefore,uLight,uGlow; uniform mat4 uBefore; uniform uint uFrame; uniform float uKeep,uFoot;
    void main(){
      ivec2 px=ivec2(gl_FragCoord.xy); vec4 p=texelFetch(uAt,px,0);
      if(p.a<=0.){oLight=vec4(1.,1.,0.,0.);oGlow=vec4(0.);return;}
      vec3 n=texelFetch(uN,px,0).xyz,o=p.xyz+n*.012;
      sow(uvec2(px),uFrame);
      float sun=dot(n,uSunDir)>0.&&blocked(o,towardsSun(uSunDir,chance()))?0.:1.,open=1.; vec3 glow=vec3(0.); Hit h;
      if(follow(o,scattered(n,chance()),1.,h)){ open=smoothstep(0.,7.,h.d); glow=min(h.glow,vec3(3.)); }
      vec4 light=vec4(sun,open,p.a,1.);
      // Where was this place in the last picture, and was it seen there?
      vec4 q=uBefore*vec4(p.xyz,1.); vec2 uv=q.xy/q.w*.5+.5; ivec2 was=ivec2(floor(uv*vec2(textureSize(uAt,0))));
      if(all(greaterThanEqual(uv,vec2(0.)))&&all(lessThan(uv,vec2(1.)))){
        vec4 at=texelFetch(uAtBefore,was,0),old=texelFetch(uLight,was,0);
        if(at.a>0.&&distance(at.xyz,p.xyz)<uFoot*p.a){
          float k=min(old.a+1.,uKeep);
          light=vec4(mix(old.xy,light.xy,1./k),p.a,k); glow=mix(texelFetch(uGlow,was,0).rgb,glow,1./k);
        }
      }
      oLight=light; oGlow=vec4(glow,1.);
    }`, { ...traced.uniforms, uAt: { value: null }, uN: { value: null }, uAtBefore: { value: null }, uLight: { value: null }, uGlow: { value: null }, uBefore: { value: this.before }, uFrame: { value: 0 }, uKeep: { value: CALM }, uFoot: { value: 0 } })

  private smooth = shader(`layout(location=0) out vec4 oLight; layout(location=1) out vec4 oGlow;
    uniform sampler2D uAt,uN,uLight,uGlow; uniform int uStep;
    void main(){
      ivec2 px=ivec2(gl_FragCoord.xy),top=textureSize(uAt,0)-1; vec4 p=texelFetch(uAt,px,0),mid=texelFetch(uLight,px,0);
      if(p.a<=0.){oLight=mid;oGlow=vec4(0.);return;}
      vec3 n=texelFetch(uN,px,0).xyz; vec2 light=vec2(0.); vec3 glow=vec3(0.); float all=0.,sure=0.,few=1.-smoothstep(4.,64.,mid.a);
      for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){
        ivec2 q=clamp(px+ivec2(x,y)*uStep,ivec2(0),top); vec4 at=texelFetch(uAt,q,0); if(at.a<=0.) continue;
        float w=exp(-.35*float(x*x+y*y))*exp(-abs(dot(n,at.xyz-p.xyz))*30.)*step(.9,dot(n,texelFetch(uN,q,0).xyz));
        vec4 l=texelFetch(uLight,q,0);
        // A shadow that is certain keeps its edge.
        float s=w*(x==0&&y==0?1.:few);
        light+=vec2(l.x*s,l.y*w); sure+=s; glow+=texelFetch(uGlow,q,0).rgb*w; all+=w;
      }
      oLight=vec4(light/vec2(max(sure,1e-6),max(all,1e-6)),mid.zw); oGlow=vec4(glow/max(all,1e-6),1.);
    }`, { uAt: { value: null }, uN: { value: null }, uLight: { value: null }, uGlow: { value: null }, uStep: { value: 1 } })

  /** Islands and lit windows stand in the water, and their shadows lie on it. */
  private sea = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
  private surf?: THREE.ShaderMaterial
  private reflect(water: THREE.ShaderMaterial) {
    if (this.surf?.userData.of === water) return this.surf
    this.surf?.dispose()
    this.surf = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms: { ...water.uniforms, ...traced.uniforms }, userData: { of: water },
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
  render(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, width: number, height: number) {
    traced.update(scene)
    if (!traced.uniforms.uReady.value) return void (lit.tOn.value = 0)
    for (const m of traced.meshes) { m.layers.enable(LAYER); teach(m.material as THREE.MeshStandardMaterial) }
    // What rays tell is soft: on a dense screen, one for every point of the window is enough. A picture to be scaled up has fewer still.
    const k = Math.min(1, 1 / gl.getPixelRatio()), w = Math.max(1, Math.round(width * k)), h = Math.max(1, Math.round(height * k))
    if (this.seen[0].width !== w || this.seen[0].height !== h) for (const t of [...this.seen, ...this.light, ...this.calm, this.sea]) t.setSize(w, h)
    this.stirred = traced.version !== this.version ? 20 : Math.max(0, this.stirred - 1)
    this.version = traced.version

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
    gl.render(scene, camera)
    if (traced.sea) {
      // First the land, unseen, so that no ray is cast from water behind it; then the water.
      const { sea } = traced, own = sea.material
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
      sea.material = own
    }
    camera.layers.mask = layers
    scene.background = background
    scene.overrideMaterial = overrideMaterial

    const draw = (m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget) => { this.quad.material = m; gl.setRenderTarget(to); this.quad.render(gl) }
    const a = this.ask.uniforms
    a.uAt.value = seen.textures[0]; a.uN.value = seen.textures[1]; a.uAtBefore.value = this.seen[here].textures[0]
    a.uLight.value = this.light[here].textures[0]; a.uGlow.value = this.light[here].textures[1]
    a.uFrame.value = this.frame++
    a.uKeep.value = this.stirred ? STIRRED : CALM
    a.uFoot.value = (3 * 2 * Math.tan((camera.fov * Math.PI) / 360)) / h
    draw(this.ask, light)
    this.before.copy(this.now.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const s = this.smooth.uniforms
    s.uAt.value = seen.textures[0]; s.uN.value = seen.textures[1]
    ;[3, 1].forEach((step, i) => {
      const from = i ? this.calm[0] : light
      s.uLight.value = from.textures[0]; s.uGlow.value = from.textures[1]; s.uStep.value = step
      draw(this.smooth, this.calm[i])
    })
    gl.setRenderTarget(old)
    gl.setClearColor(color, alpha)
    gl.autoClear = auto
    lit.tOn.value = 1
    lit.tSea.value = this.sea.texture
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
    traced.dispose()
  }
}
