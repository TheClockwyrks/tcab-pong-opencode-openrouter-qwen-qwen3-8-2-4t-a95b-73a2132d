import { context } from 'esbuild'
import { createServer } from 'node:http'
import { cp, mkdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const dist = path.join(root, 'dist')
const port = Number(process.env.PORT ?? 5173)

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.webm': 'video/webm',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
}

const ctx = await context({
  entryPoints: [path.join(root, 'src', 'main.ts')],
  bundle: true,
  outfile: path.join(dist, 'index.js'),
  format: 'iife',
  target: ['es2020'],
  sourcemap: false,
  logLevel: 'info',
})
await ctx.watch()
await mkdir(dist, { recursive: true })
await ctx.rebuild()
await cp(path.join(root, 'index.html'), path.join(dist, 'index.html'))

const server = createServer(async (req, res) => {
  try {
    let urlPath = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname)
    if (urlPath === '/') urlPath = '/index.html'
    const file = path.join(dist, path.normalize(urlPath))
    if (!file.startsWith(dist)) throw new Error('bad path')
    const body = await readFile(file)
    res.writeHead(200, {
      'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream',
      'cache-control': 'no-store',
    })
    res.end(body)
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' })
    res.end('not found')
  }
})

server.listen(port, () => {
  console.log(`carom dev server on http://localhost:${port} (watching src/)`)
})
