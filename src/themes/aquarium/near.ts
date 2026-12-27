export interface Ball { at: { x: number; y: number; z: number }; r: number }
/** As wide as anybody looks: nobody further away than this is in the way. */
export const REACH = 9

/** Who is near whom, without asking everybody: all are sorted into boxes as wide as anybody looks, so that those next to one's own are enough. */
export class Near<T extends Ball> {
  private boxes = new Map<number, [string, T][]>()
  private at?: number
  private key = (x: number, y: number, z: number) => ((x + 512) * 1024 + (y + 512)) * 1024 + z + 512

  /** Once for each picture, which `now` tells apart. */
  sort(all: Map<string, T>, now: number) {
    if (this.at === now) return
    this.at = now
    for (const b of this.boxes.values()) b.length = 0
    for (const [name, b] of all) {
      const key = this.key(Math.floor(b.at.x / REACH), Math.floor(b.at.y / REACH), Math.floor(b.at.z / REACH)), box = this.boxes.get(key)
      if (box) box.push([name, b]); else this.boxes.set(key, [[name, b]])
    }
  }
  each(p: { x: number; y: number; z: number }, tell: (name: string, b: T) => void) {
    const x = Math.floor(p.x / REACH), y = Math.floor(p.y / REACH), z = Math.floor(p.z / REACH)
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) { const box = this.boxes.get(this.key(x + i, y + j, z + k)); if (box) for (const [name, b] of box) tell(name, b) }
  }
}
