// Compare production builds with one fresh browser context per visit.
import { webkit, chromium } from 'playwright'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { resolve, extname, sep } from 'node:path'
import { gzipSync } from 'node:zlib'
import assert from 'node:assert/strict'
const { WEBKIT, CHROMIUM, PREFIX, ROUNDS = '3', DELAY = '0', RENDERER } = process.env
const root = resolve(process.argv[2] ?? 'dist')
const files = new Map()
const types = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.html': 'text/html',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
}
let requests = []
const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname
  const file = resolve(root, path === '/' ? 'index.html' : '.' + path)
  const ext = extname(file)
  if (!file.startsWith(root + sep) || !types[ext]) return res.writeHead(404).end()
  const zipped = !/^(image|font)\//.test(types[ext])
  if (!files.has(file)) {
    try {
      const bytes = readFileSync(file)
      files.set(file, zipped ? gzipSync(bytes) : bytes)
    } catch {
      return res.writeHead(404).end()
    }
  }
  const data = files.get(file)
  requests.push([path, data.length])
  setTimeout(() => {
    if (zipped) res.setHeader('Content-Encoding', 'gzip')
    res.writeHead(200, {
      'Content-Length': data.length,
      'Content-Type': types[ext],
      'Cache-Control': 'public, max-age=600',
    })
    res.end(data)
  }, Number(DELAY))
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const gl = RENDERER === 'webgl'
const browser = await (gl ? chromium : webkit).launch(
  gl
    ? { executablePath: CHROMIUM, args: ['--enable-unsafe-swiftshader'] }
    : { executablePath: WEBKIT },
)
try {
  for (const theme of ['day', 'night']) {
    const times = []
    for (let i = 0; i < Number(ROUNDS); i++) {
      const p = await browser.newPage({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        reducedMotion: 'reduce',
        deviceScaleFactor: 1,
      })
      const errors = []
      p.on('pageerror', (e) => errors.push(e.message))
      if (process.env.NO_WORKER)
        await p.addInitScript(() => Object.defineProperty(window, 'Worker', { value: undefined }))
      await p.addInitScript(
        (value) => {
          Date.now = () => value
        },
        Date.parse(theme === 'day' ? '2026-12-16T06:45:00Z' : '2026-12-16T16:45:00Z'),
      )
      await p.addInitScript(() => {
        const record = (window.start = {})
        const obs = new MutationObserver(() => {
          if (!record.controls && document.querySelector('.controls'))
            record.controls = performance.now()
          if (document.querySelector('.loaded .world[data-renderer]')) {
            record.ready = performance.now()
            obs.disconnect()
          }
        })
        obs.observe(document, {
          subtree: true,
          childList: true,
          attributes: true,
          attributeFilter: ['class', 'data-renderer'],
        })
      })
      requests = []
      await p.goto('http://127.0.0.1:' + server.address().port + '/?walk=udaipur', {
        waitUntil: 'commit',
      })
      await p.locator('.' + theme + ' .model.loaded').waitFor()
      assert.equal(
        await p.locator('.walk-test,#fix-coordinates,.test-pin,.you').count(),
        0,
        'The guest build must ignore the localhost simulator query',
      )
      const timing = await p.evaluate(() => {
        const info = performance.getEntriesByType('resource')
        const poster = info.find((r) => r.name.includes('/first-'))
        return {
          poster: Math.round(poster?.responseEnd || 0),
          controls: Math.round(window.start.controls),
          ready: Math.round(window.start.ready),
          backend: document.querySelector('.world').dataset.renderer,
        }
      })
      assert.ok(timing.ready > 0 && timing.controls > 0)
      assert.deepEqual(errors, [])
      const paths = requests.map(([path]) => path)
      assert.deepEqual(
        paths.filter((path) => path.includes('/first-')),
        ['/flight/first-' + theme + '.webp'],
      )
      assert.ok(!paths.some((path) => /FlatMap-|royal-(day|night)|places\//.test(path)))
      if (timing.backend === 'webgpu') assert.ok(!paths.some((path) => path.includes('/webgl-')))
      if (gl) assert.ok(!paths.some((path) => path.includes('/webgpu-')))
      times.push(timing)
      if (i === 0) {
        const js = requests.filter(([path]) => path.endsWith('.js'))
        console.log(
          theme,
          js.reduce((s, a) => s + a[1], 0),
          'JS bytes,',
          requests.reduce((s, a) => s + a[1], 0),
          'total bytes',
        )
        if (PREFIX) {
          await p.waitForTimeout(420)
          await p.screenshot({ path: PREFIX + '-' + theme + '.png' })
          await p.getByRole('button', { name: 'Infinity Pool', exact: true }).tap()
          await p.waitForTimeout(420)
          await p.screenshot({ path: PREFIX + '-' + theme + '-pool.png' })
        }
      }
      await p.close()
    }
    const median = (k) => {
      const values = times.map((t) => t[k]).sort((a, b) => a - b)
      const center = (values.length - 1) / 2
      return (values[Math.floor(center)] + values[Math.ceil(center)]) / 2
    }
    console.log(theme, times, 'medians (ms)', {
      poster: median('poster'),
      controls: median('controls'),
      ready: median('ready'),
    })
  }
} finally {
  await browser.close()
  server.close()
}
