import * as T from 'three'
import { Solid, type P } from './solid.ts'

function one(make: () => T.BufferGeometry) {
  let cached: T.BufferGeometry
  return () => cached ??= make()
}

/** The little keeper of the lighthouse, who looks out of the bathysphere, where it is dry: head, shoulders, a lantern, and a mitten that waves. */
export const girl = one(() => {
  const s = new Solid()
  const skin = '#ffbc89', copper = '#ce4922', rust = '#962821', honey = '#fd7130'
  const ink = '#271729', navy = '#193659', gold = '#ffba13', teal = '#009b9c'
  // Work in thousandths so even the freckles have easy-to-read coordinates.
  function oval(color: string, x: number, y: number, z: number, w: number, h: number, d: number,
                tilt = 0, sides = 8, rows = 4) {
    s.add(new T.SphereGeometry(1, sides, rows).scale(w,h,d).rotateZ(tilt).translate(x,y,z), [color,0])
  }

  // Horizontal slices let the jaw narrow without giving her a pointy chin.
  type Slice = [y: number, width: number, depth: number, z: number, x?: number]
  function stack(color: string | string[], slices: Slice[], count = 10, tilt = 0) {
    const rings = slices.map(([y,w,d,z,x=0]) => Array.from({length: count}, (_,i): P => {
      const a = (i + .5) * 2 * Math.PI / count, u = w * Math.sin(a)
      return [x+u, y+tilt*u, z+d*Math.cos(a)]
    }))
    rings.forEach((ring,k) => {
      const c = typeof color === 'string' ? color : color[k]
      if (!k) s.fan([...ring].reverse(), [c,0])
      else ring.forEach((p,i) => {
        const j = (i+1)%count, below = rings[k-1]
        s.fan([below[i],below[j],ring[j],p], [c,0])
      })
      if (k === rings.length-1) s.fan(ring,[c,0])
    })
    return rings
  }

  const head = stack(skin, [
    [-201,62,65,112],[-173,133,117,99],[-111,198,153,86],[-50,218,162,82],
    [45,221,162,82],[135,201,143,78],[196,135,103,71],[218,64,55,69]
  ],16)
  // Project the paint onto the actual triangles, especially where the cheeks turn away.
  const ray = new T.Ray(new T.Vector3(),new T.Vector3(0,0,-1))
  const facets = head.slice(1).flatMap((ring,k) => ring.flatMap((p,i) => {
    const j = (i+1)%ring.length, a = head[k][i], b = head[k][j]
    return [[a,b,ring[j]],[a,ring[j],p]].map(t => t.map(v => new T.Vector3(...v)))
  }))
  function face(x: number,y: number, offset = 1): P {
    ray.origin.set(x,y,400)
    const hit = new T.Vector3()
    for (const [a,b,c] of facets)
      if (ray.intersectTriangle(a,b,c,true,hit)) return [x,y,hit.z+offset]
    throw Error('Mark outside face')
  }
  // Sink the edges into the skin so the raised colors stay attached in profile.
  function rim(edge: P[], color: string) {
    edge.forEach((p,i) => {
      const q = edge[(i+1)%edge.length]
      s.fan([p,[p[0],p[1],p[2]-16],[q[0],q[1],q[2]-16],q],[color,0])
    })
  }
  function spot(color: string,x: number,y: number,w: number,h: number,rise: number,n=12) {
    const edge = Array.from({length:n},(_,i) => {
      const a = i*2*Math.PI/n
      return face(x+w*Math.cos(a),y+h*Math.sin(a),rise)
    })
    rim(edge,color)
    edge.forEach((p,i) => s.tri(face(x,y,rise+2),p,edge[(i+1)%n],[color,0]))
  }
  for (const side of [-1,1]) {
    const x = side*85
    spot('#ff7b71',side*131,-82,42,23,3)
    for (const [u,v] of [[109,-73],[128,-81],[146,-69]])
      spot('#a84228',side*u,v,5,5,7,5)
    spot('#fff9eb',x,-17,41,48,4,12)
    spot(ink,x-side*4,-14,31,42,8,12)
    spot('#ffffff',x-side*4-10,4,10,11,12,8)
    const lift = side === 1 ? 10 : 0
    strip(rust, [[47,41,50],[73,53,67],[98,54,65],[122,47,51]],5,side,lift)
  }
  // Separate strips preserve the upturned corners of the grin.
  function strip(color: string, bands: number[][], rise: number, side=1, lift=0) {
    const pairs = bands.map(([x,lo,hi]) => [face(side*x,lo+lift,rise), face(side*x,hi+lift,rise)])
    const outline = [...pairs.map(p=>p[0]), ...pairs.map(p=>p[1]).reverse()]
    rim(side>0 ? outline : outline.reverse(),color)
    for (let i=1;i<pairs.length;i++) {
      const [a,b] = pairs[i-1], [c,d] = pairs[i]
      s.fan(side>0 ? [a,c,d,b] : [b,d,c,a],[color,0])
    }
  }
  oval('#ff976e',0,-65,239,17,14,15,0,6,3)
  strip('#64172a',[[-64,-103,-98],[-44,-134,-105],[-22,-150,-108],[0,-154,-109],
    [22,-150,-108],[44,-134,-105],[64,-103,-98]],3)
  strip('#ff6870',[[-32,-141,-139],[-16,-149,-134],[0,-151,-131],[16,-149,-134],[32,-141,-139]],6)
  stack(rust,[[-169,195,97,46],[-96,245,138,39],[84,249,150,42],[181,203,125,61],[233,122,90,65]],14)
  for (const side of [-1,1]) {
    oval(copper,side*209,-5,125,45,144,61,side*.04)
    oval(copper,side*217,-88,99,30,77,43,side*.48,6)
    oval(honey,side*184,62,164,29,100,35,side*.25)
  }
  oval(copper,-65,157,184,139,65,52,.34,10)
  oval(honey,99,149,180,111,58,50,-.45,10)
  // The brim follows the tilt of the cap and grips the crown of the bob.
  stack([navy,navy,'#ffc347',navy,'#24548a',navy],[
    [173,121,99,68,72],[198,134,120,68,72],[216,137,123,68,72],
    [239,150,128,68,72],[275,153,132,68,72],[301,104,97,68,72]
  ],10,-.29)
  oval(gold,83,256,191,24,24,10)
  oval(gold,63,306,70,25,17,25,0,6,3)
  stack(honey,[[193,48,36,81,-93],[253,30,26,80,-103],[304,16,15,83,-143],[317,4,4,85,-181]],6)
  oval(copper,-130,99,187,94,34,32,.69)
  oval(honey,-33,142,213,94,29,30,.56)
  // The hood folds down behind the shoulder line. Leave room for the wall as she turns.
  stack('#e58a10',[[-386,187,86,57],[-275,250,116,70],[-194,232,114,67],[-161,173,104,61]])
  stack(gold,[[-1060,258,122,-122],[-790,249,125,-32],[-610,239,132,88],[-418,244,131,85],[-333,231,123,88],[-271,146,101,83]])
  for (const side of [-1,1]) {
    oval(gold,side*230,-407,104,106,144,106,side*.26)
    oval('#ffdc45',side*152,-284,157,61,103,54,-side*.67)
  }
  for (const y of [-398,-531]) {
    oval(navy,0,y,216,36,36,15)
    oval('#ffdf68',0,y,228,22,22,9)
  }
  const mint = '#74f6d5'
  stack([teal,teal,mint,teal,mint,teal],[
    [-303,131,111,101],[-282,164,130,95],[-264,168,132,95],
    [-229,167,128,95],[-213,158,121,95],[-179,135,105,95]
  ],10,.09)
  stack([teal,teal,mint,teal,mint,teal],[
    [-438,46,19,216,129],[-406,47,19,216,128],[-386,47,20,216,123],
    [-340,45,21,213,110],[-322,44,21,211,102],[-263,37,26,195,77]
  ],6,.22)
  oval(teal,86,-263,200,58,54,46)

  // A bent sleeve keeps the palm clear of her hair in silhouette.
  oval(gold,306,-395,171,90,145,85,-.44)
  stack(['#ffa413',gold,'#ffda40'],[
    [-372,86,78,201,323],[-180,80,74,222,377],[-133,89,80,223,385]
  ],8,.12)
  oval(teal,411,-23,231,85,124,69,-.21,10,6)
  oval(teal,331,-50,245,36,72,44,.77)
  oval(gold,-276,-392,120,98,142,88,.43)
  oval('#ffdb4a',-323,-305,174,86,52,77,.48)
  oval(teal,-343,-266,217,85,72,70)
  oval(teal,-291,-271,267,42,49,39)

  // The bail passes through the fist and meets the shoulders of the lantern.
  const brass = '#ed952e', bronze = '#87441d', light = '#ffffb4'
  const lampX = -366, lampZ = 288
  stack([bronze,bronze,brass,light,brass,bronze,brass],[
    [-559,78,78,lampZ,lampX],[-538,94,94,lampZ,lampX],[-515,82,82,lampZ,lampX],
    [-392,74,74,lampZ,lampX],[-380,95,95,lampZ,lampX],[-345,48,48,lampZ,lampX],
    [-319,33,33,lampZ,lampX]
  ],8)
  for (const side of [-1,1]) {
    const x = lampX + side*68
    s.add(new T.CylinderGeometry(11,11,143,6).translate(x,-455,lampZ+32),[bronze,0])
    s.add(new T.CylinderGeometry(9,9,123,6).rotateZ(side*.36)
      .translate(lampX+side*48,-321,lampZ-17),[brass,0])
  }
  return s.build().scale(.001,.001,.001)
})
