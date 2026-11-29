import { defineConfig, loadEnv, type Plugin } from 'vite'

/** En développement, sert /api/chat avec la même logique que la fonction Vercel. */
function devApi(): Plugin {
  return {
    name: 'parlons-dev-api',
    configureServer(server) {
      server.middlewares.use('/api/chat', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405
          res.end()
          return
        }
        let raw = ''
        req.on('data', (c) => {
          raw += c
          if (raw.length > 100_000) req.destroy()
        })
        req.on('end', async () => {
          const { handleChat } = await server.ssrLoadModule('/server/chat.ts')
          let body: unknown = null
          try {
            body = JSON.parse(raw)
          } catch {
            /* corps invalide → 400 */
          }
          const { status, json } = await handleChat(body, req.socket.remoteAddress ?? 'local')
          res.statusCode = status
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify(json))
        })
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  // Rend ANTHROPIC_API_KEY (et PARLONS_MODEL) d'un fichier .env disponibles au serveur de dev.
  const env = loadEnv(mode, process.cwd(), '')
  for (const key of ['ANTHROPIC_API_KEY', 'PARLONS_MODEL']) {
    if (env[key] && !process.env[key]) process.env[key] = env[key]
  }
  return {
    plugins: [devApi()],
    server: { host: true },
    build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
  }
})
