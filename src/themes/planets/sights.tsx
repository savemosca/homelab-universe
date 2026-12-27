import { Billboard } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { waterMaterial } from './materials.ts'
import type { Body } from '../../../shared/universe.ts'
import type { World } from './worlds.ts'
import { detail } from '../../core/detail.ts'
import { flowing } from '../../../shared/rules/pulse.ts'
import type { Country } from './planet.ts'
import { grid } from './territory.ts'
import { fbm, hash, seeded } from '../../../shared/rules/random.ts'
import { reducedMotion } from '../../core/store.ts'

/** More networks than this share the last bands. */
const BANDS = 32

/** Sights of the sky. Each means one thing, so most planets have none. */

const useDispose = <T extends { dispose(): void }>(thing: T): T => {
  useEffect(() => () => thing.dispose(), [thing])
  return thing
}
const vertex = 'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}'

let moonShape: THREE.BufferGeometry | undefined
function moon() {
  if (moonShape) return moonShape
  const g = new THREE.IcosahedronGeometry(1, 14), p = g.getAttribute('position'), v = new THREE.Vector3(), colors = new Float32Array(p.count * 3), c = new THREE.Color(), random = seeded(41)
  const craters = Array.from({ length: 26 }, (_, i) => ({ at: new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize(), size: i < 5 ? 0.3 + random() * 0.16 : 0.09 + random() * 0.13 }))
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize()
    // Dark seas, and craters with a sunken floor and a bright rim.
    const sea = Math.max(0, Math.min(1, (0.5 - fbm(v.x * 1.6 + 4, v.y * 1.6, v.z * 1.6, 77)) * 5))
    let high = 1 + (fbm(v.x * 6, v.y * 6, v.z * 6, 12) - 0.5) * 0.05 - sea * 0.015, shade = 0.92 - sea * 0.42
    for (const { at, size } of craters) {
      const d = v.angleTo(at) / size
      if (d < 1) { high -= size * 0.2 * (1 - d ** 4); shade *= 0.8 } else if (d < 1.35) { const rim = 1 - (d - 1) / 0.35; high += size * 0.09 * rim; shade += 0.16 * rim }
    }
    c.set('#e9e4d8').multiplyScalar(Math.min(1.1, shade)).toArray(colors, i * 3)
    p.setXYZ(i, v.x * high, v.y * high, v.z * high)
  }
  g.computeVertexNormals()
  return (moonShape = g.setAttribute('color', new THREE.BufferAttribute(colors, 3)))
}

/** One orbit for each card: no two share a plane, a distance or a speed. */
const orbits = [{ r: 1.47, tilt: [0.42, 0, -0.18], speed: 0.22 }, { r: 1.58, tilt: [-0.5, 0, 0.5], speed: -0.13 }, { r: 1.53, tilt: [0.95, 0, 0.35], speed: 0.33 }, { r: 1.64, tilt: [-0.12, 0, -0.75], speed: -0.27 }] as const
const halo = new THREE.RingGeometry(1.2, 1.62, 64)
/** An arc for each share of the card, as the ring of a planet tells its memory. It faces the reader, so that all can be counted from anywhere. */
function Shares({ shares, taken }: { shares: number; taken: number }) {
  const material = useDispose(useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uShares: { value: 1 }, uTaken: { value: 0 } }, vertexShader: vertex, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    fragmentShader: `uniform float uShares,uTaken;varying vec3 vP;
      void main(){float r=length(vP.xy),t=fract(.25-atan(vP.y,vP.x)/6.28318)*uShares,i=floor(t),f=fract(t),w=fwidth(r);
        float gap=uShares>1.5?smoothstep(.1,.1+w,min(f,1.-f)/uShares*6.28318*r):1.,lit=step(i+.5,uTaken);
        float line=smoothstep(1.36-w,1.36,r)*(1.-smoothstep(1.46,1.46+w,r)),glow=exp(-pow((r-1.41)*9.,2.))*.3*lit;
        gl_FragColor=vec4(mix(vec3(.45,.52,.6),vec3(.74,.93,1.),lit),gap*max(line*mix(.4,1.,lit),glow));}`,
  }), []))
  material.uniforms.uShares.value = shares; material.uniforms.uTaken.value = taken
  return <Billboard><mesh geometry={halo} material={material} raycast={() => null} /></Billboard>
}
/** A moon for every graphics card of a machine. Which card an app is on is not known: they are filled one after the other. */
export function Moons({ id, cards, shares, taken }: { id: string; cards: number; shares: number; taken: number }) {
  const all = useRef<THREE.Group>(null), n = Math.min(orbits.length, cards), turn = useRef(hash(id) % 60)
  useFrame((_, dt) => {
    if (!reducedMotion()) turn.current += Math.min(dt, 0.1)
    all.current?.children.forEach((orbit, i) => {
      const { r, speed } = orbits[i], a = -turn.current * speed + i * 2.1
      const card = orbit.children[0]
      card.position.set(Math.cos(a) * r, Math.sin(a) * r * 0.22, Math.sin(a) * r)
      // As our own moon, it always shows the planet the same side.
      card.children[0].rotation.y = -a
    })
  })
  return <group ref={all}>{orbits.slice(0, n).map(({ tilt }, i) => <group key={i} rotation={[...tilt]}><group scale={0.095}>
    <mesh geometry={moon()} raycast={() => null}><meshStandardMaterial vertexColors roughness={0.95} /></mesh>
    <Shares shares={shares} taken={Math.max(0, Math.min(shares, taken - i * shares))} />
  </group></group>)}</group>
}

