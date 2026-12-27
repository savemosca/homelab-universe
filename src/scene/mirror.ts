import * as THREE from 'three'

/**
 * The page is not seen in a headset. A mirror draws one element of it on a sheet in the scene, as the browser has laid it
 * out, and knows what lies where, so that it can be pressed. So themes, panels and names need no second version.
 * It draws what the interface uses: text, icons, plain colours and borders. No gradients, no filters.
 */
const PRESS = 'button, input, textarea, summary, [role="button"], [role="radio"], [role="switch"], [role="tab"]'
const SHAPES = 'path, circle, rect, line'
/** Pixels of the sheet for one of the page. */
const SHARP = 2

interface Clip { left: number; top: number; right: number; bottom: number }
interface Spot extends Clip { el: HTMLElement }

const pictures = new Map<string, HTMLImageElement>()
const px = (s: string) => Number.parseFloat(s) || 0
const clear = (color: string) => color === 'transparent' || /[,/] ?0\)$/.test(color)

let row: HTMLCanvasElement | undefined
function lines() {
  if (row) return row
  row = document.createElement('canvas')
  row.width = 1; row.height = 4 * SHARP
  const c = row.getContext('2d')!
  // A soft wave: hard edges would make patterns with the pixels of the headset.
  for (let y = 0; y < row.height; y++) { c.fillStyle = `rgb(0 0 0 / ${0.045 * (1 + Math.cos((y / row.height) * Math.PI * 2))})`; c.fillRect(0, y, 1, 1) }
  return row
}

function outline(shape: Element) {
  const n = (name: string) => px(shape.getAttribute(name) ?? '')
  const p = new Path2D(shape.getAttribute('d') ?? undefined)
  if (shape.tagName === 'circle') p.arc(n('cx'), n('cy'), n('r'), 0, Math.PI * 2)
  else if (shape.tagName === 'rect') p.roundRect(n('x'), n('y'), n('width'), n('height'), n('rx'))
  else if (shape.tagName === 'line') { p.moveTo(n('x1'), n('y1')); p.lineTo(n('x2'), n('y2')) }
  return p
}

