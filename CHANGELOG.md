# Changelog

Versions follow [Semantic Versioning](https://semver.org). Before 1.0 a minor version may change the config.

## Unreleased

### Added

- **Keep the screen on**, a switch under *Appearance*, off by default, for the time outside of a tour. `?awake` in the address does the same, and wall screens have it in their settings.

### Changed

- During a tour the screen always stays on, also while the tour is paused. Outside of a tour tablets and phones no longer keep it on by themselves: turn on *Keep the screen on* there.

### Fixed

- Opened from the home screen of an iPhone, the desk of the intro fills the whole screen. A dark band was left above and below it.

## 0.52.2

### Fixed

- A tour through the aquarium showed the windows of the city while a shoal swam behind its towers. Shoals keep before the city during a tour, and the view comes closer to each app.
- Lines of light ran down the front of nearly every tower of the city, across its windows. One tower in seven has one now, as a stairwell between them.
- When nobody touches anything, the view goes to shoals in open water only.

## 0.52.1

### Fixed

- Shells on the sand touched one another once one was among them. Each has room of its own now, whichever way it is turned.
- A virtual machine that is switched off no longer swims along with the others. Its turtle sleeps on the sand.
- Two apps that are down never lie at the same place.

## 0.52.0

### Added

- In the aquarium a job that waits for its time is a shell with a pearl. It opens now and then, and sometimes lets go of a few bubbles. When the job has run in the last ten minutes it is wide open, and the pearl shines.

### Changed

- Apps that do not run lie on the sand. As soon as one job waited among them, all of them swam in a circle, closed shells too. A job that starts swims off as a pufferfish, and lies down again when it is done.
- The closed shell is modelled anew: its two halves meet.
- Octopus and nautilus swim as they do in the sea, by jet and tail end first, and a seahorse stays upright.

## 0.51.0

### Added

- Small waves wash against the foot of the lighthouse. They climb the side they come from, run down again, and leave foam that spreads and tears until the next one. It is seen from above and through the surface from below, and stands still with reduced motion. A lighthouse of your own gets them as wide as its foot.

### Changed

- The pale line around the foot of the lighthouse is gone, and the light of its lamp on the water is softer.

## 0.50.2

### Fixed

- At night, seen from above the water, the light of the lighthouse on its own shaft drew hard blue stripes over the surface. The water now covers it.

## 0.50.1

### Fixed

- The shaft of the lighthouse was almost black below the water and ended in a hard edge at the surface. Its stone grows paler on its way up, its lamp lights the first metres below the water at night, and a few faint lines of light run down it.

## 0.50.0

### Added

- Kelp grows between the towers of the city in the aquarium, stands on their ledges, hangs from bridges and tunnels, and moves with the water. The weeds of 0.49.1 were too dark and thin to be seen.
- Some of the ways between the towers are open bridges with railings, and small billboards shine beside a few corners.

### Changed

- The statues in the aquarium are sculpted like the two bronzes, with muscles, hands and folds of cloth: the giants between the towers, and the sailor at his wheel.

## 0.49.1

### Added

- What stands on a roof of the city, the giants and the pictures in neon can be replaced with models of your own: `rooftop.glb`, `giant.glb` and `neon.glb`.

### Changed

- The city in the aquarium has dark walls with many small windows, some lit and some not, lamps on the ledges and light that wells up from the streets, in place of large bright panels. Some towers stay almost dark, their crowns differ, and one shines like embers.
- The tunnels between the towers have arches and small lamps. Cables hang between the roofs, and weeds grow on the ledges.
- The tower that reaches out of the sea is a lighthouse as they stand on many coasts, a winter garden stands on a roof in place of the golden globe, and the giants spread their arms before a fan of stone.

### Fixed

- The towers were lit only in front and looked blind from the side. They are lit all round now, except where a neighbour stands right before the wall. One app still lights one row of amber windows.
- Two faces at the top of every step of a tower lay in one plane, and could flicker from above.

## 0.49.0

### Added

- In the reports of `REPORTS=true`, the title of a hole that attackers use begins with `[Exploited]`. These come first and are always listed, also with a low severity.
- Reports carry the labels by which Trivy Operator names the app and the container.

### Changed

- With `REPORTS=true` a report may be 500 KB instead of 250, so that far fewer holes are counted but not listed. Of the same severity, those with a fix come first.
- A report that did not change is written again about once a day, so that its date says when it was last looked at.

### Fixed

- Reports no longer name a file of the scan as the place of a hole, and an image named by digest alone no longer gets an empty tag: it takes the one that another container with the same image has, or none.

## 0.48.3

### Fixed

- In the settings a theme that only had the focus of the keyboard looked chosen, beside the one that was. The focus now has a colour of its own there, and on the buttons for music, detail and the like.

## 0.48.2

### Changed

- On a phone the timeline stands on the lower edge, as wide as the screen, with the name of the place above it. It was a card that let half words of the panel show round it.
- Where the bar at the top has no room for the whole way, it shows an arrow back and the name of the place. All steps used to be cut to a few letters. On a phone it shows the arrow alone.
- On a phone held sideways the sections of the settings are chosen from a list, as upright.
- Small buttons with the names of apps and machines are higher on touch screens.

### Fixed

- In the settings and the legend the scroll bar ran past the title and was cut off by the round corner. Only what is below the title scrolls now.
- In the list of settings the entry under the pointer looked like the chosen one and ran into it.
- The line round a button chosen with the keyboard was cut off in lists, or lay over the buttons beside it.
- Another section of the settings opened scrolled down as far as the one before, sometimes on an empty page.
- Notices in the settings were split into columns, and the names in them into pieces.
- On a phone the words of a setting with several choices were squeezed into a narrow column. The choices now stand below them.
- On a phone the last hour of the timeline was printed over "Now", and the arrow at the top did nothing. It now goes back to the present.
- Names of two lines in the list of groups touched the lines above and below.

## 0.48.1

### Changed

- The chest and the radio of the aquarium always lie in the corners behind you, between the places to the left and right and the one behind.

### Fixed

- Who scrolled before turning round in the aquarium stayed high above the sand and saw nothing at the sides. The view now comes down then too.
- The tail of the goldfish at the old computer was missing a piece when it swam to the left.

## 0.48.0

### Added

- One more [model that can be replaced](docs/models.md): `delivery`, the small boat that brings a new version. In a `bathysphere` of your own, `lamp` now shines.

### Changed

- What somebody lost in the aquarium no longer lies all in one strip behind you: there is a place to the left, one to the right and one behind. The view comes down earlier while you turn, so that you look at them and not over them.
- The things on the sand were compared with real ones. The ship has castles, rails, shrouds, look-outs and a third mast, the bathysphere stands on skids and has a hatch and a shackle, the anchor has flukes and a stock across its arms, the jars are amphorae, the probe has its instruments and its long arms, and the radio, the computer and the starfish were built again.

### Fixed

- On a narrow screen, who turned to the side in the aquarium saw only empty water.

## 0.47.0

### Added

- Turn round in the overview of the aquarium: what somebody lost lies on the sand below you, and other things lie there every time you look. New are a sunken boat, a chest, a statue, three heads of stone, a house in a shell and a machine that sold drinks.
- A kraken shares the grotto with the sea serpent. They take turns, in what comes out when a machine stops and in whose eyes look out of the dark.
- Every few minutes a swordfish, a manta or a pair of dolphins leaps out of the water, far off, as they do at sea.
- Six more [models that can be replaced](docs/models.md): `submarine`, `chest`, `statue`, `house`, `vending` and `computer`.

### Changed

- Fewer things lie about before the aquarium in the overview: the temple, the bronzes, the radio, the computer and the probe are now behind you. The teapot and the cap are gone.
- The animals were compared with photographs of real ones. The nautilus has a closed shell and a hood, the moray a blunt head, the octopus arms with some strength in them, the whale is a beluga, the plesiosaur has long paddles, its colours are seen when it passes, and now and then it puts its head out of the water; the sunfish, manta, swordfish, angelfish, clownfish, turtle, jellyfish and crab are closer to life. Corals branch, furrow and fan out.

## 0.46.6

### Added

- The caretaker of the aquarium throws up a little sand at every step.

### Fixed

- The boots of the caretaker of the aquarium touch the sand at every step, and do not go into it.

## 0.46.5

### Fixed

- When the host stops, the lighthouse goes dark and stays where it is. Its part above the water used to vanish.
- The globe of the lighthouse sways with its mast, and none of the lights under water is buried in the stone.
- The moons of a planet never pass through each other.
- The caretaker of the aquarium stands with both feet on the sand.
- Manta rays keep their thickness far away.
- Groups whose names begin alike, as Media Server and Media Tools, have different neon signs.
- With light detail, the rays of light in the aquarium reach across the whole of it.
- Baobabs have branches, balloons have ropes, the panel of the rover and the dish of the probe are held by something, and cars have wheels on the road.

### Changed

- Pearls, and the lights along the serpent, have fewer and flatter faces.

## 0.46.4

### Fixed

- While Brigid reads, the echoes that come up from the submarine are bent towards the ship.

## 0.46.3

### Fixed

- On the way into the aquarium the lighthouse is whole. Its upper part was missing until the dive was over.
- Rings and bubbles that pass before the lighthouse are drawn before it, and its light lies flat on the water, right from every side.
- From under water the lighthouse sways with the waves one looks through, and pales with distance.

## 0.46.2

### Changed

- The lighthouse is of stone, with dark panels and two storeys that step back. Its lamp is a globe on a thin mast that glows softly, and has no beam.
- `lighthouse.glb` replaces it with a model of your own. See [Models](docs/models.md).

## 0.46.1

### Fixed

- Around the foot of the lighthouse the water draws a thin pale line, instead of a ring of white balls.

## 0.46.0

### Added

- The city in the aquarium has a lighthouse: its tallest tower, in the middle of the last row, comes out of the water, and its beam goes round.
- Neon signs on the towers carry the names of your groups of apps, in their colours. With them come pictures in light, lamps that shine up the walls, and searchlights on the roofs. When the host has stopped they are dark.
- Now and then two eyes look out of the hole in the wreck.

### Changed

- The eyes in the grotto come close to its mouth, so that one sees them.
- A tablet keeps its screen on for as long as it shows the page, not only during a tour.

### Fixed

- The timeline is smoother, both dragged and played: planets no longer work out all their land again at every moment, and the aquarium keeps its sand and its city.
- With rays on, going from planet to planet no longer stops the picture on the way.
- The screen of an iPad went to sleep during a tour. Safari allows a page to keep it on only after a touch, so the page now asks again at every touch.

## 0.45.1

### Fixed

- Bridges on planets are solid. Their towers, houses and piers were built as in a mirror, so one looked into them.
- With light detail, narwhals keep their tusks, swordfish their bills and plesiosaurs their heads.
- In the aquarium kelp grows from the sand, also on slopes, corals have their tips on, and the lost cap lies on the ground.
- The crane holds its load.

## 0.45.0

### Added

- **The story so far**, a tour through the best moments of the last month. The camera goes to each app at the time when it came, moved, was updated or got back up.
- **Your views**: save what you see, with its theme and colours, a name and a line about it. In your order they make a tour of your own. What an administrator saves is shared, and wall screens can open one view or tour them all.
- **Music from elsewhere**: live stations, one for each theme if you like, and playlists of a Navidrome. If a stream fails the app plays its own music. See [Music](docs/music.md).
- **Speakers of the house**, through Music Assistant: somebody who has logged in can choose what plays, pause and set the volume.

### Changed

- **Timeline** is the new *Look back*. It has a button at the top and the key `P`, bars that show how much changed, days along the line, buttons for the change before and after, and what a moment holds under the pointer. A month plays in about a minute, however much has happened.
- On a phone *Tour* and *Timeline* are at the top of the panel.
- The demo has a month with more to tell.

## 0.44.0

### Added

- **Pace** of tours: slow, normal or fast, in the *Tour* menu, for each wall screen, or with `?pace=slow`.
- **Reload**, under *Wall screens*, opens the page anew on a screen that is online.

### Changed

- A wall screen that is open follows a view that was changed in the config file. A screen that was opened before this version needs its link once more for that.
- *System status* no longer warns about the public summary: it is a choice, and is shown under *General*.

### Fixed

- On *Planets*, choosing *Purpose*, *Data*, *Reach* or *Spare* stopped the picture for a moment, because every planet was built anew. Now only the colours change, and every country stays where it is.
- Where a machine does not tell how much memory is in use, the map called all of it free. It now says that this is not reported, and `/api/summary` leaves `freeMemoryBytes` out.

## 0.43.0

### Added

- **All themes**, a tour that shows a few machines in your theme, the next ones in another, and so on. Whatever needs attention comes first in each. When you end it, your theme is back. For a screen on a wall it is `?tour=themes`, or a choice under *Wall screens*. In a headset it stays in one theme.
- **Repeat**, a switch in the *Tour* menu and beside the controls of a tour: whether a tour begins again at its end. Each wall screen has its own choice, and `?repeat=off` decides for one page.

### Changed

- The grand tour repeats too, unless *Repeat* is off.

## 0.42.0

### Added

- **Settings**, a button of its own at the top and the key `,`. It takes the place of *Appearance* and *Management*. Everybody finds there *Appearance*, *Sound*, *Account* and *About*. Administrators also find:
  - **General**: title, public address, refresh interval, session length, and more.
  - **Users**: a name and a password each, as administrator or viewer. The first is made with a code from the log of the server, without writing a config.
  - **Single sign-on**: an identity provider, tested before it is saved.
  - **Wall screens**, **Activity** and **System status**.
  - **Configuration file**, to read. What it sets stays set by it, and is shown in grey.
- `access: { users: true }` asks for a login even when the file with the users is lost.
- A screen on a wall can be renamed and shown something else without a new link. It follows at once.
- `?intro=on&tour=wall` begins at the computer and then goes round. New screens do so, unless told otherwise.
- `?night=22-7` makes a screen dark between these hours. A touch lifts it for a minute.

### Changed

- Where an identity provider is the only way in, the map goes there by itself. After a login it opens what the address had asked for.
- A browser that is a screen on a wall says so in the overview, with a way to log in as yourself.
- With `HISTORY_DIR`, `settings.json` there holds what is set in the app, a client secret included. Protect its backups.

### Fixed

- The planets did not show at all where a machine does not tell how much memory its containers use, such as a Raspberry Pi with its default settings.

## 0.41.0

### Added

- **Management**, under *Appearance*, for whoever looks after the map. It makes links for screens on a wall, each with a name, a theme and a QR code, shows when a screen was last here, and shuts it out. It lists the last logins and refusals, and can end all logins. It tells what the map itself is short of: a config that was refused, a history that cannot be written, models that are not used, and settings that are not safe. Until now most of that was only in the log.
- `access.oidc.manage` says who of the people from an identity provider may do that. Without it nobody from there may. Whoever has the password may.
- `?theme=aquarium` opens the map in a theme.

### Security

- Logins can be ended before their time. Until now a stolen one worked until it ran out.
- Logins, refusals and changes of screens are written to the log of the server.
- With an `https` address in `access.publicUrl`, browsers are told to use nothing else for that name (HSTS). Forms and windows of other sites are kept away.

### Changed

- Everybody who manages has to log in once more after this update.
- With `HISTORY_DIR`, the file `access.json` there holds the screens and the last logins. Back it up, or make the links anew when it is lost.

### Fixed

- A tour that starts by itself, such as on a kiosk, stayed silent, and the touch that brought the music ended the tour. The music now starts at once where the browser allows it. Elsewhere the first touch is for the sound alone, and the tour goes on.

## 0.40.2

### Fixed

- A kiosk shows the models that you have put in place of ours. It showed ours, because it was not let in to the files.

## 0.40.1

### Changed

- Buildings on the night desk and on the blueprint, and the animals of the aquarium, no longer read their colours anew at every picture. That takes work off slow tablets, at every level of detail.

## 0.40.0

### Changed

- With light detail the animals of the aquarium cost less work: those out of view move at every third picture and small ones at every second, and swim on evenly in between. The red bands round machines without a good backup are drawn in one piece, at every level of detail.

## 0.39.2

### Fixed

- Opened from the home screen of an iPhone, the picture reaches the lower edge of the screen. A band as high as the status bar was left empty.

## 0.39.1

### Fixed

- In the aquarium the line of every hook comes down from the surface. It was of one length, and for whoever swam deep it began in the water.

## 0.39.0

### Changed

- With light detail the aquarium draws only what is in view: the city, the rocks and the ground in pieces, and the animals one by one. Animals far away and lanternfish have fewer faces, and only stone that is in the way dissolves, which small tablets are slow at.
- With light detail the bright band that crosses the old monitor is gone.

### Fixed

- The black edge of the old monitor reaches the bottom of an iPad, and is soft in Safari 18.

## 0.38.0

### New

- At night a dim lamp burns in the bathysphere of the aquarium, enough to see who looks out.

## 0.37.0

### Changed

- Light detail is much lighter, for small iPads and old machines. Buildings are drawn all together and the animals of the aquarium by species, instead of one by one; light on rough things is worked out without gloss; the lanterns of the aquarium cost less at night. Full detail, photos and headsets look as before.

### Fixed

- Light detail that keeps to 30 pictures a second no longer falls to 20 where a picture takes a little longer than usual.
- In the aquarium an animal no longer looks at all others to keep clear of them, only at those near it. In every theme, the browser is no longer asked thousands of times a second whether it should keep movement down.

## 0.36.0

### New

- The computer of the intro shows the version in a corner of its screen, before you press anything.

### Changed

- Carts on a road between two apps all go one way, one behind the other: they leave one town and are gone in the next, and no longer turn back or drive through each other. A very short road has none.

### Fixed

- The flight from one planet to another no longer stops for a moment on the way. What only shows on a visit is now prepared at the start and kept, and a changed map is drawn after landing.

## 0.35.0

### New

- **Models of your own.** Put a `.glb` in one folder on the server, and everybody who looks sees it in place of ours: for now six in the aquarium, such as the diver and who looks out of the bathysphere. See [docs/models.md](docs/models.md).
- In the aquarium, lanternfish light up at night, and fade at dawn.

### Changed

- The diver of the aquarium is a new machine: Limpet, with a ribbed shell, a claw and a screw for the sand.
- The animals, the two bronzes, the sea serpent and the things on the bottom of the aquarium are modelled anew, still in few flat faces.

### Fixed

- On tablets and older machines, light detail that settles for 30 pictures a second now keeps to them: not 15 where the browser itself gives only 30, as when an iPad saves power, and not more while the camera moves, as it always does in the aquarium.
- *Automatic* detail no longer takes a browser that saves power for a slow machine. Where the browser itself gives only 30 pictures a second, full detail, ray tracing and sharpness stay.
- In the legend and other wide windows the title and the bar below it have the colour of the window, also beside the scroll bar, and nothing shows through from behind.

## 0.34.0

### New

- **Ray tracing and photos in every theme.** On the planets mountains, towers and moons throw shadows away from the star; in the aquarium light falls through the city, the wreck and the shoals; on the blueprint shadows are washed in with thin ink. There a photo develops the light by path tracing, and the world holds still meanwhile.
- **Day and night in the aquarium.** The sun rises and sets when it really does in the city of your time zone. At sunset the water turns warm; at night the moon comes in through the windows of the house and a lamp on the table lights the animals, lanterns light the sand, corals shine and the windows of the city are brighter. Names, animals and signs stay as easy to read. The room that one sees on the way in has the same hour. *Appearance*, *Day and night* switches it off.

### Changed

- With *Detail* on *Automatic*, ray tracing that is not smooth first casts fewer rays, then draws a less sharp picture, and is switched off only if neither helps. So it stays on more often on large screens and with the CRT screen.

### Fixed

- With the CRT screen the edge of the glass no longer cuts off the frame rate.
- In the legend the title and the text no longer show through the bar with the names of its parts, and a part that is chosen there comes to rest right below it, also when the bar takes two lines.

## 0.33.0

### New

- **Roads on the planets go round the water**, and over a bridge where they have to cross it: some of them you may know, from San Francisco, New York, Sydney, London, Florence and Venice.
- **The oldest apps of a planet have monuments**, once they are a month old: from one to four, all different, small, and in keeping with the landscape.
- A sea serpent lives in the grotto of the aquarium, and comes out when a machine stops. `?sky=serpent` shows it now.

### Changed

- In the overview of the aquarium dragging turns the head instead of swinging the view round the middle of the tank, the wheel swims to the pointer without coming to an end, and the view slides along what is solid. The camera leaves a place that you have found alone for a minute and a half.
- The grotto is black behind a curtain of kelp. No light and no shoal is in it, and its rock no longer dissolves.
- Shoals have different rounds and keep further apart, and so do the fish in them and the groups near the bottom.
- The two bronzes are modelled anew and lie half in the sand, beside a column that has fallen.

### Fixed

- Two fingers apart on a trackpad moved the lens of the camera in the aquarium, and nothing moved it back.

## 0.32.1

### Fixed

- In the aquarium the view no longer comes out of the water: not when it is moved up, and not on its way from one place to the next.

## 0.32.0

### New

- The aquarium has eleven pieces of music, as many as the planets.
- Two bronze warriors and what is left of a Greek temple stand in the aquarium, before the wreck. They mean nothing.
- The diver has a day of its own: it walks slowly, stops, bores into the sand until it rises in a cloud, sees to its drill, looks about, or stares back.

### Changed

- In the aquarium dragging turns the view, all the way round, and the right button or two fingers move it. Glass, sand, wreck and rock hold the eye. With a shoal chosen the view stays as you turned it, while it swims along.
- With many apps the animals of the aquarium are smaller in the overview, and keep more room between them.
- The grotto is dark inside, and its mouth is a gap in a heap of rock.
- What lives on the bottom no longer stands in rows: crabs stroll, anemones grow in tufts, and animals that are not running lie asleep wherever they came to rest.

### Fixed

- Fish no longer jerk in the bends of their route.
- After the camera had moved by itself, it could be taken under the sand and out of the tank.
- On a Mac, pressing the right button on empty space left the machine you had chosen.
- The dark ground of the panel ends beside its text, not under it.
- On a phone the pictures of the themes no longer lie under their names, a source that does not answer no longer pushes the buttons at the top off the screen, and in the aquarium the water reaches the top.
- The outline of what the keyboard is on is whole on the tabs, the lists and the path, and can be seen on the tab that is on.

## 0.31.0

### New

- **A theme can have a place of its own in a headset**, with a switch under *Appearance*. The aquarium is **at home**: the tank stands on a table in a living room at night, with a fire, books and a clock that is right, and in AR on a table of yours. Off, you are in the water.
- Themes to come can bring a place too: [docs/headsets.md](docs/headsets.md) says how headsets work, and a test checks every theme.

### Changed

- The control room belongs to the planets, and is no longer round the other themes. It has to be switched on again once.

### Fixed

- In AR the foot of the table no longer goes on below the floor.

## 0.30.0

### New

- Each theme can have a voice of its own when answers are read out: `assistant.speech.speak.voices`. In the aquarium it is Brigid who answers, from the radio of a support ship.

### Changed

- The aquarium is wider and deeper, with streets in the city through which the shoals swim, and a grotto with one mouth.
- With many apps the aquarium is no longer crowded in the middle: shoals use all of the water, up to the surface, and their animals spread in it. The shoal that you choose gathers.

### Fixed

- In the aquarium the names of shoals no longer cover one another, and a touch on a name opens that one.

## 0.29.1

### Fixed

- The needle and the lamps of the mains on the intro's rack stood still in the published image.

## 0.29.0

### New

- **Ray tracing** on the night island, off unless you switch it on under *Appearance*: soft shadows, dark corners, windows and alarms that light the walls and the ground around them, and islands that stand in the water. Where it is not smooth, *Automatic* detail switches it off again.
- **Take a photo**: hold the view still and it develops by path tracing, then save it as PNG.
- **Upscaling** with AMD FSR 1, for graphics chips of any make: a smaller picture is drawn and sharpened.
- **Frame rate**: a switch shows how many pictures a second are drawn.
- **Aquarium**, a theme in low poly, seen from inside the tank. The host is a wreck. Machines are shoals, each round an
  impossible leader, with a ring of light for memory. Apps are their fish: databases are octopuses, networks jellyfish, and what is down is bones. Whatever happens in the cluster
  happens in the water. One dives in through the screen of the old computer, and sees the tank, in a room at night, from outside only then. A shoal shows its details when it is chosen.
- In the aquarium the shoals swim through the whole tank, and the camera goes with them: with the one that you choose, or from one to the next when you
  touch nothing. *Moving camera* under Appearance turns the latter off.
- The aquarium has animals that are no fish, each with a meaning: a moray when something breaks, dolphins when all is well again, an eel for
  the battery, crabs for disks and backups. `docs/aquarium.md` lists what stands for what.
- A theme can name the signs and events in its own words: `words` in its `about.ts`. The assistant uses them too.
- A theme can bring music of its own: `music` in its `index.ts`. The aquarium has three pieces for under water.

### Changed

- The legend starts with what is on the map, and has a row of buttons that go to each of its parts. All themes are in one row under Appearance.
- The needle and the lamps of the mains on the intro's rack move too: now and then the volts drop, and the battery steps in.
- **Barrier tape** around a planet marks a node closed to new apps. The eclipse that did so looked like a hole in the planet, or like a moon, which is a graphics card.

### Fixed

- *Getting around* covered other signs in the legend, and the drawing of *Smoke and fire* did not look like a fire.

## 0.28.0

### New

- **Control room**, a switch under *Appearance* where there is a headset: the same map and theme, projected by a table in a hall as the sixties saw the future, with leather chairs, walnut, walls of instruments and light worked out beforehand, so that it stays easy on a headset. It is fetched only when switched on (6 MB, 4 MB on a standalone headset). The table has keys that go down when pressed and a lamp for *Live*, *Past* or *Simulation*, the panels are screens in frames, there is a lamp on the wall for every app, a screen on the desks for each of the first eight machines, and the reels turn while readings come in. In AR the table stands in your own room. Off, all is as before. It can be switched while the headset is worn.

## 0.27.0

### New

- **Images not scanned yet**: an app whose image is newer than the last scan for security holes says so, instead of looking clean. On the planets its crack goes dark, and closes with a green flash once a scan finds the holes gone.
- **The rack on the desk of the intro is alive**: its links flicker as traffic passes and its disks work in bursts.

## 0.26.0

### New

- **Ultrawide screens**, up to 32:9: the orbits spread over the width, the curved glass takes no more from the sides than on 16:9, and the computer of the intro shows its whole screen.
- **A new rack on the desk** of the intro, still of the old days: jacks at one pitch, each cable in its own port, and everything screwed in place.

## 0.25.0

### New

- **Headsets**: *VR* and *AR* in the bar on top, where a browser with WebXR finds one: Meta Quest, HTC Vive and others through SteamVR, without settings for each make. The map becomes a model in front of you, to walk round, take in your hands, turn and stretch, with the panels beside it. In AR it stands in your own room. A bar over the map says whether you see now, the past or a simulation, and has *Back*, *Recentre*, *Find* with a keyboard in the scene, and *Speak* to ask by voice. It needs HTTPS: see [docs/guide.md](docs/guide.md#in-a-headset).

## 0.24.0

### Changed

- **Day and night on the planets come from their star**, not from the clock: the side that faces it has day, and as a planet turns, night passes over its countries and their lights come on. The other themes still follow the hour. The switch is now called *Day and night*.

## 0.23.0

### New

- **Lights at night.** On the planets, the land of apps that run is lit: the more of it, the more CPU they use. On the island there are street lamps, dark around a machine that has stopped, and headlights. All are in the legend.
- By day the sun crosses the island and clouds cast shadows on the sea; at night the stars are brighter, and the blueprint lies under a lamp.

## 0.22.0

### New

- **Light of the hour**: every theme has a sunrise, a day, a sunset and a night, on the clock of your browser, and *Look back* shows the light of that hour. Names and signs stay as easy to read at every hour. Switch it off under *Appearance*.

## 0.21.0

### New

- **Ask by voice**, and have answers read out, if you connect speech models of your own: `assistant.speech`. See [docs/assistant.md](docs/assistant.md#by-voice).
- The question ends by itself when you stop speaking. Answers that are read out are short, and each theme has a sound and a few words of its own: `sound` and `phrases` in its `about.ts`.

## 0.20.0

The first version made for homelabs other than the one it grew up in.

### New

- **Login** by password or OpenID Connect, and **kiosk** links for screens on a wall.
- Sources for **Docker** and for **Proxmox VE**, with the backups of Proxmox itself. Kubernetes Ingresses.
- Apps outside Kubernetes have a place: any machine that carries apps is one on the map. `runsOn` for things written by hand.
- Groups by namespace or Compose project when the config names no systems.
- `npm run check` reads the config and asks every source once.
- `remoteIcons: false` fetches no pictures from public catalogues.
- Images for amd64 and arm64.

### Changed

- `refreshSeconds` is at least 5.
- The summary for other dashboards says when things are not checked, instead of "All healthy".
- Two things with one ID, and links to nothing, are reported beside the source.
- `REPORTS=false` of the scan now means no.
- Machines that are switched off do not count as badly backed up any more.
- The licence is AGPL-3.0-or-later.

### For contributors

- A source is one folder in `server/sources/`, a theme one in `src/themes/`. Neither has to be registered.
