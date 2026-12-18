import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import preact from '@preact/preset-vite'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

// GitHub Pages serves the game from /<repository>/; the deploy workflow sets BASE_PATH.
// Everywhere else (the home Wi-Fi server, tests) it's served from the root.
const base = process.env.BASE_PATH ?? '/'

// GameHub's shared toolbox, bundled in at build time (`@shared/...`). Locally it's the hub
// folder next to this one; the deploy workflow checks the hub repo out and sets SHARED_DIR.
const shared = resolve(process.env.SHARED_DIR ?? '../hub/shared/v1')

// Writes offline-files.json: every file in the build, so GameHub's warmOffline() can save the
// whole game (all level packs and scenery) for offline play, as the old precache did.
function offlineFiles(): Plugin {
  let outDir = 'dist'
  return {
    name: 'offline-files',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      const files: string[] = []
      const walk = (dir: string) => {
        for (const name of readdirSync(dir)) {
          const path = join(dir, name)
          if (statSync(path).isDirectory()) walk(path)
          else files.push(relative(outDir, path).split(sep).join('/'))
        }
      }
      walk(outDir)
      const urls = files
        .filter((f) => f !== 'sw.js' && f !== 'offline-files.json')
        .map((f) => (f === 'index.html' ? base : base + f))
        .sort()
      writeFileSync(join(outDir, 'offline-files.json'), JSON.stringify(urls))
    },
  }
}

// The phone preview (GameHub contract rule 13): the hub's tools/phone.html, served by the dev
// server at /tools/phone.html so a new card can be played on this computer before any phone.
// Dev only; never in the build.
function phonePreview(): Plugin {
  const page = resolve('../hub/tools/phone.html')
  return {
    name: 'phone-preview',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/tools/phone.html', (_req, res) => {
        res.setHeader('Content-Type', 'text/html')
        res.end(readFileSync(page))
      })
    },
  }
}

export default defineConfig({
  base,
  // Quiet Words lives inside GameHub, whose single offline helper and install cover the whole
  // site. public/sw.js only removes the old Quiet Words helper from phones that still have it.
  plugins: [preact(), offlineFiles(), phonePreview()],
  resolve: { alias: { '@shared': shared } },
  server: { host: true, fs: { allow: ['.', shared] } },
  // e2e/ holds Playwright specs, which run separately via `npm run e2e`.
  test: { exclude: ['e2e/**', 'node_modules/**'] },
})
