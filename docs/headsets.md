# Headsets

How VR and AR work, for whoever changes them or writes a theme. How to use them is in the [guide](guide.md#in-a-headset).

![The control room, with the map on its table](control-room.jpg)

```
page (HTML) ──> Mirror ──> sheets, names, keys ─┐
theme ──> scene ──> Framing ──> table ──────────┼──> two eyes
controllers, hands ──> ray ──> events ──────────┘
```

It is plain WebXR through the renderer of three.js, without a library for it and without a word about brands: a headset says by itself what it can do. Three ideas carry the rest.

- **The map never changes size. The room does.** Whoever wears the headset is in a `room`, a group in metres, which is laid over the map, larger or smaller. So a theme need not know its scale, and flights, lines and simulation stay as they are.
- **There is one interface.** The page is not seen in a headset, so `Mirror` draws its elements on sheets in the scene, as the browser has laid them out, and a ray presses the real button. A new panel needs no second version.
- **Nothing depends on a headset being there.** Without one, no button appears. The models of the control room are fetched only when it is switched on.

## Where things are

| File | What is in it |
| --- | --- |
| `src/core/headset.ts` | what headsets there are, putting on and taking off, `useHeadset`, `useIndoors` |
| `src/scene/Headset.tsx` | the session: eyes, hands, rays, sheets, names, flights of the table |
| `src/scene/table.ts` | where the map stands and how large, and how hands move it. Only arithmetic, with tests |
| `src/scene/mirror.ts` | an element of the page as a picture, and what lies where on it |
| `src/scene/console.ts` | *Control room*: keys on the rim, light, frames of the screens |
| `src/scene/controlroom.ts` | the room round it, and what shows something in it |
| `src/scene/edges.ts` | ends a world without an end at the edges of the table |
| `src/scene/room/` | the hall of the sixties as the app loads it, made by [`art/room/`](../art/room/README.md) |
| `src/ui/Worn.tsx` | the bar over the map, which becomes the keys, and the keyboard |

Sizes are in metres from the eyes at the moment the map was put there: x to the right, y up, z behind. Angles go to the left.

## From one picture to the next

1. The head and the hands are read. Rays are measured in the room, then in the map.
2. If the theme asks for another place (`CameraRig`), the table flies there. Hands may hold it meanwhile.
3. The room is laid over the map (`layRoom`), and the camera of the scene is put where the head is.
4. The scene moves as ever: `useFrame` of a theme sees the head as its camera.
5. At most two sheets are drawn anew, as one takes some milliseconds and a late picture is felt. Then both eyes are drawn, without `Effects` and `Screen`.

The session ends when the canvas is made anew: with another theme or another *Detail*, and when an intro plays.

## What a theme has to do

Nothing, if it recolours the city. A world of its own keeps these rules:

| Do | Because |
| --- | --- |
| frame what is in focus with `CameraRig`, with `points` round all that has to fit | the table takes its place and size from them |
| set `ground` in the framing if the map lies flat, and leave it out for a single round thing | what lies flat leans to the viewer and stands lower |
| set `endless` if the world goes on past what is framed, such as a sea or streets | in the control room it ends at the table, where it would bury the keys. Shaders written by hand are trimmed too, and need no lines for it |
| write names with `Label`, not with `Html` | only `Label` is seen in a headset |
| leave out sky, sea and all else round the map while `useIndoors()` is true | in AR the real room is the backdrop |
| in a shader, take sizes from `modelViewMatrix`, not from `modelMatrix` | the scale of the room is in the view |
| for points of light that belong to a thing, multiply `gl_PointSize` with `uScale`, set from `dotScale(gl)` in every frame | a pixel of a headset covers more than one of a window |
| make rays cheap (`raycast={() => null}` on what is only for the look) | a hand points all the time |

`--bg` is also the glass of the table, on which names are written. `src/themes/headset.test.ts` runs over every theme and checks what can be checked: contrast, colours, the files of a room, and most of the rules above.

### The look

`headset` in `index.ts`, `HeadsetLook` in [`types.ts`](../src/themes/types.ts). All of it is optional:

| Option | Is | Without it |
| --- | --- | --- |
| `light` | colour of the light in the control room. It multiplies, so it can only take away: stay near white | as painted, warm |
| `keys` | keys of the table. Their words have the colour `--ink` | grey, mixed with `--bg` |
| `frames` | frames of the screens | sand, mixed with `--bg` |
| `hall` | a room of its own | the hall of the sixties |

### A room of its own

1. Copy `art/room/` to `art/<theme>/` and change `build.py`. Its [README](../art/room/README.md) has the steps from there to the files. Take only models that may be given on, best CC0, and name them in [ASSETS.md](../ASSETS.md).
2. Pack it into `src/themes/<theme>/room/`, and put an `index.ts` there:

   ```ts
   import type { Hall } from '../../types.ts'
   import places from './places.json'

   export default { files: import.meta.glob<string>('./*.{glb,webp}', { query: '?url', import: 'default', eager: true }), places } satisfies Hall
   ```
3. Set `hall: () => import('./room/index.ts')` in `headset`.

What the app expects:

- **`table.glb` and `room.glb`**, each also as `-light`, and for each mesh a picture of its name: `hall.webp`, `hall-light.webp`. In AR only the table is used.
- **The middle of the table at the origin, the platform at height 0**, y up, and the viewer at z 1.6, with eyes at 1.4. The app sets the height to the real one: the room moves, and the foot of the table stretches below 0.4.
- **The rim of the table as it is**: from radius 0.66 at height 0.905 to 0.99 at 0.74, and free for 42 degrees to both sides of the viewer. The keys lie there. The glass is at 0.64.
- **`places.json`** says where the app puts what shows something: `screens`, `boards`, `clocks`, `reels`, `sign`. `Places` in `types.ts` has their sizes. Leave out what the room does not have.
- **Light is painted on.** No lamp of the scene falls on the room, as every theme has its own.
- **What gives light means something.** Lamps, screens and clocks show the homelab. Keys and dials that are only for the look stay dark.

## Weight

A headset draws everything twice, 72 to 120 times a second, and the map comes first.

| The hall | On a PC | On a headset of its own |
| --- | --- | --- |
| to fetch | about 6 MB | about 4 MB |
| triangles, for each eye | 430,000 | 250,000 |
| draws, for each eye | 4, about 10 for what shows something, 2 for each key | the same |

`light()` in `controlroom.ts` chooses by the name of the browser. For a room of your own, stay below these.

## Trying it

- **Without a headset**: the extension *Immersive Web Emulator* for Chrome gives the page a headset and two controllers. Start the demo (`DEMO=1 npm run dev`) and open `http://localhost:5173`; `localhost` needs no HTTPS.
- **With one**: a PC headset opens the same address. One of its own needs HTTPS, see [the guide](guide.md#in-a-headset).

An emulator shows neither the frame rate nor how it feels, so say in the pull request what you tried it on. Look at:

- [ ] the whole map and one machine, in VR and in AR, with *Control room* on and off
- [ ] names: readable, at the right place, and gone past the edge of the table
- [ ] every key, *Find* with the keyboard, and the way back from the past
- [ ] taking, turning and stretching the map, with controllers and with bare hands
- [ ] behind you, and up

## Known limits

- `Mirror` draws text, icons, plain colours and borders. Gradients, filters and pictures from elsewhere are not seen.
- With many apps on one planet some names overlap.
- The keyboard in the scene has no accents.
- Hands are shown as rays only.
