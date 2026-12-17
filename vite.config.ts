import { offlineMapManifest } from './src/offlineManifest'
import { defineConfig, type Connect } from 'vite'
import react from '@vitejs/plugin-react'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Prefer the webfont supplied for the site. A local desktop file can also
// be used to preview the typography without committing it to source control.
const titleFont = ['blair-medium.woff2', 'blair-medium.ttf']
  .map((name) => fileURLToPath(new URL('./src/fonts/' + name, import.meta.url)))
  .find((path) => existsSync(path))

// Never serve the local database as a static file. The development handler
// also checks that the client and Host header are both loopback addresses.
function attachService({ middlewares }: { middlewares: Connect.Server }) {
  const handler = new URL('./server/dev.mjs', import.meta.url).href
  middlewares.use(async (req, res, next) => {
    if (req.url?.split('?')[0] !== '/api/service') return next()
    try {
      await (await import(handler)).default(req, res)
    } catch (error) {
      next(error)
    }
  })
}

export default defineConfig({
  resolve: {
    alias: titleFont ? { '@title-font': titleFont } : {},
  },
  plugins: [
    react(),
    offlineMapManifest(),
    {
      // Clean checkouts may only have Blair installed as a system face.
      name: 'optional-blair-file',
      enforce: 'pre',
      transform(code, id) {
        if (!titleFont && id.endsWith('/src/style.css')) {
          return code.replace(/,\s*url\('@title-font'\)/, '')
        }
      },
    },
    {
      name: 'local-room-service',
      configureServer: attachService,
      configurePreviewServer: attachService,
    },
  ],
  server: {
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.room-service/**'] },
    watch: { ignored: ['**/.room-service/**'] },
  },
  worker: { format: 'es' },
  optimizeDeps: { include: ['three', 'three/webgpu', 'three/tsl'] },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.endsWith('/three/build/three.core.js')) return 'three-core'
        },
      },
    },
  },
})
