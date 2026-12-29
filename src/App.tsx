import { Component, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react'
import { stayAwake } from './core/awake.ts'
import { useHeadset, watchHeadsets } from './core/headset.ts'
import { playMusic } from './core/music.ts'
import { playRadio } from './core/radio.ts'
import { connect, reloadMyself, useStore } from './core/store.ts'
import { Scene } from './scene/Scene.tsx'
import { themeById } from './themes/index.ts'
import type { ThemeScene } from './themes/types.ts'
import { Interface } from './ui/Interface.tsx'
import { Night } from './ui/Night.tsx'
import { Frames } from './ui/Photo.tsx'

/** Without WebGL the homelab is still there: search, captions and details are plain HTML. */
class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError = () => ({ failed: true })
  render() {
    return this.state.failed
      ? <p className="no-scene">This browser could not start the 3D view. Search and details still work.</p>
      : this.props.children
  }
}

export function App() {
  const themeId = useStore((s) => s.themeId)
  const intro = useStore((s) => s.phase === 'intro')
  const crt = useStore((s) => s.crt)
  const set = useStore((s) => s.set)
  const theme = themeById(themeId)
  const through = useStore((s) => s.through)
  const worn = useHeadset((s) => !!s.on)
  const screen = crt && !worn && !!theme.Screen && (!intro || through)
  useEffect(() => { document.documentElement.toggleAttribute('data-crt', screen) }, [screen])
  const light = useStore((s) => s.light)
  useEffect(() => { document.documentElement.toggleAttribute('data-light', light) }, [light])
  const photo = useStore((s) => s.photo !== undefined), fps = useStore((s) => s.fps)
  useEffect(() => { document.documentElement.toggleAttribute('data-photo', photo) }, [photo])
  const [failed, setFailed] = useState(false)
  const [scene, setScene] = useState<{ id: string; parts: ThemeScene }>()

  useEffect(connect, [])
  useEffect(playMusic, [])
  useEffect(playRadio, [])
  useEffect(watchHeadsets, [])
  useEffect(stayAwake, [])
  useEffect(() => {
    const root = document.documentElement
    root.style.colorScheme = theme.scheme
    for (const [k, v] of Object.entries(theme.vars)) root.style.setProperty(k, v)
    let live = true
    setFailed(false)
    void theme.scene().then((m) => { if (live) setScene({ id: theme.id, parts: m.default }) }, () => {
      if (!live) return
      // Usually the app was updated while this page was open, and its files are gone. One reload settles that.
      const last = Number(sessionStorage.getItem('reloaded') ?? 0)
      if (Date.now() - last < 30000) return setFailed(true)
      sessionStorage.setItem('reloaded', String(Date.now()))
      if (useStore.getState().phase === 'intro') location.reload()
      else reloadMyself()
    })
    return () => { live = false }
  }, [theme])
  // Light again when the next theme is there and has drawn its first pictures.
  const veiled = useStore((s) => s.veiled), there = failed || scene?.id === themeId
  useEffect(() => {
    if (!veiled) return
    const t = setTimeout(() => useStore.setState({ veiled: false }), there ? 1600 : 12000)
    return () => clearTimeout(t)
  }, [veiled, there, themeId])
  const done = useCallback(() => set({ phase: 'explore', through: false }), [set])
  // A screen on a wall that has lost its power has nobody to switch the computer on: its tour begins without.
  useEffect(() => {
    if (!intro || !new URLSearchParams(location.search).has('tour')) return
    let t = setTimeout(done, 90000)
    const again = () => { clearTimeout(t); t = setTimeout(done, 90000) }
    addEventListener('pointerdown', again); addEventListener('keydown', again)
    return () => { clearTimeout(t); removeEventListener('pointerdown', again); removeEventListener('keydown', again) }
  }, [intro, done])

  return (
    <>
      {failed && <p className="no-scene">The 3D view of this theme did not load. <button className="button" onClick={() => location.reload()}>Reload</button></p>}
      {!failed && scene && <SceneBoundary key={scene.id}><Scene theme={scene.parts} look={theme.look} place={theme.place} /></SceneBoundary>}
      {intro ? <Suspense fallback={<div className="curtain" />}><theme.Intro onDone={done} /></Suspense> : <Interface theme={theme} />}
      {fps && !photo && <Frames />}
      <Night />
      <div className="veiled" data-on={veiled} aria-hidden="true" />
      {screen && theme.Screen && <theme.Screen />}
    </>
  )
}
