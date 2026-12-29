# Reading the map

![A demo homelab as planets around their host](planets.jpg)

The physical machine is a sun, and what runs on it goes round it inside the dashed line, the control plane
closest and fastest. They wait while you point at one or visit it. Every machine that carries apps is a planet, and every
app is a country on it. Each machine has a world of its own, with its own sea,
rivers, plants and things to see: ocean, desert, ice, savanna, reef and more.

| Sign | Means |
| --- | --- |
| Size of a planet | memory of the machine (planets without a ring are groups, sized by what they hold) |
| Size of a country | memory in use (the smallest apps are drawn a little larger, to stay clickable) |
| Empty ground, and the gap in the ring | memory not in use; the ring turns amber above 85% |
| Grey land with towers | memory used by the system and the node agents |
| Colour | purpose, or another question chosen above the list; apps of one group are neighbours |
| Amber count under a planet | apps on it that are down or degraded |
| Speed at which a planet turns, lights at its poles | how busy its CPU is |
| Moon | a graphics card, with an arc around it for each share that apps can take; taken ones shine |
| Rings around Networks | one band for each network |
| Glowing disc, in a simulation | apps that would fit nowhere |
| Smoke | down |
| Meteor on a country | restarted in the last 24 hours |
| Craft in orbit | more apps, more craft; more CPU, more speed |

Close to a planet the names of the largest apps stand still beside it, each tied to its country by a line that follows as the
planet turns. Choose one and the planet turns it to the front and stops. Drag the planet to turn it yourself. Point at any country to read the others.

![One machine from close by, with its largest apps](planet-near.jpg)

## What apps build

Apps build on their land, and what they build tells what they are:

| Building | Meaning |
|---|---|
| Lighthouse | has a page that people can open |
| Stack of discs | a database |
| Silos | its volumes, larger for more room |
| Windmill | has scheduled jobs; it turns if one ran in the last ten minutes |
| Twin towers | runs more than one copy |
| Crane | younger than a week |
| Road | joins apps on one planet that need each other or share files |

Roads go round the water, and over a bridge where they cannot. The oldest apps of a planet, a month old or more, have monuments. Which bridge or monument it is means nothing.

What moves is work that was really seen: a **rocket** leaves when a scheduled job finishes, a **geyser** rises when an app suddenly
uses much more CPU, and **carts** run on the roads, faster when both apps work harder.

## The sky

The sky has events of its own. Some mean something:

| Rare sight | Meaning |
|---|---|
| Comet | a job that runs once a day or less has finished |
| Nova | an app that was down is healthy again (amber), or a new app was born (blue) |
| Light through three planets | their orbits have really brought them into line |
| Arches of fire on the star | more frequent when the nodes work harder |
| Storm over a country | the app is degraded |

Others are only for those who stay a while: an old probe on its way out, a shooting star, and many of them on the nights of the
real meteor showers. Add `?sky=comet` (or `nova`, `alignment`, `probe`, `shower`, `ward`, `cargo`) to the address to see one now.

[What stands for what](events.md) has every event and sign, in all four themes side by side.

All of this is in the app as well, behind the **Legend** button or the `L` key. `F` is full screen, `M` music, `/` search.

## Moving around

**Moving.** A click goes in, a click on empty space or `Esc` goes one step out, and the arrow keys go to the next app or machine. **Tour** (`T`) moves
by itself, by machine, by largest app, along the cables, or keeping watch on what needs attention. *All themes* shows a few machines in your theme, the next ones in another, and so on; when you end it, your theme is back.
*Repeat*, in the menu and beside the controls of a tour, says whether it begins again at its end. `?repeat=off` decides for one page. *Pace* is slow, normal or fast, or `?pace=slow` for one page.

**Tablets and older machines.** *Settings*, *Appearance* has three choices under *Detail*. *Full* shows everything and never changes. *Light* shows the same facts
with fewer pixels and polygons and without glow. *Automatic* starts full, and turns light on a small iPad or where the picture is not smooth.
`?quality=light` or `?quality=full` decides for one page, also together with `?tour=wall`; `?theme=aquarium` does the same for the theme. On an iPad, *Add to Home Screen* opens it without the bars of Safari.

