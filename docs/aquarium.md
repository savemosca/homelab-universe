# Aquarium: what stands for what

Everything that lives or happens in the tank follows a reading of the cluster. The few things that mean nothing are at the end.

## Events

| In the cluster | In the tank |
| --- | --- |
| An app, or anything else but a node, has just become degraded or down | The moray shoots out of the hole in the hull |
| A node has just gone down | The sea serpent comes out of the grotto, its lamp first |
| A node is back, or the last thing that was broken works again | Dolphins leap over the shoals |
| An app moves to another node | It swims to the other shoal |
| An app that was down is healthy | Amber bloom |
| A new app | Blue bloom, and eggs for a week |
| An app has a new version | A submarine brings a crate |
| A scheduled job has finished | A message in a bottle goes up |
| A job of once a day or less has finished | Dragon of light |
| An app suddenly uses much more CPU | Burst of bubbles |
| Attacks were turned away | Sharks, one for each, up to five |
| A backup of a virtual machine has finished | A crab carries a pearl across the sand |
| The images were looked at for security holes | A squid passes with its lamps |
| The mains are out | The eel rises and sparks, the lamps of the wreck are red, and the light is low at any hour |
| A machine stops | Its leader sinks, its ring goes dark and red |

## States

| In the cluster | In the tank |
| --- | --- |
| Physical host | Wreck |
| Node | Shoal with a leader; a narwhal is a control plane |
| Memory of a node | Ring of light; empty bubbles are free places |
| CPU of a node | The breath of its leader |
| GPU of a node, and its cards | Light organs of the leader, and pearls |
| App, its memory and its CPU | Fish, its size and the beat of its tail |
| Database; app with scheduled jobs | Octopus; pufferfish |
| Virtual machine, network, device | Turtle, jellyfish, nautilus |
| Backup of a virtual machine | Band round the shell, red and in pieces when the copy is old |
| Degraded, scaled to zero | Ink, closed shell |
| Down | Red bones in the garden before the wreck, with a name |
| Security hole that counts | Hook |
| Something is down | The moray keeps its head out |
| Charge of the UPS | How much of the eel shines |
| Disks of the hypervisor | Crabs with a chest, amber over 85% |
| Addresses that the guard keeps out | Sea urchins |
| Sources of the readings | Sea anemones, closed when one does not answer |
| Days without a break in the readings | Starfish on the wreck |
| Apps that run | Lit rows of windows in the city |

## Lanternfish

With *Day and night* enabled, five schools of twelve lanternfish appear when it gets dark. Their turquoise
stripes and rows of lights brighten after sunset and fade at sunrise, in the city of your time zone.
In *Past* they follow the time of the reading. They are scenery and never signal an alert.

## Places, and how one sees them

All that the host carries roams through the whole tank, each shoal on a round of its own: through one street
of the city, and to two of the grotto, the wreck, the arch and the garden, with open water between them. If all went everywhere, all would be at the same few places. In a narrow place a shoal closes up, in open water it spreads: the more animals, the wider, so that there is as much room round each with thirty as with five. One that is chosen gathers. Where one
is means nothing. What does not depend on the host, such as networks and devices, stays near the bottom.

The tank is wider and deeper than the overview shows, so that there is room to swim: some of it is seen only by whoever goes there, or on a tour.
In the city the shoals swim along streets between the rows of towers (`ROWS` and `STREETS` in `course.ts`), all in the same direction, because two cannot pass there.
The grotto has one small mouth behind a curtain of kelp, turned to the middle of the tank, and is black behind it: its inside is a mesh of its own (`den`), which takes neither light nor haze, and its rock never dissolves. Nobody swims in. The arch is the only rock that one can swim through.

Nothing goes through anything else. `solids.ts` gives whatever stands on the sand a place of its own, plants and stones take what is left, and whoever swims
keeps clear of towers, hull, rock and one another. A new thing on the bottom belongs in `standing`; the test then finds what it would touch.
The names keep off one another too: the wreck and the groups on the bottom hold their place, and the names of shoals go up or down as little as they can (`names.ts`).

A shoal or an app that is chosen is followed by the camera. In the overview the camera goes from shoal to shoal when nobody has touched
anything for a while, and to whatever happens. Any input stops it. *Moving camera* under Appearance turns this off, and so does the
setting of the system for less motion. Rock and weeds that would hide what the camera follows dissolve.

In the overview one swims (`Look`): dragging turns the head and leaves the eye where it is, the wheel or two fingers swim to where the pointer is, and the right button moves the view.
`afloat` in `course.ts` holds the eye in the water: it slides along glass, sand, surface, rock and wood, and stays before the city, which is only for whoever follows a shoal into it.
Whoever has found a place of their own is left there for a minute and a half before the camera goes on by itself.
With a shoal in focus dragging turns about it, and `Walls` keeps the eye in the water (`inWater`): it comes closer at the glass and at what is solid, and rises over the dunes.

The legend in the app has the rest. The city, its inhabitants, the diver and what it does, the two bronzes in the sand and the fallen column, the eyes in the grotto, the large shadow and whoever looks in through the glass mean nothing.


**The hour.** `Night.tsx` sets `sea.night`, `sea.glow` and `sea.lit` from the height of the sun (`shared/rules/sun.ts`), and every shader in `water.ts` reads them. They are scenery: state is in `sea.light`, which goes down with the host,
and then the lanterns go out too. Animals lose the least light, as each of them is an app.
The tank stands in a house, so the light comes from there: the low sun and the moon through the two windows behind it, and at night a lamp on the table before it. `buildRoom` is lit for the same hour.