export class Mirror {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>
  el?: HTMLElement
  /** Size on the page, and what can be pressed, what lies on top last. */
  width = 0
  height = 0
  spots: Spot[] = []
  over?: HTMLElement
  /** From the place a label belongs to, to its middle. */
  readonly offset = { x: 0, y: 0 }
  private box = { left: 0, top: 0 }
  private sliding?: { el: HTMLInputElement; own: boolean }
  private stale = true
  private canvas = document.createElement('canvas')
  /** Lies over what the ray is on. A mark of its own, as to draw a whole panel for each button would cost a picture or two. */
  private mark = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.28, depthTest: false, depthWrite: false, toneMapped: false }))
  private watch = new MutationObserver(() => { this.stale = true })
  private touch = () => { this.stale = true }

  /** Still, faint lines, as on a screen of old. */
  lined = false
  redraw() { this.stale = true }

  /** Laid under what has no ground of its own. */
  private ground: boolean

  constructor(order: number, ground = false) {
    this.ground = ground
    const map = new THREE.CanvasTexture(this.canvas)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 4
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }))
    this.mesh.renderOrder = order
    this.mark.renderOrder = order + 1
    this.mark.visible = false
    this.mesh.add(this.mark)
    this.mesh.visible = false
  }

  /** What to show; nothing hides the sheet. */
  show(el: HTMLElement | undefined) {
    if (el === this.el) return
    this.hover(undefined)
    this.watch.disconnect()
    for (const name of ['scroll', 'load', 'input', 'focus', 'blur']) { this.el?.removeEventListener(name, this.touch, true); el?.addEventListener(name, this.touch, true) }
    this.el = el
    this.stale = true
    this.spots = []
    if (!el) { this.mesh.visible = false; return }
    this.watch.observe(el, { subtree: true, childList: true, characterData: true, attributes: true })
  }

  /** Draws again if something changed. Says whether it did, as this takes time. */
  refresh() {
    const { el, canvas } = this
    if (!el || !this.stale) return false
    this.stale = false
    const r = el.getBoundingClientRect()
    this.spots = []
    this.box = r
    // The first box round a label has no size, and stands at its place.
    const place = el.parentElement?.parentElement?.getBoundingClientRect()
    if (place) { this.offset.x = r.left + r.width / 2 - place.left; this.offset.y = r.top + r.height / 2 - place.top }
    this.width = Math.ceil(r.width); this.height = Math.ceil(r.height)
    const style = getComputedStyle(el)
    this.mesh.visible = this.width > 0 && this.height > 0 && style.visibility === 'visible' && Number(style.opacity) > 0.02
    if (!this.mesh.visible) return false
    const w = Math.min(4096, this.width * SHARP), h = Math.min(4096, this.height * SHARP), map = this.mesh.material.map!
    // A texture keeps the size it was made with.
    if (canvas.width !== w || canvas.height !== h) { map.dispose(); canvas.width = w; canvas.height = h }
    const c = canvas.getContext('2d')!
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.clearRect(0, 0, w, h)
    c.scale(w / this.width, h / this.height)
    if (this.ground) {
      c.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--bg') || '#020304'
      c.beginPath(); c.roundRect(0, 0, this.width, this.height, 8); c.fill()
    }
    c.translate(-r.left, -r.top)
    this.draw(c, el, { left: r.left, top: r.top, right: r.right, bottom: r.bottom }, 1)
    if (this.lined) {
      c.setTransform(1, 0, 0, 1, 0, 0)
      c.fillStyle = c.createPattern(lines(), 'repeat')!
      c.fillRect(0, 0, w, h)
    }
    map.needsUpdate = true
    this.point()
    return true
  }

  private draw(c: CanvasRenderingContext2D, el: HTMLElement, clip: Clip, above: number) {
    const s = getComputedStyle(el), alpha = above * Number(s.opacity)
    if (s.display === 'none' || alpha < 0.02) return
    const r = el.getBoundingClientRect(), shown = s.visibility === 'visible'
    const seen = { left: Math.max(clip.left, r.left), top: Math.max(clip.top, r.top), right: Math.min(clip.right, r.right), bottom: Math.min(clip.bottom, r.bottom) }
    const inside = seen.right > seen.left && seen.bottom > seen.top
    c.save()
    c.globalAlpha = alpha
    if (shown && inside) {
      this.ink(c, s, r.left, r.top, r.width, r.height)
      if (s.position !== 'static') for (const part of ['::before', '::after']) {
        const p = getComputedStyle(el, part)
        if (p.content === 'none' || p.position !== 'absolute') continue
        const m = p.transform === 'none' ? undefined : new DOMMatrix(p.transform)
        this.ink(c, p, r.left + px(s.borderLeftWidth) + px(p.left) + (m?.e ?? 0), r.top + px(s.borderTopWidth) + px(p.top) + (m?.f ?? 0), px(p.width), px(p.height))
      }
      if (el.matches(PRESS) && !(el as HTMLButtonElement).disabled) {
        this.spots.push({ el, ...seen })
      }
    }
    if (s.overflowX !== 'visible' || s.overflowY !== 'visible') {
      if (!inside) return c.restore()
      c.beginPath(); c.rect(r.left, r.top, r.width, r.height); c.clip()
      clip = seen
    }
    if (el instanceof HTMLImageElement) { if (shown && inside) this.picture(c, el, s, r, 'contain') }
    else if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) { if (shown && inside) this.field(c, el, s, r) }
    else for (const child of el.childNodes) {
      if (child instanceof Text) { if (shown) this.words(c, child, s, clip) }
      else if (child instanceof SVGSVGElement) this.drawing(c, child, alpha)
      else if (child instanceof HTMLElement) this.draw(c, child, clip, alpha)
    }
    c.restore()
  }

  /** Ground and border of a box. */
  private ink(c: CanvasRenderingContext2D, s: CSSStyleDeclaration, x: number, y: number, w: number, h: number) {
    if (w <= 0 || h <= 0) return
    const round = s.borderTopLeftRadius, radius = Math.min(w / 2, h / 2, round.endsWith('%') ? (px(round) / 100) * w : px(round))
    const shape = () => { c.beginPath(); c.roundRect(x, y, w, h, radius) }
    if (!clear(s.backgroundColor)) { c.fillStyle = s.backgroundColor; shape(); c.fill() }
    const url = /^url\("(.+)"\)$/.exec(s.backgroundImage)?.[1]
    if (url) {
      let img = pictures.get(url)
      if (!img) { img = new Image(); img.src = url; pictures.set(url, img) }
      if (!img.complete) img.addEventListener('load', this.touch, { once: true })
      else { c.save(); shape(); c.clip(); this.picture(c, img, s, { left: x, top: y, width: w, height: h }, 'cover'); c.restore() }
    }
    const sides = [[s.borderTopWidth, s.borderTopColor, 0, 0, 1, 0], [s.borderRightWidth, s.borderRightColor, 1, 0, 1, 1], [s.borderBottomWidth, s.borderBottomColor, 0, 1, 1, 1], [s.borderLeftWidth, s.borderLeftColor, 0, 0, 0, 1]] as const
    const [first] = sides
    if (sides.every((side) => side[0] === first[0] && side[1] === first[1])) {
      if (px(first[0]) && !clear(first[1])) { const t = px(first[0]); c.strokeStyle = first[1]; c.lineWidth = t; c.beginPath(); c.roundRect(x + t / 2, y + t / 2, w - t, h - t, Math.max(0, radius - t / 2)); c.stroke() }
    } else for (const [t, color, x1, y1, x2, y2] of sides) if (px(t) && !clear(color)) {
      const half = px(t) / 2, dx = x1 === x2 ? (x1 ? -half : half) : 0, dy = y1 === y2 ? (y1 ? -half : half) : 0
      c.strokeStyle = color; c.lineWidth = px(t); c.beginPath(); c.moveTo(x + x1 * w + dx, y + y1 * h + dy); c.lineTo(x + x2 * w + dx, y + y2 * h + dy); c.stroke()
    }
  }

  private picture(c: CanvasRenderingContext2D, img: HTMLImageElement, s: CSSStyleDeclaration, r: { left: number; top: number; width: number; height: number }, fit: 'contain' | 'cover') {
    if (!img.complete || !img.naturalWidth) return
    const pad = fit === 'contain' ? px(s.paddingTop) : 0, w = r.width - pad * 2, h = r.height - pad * 2
    const k = Math[fit === 'contain' ? 'min' : 'max'](w / img.naturalWidth, h / img.naturalHeight), iw = img.naturalWidth * k, ih = img.naturalHeight * k
    if (k > 0) c.drawImage(img, r.left + pad + (w - iw) / 2, r.top + pad + (h - ih) / 2, iw, ih)
  }

  private pen(c: CanvasRenderingContext2D, s: CSSStyleDeclaration) {
    c.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`
    c.letterSpacing = s.letterSpacing === 'normal' ? '0px' : s.letterSpacing
    c.fillStyle = s.color
    c.textBaseline = 'alphabetic'
    // Names over the scene are read thanks to their shadow. The first is enough.
    const shadow = /^(.+?\)) \S+ \S+ ([\d.]+)px/.exec(s.textShadow)
    c.shadowColor = shadow?.[1] ?? 'transparent'
    c.shadowBlur = shadow ? Number(shadow[2]) * SHARP : 0
  }

  /** Word by word, each where the browser put it. */
  private words(c: CanvasRenderingContext2D, node: Text, s: CSSStyleDeclaration, clip: Clip) {
    const range = document.createRange(), upper = s.textTransform === 'uppercase'
    let ready = false
    for (const { 0: word, index } of node.data.matchAll(/\S+/g)) {
      range.setStart(node, index); range.setEnd(node, index + word.length)
      const lines = range.getClientRects()
      if (!lines.length || lines[0].bottom < clip.top || lines[0].top > clip.bottom) continue
      if (!ready) { this.pen(c, s); ready = true }
      const put = (text: string, r: DOMRect) => {
        const t = upper ? text.toUpperCase() : text, m = c.measureText(t)
        c.fillText(t, r.left, r.top + (r.height - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent)
      }
      if (lines.length === 1) put(word, lines[0])
      // A long word broken over lines goes letter by letter.
      else for (let i = 0; i < word.length; i++) { range.setStart(node, index + i); range.setEnd(node, index + i + 1); put(word[i], range.getBoundingClientRect()) }
    }
    c.shadowColor = 'transparent'
  }

  private field(c: CanvasRenderingContext2D, el: HTMLInputElement | HTMLTextAreaElement, s: CSSStyleDeclaration, r: DOMRect) {
    if (el.type === 'range') {
      // Some have their place drawn beside them.
      if ('drawn' in el.dataset) return
      const { min, max, value } = el as HTMLInputElement, low = px(min), at = (Number(value) - low) / ((max === '' ? 100 : Number(max)) - low || 1), y = r.top + r.height / 2
      c.lineWidth = 3; c.strokeStyle = c.fillStyle = s.color
      c.globalAlpha *= 0.4; c.beginPath(); c.moveTo(r.left, y); c.lineTo(r.right, y); c.stroke(); c.globalAlpha /= 0.4
      c.beginPath(); c.arc(r.left + 7 + at * (r.width - 14), y, 7, 0, Math.PI * 2); c.fill()
      return
    }
    this.pen(c, s)
    c.textBaseline = 'middle'
    const left = r.left + px(s.paddingLeft) + px(s.borderLeftWidth), room = r.right - px(s.paddingRight) - left, many = el instanceof HTMLTextAreaElement
    const high = px(s.lineHeight) || px(s.fontSize) * 1.4, lines = ['']
    for (const bit of (el.value || el.placeholder).split(many ? /(?<=\s)/ : /(?<=.)/u)) if (many && lines.at(-1) && c.measureText(lines.at(-1) + bit).width > room) lines.push(bit); else lines[lines.length - 1] += bit
    // What was typed last is what one looks at.
    if (!many) while (el.value && c.measureText(lines[0]).width > room) lines[0] = lines[0].slice(1)
    const shown = many ? lines.slice(-Math.max(1, Math.floor((r.height - px(s.paddingTop)) / high))) : lines, top = many ? r.top + px(s.paddingTop) + px(s.borderTopWidth) + high / 2 : r.top + r.height / 2
    if (!el.value) c.globalAlpha *= 0.6
    shown.forEach((l, i) => c.fillText(l, left, top + i * high))
    if (el !== document.activeElement) return
    c.globalAlpha = 1
    c.fillRect(left + (el.value ? c.measureText(shown.at(-1)!).width : 0) + 1, top + (shown.length - 1) * high - high * 0.4, 2, high * 0.8)
  }

  private drawing(c: CanvasRenderingContext2D, svg: SVGSVGElement, alpha: number) {
    if (getComputedStyle(svg).display === 'none') return
    for (const shape of svg.querySelectorAll<SVGGraphicsElement>(SHAPES)) {
      const m = shape.getScreenCTM(), s = getComputedStyle(shape), p = outline(shape)
      if (!m || s.visibility !== 'visible' || s.display === 'none') continue
      c.save()
      c.transform(m.a, m.b, m.c, m.d, m.e, m.f)
      c.globalAlpha = alpha * Number(s.opacity)
      if (s.fill !== 'none') { c.fillStyle = s.fill; c.fill(p) }
      if (s.stroke !== 'none') { c.strokeStyle = s.stroke; c.lineWidth = px(s.strokeWidth); c.lineCap = s.strokeLinecap as CanvasLineCap; c.stroke(p) }
      c.restore()
    }
  }

  /** What lies at a point of the sheet, 0 to 1 from the lower left. */
  at(uv: { x: number; y: number }) {
    const x = this.box.left + uv.x * this.width, y = this.box.top + (1 - uv.y) * this.height
    return this.spots.findLast((s) => x >= s.left && x <= s.right && y >= s.top && y <= s.bottom)?.el
  }
  hover(el: HTMLElement | undefined) {
    if (el === this.over) return
    this.over?.dispatchEvent(new PointerEvent('pointerout', { bubbles: true }))
    this.over = el
    el?.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }))
    if (el) this.mark.material.color.set(getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#ffffff')
    this.point()
  }
  private point() {
    const s = this.over && this.spots.find((p) => p.el === this.over)
    this.mark.visible = !!s
    if (!s) return
    this.mark.position.set(((s.left + s.right) / 2 - this.box.left) / this.width - 0.5, 0.5 - ((s.top + s.bottom) / 2 - this.box.top) / this.height, 0)
    this.mark.scale.set((s.right - s.left) / this.width, (s.bottom - s.top) / this.height, 1)
  }
  /** Drags the knob of a slider under the ray. One that has its own way with a pointer, as the line of the past, keeps it. */
  slide(el: HTMLInputElement, uv: { x: number }) {
    const clientX = this.box.left + uv.x * this.width, event = (type: string) => new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: 'mouse', clientX })
    if (this.sliding?.el !== el) this.sliding = { el, own: !el.dispatchEvent(event('pointerdown')) }
    else if (this.sliding.own) el.dispatchEvent(event('pointermove'))
    if (this.sliding.own) return
    const r = el.getBoundingClientRect(), k = THREE.MathUtils.clamp((clientX - r.left) / r.width, 0, 1)
    const low = px(el.min), high = el.max === '' ? 100 : Number(el.max)
    // React only hears of a value that was set behind its back.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, String(low + k * (high - low)))
    el.dispatchEvent(new Event('input', { bubbles: true }))
  }
  letGo() {
    if (this.sliding?.own) this.sliding.el.dispatchEvent(new PointerEvent('lostpointercapture', { bubbles: true }))
    this.sliding = undefined
  }
  scroll(by: number) {
    const el = this.el && [this.el, ...this.el.querySelectorAll<HTMLElement>('*')].find((e) => e.scrollHeight > e.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(e).overflowY))
    if (el) { el.scrollTop += by; this.stale = true }
  }
  dispose() {
    this.show(undefined)
    this.mesh.removeFromParent()
    this.mark.geometry.dispose(); this.mark.material.dispose()
    this.mesh.geometry.dispose(); this.mesh.material.map!.dispose(); this.mesh.material.dispose()
  }
}
