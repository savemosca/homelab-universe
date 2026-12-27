import { RenderPass } from 'postprocessing'
import * as THREE from 'three'
import { drawn } from '../core/drawn.ts'
import { SCALES } from '../core/quality.ts'
import { castsRays, useStore } from '../core/store.ts'
import { themeById } from '../themes/index.ts'
import { Live, type Kind } from './rays/live.ts'
import { PATHS, Photo } from './rays/photo.ts'
import { Upscaler } from './upscale.ts'

/** Pictures without a move of the camera before a photo begins to develop. */
const HELD = 15

const kindOf = (id: string): Kind => { const { look } = themeById(id); return !look ? 'afloat' : look.flat ? 'ink' : 'city' }

/** Draws the scene for the effects that follow: as ever, with rays, small and then scaled up, or as a photo. */
export class Picture extends RenderPass {
  private live?: Live
  private upscaler?: Upscaler
  private photo?: Photo
  /** Where not all can be told in paths, the light alone develops, and the picture is drawn with it. */
  private light?: Live
  private held = 0
  private stood = new THREE.Matrix4()
  private readonly from: THREE.Scene
  private readonly eye: THREE.PerspectiveCamera

  constructor(scene: THREE.Scene, camera: THREE.Camera) {
    super(scene, camera)
    this.from = scene
    this.eye = camera as THREE.PerspectiveCamera
  }

  override render(gl: THREE.WebGLRenderer, into: THREE.WebGLRenderTarget, out: THREE.WebGLRenderTarget, dt?: number, stencil?: boolean) {
    const s = useStore.getState();
    if (s.photo !== undefined ? this.develop(gl, into, out, dt, stencil) : this.forget()) return
    const scale = SCALES[s.upscale]
    drawn.scale = scale
    if (scale < 1) (this.upscaler ??= new Upscaler()).setSize(into.width, into.height, scale)
    else { this.upscaler?.dispose(); this.upscaler = undefined }
    const to = this.upscaler?.small ?? into
    if (castsRays(s)) (this.live ??= new Live(kindOf(s.themeId))).render(gl, this.from, this.eye, to.width, to.height, s.spared > 0)
    else { this.live?.dispose(); this.live = undefined }
    super.render(gl, to, out, dt, stencil)
    this.upscaler?.render(gl, into)
  }

  /** True once there is something to see. Until then, and while the camera moves, the picture is the usual one. */
  private develop(gl: THREE.WebGLRenderer, into: THREE.WebGLRenderTarget, out: THREE.WebGLRenderTarget, dt?: number, stencil?: boolean) {
    this.eye.updateMatrixWorld()
    const now = view.multiplyMatrices(this.eye.projectionMatrix, this.eye.matrixWorldInverse), near = now.elements.every((n, i) => Math.abs(n - this.stood.elements[i]) < 1e-4)
    if (!near || ((this.photo || this.light) && (this.width !== into.width || this.height !== into.height))) { this.forget(); this.stood.copy(now) }
    if (++this.held < HELD) return false
    const kind = kindOf(useStore.getState().themeId)
    if (kind !== 'city') {
      ;[this.width, this.height] = [into.width, into.height]
      drawn.scale = 1
      this.light ??= new Live(kind, true)
      this.light.render(gl, this.from, this.eye, into.width, into.height)
      super.render(gl, into, out, dt, stencil)
      const done = Math.min(PATHS, this.light.done)
      if (done !== useStore.getState().photo) useStore.setState({ photo: done })
      return true
    }
    if (!this.photo) {
      this.photo = new Photo(gl, this.from, this.eye, into.width, into.height)
      ;[this.width, this.height] = [into.width, into.height]
    }
    const seen = this.photo.render(gl, into)
    if (this.photo.done !== useStore.getState().photo) useStore.setState({ photo: this.photo.done })
    return seen
  }
  private width = 0
  private height = 0

  private forget() {
    this.photo?.dispose()
    this.light?.dispose()
    this.photo = this.light = undefined
    this.held = 0
    if (useStore.getState().photo) useStore.setState({ photo: 0 })
    return false
  }

  override dispose() {
    this.photo?.dispose(); this.light?.dispose(); this.live?.dispose(); this.upscaler?.dispose()
    this.photo = this.light = this.live = this.upscaler = undefined
    drawn.scale = 1
    super.dispose()
  }
}
const view = new THREE.Matrix4()
export const picture = (scene: THREE.Scene, camera: THREE.Camera) => new Picture(scene, camera)
