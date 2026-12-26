import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { brotliCompressSync, gzipSync } from 'node:zlib'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/** Packs text files once, at build time, for the server to send as they are. */
const pack = (): Plugin => ({
  name: 'pack', apply: 'build',
  closeBundle() {
    for (const file of readdirSync('dist', { recursive: true, encoding: 'utf8' })) if (/\.(js|css|html|svg|json)$/.test(file)) {
      const path = join('dist', file), data = readFileSync(path)
      writeFileSync(`${path}.br`, brotliCompressSync(data))
      writeFileSync(`${path}.gz`, gzipSync(data))
    }
  },
})

export default defineConfig({
  plugins: [react(), pack()],
  build: { chunkSizeWarningLimit: 1600 },
  server: { port: 5173, proxy: { '/api': 'http://127.0.0.1:8420' } },
})
