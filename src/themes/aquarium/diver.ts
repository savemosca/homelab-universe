import * as THREE from 'three'
import { Solid, type Coat, type P } from './solid.ts'

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d), tube = (a: number, b: number, h: number, n = 7) => new THREE.CylinderGeometry(a, b, h, n), rock = (r: number, n = 0) => new THREE.IcosahedronGeometry(r, n)
const c = (hex: string): Coat => [hex, 0]
const one = <T,>(make: () => T) => { let kept: T | undefined; return () => (kept ??= make()) }

const BRASS = '#d6a461', METAL = '#97643d', LEATHER = '#77402a', DARK = '#252329', CANVAS = '#605748', STEEL = '#91a5a9'
const IRON = '#384449', HEAD: P = [0, 1.91, .69], SKULL = .405, TAU = Math.PI * 2
const ball = (r: number) => new THREE.SphereGeometry(r, 14, 10)

// Each row gives the height, width and depth radii and an optional shift towards the toes.
type Row = [number, number, number, number?]
const shop = () => {
  const s = new Solid(), put = (g: THREE.BufferGeometry, hex: string) => s.add(g, c(hex))
  const profile = (rows: Row[], n: number, colors: string[], place = (g: THREE.BufferGeometry) => g) => {
    const rings = rows.map(([y, w, d, z = 0]) => Array.from({length: n}, (_, i): P => [w*Math.sin(TAU*i/n), y, z+d*Math.cos(TAU*i/n)]))
    const part = new Solid()
    part.fan([...rings[0]].reverse(), c(colors[0]))
    for (let k = 1; k < rings.length; k++) {
      const a = rings[k-1], b = rings[k]
      for (let i = 0; i < n; i++) { const j = (i+1)%n; part.fan([a[i], a[j], b[j], b[i]], c(colors[k-1] ?? colors[0])) }
    }
    part.fan(rings.at(-1)!, c(colors.at(-1)!))
    s.take(place(part.build()), new THREE.Matrix4())
  }
  const pipe = (list: P[], r: number, hex: string, steps = 10, closed = false) =>
    put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(list.map(p => new THREE.Vector3(...p)), closed), steps, r, 5, closed), hex)
  return {s, put, profile, pipe}
}