/** Rings like those of Saturn, with a band for each network. The light on a band runs faster with more traffic. */
export function Rings({ list }: { list: Body[] }) {
  const count = Math.min(BANDS, list.length), run = useMemo(() => new Float32Array(BANDS), []), flow = useMemo(() => new Float32Array(BANDS), [])
  const material = useDispose(useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uBands: { value: 1 }, uRun: { value: run }, uFlow: { value: flow } },
    vertexShader: vertex,
    fragmentShader: `uniform float uBands,uRun[${BANDS}],uFlow[${BANDS}];varying vec3 vP;
      void main(){float r=length(vP.xy),x=(r-1.24)/.3;if(x<0.||x>1.)discard;float b=x*uBands,i=floor(b),f=fract(b);
        float h=fract(sin(i*12.9898)*43758.5453);float band=smoothstep(.02,.16,f)*(1.-smoothstep(.8,.98,f));
        // From afar a band is thinner than a pixel. They blend into one ring then, or their number would seem to change.
        float blur=smoothstep(.18,.5,fwidth(b));band=mix(band,.8*smoothstep(0.,.06,x)*(1.-smoothstep(.94,1.,x)),blur);h=mix(h,.5,blur);
        float a=atan(vP.y,vP.x)/6.28318;int k=int(clamp(i,0.,uBands-1.));float run=pow(max(0.,sin((a+h-uRun[k])*6.28318)),40.)*(.35+1.1*uFlow[k]);
        vec3 c=mix(vec3(.28,.55,.78),vec3(.93,.84,.68),h);
        gl_FragColor=vec4(c*(.75+h*.35)+run*.7,band*(.42+h*.4));
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }), [run, flow]))
  useFrame((_, dt) => {
    material.uniforms.uBands.value = Math.max(1, count)
    for (let i = 0; i < count; i++) {
      flow[i] = flowing(list[i])
      // Added up, so that a change of pace is not a jump.
      if (!reducedMotion()) run[i] = (run[i] + Math.min(dt, 0.1) * (0.012 + flow[i] * 0.16)) % 1
    }
  })
  return <mesh rotation={[-1.18, 0.3, 0]} material={material} raycast={() => null}><ringGeometry args={[1.24, 1.54, 128]} /></mesh>
}

/** Lights over the poles of a machine whose CPU works hard. */
export function Aurora({ load }: { load: number }) {
  const material = useDispose(useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uLoad: { value: 0 }, uTime: { value: 0 } },
    vertexShader: vertex,
    fragmentShader: `uniform float uLoad,uTime;varying vec3 vP;
      void main(){vec3 d=normalize(vP);float a=atan(d.x,d.z);float w=.8+.05*sin(a*3.+uTime*.5)+.03*sin(a*7.-uTime*.8);
        float y=abs(d.y),band=smoothstep(w-.07,w,y)*(1.-smoothstep(w,w+.14,y));
        float rays=.55+.45*sin(a*38.+sin(a*5.+uTime)*4.);
        vec3 c=mix(vec3(.2,1.,.6),vec3(.75,.35,1.),smoothstep(w,w+.12,y));
        gl_FragColor=vec4(c*band*rays*uLoad*1.5,1.);
#include <colorspace_fragment>
}`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }), []))
  useFrame(({ clock }, dt) => {
    const u = material.uniforms
    u.uLoad.value += (THREE.MathUtils.smoothstep(load, 0.12, 0.6) - u.uLoad.value) * Math.min(1, dt * 2)
    if (!reducedMotion()) u.uTime.value = clock.elapsedTime
  })
  return <mesh material={material} scale={1.13} raycast={() => null}><sphereGeometry args={[1, 64, 32]} /></mesh>
}

/** Glowing matter that circles a place from which nothing returns: apps that would fit nowhere. */
export function Accretion() {
  const material = useDispose(useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: vertex,
    fragmentShader: `uniform float uTime;varying vec3 vP;
      void main(){float r=length(vP.xy),x=(r-1.12)/.7,a=atan(vP.y,vP.x);
        float s=.6+.4*sin(a*3.+r*16.-uTime*2.2)*sin(a*2.-r*7.-uTime*1.3);
        vec3 c=mix(vec3(1.,.86,.6),vec3(.95,.16,.04),smoothstep(0.,.75,x));
        float glow=smoothstep(0.,.05,x)*pow(max(0.,1.-x),1.6);
        gl_FragColor=vec4(c*s*glow*1.9,1.);
#include <colorspace_fragment>
}`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  }), []))
  useFrame(({ clock }) => { if (!reducedMotion()) material.uniforms.uTime.value = clock.elapsedTime })
  return <mesh rotation={[-1.25, 0.22, 0]} material={material} raycast={() => null}><ringGeometry args={[1.12, 1.82, 96]} /></mesh>
}

/** A light for everyone who is connected: white and steady on a cable, blue and flickering without one. */
export function Clients({ list, owner, geometry }: { list: Country[]; owner: Int16Array; geometry: THREE.BufferGeometry }) {
  const numbers = list.map((c) => { const t = c.tile?.body.traffic; return t ? `${Math.min(60, t.clients)}/${t.wireless}` : '' }).join()
  const points = useDispose(useMemo(() => {
    const at = geometry.getAttribute('position'), { middle } = grid(), position: number[] = [], air: number[] = [], v = new THREE.Vector3(), w = new THREE.Vector3()
    const land = list.map((): number[] => [])
    owner.forEach((o, f) => { if (o >= 0) land[o].push(f) })
    numbers.split(',').forEach((text, i) => {
      const [all, wireless] = text.split('/').map(Number), random = seeded(hash(list[i].key) % 9973), room = land[i].filter((f) => middle[f].angleTo(list[i].at) > 0.05)
      for (let n = 0; n < (all || 0) && room.length; n++) {
        const [f] = room.splice(Math.floor(random() * room.length), 1)
        v.set(0, 0, 0)
        for (let k = 0; k < 3; k++) v.add(w.fromBufferAttribute(at, f * 3 + k))
        v.divideScalar(3).multiplyScalar(1.012)
        position.push(v.x, v.y, v.z)
        air.push(Number(n < wireless))
      }
    })
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(position, 3)).setAttribute('air', new THREE.Float32BufferAttribute(air, 1))
  }, [numbers, owner, geometry])) // eslint-disable-line react-hooks/exhaustive-deps
  const material = useDispose(useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uScale: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float air;uniform float uTime,uScale;varying vec3 vC;void main(){float a=fract(sin(dot(position,vec3(12.98,78.23,37.71)))*43758.54);
      vC=mix(vec3(1.,.9,.68),vec3(.45,.8,1.)*(.55+.45*sin(uTime*(2.+a*3.)+a*40.)),air);vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(26.*uScale,uScale*length(modelMatrix[0].xyz)*150./-m.z);}`,
    fragmentShader: 'varying vec3 vC;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vC*(exp(-r*4.)*(1.-smoothstep(.6,1.,r))*.8+exp(-r*r*30.))*1.4,1.);\n#include <colorspace_fragment>\n}',
  }), []))
  useFrame(({ clock, gl }) => { material.uniforms.uScale.value = gl.getPixelRatio(); if (!reducedMotion()) material.uniforms.uTime.value = clock.elapsedTime })
  return points.getAttribute('position').count ? <points geometry={points} material={material} raycast={() => null} frustumCulled={false} /> : null
}

