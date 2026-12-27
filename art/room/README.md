# The control room

The hall that *Control room* puts round the map in a headset. Only what shows something of the map is drawn by the app (`src/scene/controlroom.ts`): lamps, screens, clocks, reels and the sign. All else is one model with its light painted on.

```sh
python3 -m venv .venv && .venv/bin/pip install bpy numpy pillow   # Blender as a module
npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp
python3 fetch.py              # models and materials of Poly Haven, CC0
.venv/bin/python bake.py      # build.py puts it together, bake.py paints the light
.venv/bin/python tone.py out
node pack.mjs out ../../src/scene/room
```
