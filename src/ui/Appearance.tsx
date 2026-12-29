import { canStayAwake } from '../core/awake.ts'
import { useHeadset } from '../core/headset.ts'
import { useStore } from '../core/store.ts'
import { themeById, themes } from '../themes/index.ts'
import { Arrow, Switch } from './bits.tsx'

/** How the map is drawn, on this browser. */
export function Appearance() {
  const { crt, cruise, themeId, daylight, placed, quality, light, rays, raysGaveUp, upscale, fps, awake, set } = useStore(), inside = useHeadset((s) => !!s.on), headset = useHeadset((s) => !!s.on || s.able.vr || s.able.ar), { place } = themeById(themeId)
  return (
    <>
      {inside && <p className="fine">Another theme or another detail takes you out of the headset. Put it on again to go on.</p>}
      <h3>Theme</h3>
      <div className="themes" role="group" aria-label="Theme">{themes.map((t) => (
        <button key={t.id} aria-pressed={t.id === themeId} onClick={() => set({ themeId: t.id })}>
          <span className="shot" style={{ backgroundColor: t.swatch[0], backgroundImage: `url(${t.preview})` }} />
          <strong>{t.name}</strong><span className="blurb">{t.blurb}</span>
        </button>
      ))}</div>
      <h3>Scene</h3>
      <div className="options">
        <Switch label="Day and night" note="Planets turn in the light of their star. The aquarium follows the real sunrise and sunset of your time zone, the other themes the clock" on={daylight} set={(on) => set({ daylight: on })} />
        {themeById(themeId).Screen && <Switch label="CRT screen" note="Scan lines, glow and curved glass" on={crt} set={(on) => set({ crt: on })} />}
        {themeById(themeId).cruise && <Switch label="Moving camera" note="Swims along while you touch nothing" on={cruise} set={(on) => set({ cruise: on })} />}
        {headset && place && <Switch label={place.name} note={place.note} on={placed} set={(on) => set({ placed: on })} />}
      </div>
      <h3>Quality</h3>
      <div className="options">
        <div className="option"><span className="grow">Detail<small>{quality === 'light' ? 'For tablets and older machines' : quality === 'full' ? 'Everything, always' : light ? 'Light here, to keep it smooth' : 'Full here; light where it would not be smooth'}</small></span>
          <span className="tracks" role="group" aria-label="Detail">{([['auto', 'Automatic'], ['full', 'Full'], ['light', 'Light']] as const).map(([id, name]) => <button key={id} aria-pressed={quality === id} onClick={() => set({ quality: id })}>{name}</button>)}</span>
        </div>
        {!inside && <Switch label="Ray tracing" note={raysGaveUp ? 'Turned off: it was not smooth here. Detail on Full keeps it on' : rays && light ? 'Waits for full detail' : 'Soft shadows, dark corners, and light from what shines. For fast graphics chips'} on={rays} set={(on) => set(on && light ? { rays: true, quality: 'full' } : { rays: on })} />}
        {!light && !inside && themeById(themeId).Screen && <div className="option"><span className="grow">Upscaling<small>{upscale === 'performance' ? 'Fastest, but small names on roofs blur' : 'Draws a smaller picture and sharpens it with AMD FSR 1, on graphics of any make'}</small></span>
          <span className="tracks" role="group" aria-label="Upscaling">{([['off', 'Off'], ['quality', 'Quality'], ['performance', 'Performance']] as const).map(([id, name]) => <button key={id} aria-pressed={upscale === id} onClick={() => set({ upscale: id })}>{name}</button>)}</span>
        </div>}
        <Switch label="Frame rate" note="Pictures a second, in the corner" on={fps} set={(on) => set({ fps: on })} />
      </div>
      <h3>Screen</h3>
      <div className="options">
        <Switch label="Keep the screen on" note={canStayAwake ? 'Outside of a tour too. During a tour it always stays on' : 'This browser allows it only over HTTPS, or not at all'} on={awake} set={(on) => set({ awake: on })} />
      </div>
      {!light && !inside && <><h3>Photo</h3>
      <div className="options">
        <button className="option" onClick={() => { useStore.getState().endTour(); set({ panel: undefined, photo: 0 }) }}><span className="grow">Take a photo<small>By path tracing: hold the view still and it develops</small></span><Arrow /></button>
      </div></>}
    </>
  )
}
