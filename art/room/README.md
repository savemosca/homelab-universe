# The control room

The hall that *Control room* puts round the planets in a headset. Only what shows something of the map is drawn by the app (`src/scene/controlroom.ts`): lamps, screens, clocks, reels and the sign. All else is one model with its light painted on. What the app expects of a hall, and how another theme brings one, is in [docs/headsets.md](../../docs/headsets.md#a-place-of-its-own).

```sh
python3 -m venv .venv && .venv/bin/pip install bpy numpy pillow   # Blender as a module
npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp
python3 fetch.py              # models and materials of Poly Haven, CC0
.venv/bin/python bake.py      # build.py puts it together, bake.py paints the light
.venv/bin/python tone.py out
node pack.mjs out ../../src/themes/planets/room
```

A trial takes under a minute: `Q=.25 SPP=8 OUT=trial .venv/bin/python bake.py`.

| File | Does |
| --- | --- |
| `fetch.py` | names each model and material, and fetches it into `ph/`, or where `PH` says |
| `build.py` | materials, shapes, and where everything stands. Metres, z up, y ahead, the table at the origin, the platform at height 0 |
| `bake.py` | joins all into four meshes (`table`, `near`, `hall`, `props`), drops what nobody can see from the platform, paints the light, writes `places.json` |
| `tone.py` | turns measured light into pictures. The number is the exposure, 2 by default |
| `pack.mjs` | packs the full version and the light one |