**Sound on a wall.** Browsers let nothing sound until somebody touches the page, and no page can change that. A screen that starts at the computer needs nothing more: switching it on is that touch. A tour without the computer
asks for a touch, which is for the sound alone, and goes on. To have sound without any touch, allow it on the device: in a managed Chrome with the policy `AutoplayAllowlist` and the address of the map; for a kiosk that you start yourself, with
`--autoplay-policy=no-user-gesture-required`; in Safari on a Mac under *Settings*, *Websites*, *Auto-Play*; in Firefox beside the address. An iPad always wants one touch after the page has opened.

**Ray tracing.** *Settings*, *Appearance* has a switch for it, in every theme and also with the CRT screen: soft shadows, dark corners, and light from what shines. On the night island the islands stand in the water; planets are lit by
their star; the blueprint gets shadows of thin ink. It wants a fast graphics chip. With *Detail* on *Automatic*, where the picture is not smooth, it first casts fewer rays, then draws a less sharp picture, and only then
goes off; on *Full* it stays as it is. Not in a headset.

**A photo.** *Take a photo*, in the same place, hides the interface. Choose the view, then hold still: the picture develops by path tracing, and *Save* keeps it as you see it, the CRT screen included. Planets and fish hold still meanwhile. `Esc` leads back. It needs full detail, and is not in a headset.

**Upscaling** draws fewer pixels and sharpens them with AMD FSR 1, which runs on NVIDIA, Intel, Apple and AMD alike. *Quality* draws two thirds of each side, *Performance* half, where small names on roofs blur. It is there with full detail, in every theme but the blueprint.
DLSS, XeSS and MetalFX are not offered, because browsers give no page access to them. *Frame rate* shows what it brings.

**On an ultrawide screen**, 21:9 or 32:9, the orbits get wider with the window. Nothing has to be set.

**On a phone.** A tap takes the nearest planet or name, so it need not be exact. The bar on top of the panel folds it, by a tap or a pull, and leaves the
window to the scene.

**Clean view.** During a tour only the scene is left, with a line about each stop; a touch brings back the controls. It is a switch in the *Tour* menu, the
eye next to the controls, the key `H`, or `&clean` in the address. For a tablet on the wall: `?tour=wall&clean`, added to the home screen from Safari.

**A card on another dashboard.** `/api/summary` answers with `apps`, `status`, `freeMemoryBytes` and `clients`. `freeMemoryBytes` is left out where no machine tells how much is in use. With a login, set `access.openSummary` to let it in.

**A screen that is always on.** Open the page with `?tour=wall`: every machine and every app without end, with what needs attention in between.
Controls and pointer hide, the screen stays awake, and the page finds its way back after a server restart, an update, or two minutes after somebody
used it. With `?intro=on&tour=wall&clean` it begins at the computer, and `&night=22-7` makes it dark between these hours. `?tour=` takes `themes`, `mine`, `story`, `grand`, `worlds`, `apps`, `links` and `watch` too.

**Keep the screen on.** During a tour the screen always stays on, also while the tour is paused. Outside of a tour the device keeps its own rules, unless you turn on
*Keep the screen on* under *Appearance*, or add `awake` to the address: `?awake`. A wall screen has the same choice in its settings. It needs HTTPS.

**Tablets.** Safari allows the screen to be kept on only after a touch, and forgets it when the page loads again, as it
does after an update of the server. For an iPad on a wall also set *Settings > Display & Brightness > Auto-Lock* to *Never*.

**Tours by theme.** `nodes`, `doors` (apps with an address), `data` (largest volumes), `jobs` (what ran last), `busy` (most CPU), `new` (youngest apps),
and one for every purpose in your configuration, `purpose:<id>`. Each stop says why it is there.

A few things are not in the legend. They are yours to find.

## In a headset

Where the browser finds a headset, *VR* and *AR* appear in the bar on top. The map becomes a model in front of you, leaning a little towards you: you can walk round it and lean in. In AR it
stands in your own room, without sky or sea. Every theme works, and the panels, the search and the tours are there too, to your left.

| With controllers | With bare hands | Does |
| --- | --- | --- |
| trigger | pinch | opens what the ray is on |
| grip, and move | pinch on empty space, and move | takes the model along |
| both grips | both hands pinched | stretches and turns it |
| stick, or the pad of a Vive pressed | | up and down for size, left and right to turn; over a panel, up and down roll it |

