# Architecture

```
sources ──> snapshot ──> universe ──> live events ──> store ──> theme
(server/sources)  (server/snapshot.ts)  (shared/universe.ts)      (src/core)   (src/themes)
                                 └──> history, assistant, summary
```

One process. Every few seconds it asks the sources, puts what they say into one description of the homelab, the *universe*, and sends that to every open page. Nothing downstream knows about Kubernetes or
Proxmox, and no source knows about planets.

| Folder | What is in it | May use |
| --- | --- | --- |
| `shared/` | the shape of the universe, and rules that both sides need: causes, simulation, to-do list, tours | nothing |
| `server/sources/` | one folder for each source | `shared`, and the contract beside it |
| `server/assistant/` | questions: what is looked up, what is checked, what the model may do to the map | `shared`, the `about.ts` of themes |
| `server/` | config, snapshot, history, icons, access, HTTP | all of the above |
| `src/core/` | state, layout, flights, sound | `shared` |
| `src/scene/` | the city, and what every world shares: camera, labels, lines | `shared`, `src/core` |
| `src/scene/Headset.tsx` | VR and AR over WebXR: the room laid over the map, rays and hands. `mirror.ts` copies the page onto sheets in the scene, `console.ts` and `controlroom.ts` are the table and the room that *Control room* puts round the map; its model in `room/` is made by `art/room/` | `shared`, `src/core` |
| `src/scene/Picture.ts` | how a frame is made: as ever, with rays (`rays/live.ts`), scaled up (`upscale.ts`), or as a photo (`rays/photo.ts`) | `src/core` |
| `src/ui/` | panels, search, chat; coloured by the theme | `shared`, `src/core` |
| `src/themes/` | one folder for each theme | all but `server` |
| `art/` | scripts that make pictures and models, run by hand: the app needs only what comes out | nothing |

## Words

- **Body**: anything on the map: an app, a node, a virtual machine, a network, a device.
- **Moon**: one running copy of an app. `nodeId` says on which machine, and that alone puts the app on a board.
- **Board**: a place in the picture. Every machine that carries apps has one; the rest are groups. `shared/rules/arrange.ts` decides.
- **System**: a group with a colour.
- **Link**: `runs-on`, `depends-on`, `shares-storage`. `found` marks one that nobody declared.

## A refresh

1. All sources are read at once, each at its own pace. The map waits 30 seconds for a slow one, then goes on with its last good reading.
2. Each source writes on a draft, in the order of its `order`: first those that find things, then those that complete them.
3. The links of the config win over what was found. Two things with one ID are reported, and the second is left out.
4. Icons are looked up, the reading is kept in the history if something changed, and all pages get it.

## Principles

- **Read only.** No feature may change anything in the homelab. The simulation only calculates.
- **No agent and no database.** One container and one file.
- **Say what is not known.** A thing that nobody checks is *Not monitored*, and an old reading shows its age.
- **Errors have two audiences.** `Trouble` carries words for the reader. Everything else is only logged as a code, because answers of other programs may hold secrets.
- **The model does not judge.** What is worst, fullest or oldest is worked out by rules, and what the model says is held against them.
- **Few dependencies.** The server has six. A source should need none: `fetch` and `getJson` go a long way.
