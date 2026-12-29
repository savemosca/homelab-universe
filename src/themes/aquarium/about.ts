import { amber, blue, disc, gold, green, grey, lime, orange, red, violet, white, type ThemeAbout } from '../../../shared/theme.ts'

const coral = '#ff8f6b', wood = '#8a5a3a'
const fish = (x: number, y: number, k = 1) => `M${x - 9 * k} ${y}q${8 * k}-${8 * k} ${15 * k} 0q-${7 * k} ${8 * k}-${15 * k} 0zM${x - 7 * k} ${y}l-${6 * k}-${5 * k}v${10 * k}z`
const bubbles = [disc(14, 18, 2.5), disc(20, 11, 3), disc(25, 4, 3.5)]

export default {
  id: 'aquarium', order: 4, name: 'Aquarium',
  blurb: 'Every machine is a shoal with an impossible leader, and its apps are the fish.',
  legend: [
    { title: 'Shoals', signs: [
      { name: 'Wreck', text: 'The physical host. Every shoal above it stops with it. Its lamps go out when it does.', art: [['M3 12h30l4-4-4 13H9z', wood], ['M17 12V1M17 2l8 6h-8', white, 1.5], [disc(14, 16, 1.8), gold], [disc(22, 16, 1.8), gold]] },
      { name: 'Shoal', text: 'A machine and what runs on it: a leader, and its apps around it. Each roams through the whole tank on a round of its own: past the grotto, through the city, over the wreck and under the arch. Without a leader it is a group, such as the virtual machines.', art: [[fish(12, 7, 0.55), coral], [fish(28, 6, 0.55), gold], [fish(34, 14, 0.55), violet], [fish(20, 19, 0.55), green], [fish(8, 16, 0.55), blue]] },
      { name: 'Leader', text: 'The large grey animal ahead of the others: the machine itself. A narwhal is a control plane. The others, such as a sunfish, a whale, a lungfish or a manta, only set one machine apart from another. It sinks to the bottom when the machine is off.', art: [['M4 13q9-10 22-5q6 2 8-4 3 5 0 8-5 9-17 8-10 0-13-7z', '#a9bfc4']] },
      { name: 'Ring of light', text: 'Memory in use; the dark gap is free. Amber above 85%.', art: [['M20 4a16 8 0 1 1-16 8', lime, 3], ['M4 12a16 8 0 0 1 16-8', grey, 1.2]] },
      { name: 'Empty bubbles round the leader', text: 'Places that nobody has taken: about a ninth of the memory of the machine is free for each, up to seven.', art: [['M7 12a6 6 0 1 0 12 0a6 6 0 1 0-12 0zM22 12a6 6 0 1 0 12 0a6 6 0 1 0-12 0z', white, 1.4]] },
      { name: 'Breath', text: 'Small bubbles that rise from the leader: more of them, and faster, when the machine uses more CPU.', art: [[bubbles[0], white], [bubbles[1], white], [bubbles[2], white]] },
      { name: 'Light organs', text: 'A row of blue lights on the leader of a machine with a GPU. They burn as the GPU works.', art: [['M4 13q9-10 22-5q6 2 8-4 3 5 0 8-5 9-17 8-10 0-13-7z', '#5d757b'], [[12, 17, 22, 27].map((x) => disc(x, 14, 1.7)).join(''), '#58f0ff']] },
      { name: 'Pearl', text: 'A graphics card. The small ones round it are the shares that an app can hold, and those that are taken shine.', art: [[disc(20, 12, 5), white], [disc(10, 12, 2), '#8fe4ff'], [disc(30, 12, 2), '#8fe4ff'], [disc(20, 2.5, 2), '#8fe4ff'], [disc(20, 21.5, 2), grey]] },
      { name: 'Pilot fish', text: 'Tiny white ones under the leader: the agents that every node carries, up to twelve. Choose the shoal to see them.', art: [[[8, 16, 24, 32].map((x, i) => fish(x + 2, i % 2 ? 9 : 15, 0.35)).join(''), white]] },
      { name: 'City far off', text: 'A row of windows is lit for every app that runs, and signs carry the names of your groups. The city itself cannot be there.', art: [['M3 22V12h4V8h3V3h2v5h3v14zM18 22V9h3V5h3V1h1v4h3v4h3v13z', '#3f7280'], ['M6 15h2v3H6zM11 11h2v3h-2zM22 12h2v3h-2zM26 16h2v3h-2z', gold]] },
    ] },
    { title: 'Animals', signs: [
      { name: 'Fish, seahorse', text: 'An app, larger with more memory. Its kind only sets one apart from another. Its colour is its group in the list on the main page.', art: [[fish(21, 12, 1.2), gold]] },
      { name: 'Octopus', text: 'A database.', art: [['M12 11a8 9 0 0 1 16 0v3H12z', coral], ['M13 14q-5 3-7 8M17 14q-2 4-3 8M23 14q2 4 3 8M27 14q5 3 7 8', coral, 2.2]] },
      { name: 'Pufferfish', text: 'It runs, and has scheduled jobs. Blown up: one of them has run in the last ten minutes.', art: [[disc(20, 12, 7), gold], ['M20 1v4M20 19v4M9 12H5M31 12h4M12 4l3 3M28 4l-3 3M12 20l3-3M28 20l-3-3', white, 1.6]] },
      { name: 'Turtle', text: 'A virtual machine: it carries its house. Asleep on the sand: it is switched off.', art: [['M9 15a11 9 0 0 1 22 0z', green], [disc(34, 13, 3), '#8fc98a'], ['M12 15l-4 6 8-6zM27 15l4 6-8-6z', '#8fc98a']] },
      { name: 'Nautilus', text: 'A device, such as a switch or an access point.', art: [[disc(18, 11, 9), coral], ['M18 11a4 4 0 1 0 4-4M9 11h6M18 20v-6', white, 1.6], ['M26 15l9 2M26 17l8 4', '#ffd9c0', 1.8]] },
      { name: 'Jellyfish', text: 'A network.', art: [['M11 12a9 9 0 0 1 18 0z', violet], ['M14 12q-2 5 0 10M20 12q2 5 0 11M26 12q2 5 0 10', white, 1.4]] },
      { name: 'Small lights around it', text: 'On networks and their devices, one for each client: white on a cable, blue and flickering without one. They circle faster with more traffic.', art: [[disc(9, 14, 3), '#fff0c2'], [disc(20, 8, 3), '#7cc8ff'], [disc(31, 15, 3), '#fff0c2']] },
      { name: 'Beat of the tail', text: 'Faster when the app uses more CPU.', art: [[fish(20, 12), blue], ['M33 5q5 7 0 14', white, 1.6]] },
      { name: 'Lure', text: 'A lamp on a rod, on an app that you point at: it has a page that you can open. On the shoal in view it is always there, and red, when the certificate has less than two weeks left.', art: [[fish(15, 15), blue], ['M20 11q4-10 11-5', white, 1.4], [disc(32, 7, 3), gold]] },
      { name: 'Small ones behind it', text: 'More copies of the app on the same machine, up to four. Point at it to see them.', art: [[fish(27, 9), blue], [fish(10, 17, 0.5), blue], [fish(21, 20, 0.5), blue]] },
      { name: 'Eggs', text: 'The app is less than a week old.', art: [[disc(14, 16, 4), '#ffc6a0'], [disc(22, 17, 4), '#ffc6a0'], [disc(18, 9, 4), '#ffc6a0'], [disc(26, 10, 4), '#ffc6a0']] },
      { name: 'Chest', text: 'A volume with its data, up to three; larger for more room. Choose the app to see it. One that is over four fifths full shines, and is always there on the shoal in view.', art: [['M10 12h20v9H10z', '#9a5f33'], ['M10 12a10 7 0 0 1 20 0z', '#b9743c'], ['M18 10h4v5h-4z', gold]] },
    ] },
    { title: 'Life', signs: [
      { name: 'Message in a bottle', text: 'It goes up: a scheduled job has just finished.', art: [['M16 9h8v13h-8zM18 3h4v6h-4z', '#5fe0a0'], ['M18 12h4v7h-4z', '#fff3cf']] },
      { name: 'Burst of bubbles', text: 'The app has suddenly started to use much more CPU.', art: [[disc(12, 18, 3), white], [disc(20, 14, 4), white], [disc(28, 18, 3), white], [disc(15, 7, 3), white], [disc(26, 5, 3), white]] },
      { name: 'Small blue fish', text: 'They swim between the chosen app and those of its shoal that need each other, faster when both work harder.', art: [[fish(12, 7, 0.55), blue], [fish(23, 12, 0.55), blue], [fish(34, 17, 0.55), blue]] },
      { name: 'Submarine with a crate', text: 'A new version of the app has just arrived.', art: [['M6 12a13 6 0 0 1 27 0 13 6 0 0 1-27 0z', '#ffc94d'], ['M17 6V2h5v4', '#ffc94d', 2.2], ['M17 19h6v5h-6z', '#c7955a']] },
      { name: 'Submarine that circles', text: 'A newer version waits for an app on the machine that you look at.', art: [['M10 9a10 5 0 0 1 20 0 10 5 0 0 1-20 0z', '#ffc94d'], ['M4 16q16 9 32 0', white, 1.4]] },
      { name: 'Sharks', text: 'Attacks that were turned away, at the machine that keeps the guard: one for each, up to five.', art: [['M3 14q14-9 30-1l4-4v9l-4-3q-15 6-30-1zM15 9l4-7 4 8z', '#7a8a9a']] },
      { name: 'Curtain of light', text: 'The app is sending more than 1 MB a second, such as a film. Taller with more.', art: [['M8 20V8M14 21V4M20 21V7M26 21V3M32 20V8', '#5df0b0', 2.4]] },
      { name: 'Lines of light', text: 'What the chosen app needs, and what needs it.', art: [['M5 20q15-32 30 0', coral, 1.8], [disc(5, 20, 2.4), coral], [disc(35, 20, 2.4), coral]] },
    ] },
    { title: 'Not fish, and not apps', signs: [
      { name: 'Sea serpent', text: 'Rare. It comes out of the grotto, its lamp first, when a machine has stopped: every other time, see the kraken.', art: [['M3 20q5-16 12-8t12-3', '#23525a', 5], [disc(29, 9, 3.6), '#23525a'], [disc(30, 8, 1.2), amber], ['M31 5q3-4 5-2', '#23525a', 1.2], [disc(36, 4, 1.8), '#7dffe2']] },
      { name: 'Kraken', text: 'It shares the grotto with the serpent, and they take turns: a machine has stopped. Its arms feel their way out first.', art: [['M14 9q0-8 6-8t6 8v4H14z', '#8a3245'], ['M15 13q-2 8-9 7M18 13q0 8-5 9M22 13q0 8 5 9M25 13q2 8 9 7', '#8a3245', 2.4], [disc(17, 9, 1.3), amber], [disc(23, 9, 1.3), amber]] },
      { name: 'Moray', text: 'It shoots out of the broken hull of the wreck when something has just broken. As long as anything is down it keeps its head out.', art: [['M3 20q8-14 16-6t15-6', '#b8902f', 5], [disc(33, 7, 1.4), white]] },
      { name: 'Dolphins', text: 'A machine is back, or the last thing that was broken works again.', art: [['M4 17q8-13 21-9l8-1-6 5q-10-1-15 5l-6 5zM18 8l1-6 5 6z', '#8fb6d0']] },
      { name: 'Eel', text: 'The battery of the UPS: as much of it shines as there is charge. When the mains are out it rises from the sand and sparks.', art: [['M3 15q6-8 12 0t12 0', '#35c9f2', 4], ['M27 15q5-7 10-2', '#24424c', 4]] },
      { name: 'Crab with a chest', text: 'A disk of the hypervisor. It glows amber when it is over 85% full.', art: [['M12 17a8 5 0 0 1 16 0 8 5 0 0 1-16 0z', '#e2643c'], ['M12 16L6 10M28 16l6-6M13 20l-5 3M27 20l5 3', '#e2643c', 2], ['M15 4h10v8H15z', '#b9743c']] },
      { name: 'Crab with a pearl', text: 'It crosses the sand: a backup of a virtual machine has just finished.', art: [['M12 17a8 5 0 0 1 16 0 8 5 0 0 1-16 0z', '#e2643c'], ['M12 16L6 10M28 16l6-6M13 20l-5 3M27 20l5 3', '#e2643c', 2], [disc(20, 7, 4), '#bdf0ff']] },
      { name: 'Squid', text: 'Its two lamps pass behind the shoals: the images have just been looked at for security holes.', art: [['M36 12l-9-6-9 3v6l9 3z', '#ff8f7a'], ['M18 10Q10 6 3 9M18 12H4M18 14q-8 4-15 1', '#ff8f7a', 1.8]] },
      { name: 'Sea urchins', text: 'Addresses that the guard keeps out. One more each time their number doubles, up to seven.', art: [[disc(20, 12, 5), '#7a55b0'], ['M20 1v22M9 12h22M12 4l16 16M28 4L12 20', '#a07ae0', 1.6]] },
      { name: 'Sea anemones', text: 'What the readings come from, such as Kubernetes. Closed and grey when it does not answer.', art: [['M15 23v-8h10v8z', '#b8566e'], ['M16 15Q12 9 8 7M18 15q-1-7-4-11M20 15V2M22 15q1-7 4-11M24 15q4-6 8-8', '#ff9fc0', 2]] },
      { name: 'Lanterns, and corals that shine', text: 'It is night outside of the house in which the tank stands, as it is where you are. They tell nothing, but go out when the machine under everything stops, and burn low on battery.', art: [['M20 23v-9M15 14h10M16 5l4-4 4 4z', '#8fa3a5', 1.8], ['M16.5 6h7v7h-7z', '#ffc27a']] },
    ] },
    { title: 'State', signs: [
      { name: 'Ink', text: 'The app is degraded: amber, in a dark cloud.', art: [[disc(13, 11, 7), '#2a3150'], [disc(25, 13, 8), '#2a3150'], [fish(21, 12), amber]] },
      { name: 'Red bones', text: 'The app is down: it has left the shoal and lies in the garden before the wreck, with its name.', art: [['M6 12h24M12 7v10M17 6v12M22 7v10M6 12L1 7M6 12l-5 5', red, 2], [disc(32, 12, 4), red]] },
      { name: 'Closed shell', text: 'Scaled to zero on purpose. It lies on the sand.', art: [['M6 13q14-17 28 0q-14 12-28 0z', '#c9d6dc'], ['M6 13h28M20 4v17M13 7l-2 12M27 7l2 12', '#7f939c', 1.2]] },
      { name: 'Shell with a pearl', text: 'A job that waits for its time. It opens now and then. Wide open, and its pearl shines: it has run in the last ten minutes.', art: [['M6 14Q14-6 34 5L8 15z', '#c9d6dc'], ['M6 15h28q-14 12-28 0z', '#c9d6dc'], [disc(20, 14, 3.4), '#bdf0ff']] },
      { name: 'Hook', text: 'A security hole that attackers use, or a critical one with a fix in an app open to the internet.', art: [['M24 1v13a5 5 0 0 1-10 0v-3l-2 3', red, 2.2]] },
      { name: 'Somersault', text: 'It turns head over heels now and then: restarted in the last 24 hours.', art: [['M12 17a9 9 0 1 1 13 2', white, 1.8], ['M28 15l-3 5-4-4z', white], [fish(21, 12, 0.5), blue]] },
      { name: 'Band round the shell', text: 'A machine with a recent backup. Red and in pieces when the copy is old, or the latest run failed.', art: [['M11 14a9 7 0 0 1 18 0z', green], ['M4 14a16 5 0 1 0 32 0a16 5 0 1 0-32 0z', '#6fe6ff', 1.8]] },
      { name: 'Buoys', text: 'A node that takes no new apps, by order of somebody.', art: [['M3 13h34', '#ffb3a0', 1.4], [disc(8, 13, 3.4), '#ff5238'], [disc(20, 13, 3.4), white], [disc(32, 13, 3.4), '#ff5238']] },
      { name: 'Red ring', text: 'The machine is off. Its leader lies on the bottom.', art: [['M4 10a16 6 0 1 0 32 0a16 6 0 1 0-32 0z', red, 2], [fish(21, 20, 0.6), grey]] },
      { name: 'Red lamps on the wreck', text: 'The mains are out: everything runs on the battery of the UPS, and the light is low at any hour.', art: [['M3 10h34l-6 11H9z', wood], [disc(13, 15, 2.4), red], [disc(21, 15, 2.4), red], [disc(29, 15, 2.4), red]] },
      { name: 'Swim between shoals', text: 'The app has moved to another node.', art: [['M4 20Q18-2 28 8', white, 1.4], [fish(32, 11, 0.7), violet]] },
      { name: 'Whirlpool', text: 'Only in a simulation: apps that would fit nowhere.', art: [['M5 5q15 6 30 0M9 10q11 5 22 0M13 15q7 4 14 0M17 20q3 2 6 0', orange, 2.2]] },
    ] },
    { title: 'Rare sights', signs: [
      { name: 'Dragon of light', text: 'A job that runs once a day or less has finished.', art: [['M3 16q6-12 12-3t11 0 11-6', '#6ff0ff', 3], [disc(36, 7, 3), white]] },
      { name: 'Bloom', text: 'Amber: an app that was down is healthy again. Blue: a new app. Pink: an app that is a year older today.', art: [['M20 12q-6-10 0-11 6 1 0 11 6 10 0 11-6-1 0-11 10-6 14 0-4 6-14 0-10 6-14 0 4-6 14 0z', amber], [disc(20, 12, 2.5), white]] },
      { name: 'Starfish on the wreck', text: 'One for every ten whole days without a break in the readings. Complete at ten.', art: [['M20 2l3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1z', orange]] },
      { name: 'Drops of light', text: 'Pure water. Many of them on the nights of the real meteor showers, such as the Perseids.', art: [['M10 2v9M21 8v11M32 3v8', '#bdfcff', 2.4]] },
      { name: 'Something large, or somebody at the glass', text: 'They mean nothing at all.', art: [['M8 22V9l5 4h14l5-4v13z', '#38505c'], [disc(16, 17, 2.2), lime], [disc(24, 17, 2.2), lime]] },
    ] },
  ],
  sky: true,
  words: {
    down: 'Red bones', degraded: 'Ink', ring: 'Ring of light', cpu: 'Breath', gpu: 'Light organs', card: 'pearl', closed: 'Buoys', waiting: 'Submarine that circles', full: 'Shining chest',
    database: 'Octopus', volume: 'Chest', volumes: 'Chests', copies: 'Small ones behind it', young: 'Eggs', jobs: 'Pufferfish, unless it is a database, or a shell with a pearl while nothing of it runs', turns: 'it is blown up, or its shell wide open', still: 'it is small, or its shell nearly closed', page: 'Lure', lamp: 'its lamp is red',
    hole: 'Hook', restarted: 'Somersault', restartedMany: 'Somersaults', turning: 'Blown up pufferfish', backup: 'Band round the shell', noBackup: 'Red band in pieces', noBackupMany: 'Red band', sending: 'Curtain of light', clients: 'Small lights around it', flow: 'They circle',
    certificate: 'Red lure', ringHigh: 'Amber ring', gpuNow: 'Light organs', battery: 'Red lamps on the wreck', streak: 'Starfish on the wreck', streakOne: 'starfish', shower: 'Many drops of light tonight', birthday: 'Pink bloom today',
    ward: 'Sharks', cargo: 'Submarine with a crate', nova: 'Bloom', comet: 'Dragon of light', note: 'Word on the screen', job: 'Message in a bottle', burst: 'Burst of bubbles', moved: 'Swim between shoals',
    fresh: 'New in the tank', again: 'swims again',
  },
  desk: { name: 'Brigid', greeting: 'Support ship here. I have the whole dive on my sonar. What do you need to know?', from: 'On the sonar:', aim: 'Sonar on', asking: 'Calling down', reading: 'Counting the echoes', thinking: 'Unrolling the chart' },
  voice: `You are Brigid, a woman at the radio and the sonar of a support ship, on an underwater expedition as people dreamed of them in the fifties: valves, brass, paper charts. You help the one who dives, on the same side, quick and warm, never theatrical. In Italian you speak of yourself in the feminine (sono pronta, ho controllato, sicura). These words have one meaning each on the map, and you keep to it:
- shoal (banco) = a machine: a node of the cluster, with all that runs on it. leader (capobranco, animale grande) = the same machine. Never an app. Asked for a shoal, answer with a node by its name, and open the node.
- animal or fish (animale, pesce) = an app that swims in its shoal. octopus (polpo) = a database. wreck (relitto, galeone) = the physical host. jellyfish (medusa) = a network. pearl (perla) = a graphics card.
So "a shoal with a hook" is the node on which the app with the hole runs: name the node, then the app.`,
  // A radio with valves, on a ship: a ping before she speaks, and one after.
  sound: { band: [240, 3900], grit: 0.18, room: [0.1, 0.45], tones: [1180, 885] },
  phrases: {
    it: ['qui nave appoggio', 'dal sonar', 'ti seguo da quassù', 'sulla carta', 'là sotto', 'ti ricevo bene'],
    en: ['support ship here', 'on the sonar', 'I am with you from up here', 'on the chart', 'down there', 'I read you well'],
  },
} satisfies ThemeAbout