let puff: THREE.BufferGeometry | undefined
/** A few clouds that drift a little faster than the ground. Never enough to hide it. */
export function Clouds({ id, color }: { id: string; color: string }) {
  const mesh = useRef<THREE.InstancedMesh>(null), all = useRef<THREE.Group>(null)
  puff ??= new THREE.IcosahedronGeometry(1, 1)
  useEffect(() => {
    const random = seeded(hash(id) % 9973 + 5), at = new THREE.Object3D()
    for (let c = 0; c < 9; c++) {
      const y = random() * 1.5 - 0.75, a = random() * Math.PI * 2, k = Math.sqrt(1 - y * y)
      for (let i = 0; i < 4; i++) {
        at.position.set(Math.cos(a + (i - 1.5) * 0.075) * k, y + (random() - 0.5) * 0.05, Math.sin(a + (i - 1.5) * 0.075) * k).setLength(1.135)
        at.lookAt(0, 0, 0)
        const s = 0.035 + random() * 0.035
        at.scale.set(s * 1.3, s * 0.85, s * 0.4)
        at.updateMatrix()
        mesh.current?.setMatrixAt(c * 4 + i, at.matrix)
      }
    }
    if (mesh.current) mesh.current.instanceMatrix.needsUpdate = true
  }, [id])
  useFrame((_, dt) => { if (all.current && !reducedMotion()) all.current.rotation.y += Math.min(dt, 0.1) * 0.035 })
  return <group ref={all}><instancedMesh ref={mesh} args={[puff, undefined, 36]} raycast={() => null} frustumCulled={false}><meshStandardMaterial color={color} transparent opacity={0.72} roughness={1} flatShading depthWrite={false} /></instancedMesh></group>
}

