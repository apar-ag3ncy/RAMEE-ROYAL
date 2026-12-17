import { defineConfig, type Connect } from 'vite'
import react from '@vitejs/plugin-react'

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
  plugins: [
    react(),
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
