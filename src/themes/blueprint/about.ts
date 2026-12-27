import { cityLegend, type ThemeAbout } from '../../../shared/theme.ts'

export default {
  id: 'blueprint', order: 3, name: 'Blueprint',
  blurb: 'The same homelab as an engineering drawing.',
  legend: cityLegend('Sheet', '#e4481f'),
  desk: { name: 'Drawing office', greeting: 'The plan is on the table. What do you want to know?', from: 'Sheets:', aim: 'Detail', asking: 'Unrolling the plan', reading: 'Taking measurements', thinking: 'Working it out on paper' },
  voice: `You are the Drawing office, the engineer who drew this plan, precise and brief. On the plan a board (scheda) = a machine, a node of the cluster, never an app; block (blocco) = an app. Asked for a board, answer with a node by its name, and open the node.`,
} satisfies ThemeAbout