A bar over the map says which one you see, **Live**, **Past** or **Simulation**, and leads back to live. It also has *Back*, one step out; *Recentre*, which puts the map in front of you again wherever you
stand; *Find*, with a keyboard in the scene; *Speak*, to ask by voice; and *Leave*. The button of the headset ends it too. Another theme or another *Detail*
also does, as the picture is made anew: put it on again. A tour waits as soon as you take the map.

Two themes have a place of their own, with a switch under *Settings*, *Appearance*. Off, you are in the middle of the map.

**Planets, *Control room*.** A table projects the galaxy, in a room as the sixties saw the future: the bar becomes keys that go down when pressed, with a lamp that says which map you see, and the panels are screens in frames.

On the round boards there is a lamp for every app and machine, in the colour of its state; the desks show how full your machines are, of the two clocks over the window the left one has the hour of the map and the right one that of the world, and the reels turn while readings come in. All other keys and dials are there for the look. In AR only the table is there: the room is yours. You can
switch while you wear the headset.

**Aquarium, *At home*.** The tank stands on a table in a living room at night, as large as a real one: step up to the glass. In AR there is only the tank, which you can take and put on a table of yours.

- **It needs HTTPS.** Browsers offer headsets to secure pages only, so at `http://192.168.1.10:8420` the buttons do not appear. Put the map behind a
  [proxy](deployment.md#behind-a-proxy) with a certificate that the headset trusts. `localhost` works too.
- **Quest and other headsets with a browser of their own**: open the page in that browser. *Automatic* detail is light there.
- **Vive and other headsets on a PC**: start SteamVR, then open the page in Chrome or Edge on Windows, with SteamVR as the OpenXR runtime (SteamVR, Settings, OpenXR).
- **By voice**: *Speak* is there when `assistant.speech.listen` is set, see [Questions to a model](assistant.md#by-voice). The browser asks for the microphone the first time: better allow it before you put the headset on. A Quest uses its own; on a PC it is the
  microphone chosen in Windows or in the browser, so choose that of the headset there.
- **No buttons?** The page is not on HTTPS, SteamVR was not running, or the browser has no WebXR, as Firefox and Safari on a computer.
- **Phones** with ARCore show *AR* in Chrome as well.

How it is built, and how to make a theme for it: [Headsets](headsets.md).

## Other themes

Three more themes tell the same story. **Night island** is a city at sea: buildings are apps, their height and lit windows are
CPU, green land is free memory. **Blueprint** is the same city as an engineering drawing.
**Aquarium** puts you under water. It starts from the same old computer. The host is a wreck, and every machine is a shoal round
a leader that could live in no tank: a ring of light shows memory in use, and empty bubbles are free places. The shoals swim through the whole tank: a grotto, a city, the wreck, an arch.
The camera follows the one that you choose. When you touch nothing for a while it goes from one to the next; *Moving camera* under *Settings*, *Appearance* turns that off.
Apps are its fish, larger with more memory. An octopus is a
database, a pufferfish has scheduled jobs, a jellyfish is a network. Shells on the sand do not run: closed ones are scaled to zero, those with a pearl are jobs that wait for their time. Ink means degraded, bones mean down, a hook is a security hole.
A bottle goes up when a job finishes, a submarine brings a new version, sharks are attacks that were turned away. [What stands for what](events.md) lists it all, and [Aquarium](aquarium.md) tells more. There are rare
sights as well: add `?sky=comet` (or `nova`, `ward`, `cargo`, `shower`, `probe`, `cat`, `moray`, `serpent`, `kraken`, `dolphins`, `squid`, `crab`, `leap`) to the address to see one now. It has music
of its own, and more instruments join in when you look at one machine.

![The aquarium by day](aquarium.jpg)
![The night island](island.jpg)
![The blueprint](blueprint.jpg)

**Day and night.** The star lights the side of a planet that faces it. As the planet turns, night passes over its countries, and the apps that run light
their land: more of it with more CPU. In the aquarium the sun rises and sets when it really does, at every season, in the city after which the time zone of your browser is named, such as Rome; no location is
asked for. At night lanterns and corals light the bottom. The night island and the blueprint follow the clock: night until 6, sunrise until 8, sunset from 18
to 20, and while you look back the light of that hour. The island lights its street lamps, except around a machine that has stopped. Nothing is told only at
night: CPU and state are there at every hour, and colours keep their meaning. *Day and night* under *Settings*, *Appearance* switches it off.

## What you can do

- **Select an app** to see its node, the host under it, where its data lives and what it needs, with lines to each.
- **What if it stops?** On a node, the planet goes dark and its apps fly to the nodes that may run them and have memory left to reserve;
  the others end on a red planet of their own. The answer tells apart what stops, what restarts elsewhere, what goes on with fewer copies, what loses its address and what misses something it calls.
  Behind a switch, machines go on but are cut off. It only simulates; nothing is touched.
- **To do**: one list of everything that asks for something, worst first: faults, holes, old backups, disks that fill up, copies that share a node, memory
  reserved and never used. Each line says why it matters and how to begin, and lights up on the map what it is about.
- **Where a fault began**: what is down because something else is down is told as its consequence, not as one more fault.
- **How to switch it off**: with *What if it stops?*, the steps in order to stop a node, the host or a switch with the least trouble. It only tells; you do.
- **Timeline**: at the top, or `P`. It brings back the whole map as it was over the last day, week or month. Bars show how much changed, red when something went down. Drag, play, or go from one change to the next; a month
  plays in about a minute. *Back to now* or `Esc` returns. After an hour away, the overview says what changed since your last visit.
- **The story so far**: a tour through the best moments of the last month, each seen as it was: who came, who moved, who got back up. Under *Tour*, or *Tell the story* on the timeline. It needs a few changes to tell. Screens on a wall see no past, so they have no story.
- **Your views**: *Tour*, *Save what you see* keeps a place with its theme and colours, a name and a line about it. In order they make *Your tour*. What an administrator saves is for everybody, and a wall screen can open one or tour them all
  (`?view=…`, `?tour=mine`). Without a login, or for a viewer, they stay in the browser.
- **Ask**: questions in any language about what is on the map, answered by a language model of your choice from facts that the map has worked out. Names in the
  answer are links, and what it speaks of lights up. With speech models, press the microphone to ask, and hear the answer.
- **Four ways to colour it**: by purpose, by where the data is, by who can open it, and by what happens to each app if its machine stops.
- When a pod really moves, its app flies to the new node.

![Simulated loss of a node: it is dark, and its apps have moved](simulation.jpg)

## Keys

Click a node, then an app. Click a purpose in the list to highlight its apps. Every visit, and every reload,
starts at the desk and then shows the whole homelab; `?intro=off` skips the desk, and `?intro=on` puts it before a tour too. The rack on the desk, with its lights, is there for the look: it says nothing of your homelab.

Drag to move, drag with the right button (or two fingers) to turn, scroll to zoom where you point. Click the name at the top left
to return to the whole picture. In the aquarium one is in the middle of it, so there dragging turns the view and the right button (or two fingers) moves it.

| Key | Does |
| --- | --- |
| `←` `→` | previous or next node or group, or app inside it |
| `Esc` | go back one level |
| `A` | ask about the homelab |
| `T` | choose a tour |
| `P` | timeline, or back to now |
| `Space` | pause a tour, or go on |
| `H` | during a tour, only the scene |
| `L` or `?` | legend |
| `F` | full screen |
| `M` | music on or off |
| `/`, `⌘K` or `Ctrl+K` | search by name, node, share, address or status |

The music is written by the app while it plays (`src/core/music.ts`): wide and slow over the whole picture, busier close to a
machine, dark during a simulated failure. Eleven pieces
take turns, starting from a random one at every visit; pick one under *Settings*, *Sound*, where the volume is too. Browsers let it start at the first click.

## Limits of the simulation

It follows pod placement, share servers named in `storageHosts`, cables seen by UniFi, and the `links` in the config. A
dependency nobody declared, such as an app that needs a database, is not seen; a call found in the settings of an app counts
as something it would miss, not as a reason to stop. An app moves only where its node selector, affinity, tolerations and
devices such as GPUs allow, and where its memory fits both what is not reserved and what is not in use. Apps are placed
largest first, each on the node with the most room. CPU requests, priorities and disruption budgets are not considered.
A machine with two network cables is taken to have the one UniFi sees.

Apps outside Kubernetes, such as containers of Docker, are not moved by anybody: when their machine stops, they stop.

## Where nobody said

**Somewhere** holds apps that run, or wait for a place, on a machine that is not known. Give an app of the config a `runsOn`. **Not running** holds what is
scaled to zero, stopped, or waiting for its schedule.
