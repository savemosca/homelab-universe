# The rack on the desk

The intro shows a desk with an old computer and, to its right, a small rack. The desk is a picture; the rack in it is a 3D model of our own. The app needs nothing from this folder: it only shows what comes out of it.

| File | What it does |
| --- | --- |
| `rack.py` | models the rack in Blender and renders it on a transparent ground, with its shadow on the desk. Next to `r_wide.png` it writes `r_wide.json`: where the lights are |
| `compose.py` | lays the render over the picture of the desk, and mends what the rack before this one leaves uncovered |

There are two pictures, `wide` and `tall`, for windows that lie and that stand. Both come from one model; only the camera differs.

## Make it again

Needs Python 3.13 and `cwebp`. It renders on a Mac with Metal; elsewhere change `METAL` in `rack.py`. The first render may take a minute or two, the others some seconds.

```bash
python3.13 -m venv /tmp/rack && /tmp/rack/bin/pip install numpy pillow bpy==5.3.1 --extra-index-url https://download.blender.org/pypi/
mkdir -p /tmp/rack/desks
for n in macintosh macintosh-tall; do git show 88fea2c:public/art/$n.webp > /tmp/rack/desks/$n.webp; done
for v in wide tall; do
  /tmp/rack/bin/python art/rack/rack.py $v /tmp/rack/r_$v.png 2 64
  /tmp/rack/bin/python art/rack/compose.py /tmp/rack /tmp/rack/desks $v /tmp/rack/$v.png
done
cwebp -q 90 -m 6 -sharp_yuv /tmp/rack/wide.png -o public/art/macintosh.webp
cwebp -q 90 -m 6 -sharp_yuv /tmp/rack/tall.png -o public/art/macintosh-tall.webp
```

**Always start from the desks of `88fea2c`**, as above, never from those in `public/art/`: these have the rack and its shadow already, and would get a second shadow.

If a light moved, was added or was taken away, put the new places into `desk.json` too:

```bash
node -e '
const fs = require("fs"), file = "src/themes/night-desk/desk.json", desks = JSON.parse(fs.readFileSync(file))
for (const v in desks) desks[v].lights = JSON.parse(fs.readFileSync(`/tmp/rack/r_${v}.json`))
fs.writeFileSync(file, JSON.stringify(desks, null, 2).replace(/\{\s+"kind"[^}]*\}/g, (l) => l.replace(/\s+/g, " ")) + "\n")'
```

## How the model is built

All sizes are millimetres, those of a real rack 10 inches wide and 5 units high. `x` goes to the right, `z` up, `y` away from you; `PF` is the front of the panels. Units count from below:

| Unit | What stands there |
| --- | --- |
| 5 | patch panel, 12 jacks |
| 4 | hub for 10BASE-T, 8 ports and a coaxial one |
| 2 and 3 | server with a floppy drive, a second bay and handles |
| 1 | mains: a needle for the volts, lamps, a switch, a fuse |

What keeps it true:

- A unit is 44.45 mm. Each device fills whole units and is held by screws where the standard has its holes.
- Jacks are 16 mm apart, and ports 1 to 8 of the hub stand right below those of the panel.
- `links` says which jack goes to which port. Cables, plugs, and which lights of the hub work all follow from it.
- The things on it are of the eighties and early nineties, in the beige of the computer beside it. No names of real makers.

`C` holds the camera for each picture: size, millimetres to pixels, where the front left corner stands, and the vanishing point, measured on the picture. Change it only with the desk.

## Lights

*PWR*, *POWER* and the switch are lit in the render and stay on. The other lights are **dark** in the render, and the page lights them: call `light(kind, colour, x, z, width, height)` where the dark lamp is drawn. The needle of the volts goes the same way, but is not drawn at all.
What each `kind` does is in `src/themes/night-desk/intro.css`. See [the desk of the intro](../../docs/themes.md#the-desk-of-the-intro).
