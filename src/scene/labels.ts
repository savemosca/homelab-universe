import * as THREE from 'three'

const PX = 72
const PAPER = '#fbf8f0', INK = '#0c1210'

/** Dark or light lettering, whichever reads better on the block. */
function inkOn(color: string): string {
  const c = new THREE.Color(color)
  return c.r * 0.3 + c.g * 0.6 + c.b * 0.1 > 0.16 ? INK : PAPER
}

const icons = new Map<string, Promise<HTMLImageElement | undefined>>()
function loadIcon(url: string) {
  let icon = icons.get(url)
  if (!icon) {
    icon = new Promise((resolve) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => resolve(undefined)
      img.src = url
    })
    icons.set(url, icon)
  }
  return icon
}

function wrap(c: CanvasRenderingContext2D, text: string, width: number, lines: number): string[] {
  const out: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word
    if (line && c.measureText(next).width > width) { out.push(line); line = word } else line = next
  }
  out.push(line)
  if (out.length > lines) { out.length = lines; out[lines - 1] += '…' }
  return out
}

/**
 * What is printed on top of a block: the icon on a paper sticker, and the name
 * where there is room. Drawn at the block's own proportions, so nothing stretches.
 */
export function printTop(w: number, d: number, name: string, icon: string | undefined, color: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  const W = (canvas.width = Math.max(48, Math.round(w * PX))), H = (canvas.height = Math.max(48, Math.round(d * PX)))
  const c = canvas.getContext('2d')!
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  let gone = false
  texture.addEventListener('dispose', () => { gone = true })

  const draw = (img?: HTMLImageElement) => {
    c.clearRect(0, 0, W, H)
    const pad = Math.min(W, H) * 0.12
    const wide = W > H * 1.5
    const roomForName = W > 92 && H > 62
    let size = Math.min(W, H) - pad * 2
    if (roomForName) size = Math.min(wide ? H - pad * 2 : H * 0.5, W * (wide ? 0.36 : 0.6), 132)
    const nameSize = Math.max(15, Math.min(30, (wide ? W - size - pad * 3 : W - pad * 2) / 6.2, H * 0.2))
    c.font = `700 ${nameSize}px 'Figtree Variable', system-ui, sans-serif`
    const lines = roomForName ? wrap(c, name, wide ? W - size - pad * 3 : W - pad * 2, H > 150 && !wide ? 2 : wide ? 3 : 1) : []
    const block = lines.length * nameSize * 1.1
    const x = wide && roomForName ? pad : (W - size) / 2
    const y = wide || !roomForName ? (H - size) / 2 : (H - size - block - pad * 0.5) / 2

    if (img) {
      c.fillStyle = PAPER
      c.beginPath(); c.roundRect(x, y, size, size, size * 0.2); c.fill()
      const inner = size * 0.76, k = Math.min(inner / (img.naturalWidth || inner), inner / (img.naturalHeight || inner))
      const iw = (img.naturalWidth || inner) * k, ih = (img.naturalHeight || inner) * k
      c.drawImage(img, x + (size - iw) / 2, y + (size - ih) / 2, iw, ih)
    } else if (!lines.length || size > 60) {
      c.fillStyle = `${inkOn(color)}26`
      c.beginPath(); c.roundRect(x, y, size, size, size * 0.2); c.fill()
      c.fillStyle = inkOn(color)
      c.font = `800 ${size * 0.6}px 'Figtree Variable', system-ui, sans-serif`
      c.textAlign = 'center'; c.textBaseline = 'middle'
      c.fillText(name[0].toUpperCase(), x + size / 2, y + size * 0.54)
    }
    c.font = `700 ${nameSize}px 'Figtree Variable', system-ui, sans-serif`
    c.fillStyle = inkOn(color)
    c.textBaseline = 'top'
    c.textAlign = wide ? 'left' : 'center'
    lines.forEach((l, i) => {
      if (wide) c.fillText(l, x + size + pad, (H - block) / 2 + i * nameSize * 1.1, W - size - pad * 2.4)
      else c.fillText(l, W / 2, y + size + pad * 0.5 + i * nameSize * 1.1, W - pad)
    })
    texture.needsUpdate = true
  }
  draw()
  if (icon) void loadIcon(icon).then((img) => { if (img && !gone) draw(img) })
  return texture
}
