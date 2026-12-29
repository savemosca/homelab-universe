# Aquarium

![A demo homelab as shoals over a wreck, by day](aquarium.jpg)

Everything that lives or happens in the tank follows a reading of the homelab, except the few things that are there for the look.
[What stands for what](events.md) lists it all, next to the other themes.

![One machine from close by: its leader, the ring of its memory, buoys as it takes no new apps, and its fish](aquarium-near.jpg)

## Lanternfish

With *Day and night* enabled, five schools of twelve lanternfish appear when it gets dark. Their turquoise
stripes and rows of lights brighten after sunset and fade at sunrise, in the city of your time zone.
In *Past* they follow the time of the reading. They are scenery and never signal an alert.

![The same tank at night](aquarium-night.jpg)

## Places, and how one sees them

All that the host carries roams through the whole tank, each shoal on a round of its own: through one street
of the city, and to two of the grotto, the wreck, the arch and the garden, with open water between them. If all went everywhere, all would be at the same few places. In a narrow place a shoal closes up, in open water it spreads: the more animals, the wider, so that there is as much room round each with thirty as with five. One that is chosen gathers. Where one
is means nothing. What does not depend on the host, such as networks and devices, stays near the bottom.

The tank is wider and deeper than the overview shows, so that there is room to swim: some of it is seen only by whoever goes there, or on a tour.
In the city the shoals swim along streets between the rows of towers (`ROWS` and `STREETS` in `course.ts`), all in the same direction, because two cannot pass there.
Whatever does not run lies on the sand as a shell (`lies` in `bay.ts`), each in a bed of its own, so that nobody moves when a job comes or goes. A job leaves the sand as a pufferfish and closes up again when it is back.
Octopus and nautilus go by jet, tail end first; a seahorse stands upright.
The grotto has one small mouth behind a curtain of kelp, turned to the middle of the tank, and is black behind it: its inside is a mesh of its own (`den`), which takes neither light nor haze, and its rock never dissolves. Nobody swims in. The arch is the only rock that one can swim through.

Nothing goes through anything else. `solids.ts` gives whatever stands on the sand a place of its own, plants and stones take what is left, and whoever swims
keeps clear of towers, hull, rock and one another. A new thing on the bottom belongs in `standing`; the test then finds what it would touch.
The names keep off one another too: the wreck and the groups on the bottom hold their place, and the names of shoals go up or down as little as they can (`names.ts`).

A shoal or an app that is chosen is followed by the camera. In the overview the camera goes from shoal to shoal when nobody has touched
anything for a while, and to whatever happens. Any input stops it. *Moving camera* under *Settings*, *Appearance* turns this off, and so does the
setting of the system for less motion. Rock and weeds that would hide what the camera follows dissolve.

In the overview one swims (`Look`): dragging turns the head and leaves the eye where it is, the wheel or two fingers swim to where the pointer is, and the right button moves the view.
`afloat` in `course.ts` holds the eye in the water: it slides along glass, sand, surface, rock and wood, and stays before the city, which is only for whoever follows a shoal into it.
Whoever has found a place of their own is left there for a minute and a half before the camera goes on by itself.
With a shoal in focus dragging turns about it, and `Walls` keeps the eye in the water (`inWater`): it comes closer at the glass and at what is solid, and rises over the dunes.

The legend in the app has the rest. The city, its inhabitants, the diver and what it does, the two bronzes in the sand and the fallen column, the eyes in the grotto, the large shadow and whoever looks in through the glass mean nothing.

**The hour.** `Night.tsx` sets `sea.night`, `sea.glow` and `sea.lit` from the height of the sun (`shared/rules/sun.ts`), and every shader in `water.ts` reads them. They are scenery: state is in `sea.light`, which goes down with the host,
and then the lanterns go out too. Animals lose the least light, as each of them is an app.
The tank stands in a house, so the light comes from there: the low sun and the moon through the two windows behind it, and at night a lamp on the table before it. `buildRoom` is lit for the same hour.
At night a dim lamp burns in the bathysphere too, enough to see who looks out.
