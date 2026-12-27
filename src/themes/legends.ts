import type { LegendGroup } from './types.ts'

const grey = '#98a0a8', white = '#e9edf0', lime = '#b4e61c', amber = '#ffb038', red = '#ff5a4d', gold = '#ffc940', blue = '#7db8ff', violet = '#b07cf0', green = '#35b487', orange = '#ff8a3c'
const disc = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0-${2 * r} 0z`

/** Drawings are SVG paths in a 40 by 24 box; a third entry makes a line of that width. */
export const planets: LegendGroup[] = [
  { title: 'Machines', signs: [
    { name: 'Star', text: 'The physical host. Choose it for everything it carries.', art: [[disc(20, 12, 9), '#ffb347'], [disc(20, 12, 5), '#ffe2a8']] },
    { name: 'Planet', text: 'A machine, larger with more memory. Without a ring it is a group, such as the virtual machines.', art: [[disc(20, 12, 9), blue], ['M13 8q5-4 8 0t5 3q-3 5-8 4t-5-7z', gold]] },
    { name: 'Orbit', text: 'Everything on the host stays inside the dashed line. The control plane is closest to the star.', art: [['M3 12a17 9 0 1 0 34 0a17 9 0 1 0-34 0z', grey, 1.4], [disc(20, 12, 3), '#ffb347'], [disc(34, 7, 3), blue]] },
    { name: 'Ring', text: 'Memory in use; the gap is free. Amber above 85%.', art: [['M20 3a9 9 0 1 1-9 9', lime, 3], ['M11 12a9 9 0 0 1 9-9', grey, 1.2]] },
    { name: 'Spin and polar lights', text: 'How busy the CPU is.', art: [[disc(20, 13, 8), blue], ['M12 6q4-5 8-2t8-2', '#7fe8a4', 2.2]] },
    { name: 'Craft in orbit', text: 'More apps, more craft. More CPU, more speed.', art: [[disc(20, 12, 6), blue], ['M4 15l7-2M29 8l7-2', white, 2]] },
    { name: 'Volcano', text: 'On a machine with a GPU. It glows and smokes as the GPU works.', art: [['M8 22L17 9h6l9 13z', '#6b5148'], ['M17 9h6l-1.500 5-1.500-2-1.500 3z', '#ff5a1e'], ['M20 6q-4-3 0-5', grey, 2]] },
    { name: 'Moon', text: 'A graphics card. The ring around it has an arc for each share that an app can hold, and those that are taken shine. Each card has its own orbit and speed.', art: [[disc(16, 13, 7), blue], [disc(31, 7, 3.5), '#d9d5ca']] },
    { name: 'Bands around Networks', text: 'One for each network. The light on it runs faster with more traffic.', art: [[disc(20, 12, 6), '#4aa8e0'], ['M4 15a17 5 -14 1 0 32-7', white, 1.8]] },
  ] },
  { title: 'Land', signs: [
    { name: 'Country', text: 'An app, as large as the memory it uses. Its colour is its group in the list on the main page: by purpose, or by where its data is, from where it can be opened, or what happens if its machine stops. Neighbours of one group differ in shade, with a dark cut between them. Point at one to see how far it goes.', art: [['M7 6l8-3 9 2 5 6-4 8-9 3-8-3-3-7z', gold], ['M26 5l7 3 1 8-6 4-4-1 4-8z', violet]] },
    { name: 'Empty ground', text: 'Free memory. Its landscape only sets one machine apart from another.', art: [['M2 15q6-7 12-2t12-1 12 1v8H2z', green]] },
    { name: 'Water', text: 'Scenery: seas on free ground, lakes in large countries, and rivers between apps of different groups. The sea rises when a disk here is over four fifths full, and covers the coast above nine tenths.', art: [['M3 9q4-4 8.500 0t8.500 0 8.500 0 8.500 0M3 16q4-4 8.500 0t8.500 0 8.500 0 8.500 0', blue, 2.4]] },
    { name: 'Grey land with towers', text: 'Memory used by the system and by the agents on every node.', art: [['M3 17h34v4H3z', grey], ['M9 6h5v11H9zM18 9h5v8h-5zM27 4h5v13h-5z', white]] },
    { name: 'Road', text: 'Joins two apps on this machine that need each other or share files.', art: [['M4 19q8 0 14-7t18-7', '#f5dfa5', 3]] },
    { name: 'Small lights', text: 'On networks and their devices, one for each client: white on a cable, blue and flickering without one.', art: [[disc(9, 14, 3), '#fff0c2'], [disc(20, 8, 3), '#7cc8ff'], [disc(31, 15, 3), '#fff0c2']] },
    { name: 'Arcs of light', text: 'What the chosen app needs, and what needs it.', art: [['M5 20q15-32 30 0', lime, 1.8], [disc(5, 20, 2.4), lime], [disc(35, 20, 2.4), lime]] },
  ] },
  { title: 'Buildings', signs: [
    { name: 'Lighthouse', text: 'The app has a page that you can open. Its lamp turns red when the certificate has less than two weeks left.', art: [['M17 9h6l2 13H15z', white], ['M16.200 14h7.600l.5 3h-8.600z', red], ['M17 5h6v4h-6z', '#fff3a0'], ['M20 1l4 4h-8z', red]] },
    { name: 'Stack of discs', text: 'A database.', art: [['M11 3h18v4.500H11zM11 10h18v4.500H11zM11 17h18v4.500H11z', white]] },
    { name: 'Silo', text: 'A volume with its data, up to three; larger for more room.', art: [['M8 11a5 5 0 0 1 10 0v11H8zM22 7a6 6 0 0 1 12 0v15H22z', '#c9d2d9']] },
    { name: 'Windmill', text: 'It has scheduled jobs.', art: [['M18 10h4l2 12h-8z', '#efe4cc'], ['M12 2l16 16M28 2L12 18', white, 2.2]] },
    { name: 'Twin towers', text: 'It runs more than one copy.', art: [['M12 3h6v19h-6zM22 3h6v19h-6z', '#dce6ee'], ['M18 11h4v2.500h-4z', grey]] },
    { name: 'Crane', text: 'It is less than a week old.', art: [['M14 22V4M8 5h25M29 5v8', gold, 2.2], ['M23 14h11v8H23z', '#b9a78c']] },
  ] },
  { title: 'Life', signs: [
    { name: 'Turning windmill', text: 'One of its jobs has run in the last ten minutes.', art: [['M12 2l16 16M28 2L12 18', white, 2.2], ['M30 6a12 12 0 0 1 0 9', lime, 1.6]] },
    { name: 'Rocket', text: 'A scheduled job has just finished.', art: [['M17 9q3-8 6 0v7h-6z', white], ['M17 12l-3 5h3zM23 12l3 5h-3z', red], ['M18 17h4l-2 6z', gold]] },
    { name: 'Geyser', text: 'The app has suddenly started to use much more CPU.', art: [['M20 22V8', '#bfe9ff', 3], ['M20 8q-6-6-9 3M20 8q6-6 9 3', '#bfe9ff', 2]] },
    { name: 'Carts', text: 'They run between apps that need each other, faster when both work harder. Between network devices, faster with more traffic.', art: [['M2 18h36', '#f5dfa5', 2.4], ['M9 10h7v5H9z', white], ['M25 10h7v5h-7z', orange]] },
    { name: 'Freighter', text: 'A new version of the app has just arrived.', art: [['M6 14h28v5H6z', white], ['M8 8h6v5H8z', blue], ['M15 8h6v5h-6z', gold], ['M22 8h6v5h-6z', green], ['M10 20v3M30 20v3', '#7fd0ff', 2]] },
    { name: 'Freighter in orbit', text: 'A newer version waits for an app on this planet.', art: [[disc(20, 15, 7), blue], ['M4 6h14v3H4z', white], ['M6 3h3v3H6zM11 3h3v3h-3z', gold]] },
    { name: 'Glowing crack', text: 'A security hole that attackers use, or a critical one with a fix in an app open to the internet.', art: [['M5 20l7-6 3 3 6-9 4 5 9-9M15 17l3 6M25 13l8 3', '#ff4a1c', 2.2]] },
    { name: 'Meteors on the air', text: 'Attacks that were turned away, on the planet that keeps the guard: one for each, up to five.', art: [['M6 23a14 10 0 0 1 28 0', '#7fe0ff', 1.8], ['M36 1L26 13', '#ff7a4a', 2.2], [disc(25, 14, 2.6), '#ffd2a0']] },
    { name: 'Curtain of light', text: 'The app is sending more than 1 MB a second, such as a film. Taller with more.', art: [['M8 20V8M14 21V4M20 21V7M26 21V3M32 20V8', '#5df0b0', 2.4]] },
    { name: 'Sea life', text: 'Jumps more often when the machine is busy.', art: [['M12 14q8-12 17-3l5-3-1 8-5-2q-8 4-16-2z', '#8fb0c8']] },
  ] },
  { title: 'State', signs: [
    { name: 'Storm', text: 'The app is degraded.', art: [['M9 13a5 5 0 0 1 3-9 7 7 0 0 1 13 0 5 5 0 0 1 5 9z', '#7a839a'], ['M21 11l-5 6h4l-2 6 6-8h-4z', gold]] },
    { name: 'Smoke and fire', text: 'The app is down.', art: [[disc(17, 8, 5), grey], [disc(24, 6, 4), '#7a625a'], ['M20 11q6 5 3 11h-6q-3-5 3-11z', '#ff6a2a']] },
    { name: 'Meteor on a country', text: 'Restarted in the last 24 hours.', art: [['M36 2L17 17', '#ffc27a', 2], [disc(16, 18, 3), '#ffc27a']] },
    { name: 'Dome', text: 'A machine with a recent backup. Red and full of holes when the copy is old, or the latest run failed.', art: [['M6 20a14 14 0 0 1 28 0z', '#6fe6ff', 1.8], ['M20 6v14M10 11q10 5 20 0', '#6fe6ff', 1.2]] },
    { name: 'Red, slow star', text: 'The mains are out: everything runs on the battery of the UPS.', art: [[disc(20, 12, 9), '#8a1f10'], [disc(20, 12, 5), '#ff5a3c']] },
    { name: 'Eclipse', text: 'A node that takes no new apps, by order of somebody.', art: [[disc(20, 12, 9.5), '#ffd9a0'], [disc(21, 11.5, 8.5), '#0b0e16']] },
    { name: 'Flight between planets', text: 'The app has moved to another node.', art: [['M5 19Q20-6 34 13', violet, 1.8], ['M37 18l-7-3 5-5z', violet]] },
    { name: 'Glowing disc', text: 'Only in a simulation: apps that would fit nowhere.', art: [['M3 13a17 5 0 1 0 34 0a17 5 0 1 0-34 0z', orange], [disc(20, 12, 5), '#1a0d0a']] },
  ] },
  { title: 'Rare sights', signs: [
    { name: 'Comet', text: 'A job that runs once a day or less has finished.', art: [['M12 16L38 2 17 20z', '#6fa8ff'], [disc(12, 18, 4), white]] },
    { name: 'Nova', text: 'Amber: an app that was down is healthy again. Blue: a new app. Pink: an app that is a year older today.', art: [[disc(20, 12, 7), amber, 1.6], ['M20 1v22M9 12h22', white, 1.4], [disc(20, 12, 2.5), white]] },
    { name: 'Constellation', text: 'A star for every ten whole days without a break in the readings. Complete at a hundred.', art: [['M4 17L12 7l7 9 8-11 9 10', '#8fa8d8', 1.2], [disc(4, 17, 2), white], [disc(12, 7, 2), white], [disc(19, 16, 2), white], [disc(27, 5, 2), white], [disc(36, 15, 2), white]] },
    { name: 'Light through three planets', text: 'Their orbits have really brought them into line.', art: [['M3 21L37 3', '#ffd98a', 1.6], [disc(12, 16.2, 3), blue], [disc(21, 11.5, 3), green], [disc(31, 6.2, 3), violet]] },
    { name: 'Arches on the star', text: 'More frequent when the nodes work harder.', art: [['M3 24a17 12 0 0 1 34 0z', '#ffb347'], ['M14 13q6-19 12 0', orange, 2.2]] },
    { name: 'Shooting star', text: 'Pure sky. Many of them on the nights of the real showers, such as the Perseids.', art: [['M34 4L10 18', white, 1.8]] },
    { name: 'Probe', text: 'An old traveller on its way out. It means nothing at all.', art: [['M12 5q9 6 0 14z', white], ['M16 12h20', grey, 1.8], [disc(36, 12, 2), red]] },
  ] },
]

const city = (land: string, down: string): LegendGroup[] => [
  { title: 'Buildings', signs: [
    { name: 'Building', text: 'An app. A larger plot is more memory.', art: [['M3 4h19v17H3z', gold], ['M26 12h9v9h-9z', violet]] },
    { name: 'Height and lit windows', text: 'How much CPU it uses.', art: [['M6 2h11v20H6z', blue], ['M23 15h11v7H23z', blue], ['M8.500 5h2v3h-2zM12.500 5h2v3h-2zM8.500 11h2v3h-2z', '#fff3c0']] },
    { name: 'Colour', text: 'Its group, as in the list on the main page.', art: [['M3 6h9v12H3z', gold], ['M15.500 6h9v12h-9z', violet], ['M28 6h9v12h-9z', green]] },
  ] },
  { title: 'Land', signs: [
    { name: land, text: 'A machine, with everything that runs on it.', art: [['M3 9l6-5h22l6 5v6l-6 5H9l-6-5z', grey]] },
    { name: 'Green land', text: 'Free memory.', art: [['M2 16h36v6H2z', green], ['M11 3l6 13H5zM28 6l5 10H23z', '#3f9a68']] },
    { name: 'Long hall', text: 'Memory used by the system and by the agents on every node.', art: [['M3 10h34v11H3z', grey], ['M8 5h4v5H8zM16 5h4v5h-4z', white]] },
    { name: 'Cars', text: 'More apps, more cars. More CPU, more speed.', art: [['M2 18h36', grey, 1.6], ['M8 11h9v5H8zM24 11h9v5h-9z', gold]] },
  ] },
  { title: 'State', signs: [
    { name: 'Amber building', text: 'The app is degraded.', art: [['M13 4h14v18H13z', amber]] },
    { name: 'Red building or edge', text: 'It is down, or would fit nowhere in a simulation.', art: [['M13 4h14v18H13z', down]] },
    { name: 'Cables', text: 'What the chosen app needs, and what needs it.', art: [['M5 20q15-32 30 0', lime, 2], [disc(5, 20, 2.4), lime], [disc(35, 20, 2.4), lime]] },
    { name: 'Building in flight', text: 'The app has moved to another node.', art: [['M5 21Q18 2 28 7', grey, 1.4], ['M27 3h9v9h-9z', violet]] },
  ] },
]
export const island = city('Island', red)
export const drawing = city('Sheet', '#e4481f')