/** The lamps of the lighthouses: each app with a page of its own, blinking in its own time. */
export function Lamps({ places, late }: { places: THREE.Vector3[]; /** Which of them have a certificate about to run out. */ late: boolean[] }) {
  const material = useDispose(useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uScale: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float late;uniform float uTime,uScale;varying float vL;varying vec3 vC;void main(){vC=mix(vec3(1.,.93,.6),vec3(1.,.3,.05)*1.6,late);float a=fract(sin(dot(position,vec3(12.98,78.23,37.71)))*43758.54);
      vL=.35+.65*pow(.5+.5*sin(uTime*(1.1+a*.7)+a*40.),6.);vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(46.*uScale,uScale*length(modelMatrix[0].xyz)*300./-m.z);}`,
    fragmentShader: 'varying float vL;varying vec3 vC;void main(){float r=length(gl_PointCoord-.5)*2.;float g=exp(-r*5.5)*(1.-smoothstep(.6,1.,r))+exp(-r*24.);gl_FragColor=vec4(vC*g*vL*1.5,1.);\n#include <colorspace_fragment>\n}',
  }), []))
  const geometry = useDispose(useMemo(() => new THREE.BufferGeometry().setFromPoints(places).setAttribute('late', new THREE.Float32BufferAttribute(places.map((_, i) => Number(!!late[i])), 1)), [places, late.join()])) // eslint-disable-line react-hooks/exhaustive-deps
  useFrame(({ clock, gl }) => { material.uniforms.uScale.value = gl.getPixelRatio(); if (!reducedMotion()) material.uniforms.uTime.value = clock.elapsedTime })
  return places.length ? <points geometry={geometry} material={material} raycast={() => null} frustumCulled={false} /> : null
}

/** Lamps on the land of apps that run: more of them with more CPU, as the windows of the island. Each has its own moment at dusk. */
export function Towns({ places, share, night }: { places: THREE.Vector3[][]; /** How much of each country is lit. */ share: number[]; night: number }) {
  const material = useDispose(useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uNight: { value: 0 }, uScale: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float dim;uniform float uNight,uScale;varying float vL;void main(){float a=fract(sin(dot(position,vec3(12.98,78.23,37.71)))*43758.54);
      vL=dim*smoothstep(a*.8,a*.8+.2,uNight);vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(24.*uScale,uScale*max(3.,length(modelMatrix[0].xyz)*210./-m.z));}`,
    fragmentShader: 'varying float vL;void main(){float r=length(gl_PointCoord-.5)*2.;float g=exp(-r*3.6)*(1.-smoothstep(.6,1.,r))*.8+exp(-r*r*22.)*1.3;gl_FragColor=vec4(vec3(1.,.76,.42)*g*vL,1.);\n#include <colorspace_fragment>\n}',
  }), []))
  const lit = places.map((p, i) => Math.ceil(p.length * Math.min(1, Math.abs(share[i] ?? 0)))), dim = share.map((s) => (s < 0 ? 0.15 : 1))
  const geometry = useDispose(useMemo(() => new THREE.BufferGeometry().setFromPoints(places.flatMap((p, i) => p.slice(0, lit[i])))
    .setAttribute('dim', new THREE.Float32BufferAttribute(places.flatMap((p, i) => p.slice(0, lit[i]).map(() => dim[i])), 1)), [places, lit.join(), dim.join()])) // eslint-disable-line react-hooks/exhaustive-deps
  useFrame(({ gl }) => { material.uniforms.uScale.value = gl.getPixelRatio(); material.uniforms.uNight.value = night })
  return night > 0 && lit.some(Boolean) ? <points geometry={geometry} material={material} raycast={() => null} frustumCulled={false} /> : null
}

