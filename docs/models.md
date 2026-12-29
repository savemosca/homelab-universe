# Models of your own

Some models can be replaced without a build: put a file with the right name into one folder on the server. Every browser and headset that opens the map gets it from there, a [kiosk](access.md#kiosks) too.

| File | What it replaces | Objects it must have |
|---|---|---|
| `keeper.glb` | who looks out of the bathysphere | |
| `diver.glb` | who walks over the sand and bores into it | `body`, `leg`, `arm`, `sleeve`, `drill` |
| `bathysphere.glb` | the bathysphere | |
| `radio.glb` | the old radio | |
| `bronzes.glb` | the two bronzes in the sand | |
| `temple.glb` | the fallen column and the jars | |
| `delivery.glb` | the small boat that brings a new version | |
| `submarine.glb` | the boat that went down | |
| `chest.glb` | the chest | |
| `statue.glb` | the statue | |
| `house.glb` | the house that somebody lives in | |
| `vending.glb` | the machine that sold drinks | |
| `computer.glb` | the old computer, without its fish | |
| `lighthouse.glb` | what of the lighthouse is above the water | |
| `rooftop.glb` | what stands on a roof of the city | |
| `giant.glb` | the giants between the towers of the city | |
| `neon.glb` | the pictures in neon on the towers | `one`, `two`, `three`, `four` |

Where there is no file, the model of the project is shown. A file that cannot be used changes nothing either, and the reason is in the log of the server or in the console of the browser.
The list is in [`shared/models.ts`](../shared/models.ts). The animals are not in it: their colours and strokes say how an app is doing.

## The folder

It is `config/models/`, or what `MODELS_DIR` says. In the image it is `/models`:

```sh
docker run --rm -p 127.0.0.1:8420:8420 -e DEMO=1 -v ./config/models:/models:ro ghcr.io/savemosca/homelab-universe
```

On Kubernetes mount a volume there, read only. A ConfigMap holds 1 MB at most, which is little for a model. New files are found when the page is loaded again.

`config/models/` is left out of git and of the image, so what is in it stays with you. Whether you may use a model is between you and whoever made it. If others can reach your server they can download it: set a [login](access.md).

## The file

- Binary glTF (`.glb`), 32 MB at most, with its pictures inside. Meshopt compression works, Draco and KTX2 do not.
- `y` is up, and the front looks along `+z`. Sizes are those of our models:
  - `keeper`: the origin is the middle of the window. About 0.6 wide, from -0.9 to 0.55 high. The window shows a circle with a radius of 0.6.
  - `diver`: feet at 0, about 2.9 high.
  - `bathysphere`: feet at 0, 3.4 high, with the window at a height of 1.55.
  - `radio`: foot at 0, 1.6 high.
  - `bronzes` and `temple`: the sand is at 0. They share an origin and lie up to 5 away from it.
  - `delivery`: the middle of its hull is at 0. About 1.3 long with the bow at `+z`, and 0.5 wide. It carries a crate below it, from -0.25 down.
  - `submarine`: the sand is at 0. About 21 long with the bow at `+z`, 5 wide and up to 9 high. The lowest 0.75 is buried.
  - `chest`: foot at 0. About 3 wide, 2 deep and 3 high.
  - `statue`: foot at 0, about 6.3 high.
  - `house`: foot at 0. About 7 wide and 9 high, with the door in front.
  - `vending`: foot at 0. About 2.8 wide and 5.5 high.
  - `computer`: foot at 0. About 2 wide and 2.5 high. The goldfish swims before its screen, at a height of 1.6 and 1 before the middle.
  - `lighthouse`: the surface is at 0. About 4 wide at its foot and up to 10 high. It should reach a little below 0. An empty object called `glow` says where the shine of its lamp is.
  - `rooftop`: the roof is at 0, and is up to 1.9 wide. About 4 wide and 5 high; it may reach 2.4 down around the top of its tower.
  - `giant`: foot at 0, up to 16 high and 7 wide. The lowest 3 are buried.
  - `neon`: each part has its middle at 0 and is about 2.2 wide and 2 high, flat against a wall behind it. A city shows as many of them as it has room for, beginning with `one`.
- A few hundred flat faces look best beside the rest.

Two names of materials mean something:

- `theme`: lit as everything around it, with the net of light and the night. It takes its colours from the corners (`COLOR_0`).
- `lamp`: shines in the colour of the moment, for the lamps of the diver.

For `bathysphere`, `rooftop`, `giant`, `neon`, and from `submarine` to `computer`, `lamp` is what shines by itself, such as windows. It takes its colours from the corners too, and goes dark with the host.

For `lighthouse`, `theme` takes only the colours of the corners, without light and shade, and `lamp` is its globe.

Any other material stays as it is in the file.

**The diver moves**, so its objects stand at their joints: `leg` at the left hip (it is used for both), `arm` at the left shoulder, and `sleeve` at the right one. `drill` hangs on `sleeve`, turns about its own `z`, and is about 1.25 long. `x` is positive on its left.
An empty object called `glow` says where the shine of its lamps is.

## Another model that can be replaced

Add its name to `MODELS`, and put ours inside `<Model name="…">` from [`src/scene/swap.tsx`](../src/scene/swap.tsx). If parts of it move, name them in `parts`, and use `useSwap` with one `<Piece>` for each.