// Keep the panes and their bezels on the same radial axes.
export const portholes = [-1,1].flatMap(side => [[.36,.46,.075],[.38,-.295,.091],[1.04,.36,.069],[1,-.288,.065]].map(([angle,b,r]) => {
  const a = side*angle, d = SKULL-.003
  return {at: [Math.sin(a)*Math.cos(b)*d, HEAD[1]+Math.sin(b)*d, HEAD[2]+Math.cos(a)*Math.cos(b)*d] as P, r, turn: [-b,a,0] as P}
}))
export const JOINTS = { hip: [.535,1.015,0] as P, shoulder: [.77,1.66,0] as P, drill: [-.36,-.17,.59] as P }
// Build outwards from the socket to keep the elbows clear of the legs.
const upper = (side: number) => {
  const part = shop()
  part.profile([[-.16,.15,.15],[0,.255,.255],[.098,.264,.264],[.12,.285,.285],[.19,.285,.285],[.212,.254,.254],[.43,.245,.245],[.56,.18,.18],[.615,.096,.096]],12,
    [DARK,CANVAS,BRASS,METAL,DARK,CANVAS,CANVAS,CANVAS],g => g.rotateZ(-side*2.03))
  return part
}
export const diver = {
  body: one(() => {
    const {s,put,profile,pipe} = shop(), [,y,z] = HEAD
    profile([[.74,.22,.24],[.91,.46,.39],[1.17,.61,.49],[1.65,.78,.56],[2,.72,.53],[2.28,.53,.42],[2.41,.27,.25]],16,[DARK,CANVAS,IRON,IRON,METAL,METAL])
    profile([[1.09,.6,.43,-.05],[1.12,.64,.46,-.05],[1.2,.66,.48,-.05],[1.22,.63,.47,-.05]],16,[DARK,METAL,BRASS])
    // The breastplate projects beyond the suit so the crest breaks the shoulder line.
    const outline = [[0,2.54],[.23,2.4],[.46,2.16],[.55,1.91],[.51,1.57],[.36,1.25],[.18,1.09],[0,1.05]]
    const rim: P[] = [...outline,...outline.slice(1,-1).reverse().map(([x,h]) => [-x,h])].map(([x,h]) => [x,h,.49-.25*x*x])
    for (let i=0;i<rim.length;i++) {
      const a=rim[i], b=rim[(i+1)%rim.length], back=([x,h]: P): P => [x,h,.18]
      s.tri(b,a,[0,1.76,.56],c(METAL)).fan([a,b,back(b),back(a)],c(LEATHER))
    }
    s.fan(rim.map(([x,h]): P => [x,h,.18]),c(LEATHER))
    pipe(rim,.055,BRASS,28,true)
    pipe(rim.map(([x,h,d]): P => [.88*x,1.76+.89*(h-1.76),d+.023]),.024,DARK,24,true)
    put(ball(SKULL).translate(...HEAD),'#263334')
    for (const {at,r,turn} of portholes) put(new THREE.TorusGeometry(r*1.12,.021,4,9).translate(0,0,-.013).rotateX(turn[0]).rotateY(turn[1]).translate(...at),BRASS)
    // The three bows share the same two pivots. A spine ties them together.
    for (const a of [-.87,0,.87]) pipe(Array.from({length:13},(_,i) => {
      const t = Math.PI*i/12
      return [.55*Math.cos(t),y+.55*Math.sin(t)*Math.sin(a),z+.55*Math.sin(t)*Math.cos(a)] as P
    }),.039,'#69787a',12)
    pipe(Array.from({length:15},(_,i): P => [0,y+.55*Math.sin((i-7)*.293)+(i===14 ? .07 : 0),z+.55*Math.cos((i-7)*.293)]),.038,'#69787a',18)
    for (const side of [-1,1]) {
      put(tube(.105,.11,.32,10).rotateX(Math.PI/2).translate(side*.55,y,.555),METAL)
      put(tube(.095,.095,.085,10).rotateZ(Math.PI/2).translate(side*.596,y,z),IRON)
      put(tube(.066,.066,.055,8).rotateZ(Math.PI/2).translate(side*.651,y,z),BRASS)
      put(tube(.33,.38,.23,12).rotateZ(-side*Math.PI/2).translate(side*.688,1.66,0),METAL)
      for (let i=0;i<6;i++) put(tube(.032,.032,.036,6).rotateZ(Math.PI/2).translate(side*.79,1.66+.306*Math.sin(i*TAU/6),.306*Math.cos(i*TAU/6)),BRASS)
      for (const [x,h] of [[.16,1.19],[.32,1.36]]) put(rock(.038).translate(side*x,h,.502),BRASS)
    }
    put(tube(.09,.1,.09,10).rotateX(Math.PI/2).translate(0,1.315,.54),DARK)
    put(new THREE.TorusGeometry(.082,.019,5,12).translate(0,1.315,.584),BRASS)
    // Lean the tanks into the shoulders. Both sit on a common mounting plate.
    const rack = (g: THREE.BufferGeometry) => g.rotateX(.29).translate(.115,1.71,-.717)
    put(rack(box(.71,.64,.31).translate(-.16,0,.24)),IRON)
    profile([[-.47,.226,.226],[-.444,.274,.274],[-.398,.274,.274],[-.386,.254,.254],[-.085,.254,.254],[-.08,.278,.278],[-.02,.278,.278],[-.01,.254,.254],[.037,.254,.254],[.047,.278,.278],[.107,.278,.278],[.115,.254,.254],[.39,.254,.254],[.4,.28,.28],[.44,.28,.28],[.48,.185,.185]],12,
      [IRON,METAL,BRASS,METAL,DARK,BRASS,DARK,LEATHER,DARK,BRASS,DARK,METAL,DARK,BRASS,METAL],rack)
    put(rack(tube(.042,.05,.31,8).translate(0,.611,0)),BRASS)
    put(rack(new THREE.TorusGeometry(.181,.048,5,14).rotateX(Math.PI/2).translate(0,.72,0)),LEATHER)
    for (const a of [0,Math.PI/2]) put(rack(box(.34,.035,.035).rotateY(a).translate(0,.72,0)),METAL)
    profile([[-.414,.066,.066],[-.37,.132,.132],[-.32,.132,.132],[-.31,.112,.112],[.32,.112,.112],[.33,.132,.132],[.38,.132,.132],[.412,.074,.074]],10,
      [IRON,BRASS,DARK,STEEL,DARK,BRASS,IRON],g => rack(g.translate(-.414,0,0)))
    for (const x of [-.08,.08]) put(rack(tube(.017,.017,.66,5).translate(-.414+x,0,-.075)),IRON)
    pipe([[-.299,1.342,-.829],[-.299,1.2,-.87],[.115,1.16,-.88],[.115,1.32,-.835]],.034,METAL,8)
    return s.build()
  }),
  leg: one(() => {
    const {s,profile,put} = shop()
    // Leave a round seat above the pivot so the suit stays closed through a stride.
    profile([[-.75,.19,.19],[-.65,.264,.26],[-.51,.307,.3,.085],[-.36,.283,.28,.112],[-.17,.304,.3,.055],[0,.285,.28],[.15,.22,.21],[.23,.1,.1]],12,[CANVAS])
    for (const [h,r,z] of [[-.19,.327,.06],[-.415,.316,.104],[-.68,.275,0]]) {
      profile([[h-.04,r-.046,r-.046,z],[h-.025,r,r,z],[h+.024,r,r,z],[h+.04,r-.046,r-.046,z]],12,[DARK,METAL,BRASS])
    }
    profile([[-.06,.142,.142],[.012,.133,.133],[.046,.102,.102]],9,[BRASS,IRON],g => g.rotateX(Math.PI/2).translate(0,-.415,.403))
    profile([[-1.02,.277,.426,.16],[-.99,.29,.44,.16],[-.935,.29,.44,.16],[-.915,.276,.387,.135],[-.86,.267,.37,.129],[-.775,.24,.348,.112],[-.72,.224,.255,.035],[-.65,.221,.218]],14,[DARK,DARK,METAL,LEATHER,LEATHER,LEATHER,LEATHER])
    profile([[-.933,.255,.292,.317],[-.888,.257,.293,.317],[-.803,.227,.259,.316],[-.746,.164,.191,.312],[-.718,.078,.096,.31]],10,[IRON])
    for (const side of [-1,1]) {
      put(box(.045,.18,.114).translate(side*.24,-.789,0),DARK)
      put(box(.055,.078,.152).translate(side*.245,-.741,0),BRASS)
      put(box(.06,.041,.092).translate(side*.249,-.741,0),LEATHER)
    }
    return s.build()
  }),
  arm: one(() => {
    const {s,put,profile} = upper(1)
    const fore = (g: THREE.BufferGeometry) => g.rotateX(.32).rotateZ(.12).translate(.36,-.21,.01)
    profile([[-.14,.165,.165],[0,.255,.25],[.24,.23,.22],[.43,.17,.17],[.53,.168,.168]],10,[CANVAS],g => fore(g.rotateX(Math.PI/2)))
    profile([[.39,.212,.212],[.41,.236,.236],[.49,.236,.236],[.512,.2,.2]],12,[BRASS,METAL,DARK],g => fore(g.rotateX(Math.PI/2)))
    put(fore(new THREE.SphereGeometry(.2,10,6).scale(1.05,.82,1.13).translate(0,0,.62)),LEATHER)
    for (let i=0;i<4;i++) {
      const x=(i-1.5)*.096, reach=.789-.024*(i-1)**2
      profile([[-.127,.032,.04],[-.086,.053,.069,.026],[.062,.056,.075,.038],[.129,.051,.056],[.16,.031,.034,-.04]],7,['#ad6740'],g => fore(g.rotateZ(.18).translate(x,0,reach)))
    }
    put(fore(new THREE.SphereGeometry(.089,8,5).scale(1,.84,1.72).rotateY(.62).translate(-.132,-.104,.707)),LEATHER)
    return s.build()
  }),
  sleeve: one(() => {
    const {s,profile} = upper(-1)
    const [x,y,z] = JOINTS.drill
    profile([[-.73,.168,.16],[-.58,.263,.255],[-.3,.235,.235],[-.225,.31,.31],[-.19,.354,.354],[-.14,.354,.354],[-.12,.33,.33],[-.055,.33,.33],[-.04,.366,.366],[.01,.366,.366],[.034,.33,.33]],14,
      [CANVAS,CANVAS,IRON,METAL,BRASS,DARK,METAL,DARK,BRASS,IRON],g => g.rotateX(Math.PI/2).translate(x,y,z))
    return s.build()
  }),
  drill: one(() => {
    const {s,put} = shop(), length = 1.34, n = 72
    put(new THREE.ConeGeometry(.252,length,14).rotateX(Math.PI/2).translate(0,0,length/2),IRON)
    // Each flight has a bright cutting lip and a dark underside.
    const section = (i: number) => {
      const t = i/n, a = t*TAU*4.25, k = 1-.95*t
      const point = (r: number, dz: number): P => [r*k*Math.cos(a),r*k*Math.sin(a),t*length*.95+dz*k]
      return [point(.208,.025),point(.321,.062),point(.321,.082),point(.208,.145)]
    }
    for (let i=0;i<n;i++) {
      const a=section(i), b=section(i+1)
      for (let j=0;j<3;j++) s.fan([a[j],b[j],b[j+1],a[j+1]],c([DARK,'#d3d5c9',STEEL][j]))
    }
    s.fan(section(0),c(IRON)).fan(section(n).reverse(),c(STEEL))
    return s.build()
  }),
}
