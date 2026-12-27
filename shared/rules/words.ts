/** What a theme with events calls its signs, for whoever answers and for the line on the screen. These are the words of the planets. */
export const planetWords = {
  down: 'Smoke and fire', degraded: 'Storm', ring: 'Ring', cpu: 'Polar lights, spin and speed of the craft', gpu: 'Volcano', card: 'moon', closed: 'Barrier tape', waiting: 'Freighter in orbit', full: 'High sea, if it has one',
  database: 'Stack of discs', volume: 'Silo', volumes: 'Silos', copies: 'Twin towers', young: 'Crane', eldest: 'Monument', jobs: 'Windmill', turns: 'it turns', still: 'it stands still', page: 'Lighthouse', lamp: 'its lamp is red',
  hole: 'Glowing crack', restarted: 'Meteor', restartedMany: 'Meteors', turning: 'Turning windmill', backup: 'Dome', noBackup: 'Red dome with holes', noBackupMany: 'Red dome', sending: 'Curtain of light', clients: 'Small lights', flow: 'Its light runs',
  certificate: 'Red lighthouse', ringHigh: 'Amber ring', gpuNow: 'Volcano and moon', battery: 'Red, slow star', streak: 'Constellation', streakOne: 'star', shower: 'Many shooting stars tonight', birthday: 'Pink nova today',
  ward: 'Meteors burning on the air', cargo: 'Freighter landing', nova: 'Nova', comet: 'Comet', note: 'Word on the screen', job: 'Rocket', burst: 'Geyser', moved: 'Flight between planets',
  fresh: 'New star', again: 'shines again',
}
/** A theme may have nothing for the oldest apps. */
export type SkyWords = Omit<typeof planetWords, 'eldest'> & { eldest?: string }
