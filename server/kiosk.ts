/** Makes a link for a screen on a wall: `node server/kiosk.ts "Living room" https://universe.example.com`. Nothing is stored. */
import { randomBytes } from 'node:crypto'
import { markOf } from './access.ts'

const [name = 'Screen', address = 'http://localhost:8420'] = process.argv.slice(2), token = randomBytes(32).toString('base64url')
console.log(`Open this once on the screen. It is a key: whoever has it can look.

  ${new URL(`/#kiosk=${token}`, address).href}

Put this under \`access\` in the config, and remove it to shut the screen out:

  kiosks:
    - name: ${JSON.stringify(name)}
      token: ${markOf(token)}
      # view: tour=wall&clean   (add &awake to keep the screen on outside of the tour too)
`)
