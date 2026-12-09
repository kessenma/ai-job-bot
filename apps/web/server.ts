import path from 'node:path'
import fs from 'node:fs'
import { runMigrations } from '@job-app-bot/db/migrate'
import { ensureCertificate } from './tls.ts'

const PORT = Number(process.env.PORT ?? 3000)
// Optional HTTPS with a self-signed certificate, for servers reached by IP address (see tls.ts).
const HTTPS_PORT = process.env.HTTPS_PORT ? Number(process.env.HTTPS_PORT) : null
const DATA_DIR = process.env.DATA_DIR || path.resolve(process.cwd(), 'data')
const DIST_DIR = path.resolve(import.meta.dir, 'dist')
const CLIENT_DIR = path.join(DIST_DIR, 'client')
const SERVER_ENTRY = path.join(DIST_DIR, 'server', 'server.js')

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.webp': 'image/webp',
  '.webmanifest': 'application/manifest+json',
}

async function start() {
  runMigrations()

  const serverModule = (await import(SERVER_ENTRY)) as {
    default: { fetch: (req: Request) => Response | Promise<Response> }
  }
  const handler = serverModule.default

  async function fetch(req: Request): Promise<Response> {
    const url = new URL(req.url)

    // Try serving static files from client dist
    if (url.pathname !== '/' && !url.pathname.startsWith('/_server')) {
      const filePath = path.join(CLIENT_DIR, url.pathname)
      if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        const ext = path.extname(filePath)
        const headers: Record<string, string> = {}
        if (MIME_TYPES[ext]) headers['Content-Type'] = MIME_TYPES[ext]
        // Cache hashed assets forever, others for 1 hour
        if (url.pathname.startsWith('/assets/')) {
          headers['Cache-Control'] = 'public, max-age=31536000, immutable'
        } else {
          headers['Cache-Control'] = 'public, max-age=3600'
        }
        return new Response(Bun.file(filePath), { headers })
      }
    }

    // Fall through to TanStack Start SSR handler
    const response = await handler.fetch(req)
    if (response instanceof Response) return response
    // Convert NodeResponse2 to native Response if needed
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    })
  }

  Bun.serve({ port: PORT, hostname: '0.0.0.0', fetch })
  console.log(`Server listening on http://localhost:${PORT}`)

  if (HTTPS_PORT) {
    const hosts = (process.env.PUBLIC_HOST ?? '').split(',').map((host) => host.trim())
    const tls = ensureCertificate(DATA_DIR, hosts)
    Bun.serve({ port: HTTPS_PORT, hostname: '0.0.0.0', tls: { cert: tls.cert, key: tls.key }, fetch })
    console.log(`HTTPS listening on port ${HTTPS_PORT} (certificate pin ${tls.pin})`)
  }
}

start()
