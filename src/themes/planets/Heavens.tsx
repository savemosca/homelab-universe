import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { flow, whereAt, type Space } from '../../core/space.ts'
import { aligned, birthdays, lasts, showerOn, useSky, type SkyKind } from '../../core/sky.ts'
import { reducedMotion, useStore } from '../../core/store.ts'
import { glowTexture } from './materials.ts'

/** Everything here is as far as the stars: planets and names always pass in front. */
const FAR = 1300
const plane = new THREE.PlaneGeometry(1, 1)
const v = new THREE.Vector3(), w = new THREE.Vector3(), basis = new THREE.Matrix4()
const smooth = THREE.MathUtils.smoothstep, lerp = THREE.MathUtils.lerp

const glow = (fragment: string) => new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uPower: { value: 0 }, uColor: { value: new THREE.Color('#ffffff') } },
  vertexShader: 'varying vec2 vP;void main(){vP=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform float uTime,uPower;uniform vec3 uColor;varying vec2 vP;
    float sq(float x){return x*x;}
    float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    void main(){vec3 c=vec3(0.);${fragment}gl_FragColor=vec4(max(vec3(0.),c)*uPower,1.);
#include <colorspace_fragment>
}`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
})
function useGlow(fragment: string) {
  const material = useMemo(() => glow(fragment), [fragment])
  useEffect(() => () => material.dispose(), [material])
  return material
}

/** Direction of a place on the window, -1 to 1 both ways. */
const towards = (x: number, y: number, camera: THREE.Camera, out: THREE.Vector3) => out.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize()
/** Puts a flat picture in the sky, its x axis along `along`. */
function hang(mesh: THREE.Mesh, dir: THREE.Vector3, along: THREE.Vector3, width: number, height: number) {
  const z = dir.clone().negate(), x = along.clone().addScaledVector(z, -along.dot(z)).normalize(), y = new THREE.Vector3().crossVectors(z, x)
  mesh.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z))
  mesh.position.copy(dir).multiplyScalar(FAR)
  mesh.scale.set(width, height, 1)
}

/** The gas tail points straight away from the star, whatever the way the comet goes; the dust lags behind and bends. */
const COMET = `float x=(vP.x+.86)/1.86,y=vP.y;float head=length(vec2((vP.x+.86)*3.2,y));
  c+=vec3(.75,.95,1.)*(exp(-head*26.)*3.+exp(-head*7.)*.55);
  if(x>0.){float ion=exp(-abs(y)/(.012+x*.05))*exp(-x*2.4)*(.65+.35*n(vec2(x*16.-uTime*1.6,y*20.)));c+=vec3(.25,.6,1.)*ion*.85;
  float bend=y-x*x*.75;float dust=exp(-sq(bend/(.03+x*.2)))*exp(-x*3.2)*smoothstep(0.,.04,x);c+=vec3(1.,.8,.52)*dust*.55*(.8+.2*n(vec2(x*9.,bend*26.)));}`
function Comet({ age }: { age: () => number }) {
  const material = useGlow(COMET), mesh = useRef<THREE.Mesh>(null), camera = useThree((s) => s.camera)
  const path = useMemo(() => { const y = 0.72 + Math.random() * 0.15; return [towards(1.25, y - 0.1, camera, new THREE.Vector3()), towards(-0.8, y - Math.random() * 0.12, camera, new THREE.Vector3())] }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useFrame(({ clock }) => {
    const p = age() / lasts.comet
    if (!mesh.current) return
    v.lerpVectors(path[0], path[1], p).normalize()
    // The star stands at the origin.
    w.copy(camera.position).negate().normalize()
    hang(mesh.current, v, v.clone().sub(w), 330, 150)
    material.uniforms.uTime.value = clock.elapsedTime
    material.uniforms.uPower.value = smooth(p, 0, 0.12) * (1 - smooth(p, 0.82, 1))
  })
  return <mesh ref={mesh} geometry={plane} material={material} raycast={() => null} frustumCulled={false} />
}

/** A flash with the cross of a telescope, and the shell it leaves. */
const NOVA = `float r=length(vP),t=uTime;float flash=exp(-t*.42)*smoothstep(0.,.5,t);
  float cross=exp(-abs(vP.x)*70.)*exp(-abs(vP.y)*5.)+exp(-abs(vP.y)*70.)*exp(-abs(vP.x)*5.);
  c+=mix(vec3(1.),uColor,.45)*(exp(-r*34.)*3.2+exp(-r*8.)*.5+cross*.9)*flash;
  float R=.1+.62*(1.-exp(-t*.16)),a=atan(vP.y,vP.x);float shell=exp(-sq((r-R*(.93+.14*n(vec2(a*2.2,3.))))/(.03+R*.06)));
  c+=mix(uColor*vec3(1.,.75,.5),vec3(.3,.45,1.),smoothstep(.2,.7,r))*shell*(.4+.6*n(vec2(a*7.,r*12.)))*smoothstep(.6,2.5,t)*exp(-t*.2)*.75;`
function Nova({ age, color }: { age: () => number; color: string }) {
  const material = useGlow(NOVA), mesh = useRef<THREE.Mesh>(null), camera = useThree((s) => s.camera)
  const dir = useMemo(() => towards(0.02 + Math.random() * 0.75, 0.5 + Math.random() * 0.3, camera, new THREE.Vector3()), []) // eslint-disable-line react-hooks/exhaustive-deps
  useFrame(() => {
    if (!mesh.current) return
    const t = age()
    hang(mesh.current, dir, w.set(1, 0, 0), 190, 190)
    material.uniforms.uColor.value.set(color)
    material.uniforms.uTime.value = t
    material.uniforms.uPower.value = 1 - smooth(t, lasts.nova - 3, lasts.nova)
  })
  return <mesh ref={mesh} geometry={plane} material={material} raycast={() => null} frustumCulled={false} />
}

const STREAK = 'float x=vP.x*.5+.5;c+=mix(vec3(.55,.8,1.),vec3(1.),x)*exp(-abs(vP.y)*(5.+30.*(1.-x)))*pow(x,2.5)*(1.-smoothstep(.97,1.,x))*1.6;'
/** Shooting stars: now and then one, and many on the nights of a shower, all from the same point of the sky. */
function Meteors({ often }: { often: number }) {
  const material = useGlow(STREAK), mesh = useRef<THREE.Mesh>(null), camera = useThree((s) => s.camera)
  const next = useRef(-1), run = useRef({ start: -9, from: new THREE.Vector3(), to: new THREE.Vector3(), time: 0.7 })
  useFrame(({ clock }) => {
    const now = clock.elapsedTime, m = run.current
    if (next.current < 0) next.current = now + often * (0.3 + Math.random())
    if (now > next.current) {
      next.current = now + often * (0.4 + Math.random() * 1.2)
      const a = Math.random() * Math.PI * 2, r = 0.3 + Math.random() * 0.5, s = 0.25 + Math.random() * 0.3, x = 0.55 + Math.cos(a) * r, y = 0.6 + Math.sin(a) * r
      towards(x, y, camera, m.from)
      towards(x + Math.cos(a) * s, y + Math.sin(a) * s, camera, m.to)
      m.start = now
      m.time = 0.45 + Math.random() * 0.5
    }
    const p = (now - m.start) / m.time
    if (!mesh.current) return
    mesh.current.visible = p < 1
    if (p >= 1) return
    v.lerpVectors(m.from, m.to, p).normalize()
    hang(mesh.current, v, w.subVectors(m.to, m.from), 90, 5)
    material.uniforms.uPower.value = Math.sin(p * Math.PI)
  })
  return <mesh ref={mesh} geometry={plane} material={material} visible={false} raycast={() => null} frustumCulled={false} />
}

const GALAXY = `float r=length(vP),a=atan(vP.y,vP.x);float arms=.5+.5*cos(a*2.-log(r+.02)*5.);float dust=n(vP*9.+3.);
  c+=mix(vec3(1.,.86,.66),uColor,smoothstep(0.,.5,r))*(exp(-r*13.)*1.1+exp(-r*4.2)*sq(arms)*(.35+.65*dust)*.6)*(1.-smoothstep(.6,1.,r));`
const galaxies: [THREE.Vector3Tuple, number, number, number, string][] = [[[0.34, -0.62, -0.72], 88, 34, 0.5, '#8fb4ff'], [[-0.12, -0.9, -0.42], 52, 40, 2.1, '#c7a4ff'], [[0.75, -0.55, -0.4], 46, 13, -0.6, '#9fe0ff'], [[-0.7, -0.6, -0.4], 60, 26, 1.2, '#ffb6d0']]
/** Other galaxies, small and faint. They keep their places. */
function Galaxies() {
  const material = useGlow(GALAXY), all = useRef<THREE.Group>(null)
  useEffect(() => {
    material.uniforms.uPower.value = 0.6
    material.uniforms.uColor.value.set('#a9bcff')
    all.current?.children.forEach((m, i) => { const [d, width, height, turn] = galaxies[i]; v.set(...d).normalize(); hang(m as THREE.Mesh, v.clone(), w.set(Math.cos(turn), 0, Math.sin(turn)), width, height) })
  }, [material])
  return <group ref={all}>{galaxies.map((_, i) => <mesh key={i} geometry={plane} material={material} raycast={() => null} />)}</group>
}

/** Three orbits in one line, as seen from the star. */
function Alignment({ ids, space, age }: { ids: string[]; space: Space; age: () => number }) {
  const line = useMemo(() => new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0), glow('float x=vP.x*.5+.5;c+=vec3(1.,.82,.5)*(exp(-abs(vP.y)*14.)*1.1+exp(-abs(vP.y)*4.)*.25)*smoothstep(0.,.06,x)*(1.-smoothstep(.7,1.,x))*(1.-smoothstep(uTime-.15,uTime,x));')), [])
  useEffect(() => () => { line.geometry.dispose(); (line.material as THREE.Material).dispose() }, [line])
  useFrame(() => {
    const at = ids.map((id) => space.planets.get(id)).filter((p) => !!p).map((p) => whereAt(p, flow.time))
    if (!at.length) return
    const sum = at.reduce((s, p) => { const d = Math.hypot(p.x, p.z); return { x: s.x + p.x / d, z: s.z + p.z / d } }, { x: 0, z: 0 }), t = age(), u = (line.material as THREE.ShaderMaterial).uniforms
    line.rotation.y = -Math.atan2(sum.z, sum.x)
    line.scale.set(Math.max(...at.map((p) => Math.hypot(p.x, p.z))) + 5, 1, 1.1)
    u.uTime.value = lerp(0, 1.2, Math.min(1, t / 2))
    u.uPower.value = 1 - smooth(t, lasts.alignment - 3, lasts.alignment)
  })
  return <primitive object={line} raycast={() => null} />
}

/** Between the star and the first orbit, too small for most telescopes. */
function Teapot({ space }: { space: Space }) {
  const all = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const t = reducedMotion() ? 1 : clock.elapsedTime, a = 2 - t * 0.045, r = space.sun * 1.75
    all.current?.position.set(Math.cos(a) * r, 0.7, Math.sin(a) * r)
    all.current?.rotation.set(t * 0.3, t * 0.4, 0.3)
  })
  return (
    <group ref={all} scale={0.13} onClick={(e) => { e.stopPropagation(); useSky.getState().say('A teapot. Nobody would have believed you.') }}>
      <mesh scale={[1.1, 0.85, 1.1]}><sphereGeometry args={[1, 14, 10]} /><meshStandardMaterial color="#fbf8f0" roughness={0.3} /></mesh>
      <mesh position={[1.35, 0.25, 0]} rotation={[0, 0, -0.9]}><cylinderGeometry args={[0.1, 0.26, 1, 8]} /><meshStandardMaterial color="#fbf8f0" roughness={0.3} /></mesh>
      <mesh position={[-1.05, 0.05, 0]} rotation={[0, 0, Math.PI / 2]}><torusGeometry args={[0.5, 0.11, 6, 12, Math.PI]} /><meshStandardMaterial color="#fbf8f0" roughness={0.3} /></mesh>
      <mesh position={[0, 0.95, 0]}><sphereGeometry args={[0.18, 8, 6]} /><meshStandardMaterial color="#4a7fd0" /></mesh>
    </group>
  )
}

/** An old probe on its way out: dish to the star, long boom, and a light that still blinks. */
function Probe({ space, age }: { space: Space; age: () => number }) {
  const all = useRef<THREE.Group>(null), lamp = useRef<THREE.Sprite>(null)
  const path = useMemo(() => { const side = Math.random() < 0.5 ? -1 : 1, { x, z } = space.half; return [new THREE.Vector3(side * x * 0.12, 4, z * 0.38), new THREE.Vector3(side * x * 1.3, 9, z * 1.02)] }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useFrame(() => {
    const t = age(), p = t / lasts.probe
    if (!all.current) return
    all.current.position.lerpVectors(path[0], path[1], p)
    // The dish looks back at the star.
    all.current.lookAt(0, 0, 0)
    all.current.rotateZ(t * 0.12)
    all.current.scale.setScalar(1.05 * smooth(p, 0, 0.06) * (1 - smooth(p, 0.94, 1)) + 1e-4)
    if (lamp.current) lamp.current.material.opacity = t % 2.4 < 0.16 ? 1 : 0
  })
  return (
    <group ref={all}>
      <mesh visible={false} onClick={(e) => { e.stopPropagation(); useSky.getState().say('Still sending, after all these years.') }}><sphereGeometry args={[1.6, 8, 6]} /></mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.3]} raycast={() => null}><cylinderGeometry args={[0.72, 0.12, 0.26, 20, 1, true]} /><meshStandardMaterial color="#f2efe6" roughness={0.6} side={THREE.DoubleSide} /></mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} raycast={() => null}><cylinderGeometry args={[0.26, 0.26, 0.24, 10]} /><meshStandardMaterial color="#b58a3c" metalness={0.6} roughness={0.35} /></mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.15]} raycast={() => null}><cylinderGeometry args={[0.12, 0.12, 0.1, 6]} /><meshStandardMaterial color="#b58a3c" metalness={0.6} roughness={0.35} /></mesh>
      <mesh position={[1.35, 0, -0.05]} raycast={() => null}><boxGeometry args={[2.3, 0.025, 0.025]} /><meshStandardMaterial color="#cfd3d8" /></mesh>
      <mesh position={[-0.6, 0.12, -0.05]} rotation={[0, 0, -0.2]} raycast={() => null}><boxGeometry args={[0.9, 0.05, 0.05]} /><meshStandardMaterial color="#8c9097" /></mesh>
      <mesh position={[-1.1, 0.22, -0.05]} rotation={[0, 0, Math.PI / 2 - 0.2]} raycast={() => null}><cylinderGeometry args={[0.09, 0.09, 0.42, 8]} /><meshStandardMaterial color="#3c3f45" /></mesh>
      <sprite ref={lamp} position={[2.5, 0, -0.05]} scale={0.55} raycast={() => null}><spriteMaterial map={glowTexture()} color="#ff5a4a" transparent depthWrite={false} blending={THREE.AdditiveBlending} /></sprite>
    </group>
  )
}

const FLARE = `float r=length(vP-vec2(0.,-.55)),a=atan(vP.x,vP.y+.55);float R=.62*uTime;
  float loop=exp(-sq((r-R)/(.035+.05*n(vec2(a*3.,uTime*3.)))))*(1.-smoothstep(1.2,1.75,abs(a)));
  c+=mix(vec3(1.,.35,.08),vec3(1.,.85,.5),loop)*loop*(.55+.75*n(vec2(a*6.-uTime*5.,r*8.)));`
/** From time to time the star throws up an arch of fire. The harder the nodes work, the more often. */
export function Flares({ radius }: { radius: number }) {
  const material = useGlow(FLARE), all = useRef<THREE.Group>(null), arch = useRef<THREE.Mesh>(null)
  const nodes = useStore((s) => s.view.boards).flatMap((b) => b.machine?.cpuRatio ?? []), load = nodes.reduce((a, b) => a + b, 0) / Math.max(1, nodes.length)
  const run = useRef({ start: -99, next: -1, angle: 0, size: 1 })
  useFrame(({ clock, camera }) => {
    const now = clock.elapsedTime, f = run.current
    if (!all.current || !arch.current) return
    if (f.next < 0) f.next = now + 12
    if (now > f.next && !reducedMotion()) { f.start = now; f.next = now + (30 + Math.random() * 70) / (1 + load * 3); f.angle = Math.random() * Math.PI * 2; f.size = 0.7 + Math.random() * 0.6 }
    const p = (now - f.start) / 9
    arch.current.visible = p < 1
    if (p >= 1) return
    all.current.quaternion.copy(camera.quaternion)
    arch.current.position.set(Math.cos(f.angle) * radius * 1.24, Math.sin(f.angle) * radius * 1.24, 0)
    arch.current.rotation.z = f.angle - Math.PI / 2
    arch.current.scale.setScalar(radius * f.size)
    material.uniforms.uTime.value = 0.35 + 0.75 * smooth(p, 0, 0.7)
    material.uniforms.uPower.value = smooth(p, 0, 0.2) * (1 - smooth(p, 0.55, 1)) * 1.3
  })
  return <group ref={all}><mesh ref={arch} geometry={plane} material={material} visible={false} raycast={() => null} /></group>
}

/** A constellation that grows by a star for every ten days without a break in the readings, and is whole at a hundred. */
const CROWN = [[-1, 0.05], [-0.86, 0.55], [-0.55, 0.2], [-0.3, 0.75], [0, 0.3], [0.3, 0.8], [0.55, 0.2], [0.86, 0.6], [1, 0.05], [0, -0.35]]
function Crown() {
  const stars = useStore((s) => Math.min(10, Math.floor((s.universe?.streakDays ?? 0) / 10))), group = useRef<THREE.Group>(null)
  const lines = useMemo(() => new THREE.Line(new THREE.BufferGeometry().setFromPoints(CROWN.slice(0, stars).map(([x, y]) => new THREE.Vector3(x, y, 0))), new THREE.LineBasicMaterial({ color: '#8fa8d8', transparent: true, opacity: 0.35, depthWrite: false })), [stars])
  useEffect(() => () => { lines.geometry.dispose(); lines.material.dispose() }, [lines])
  useFrame(({ camera }) => {
    if (!group.current) return
    towards(-0.2, 0.8, camera, v)
    group.current.position.copy(v).multiplyScalar(FAR); group.current.quaternion.copy(camera.quaternion)
  })
  return stars > 0 ? (
    <group ref={group} scale={62}>
      {CROWN.slice(0, stars).map(([x, y], i) => <sprite key={i} position={[x, y, 0]} scale={i % 3 ? 0.11 : 0.16} raycast={() => null}><spriteMaterial map={glowTexture()} color="#fff1c4" transparent depthWrite={false} blending={THREE.AdditiveBlending} /></sprite>)}
      <primitive object={lines} />
    </group>
  ) : null
}

/** For a look at any of them: add `?sky=comet` (or nova, alignment, probe, shower, ward, cargo) to the address. */
const asked = new URLSearchParams(location.search).get('sky') as SkyKind | null

export function Heavens({ space, overview }: { space: Space; overview: boolean }) {
  const event = useSky((s) => s.event), { add, end } = useSky.getState()
  const names = useStore((s) => s.view.boards), calm = useStore((s) => s.phase !== 'intro' && !s.impact)
  const sky = useRef<THREE.Group>(null), clock = useThree((s) => s.clock)
  const start = useRef(0), id = useRef(0), next = useRef({ probe: -1, line: -1, ask: 4, party: 40 })
  if (event && id.current !== event.id) { id.current = event.id; start.current = clock.elapsedTime }
  const age = () => clock.elapsedTime - start.current
  // Another theme shows none of this: do not keep it for later.
  useEffect(() => () => useSky.setState({ event: undefined, queue: [] }), [])
  const shower = useMemo(() => showerOn(new Date()), [])
  const lined = (loose = false) => {
    const rings = space.orbits.map((o) => o.a), list = [...space.planets].flatMap(([pid, p]) => { if (!p.orbit) return []; const at = whereAt(p, flow.time); return [{ id: pid, ring: rings.indexOf(p.orbit.track.a), angle: Math.atan2(at.z, at.x) }] })
    return aligned(list, loose ? 1.2 : 0.05)
  }
  const line = (ids: string[]) => add({ kind: 'alignment', ids, text: `Alignment: ${ids.map((i) => names.find((b) => b.id === i)).map((b) => (b?.kind === 'node' ? b.name.split(' ').pop() : b?.name)).join(', ')}` })
  useFrame(({ camera }) => {
    sky.current?.position.copy(camera.position)
    const now = clock.elapsedTime, n = next.current
    if (event && age() > lasts[event.kind]) end(event.id)
    if (reducedMotion() || !calm) return
    if (n.probe < 0) { n.probe = now + 420 + Math.random() * 600; n.line = now + 30 }
    if (asked && n.ask && now > n.ask) {
      n.ask = 0
      if (asked === 'alignment') { const ids = lined(true); if (ids) line(ids) }
      else if (asked in lasts) add({ kind: asked, color: '#ffd9a0', text: { comet: 'Comet', nova: 'Nova', probe: 'A probe on its way out', shower: 'Shooting stars', note: 'Hello', ward: '3 attacks turned away', cargo: 'A new version arrives' }[asked],
        bodyId: asked === 'ward' ? useStore.getState().universe?.shield?.bodyId : asked === 'cargo' ? (names.find((b) => b.id === useStore.getState().focus.boardId) ?? names.find((b) => b.kind === 'node' && b.tiles.length))?.tiles[0]?.body.id : undefined, count: 3 })
    }
    if (event || !overview) return
    if (n.party && now > n.party) {
      n.party = 0
      const u = useStore.getState().universe
      for (const { body, years } of u ? birthdays(u, new Date()).slice(0, 2) : []) add({ kind: 'nova', color: '#ff9ade', bodyId: body.id, text: `${body.name} is ${years} ${years === 1 ? 'year' : 'years'} old today` })
      return
    }
    if (now > n.probe) { n.probe = now + 900 + Math.random() * 900; add({ kind: 'probe', text: 'A probe on its way out' }) }
    else if (now > n.line) { n.line = now + 1; const ids = lined(); if (ids) { n.line = now + 480; line(ids) } }
  })
  if (reducedMotion()) return <group ref={sky}><Galaxies /></group>
  return (
    <>
      <group ref={sky}>
        <Galaxies />
        <Crown />
        <Meteors key={String(event?.kind === 'shower')} often={event?.kind === 'shower' ? 0.9 : shower ? 7 : 75} />
        {event?.kind === 'comet' && <Comet key={event.id} age={age} />}
        {event?.kind === 'nova' && <Nova key={event.id} age={age} color={event.color ?? '#ffd9a0'} />}
      </group>
      {overview && calm && <Teapot space={space} />}
      {event?.kind === 'alignment' && overview && <Alignment key={event.id} ids={event.ids!} space={space} age={age} />}
      {event?.kind === 'probe' && overview && <Probe key={event.id} space={space} age={age} />}
    </>
  )
}
