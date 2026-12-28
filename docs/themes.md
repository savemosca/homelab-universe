# Writing a theme

A theme is one folder in `src/themes/` with an `about.ts` and an `index.ts`. Nothing has to be registered.

- **`about.ts`** is plain data: `id` (the name of the folder), name, blurb, the legend, and the voice of the assistant. The server reads it too, so it imports only from `shared/theme.ts`.
- **`index.ts`** says what is drawn. `ThemeParts` in [`src/themes/types.ts`](../src/themes/types.ts) is the whole interface.

There are two ways to make one.

**Recolour the city.** `src/scene/` draws islands, buildings and motion, and the theme only decides how they look. `src/themes/blueprint/` is the shortest complete example. `scene.tsx` exports `Backdrop`,
what surrounds the islands, and `Effects`, the post-processing. `index.ts` holds a `look`: the colours of land, buildings and states. Set `look.flat` for ink and outlines instead of light. `cityLegend` in
`shared/theme.ts` gives you the legend.

**Light of the hour.** `hours` in a `look` gives the sky, water and light at `night`, at sunrise and sunset (`glow`) and by `day`; `usual` is the one shown when
somebody switches it off. `Backdrop` gets the present one as `air`, with `night`, from 0 to 1, for lamps, and
`lean`, where the light stands. A `World` of its own lights itself: the planets have their star. Keep the differences small: light must not change
what a colour says. `src/themes/daylight.test.ts` fails if names or signs become harder to read at any hour.

**Bring a world of your own.** `scene.tsx` exports `World`, which draws everything inside the canvas. `src/themes/planets/` does this. It reads the same store: `view.boards` says what runs where, `layout` how much
room each app takes, `impact` what a simulation changes. `src/scene/shared.tsx` has the camera, the labels, the lines between apps and the arrival animation.

Both also need:

1. `Intro.tsx`. It must call `onDone`, offer a way to skip, and cope with data that has not arrived yet.
2. A legend with every sign that the picture uses. Each has to be in [the table of all themes](events.md) too: `src/themes/events.test.ts` fails otherwise.
3. `preview.webp` for the theme picker, 640 by 400, taken from the demo.

And may have:

- `phrases`: a few turns of phrase in Italian and English for answers that are read out. Two are offered to the model each time.
- `sound`: how the voice of the assistant sounds when it reads out, such as a radio or a large room. Keep it easy to understand.
- `sky` and `words` in `about.ts`: with `sky` the theme shows the rare events, and its scene has to end each of them. `words` says what those events and the signs are called there; without it they are named as on the planets.
- `cruise: true` when the scene moves the camera by itself. It puts a switch under *Settings*, *Appearance*, and the scene reads `cruise` from the store. The aquarium does it in `Cruise.tsx`.
- `music`: pieces of its own, played instead of the usual ones. `src/themes/aquarium/music.ts` has eleven. They are notes, not recordings, and have to be written for this project.
- `desk`, `voice`, `Badge` and `Wait`: who answers questions, and what is seen while one waits. Without them there is a plain assistant.
- A `Screen`, a layer over the whole window. `src/themes/crt/` is an old colour tube: `Effects` bends and scans the scene, `Crt` does the same for the interface. Use both or neither.

**In a headset** every theme works as it is. With `place` in `index.ts` it may have a place of its own from which the map is seen, such as the control room of the planets or the table at home of the aquarium.
What is drawn has a few rules there, such as `Label` for names and `useIndoors()` for a sky. [Headsets](headsets.md#what-a-theme-has-to-do) has them, and how to make a place.
`src/themes/headset.test.ts` checks every theme.

**Rays.** A city with light in it can be ray traced without doing anything: `src/scene/rays/` reads its meshes with a `MeshStandardMaterial`. What moves all the time says so with `userData={{ moves: true }}`, and is
then only in photos. Water made by a shader gives its waves in `userData.water`, as `src/themes/night-desk/` does. In a `World`
of its own everything may move: each solid with a `MeshStandardMaterial` is seen by the rays where it is, and `userData={{ rays }}` on anything says how large that world is, see `RayWorld` in `afloat.ts`. Transparent water that shadows
lie on has `userData={{ film: true }}`. A shader of its own finds `RAYS` defined, and in `tSeen` how much sun a place has and how open it is. The theme needs `picture` as the `renderPass` of its effects, as `crt/Effects.tsx` has it.

Rules that keep every theme usable:

- **Free memory must stand out**: keep it clearly apart from memory in use.
- **Motion carries meaning.** Decoration that moves competes with an app that moved.
- **Things stay where they are**, so that an app is found where it was left.
- **Respect reduced motion** with `reducedMotion()`.
- **Clamp shader inputs.** One NaN pixel turns the frame black once bloom is on.

## The desk of the intro

`DeskIntro` in `src/themes/night-desk/Intro.tsx` is the desk with the old computer. The night desk and the planets use it; the planets give it a `Way`, the tunnel between the glass and the map. A theme of yours may do the same.

It goes through stages: `off`, until somebody switches the computer on, as browsers allow no sound before that; `desk`; `type`; `scan`, which counts what is in the real homelab; `ready`, and `enter`. Who asks for less motion does not see it.

`desk.json` describes its two pictures, `wide` and `tall`, the second for windows that are higher than wide. All places are parts of the picture, from 0 to 1, so they hold at any size:

- `screen`: the glass of the computer, from its top left corner. The terminal is laid over it, and the view flies into it.
- `lights`: what moves on the rack, each from its middle. Lights are dark in the picture and lit by the page; the needle is not in the picture at all.

| `kind` | How it blinks |
| --- | --- |
| `net` | mostly on, with short gaps, as a link with traffic |
| `disk` | mostly off, in bursts |
| `floppy` | off, and read once in 13 seconds |
| `line`, `load`, `batt` | lamps of the mains, together with the needle: when the volts drop, the first two go dim and the battery blinks |
| `needle` | the needle of the volts. It turns round its lower end; upright is the middle of the dial |

`color` is `green`, `amber` or `red`. Links and disks have a pace of their own, so that they do not blink together; the mains share one of 11 seconds. A new kind is a rule for `.led[data-kind='…']` and its `@keyframes` in `intro.css`; look at it in a build too, not only in `npm run dev`, as the build rewrites the CSS. Animate only `opacity` and `transform`, which cost next to nothing.
The lights are there for the look: they know nothing of the homelab. On the map itself, motion carries meaning.

The rack is made in [`art/rack/`](../art/rack/README.md), which also says how to change it.
