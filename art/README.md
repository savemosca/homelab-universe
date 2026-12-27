# Places for headsets

The control room of the planets and the room at home of the aquarium, put together in Blender from models that may be given on, with the light painted on them. What the app expects of a place, and how a theme gets one, is in [docs/headsets.md](../docs/headsets.md#a-place-of-its-own).

```sh
python3 -m venv .venv && .venv/bin/pip install bpy numpy pillow   # Blender as a module
npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp
python3 fetch.py home                                  # or room: models and materials of Poly Haven, CC0
LOOK=1 SPP=24 OUT=look .venv/bin/python bake.py home   # four pictures in 20 seconds, to see how it gets on
.venv/bin/python bake.py home                          # paints the light, some four minutes
.venv/bin/python tone.py out/home
node pack.mjs out/home ../src/themes/aquarium/home     # room goes to ../src/themes/planets/room
```

`Q=.25 SPP=8` before `bake.py` makes a quick trial of the whole way.

| File | Does |
| --- | --- |
| `room/`, `home/` | the places. `build.py` says what stands where, `needs.json` names each model and material |
| `kit.py` | what they are built with: materials, shapes, models, lights. Metres, z up, y ahead |
| `fetch.py` | fetches what a place needs into `ph/`, or where `PH` says |
| `bake.py` | joins all into one mesh for each of `SETS` (`table`, `near`, `hall`, `props`, at home also `floor`), drops what nobody can see from where one stands, paints the light, smooth, and the materials, sharp, writes `places.json` |
| `tone.py` | turns measured light into pictures. The number is the exposure, 2 by default |
| `pack.mjs` | packs the full version and the light one |

`build.py` ends with four things for `bake.py`: `EYE`, where one stands, `VIEWS`, from where else one may look, `LEAFY`, materials that are seen from both sides, and `PLACES`, where the app adds something.

`table` is what stays in AR: the table of the control room, the frame of the tank at home.
