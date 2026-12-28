# Headsets

How VR and AR work, for whoever changes them or writes a theme. How to use them is in the [guide](guide.md#in-a-headset).

Every theme can be worn as it is, and then one is in the middle of it. A theme may also have a **place**, from which the map is seen: a switch under *Settings*, *Appearance* goes there and back, also while worn.

| Theme | The switch | On, in VR | On, in AR | Off |
| --- | --- | --- | --- | --- |
| Planets | *Control room* | a table with keys projects the galaxy, in a hall of the sixties | the table | in the galaxy |
| Aquarium | *At home* | the tank stands on a table, in a room at night | the tank, for a table of yours | in the water |
| Night island, Blueprint | none | | | the city before you |

![The control room of the planets](control-room.jpg)
![The aquarium at home](aquarium-home.jpg)

```
page (HTML) ──> Mirror ──> sheets, names, keys ─┐
theme ──> scene ──> Framing ──> table ──────────┼──> two eyes
controllers, hands ──> ray ──> events ──────────┘
```

It is plain WebXR through the renderer of three.js, without a library for it and without a word about brands: a headset says by itself what it can do. Three ideas carry the rest.

- **The map never changes size. The room does.** Whoever wears the headset is in a `room`, a group in metres, which is laid over the map, larger or smaller. So a theme need not know its scale, and flights, lines and simulation stay as they are.
- **There is one interface.** The page is not seen in a headset, so `Mirror` draws its elements on sheets in the scene, as the browser has laid them out, and a ray presses the real button. A new panel needs no second version.
- **Nothing depends on a headset being there.** Without one, no button appears. What a place needs is fetched or built only when one goes there.

## Where things are

| File | What is in it |
| --- | --- |
| `src/core/headset.ts` | what headsets there are, putting on and taking off, `useHeadset`, `useIndoors`, `usePlace` |
| `src/scene/Headset.tsx` | the session: eyes, hands, rays, sheets, names, flights of the table |
| `src/scene/table.ts` | where the map stands and how large, and how hands move it. Only arithmetic, with tests |
| `src/scene/mirror.ts` | an element of the page as a picture, and what lies where on it |
| `src/scene/console.ts` | a table that projects a map: keys on the rim, light, frames of the screens |
| `src/scene/controlroom.ts` | the hall round it, and what shows something in it |
| `src/scene/edges.ts` | ends a world without an end at the edges of the table |
| `src/scene/model.ts` | loads a place, full or light |
| `src/themes/planets/room/` | the hall of the sixties as the app loads it, made by [`art/room/`](../art/README.md) |
| `src/themes/aquarium/Home.tsx`, `home/` | the room at home, made by [`art/home/`](../art/README.md), with its fire and its clock |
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
| set `endless` if the world goes on past what is framed, such as a sea or streets | in a place with a hall it ends at the table, where it would bury the keys. Shaders written by hand are trimmed too, and need no lines for it |
| write names with `Label`, not with `Html` | only `Label` is seen in a headset |
| leave out sky, sea and all else round the map while `useIndoors()` is true | in AR the real room is the backdrop |
| in a shader, take sizes from `modelViewMatrix`, not from `modelMatrix` | the scale of the room is in the view |
| for points of light that belong to a thing, multiply `gl_PointSize` with `uScale`, set from `dotScale(gl)` in every frame | a pixel of a headset covers more than one of a window |
| make rays cheap (`raycast={() => null}` on what is only for the look) | a hand points all the time |

`--bg` is also the glass of the table, on which names are written. `src/themes/headset.test.ts` runs over every theme and checks what can be checked: contrast, colours, the files of a room, and most of the rules above.

### A place of its own

`place` in `index.ts`, `Place` in [`types.ts`](../src/themes/types.ts). `name` and `note` are on the switch. Say in the note what one gets when it is off. Then there are two ways.

**The theme draws it.** `usePlace()` says `'vr'` or `'ar'` while one is there, and nothing otherwise. The aquarium does this:

1. Its `Rig` gives a framing with `stand`: how many units of the map are a metre, how high the floor is, and how far off the target. Then the map is as large as in life and stands on the real floor, whoever looks. In VR hands do not move it, as a house does not follow a hand; in AR they do, to put it where there is a table.
2. In VR it draws what is round it, also behind the viewer and over them: they can turn round.
3. In AR it draws only the thing itself, without walls or table.

The bar over the map stays, and panels are where they always are. The room itself is a model from `art/home/`, loaded with `fetchModel`. It holds the frame of the tank, so `onTable` gives the water the shape of that frame, however many machines there are.

**A hall with a table that projects the map.** The planets do this. `hall` brings the models, and the app adds keys, screens and lamps:

```ts
place: {
  name: 'Control room', note: 'In the headset: …',
  hall: () => import('./room/index.ts'),
  light: '#dde8ff',                     // colour of the light: it multiplies, so stay near white
  keys: '#3a3f4a', frames: '#8a8172',   // keys of the table with words in --ink, frames of the screens
},
```

To make one:

1. Copy `art/room/` to `art/<place>/` and change `build.py` and `needs.json`. The [README](../art/README.md) there has the steps from there to the files. Take only models that may be given on, best CC0, and name them in [ASSETS.md](../ASSETS.md).
2. Pack it into `src/themes/<theme>/room/`, and copy the `index.ts` of the planets there.

What the app expects:

- **`table.glb` and `room.glb`**, each also as `-light`, and for each mesh a picture of its name: `hall.webp`, `hall-light.webp`. In AR only the table is used.
- **The middle of the table at the origin, the platform at height 0**, y up, and the viewer at z 1.6, with eyes at 1.4. The app sets the height to the real one: the room moves, and the foot of the table stretches below 0.4.
- **The rim of the table as it is**: from radius 0.66 at height 0.905 to 0.99 at 0.74, and free for 42 degrees to both sides of the viewer. The keys lie there. The glass is at 0.64.
- **`places.json`** says where the app puts what shows something: `screens`, `boards`, `clocks`, `reels`, `sign`. `Places` in `types.ts` has their sizes. Leave out what the room does not have.
- **Light is painted on.** No lamp of the scene falls on the room, as every theme has its own.
- **What gives light means something.** Lamps, screens and clocks show the homelab. Keys and dials that are only for the look stay dark.

## Weight

A headset draws everything twice, 72 to 120 times a second, and the map comes first.

| The hall of the planets | On a PC | On a headset with a computer in it |
| --- | --- | --- |
| to fetch | about 6 MB | about 4 MB |
| triangles, for each eye | 430,000 | 250,000 |
| draws, for each eye | 4, about 10 for what shows something, 2 for each key | the same |

`light()` in `model.ts` chooses by the name of the browser. For a hall of your own, stay below these. The room of the aquarium takes 3 MB and 180,000 triangles, or 1.5 MB and 90,000.

## Trying it

- **Without a headset**: the extension *Immersive Web Emulator* for Chrome gives the page a headset and two controllers. Start the demo (`DEMO=1 npm run dev`) and open `http://localhost:5173`; `localhost` needs no HTTPS.
- **With one**: a PC headset opens the same address. One of its own needs HTTPS, see [the guide](guide.md#in-a-headset).

An emulator shows neither the frame rate nor how it feels, so say in the pull request what you tried it on. Look at:

- [ ] the whole map and one machine, in VR and in AR, at the place of the theme and out of it
- [ ] names: readable, at the right place, and gone past the edge of the table
- [ ] every key, *Find* with the keyboard, and the way back from the past
- [ ] taking, turning and stretching the map, with controllers and with bare hands
- [ ] behind you, and up

## Known limits

- `Mirror` draws text, icons, plain colours and borders. Gradients, filters and pictures from elsewhere are not seen.
- With many apps on one planet some names overlap.
- The keyboard in the scene has no accents.
- Hands are shown as rays only.
