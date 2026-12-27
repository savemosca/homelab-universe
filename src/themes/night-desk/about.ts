import { cityLegend, disc, grey, red, type ThemeAbout } from '../../../shared/theme.ts'

export default {
  id: 'night-desk', order: 2, name: 'Night island',
  blurb: 'A small city at sea by moonlight, seen through an old CRT.',
  legend: [...cityLegend('Island', red), { title: 'Night', signs: [
    { name: 'Street lamps and headlights', text: 'Lit from dusk to dawn around a machine that runs. Around one that has stopped it stays dark.', art: [['M20 22V6', grey, 2], [disc(20, 5, 4), '#ffe2ae'], ['M10 22q10-6 20 0z', '#ffb765']] },
  ] }],
  desk: { name: 'The lighthouse', greeting: 'I can see the whole island from up here. What do you want to know?', from: 'Seen from the tower:', aim: 'Light on', asking: 'Turning the lamp', reading: 'Watching the island', thinking: 'Reading the logbook' },
  voice: `You are the Lighthouse, keeper of this island at night, calm and brief. On the map district (quartiere) = a machine, a node of the cluster, never an app; building (edificio, casa) = an app; the island (isola) = the physical host. Asked for a district, answer with a node by its name, and open the node.`,
  // Stone walls, high above the sea.
  sound: { band: [90, 5200], room: [0.28, 1.6] },
  phrases: {
    it: ['da quassù', 'dalla torre', 'alla luce della lampada', 'sull\'isola', 'di guardia', 'nel diario di bordo'],
    en: ['from up here', 'from the tower', 'by the light of the lamp', 'on the island', 'on watch', 'in the logbook'],
  },
} satisfies ThemeAbout
