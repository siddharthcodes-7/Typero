import { cp, mkdir, readdir } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import tailwindcss from '@tailwindcss/vite'

const entryPoints = new Set(['/type', '/practice', '/learn', '/learn/ngram', '/race', '/progress', '/profile', '/welcome', '/hand-gesture.html', '/race-vs.html', '/welcome.html'])

function typeroAssets(): Plugin {
  function routes(request: IncomingMessage, _response: ServerResponse, next: () => void) {
      const [path, query] = (request.url ?? '').split('?')
      if (entryPoints.has(path)) request.url = '/index.html' + (query ? '?' + query : '')
      next()
    }
  return {
    name: 'typero-assets',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (/^\/(data\/[a-z-]+\.json|assets\/hands\/[a-z-]+\.png)$/.test(request.url ?? '')) request.url = '/files' + request.url
        routes(request, response, next)
      })
    },
    configurePreviewServer(server) { server.middlewares.use(routes) },
    async closeBundle() {
      await mkdir('dist/data', { recursive: true })
      for (const file of await readdir('files/data')) {
        if (file.endsWith('.json')) await cp('files/data/' + file, 'dist/data/' + file)
      }
      await cp('files/assets/hands', 'dist/assets/hands', { recursive: true })
    },
  }
}

export default defineConfig({
  plugins: [tailwindcss(), typeroAssets()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: { assetsInlineLimit: 0 },
})
