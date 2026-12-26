import * as THREE from 'three'

const PX = 84
const PAPER = '#fbf8f0', DARK = '#2a3550'
const FONT = "'Figtree Variable', system-ui, sans-serif"

const icons = new Map<string, Promise<HTMLImageElement | undefined>>()
function loadIcon(url: string) {
  let icon = icons.get(url)
  if (!icon) {
    icon = new Promise((resolve) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => { icons.delete(url); resolve(undefined) }
      img.src = url
    })
    icons.set(url, icon)
  }
  return icon
}

/** The largest size at which the whole name fits, on up to `rows` lines; names are never cut. */
function fit(c: CanvasRenderingContext2D, name: string, w: number, h: number, max: number, rows: number) {
  const words = name.split(' ')
  for (let size = max; size >= 13; size -= 1) {
    c.font = `700 ${size}px ${FONT}`
    const lines = ['']
    for (const word of words) {
      const last = lines[lines.length - 1], next = last ? `${last} ${word}` : word
      if (last && c.measureText(next).width > w) lines.push(word)
      else lines[lines.length - 1] = next
    }
    if (lines.length <= rows && lines.length * size * 1.12 <= h && lines.every((l) => c.measureText(l).width <= w)) return { size, lines }
  }
}

/**
 * What is printed on a roof: the icon on a paper sticker with the name when it fits whole,
 * or else the icon or the initial alone. Drawn at the roof's own proportions.
 */
export function printTop(w: number, d: number, name: string, icon: string | undefined, ink: string, sharp = 1, badge?: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  const W = Math.max(48, Math.round(w * PX)), H = Math.max(48, Math.round(d * PX))
  canvas.width = W * sharp; canvas.height = H * sharp
  const c = canvas.getContext('2d')!
  c.scale(sharp, sharp)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  let gone = false
  texture.addEventListener('dispose', () => { gone = true })
  const pad = Math.max(8, Math.min(W, H) * 0.11)

  const text = (f: { size: number; lines: string[] }, x: number, y: number, align: CanvasTextAlign) => {
    c.font = `700 ${f.size}px ${FONT}`
    c.fillStyle = ink; c.textAlign = align; c.textBaseline = 'middle'
    f.lines.forEach((l, i) => c.fillText(l, x, y + (i - (f.lines.length - 1) / 2) * f.size * 1.12))
  }
  const draw = (img?: HTMLImageElement, mark?: HTMLImageElement) => {
    c.clearRect(0, 0, W, H)
    if (!img) {
      const f = fit(c, name, W - pad * 2, H - pad * 2, 34, 3)
      if (f) text(f, W / 2, H / 2, 'center')
      else { c.font = `800 ${Math.min(W, H) * 0.56}px ${FONT}`; c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(name[0].toUpperCase(), W / 2, H * 0.53) }
    } else {
      const wide = W > H * 1.45
      let size = Math.min(W, H) - pad * 2, x = (W - size) / 2, y = (H - size) / 2
      if (wide) {
        const s = Math.min(size, W * 0.34, 130), f = fit(c, name, W - s - pad * 3, H - pad * 2, 32, 3)
        if (f) { size = s; x = pad; y = (H - s) / 2; text(f, x + s + pad, H / 2, 'left') }
      } else {
        const s = Math.min(H * 0.5, W * 0.62, 140), f = fit(c, name, W - pad * 1.6, H - s - pad * 2.4, 32, 2)
        if (f) {
          const block = f.lines.length * f.size * 1.12
          size = s; x = (W - s) / 2; y = (H - s - block - pad * 0.6) / 2
          text(f, W / 2, y + s + pad * 0.6 + block / 2, 'center')
        }
      }
      size = Math.min(size, 150); if (!wide || x !== pad) x = (W - size) / 2
      c.fillStyle = icon?.endsWith('on=dark') ? DARK : PAPER
      c.beginPath(); c.roundRect(x, y, size, size, size * 0.22); c.fill()
      const inner = size * 0.74, k = Math.min(inner / (img.naturalWidth || inner), inner / (img.naturalHeight || inner))
      const iw = (img.naturalWidth || inner) * k, ih = (img.naturalHeight || inner) * k
      c.drawImage(img, x + (size - iw) / 2, y + (size - ih) / 2, iw, ih)
      if (mark) {
        // What this part of the product does, on the corner of the sticker.
        const r = size * 0.24, cx = x + size - r * 0.8, cy = y + size - r * 0.8
        const m = Math.min(r * 1.8 / (mark.naturalWidth || 1), r * 1.8 / (mark.naturalHeight || 1)), mw = (mark.naturalWidth || 1) * m, mh = (mark.naturalHeight || 1) * m
        c.fillStyle = PAPER
        c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fill()
        c.drawImage(mark, cx - mw / 2, cy - mh / 2, mw, mh)
      }
    }
    texture.needsUpdate = true
  }
  draw()
  if (icon) void Promise.all([loadIcon(icon), badge ? loadIcon(badge) : undefined]).then(([img, mark]) => { if (img && !gone) draw(img, mark) })
  void document.fonts.load(`700 20px 'Figtree Variable'`).then(() => { if (!gone && !icon) draw() })
  return texture
}