const level: Record<number, THREE.BufferGeometry> = {}
const fish = (color: string) => {
  const g = new THREE.SphereGeometry(0.05, 8, 5).scale(1.7, 0.6, 0.6)
  const tail = new THREE.ConeGeometry(0.035, 0.05, 4).rotateZ(-Math.PI / 2).scale(1, 1, 0.3).translate(-0.095, 0, 0)
  return { body: g, tail, material: new THREE.MeshStandardMaterial({ color, roughness: 0.4, flatShading: true }) }
}
/** Water over all low ground. Up close, now and then, something jumps out of it. */
export function Sea({ sea, deep, live, busy, full, dark }: { sea: NonNullable<World['sea']>; deep: THREE.Vector3[]; live: boolean; /** CPU of the machine: the sea is livelier when it works. */ busy: number; /** The fullest disk here, 0 to 1. */ full: number; dark: boolean }) {
  const steps = detail.light ? 12 : 24
  level[steps] ??= new THREE.IcosahedronGeometry(1, steps)
  const material = useDispose(useMemo(() => waterMaterial(sea.color, sea.glow), [sea]))
  const jumper = useMemo(() => fish(sea.leaps ?? '#ffffff'), [sea])
  useEffect(() => () => { jumper.body.dispose(); jumper.tail.dispose(); jumper.material.dispose() }, [jumper])
  const water = useRef<THREE.Mesh>(null), tide = useRef(0)
  const leap = useRef<THREE.Group>(null), run = useRef({ start: 0, next: 0, at: new THREE.Vector3(), way: new THREE.Vector3() }), shade = useRef(1)
  useFrame(({ clock }, dt) => {
    shade.current += ((dark ? 0.22 : 1) - shade.current) * Math.min(1, dt * 6)
    material.color.set(sea.color).multiplyScalar(shade.current)
    material.emissive.copy(material.color)
    // Below four fifths nothing moves; above nine tenths the coast is under water.
    tide.current += (THREE.MathUtils.smoothstep(full, 0.8, 0.97) * 0.016 - tide.current) * Math.min(1, dt)
    water.current?.scale.setScalar(1 + tide.current)
    material.specular.setScalar(0.16 * shade.current)
    if (reducedMotion()) { if (leap.current) leap.current.visible = false; return }
    const now = clock.elapsedTime, r = run.current
    material.userData.time.value = now
    if (!leap.current) return
    if (now > r.next && live && deep.length) {
      r.start = now
      r.next = now + (4 + Math.random() * 5) / (0.4 + busy * 3)
      r.at.copy(deep[Math.floor(Math.random() * deep.length)])
      r.way.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).cross(r.at).normalize()
    }
    const p = (now - r.start) / 1.3
    leap.current.visible = p < 1 && live && !dark
    if (p >= 1) return
    const g = leap.current, up = Math.cos(p * Math.PI)
    g.position.copy(r.at).addScaledVector(r.way, (p - 0.5) * 0.14).setLength(0.97 + Math.sin(p * Math.PI) * 0.12)
    // It looks where it goes: up, along, and down again.
    ahead.copy(r.way).addScaledVector(r.at, up * 1.2).normalize()
    side.crossVectors(ahead, r.at).normalize()
    g.quaternion.setFromRotationMatrix(frame.makeBasis(ahead, above.crossVectors(side, ahead), side))
  })
  return (
    <>
      <mesh ref={water} geometry={level[steps]} material={material} raycast={() => null} />
      {sea.leaps && <group ref={leap} visible={false}><mesh geometry={jumper.body} material={jumper.material} raycast={() => null} /><mesh geometry={jumper.tail} material={jumper.material} raycast={() => null} /></group>}
    </>
  )
}
const ahead = new THREE.Vector3(), above = new THREE.Vector3(), side = new THREE.Vector3(), frame = new THREE.Matrix4()
