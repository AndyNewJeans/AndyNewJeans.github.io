// Regenerate the dock, reduced-motion, WebGL fallback and room images from the same geometry.
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'

const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({
    args: process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : [],
  })
  const page = await browser.newPage()
  await page.route('**/index.html', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
  )
  await page.goto(new URL('index.html', server.resolvedUrls.local[0]).href)
  const images = await page.evaluate(async () => {
    const { acquireStudio, SIZE } = await import('/src/graphics/creatures/studio.ts')
    const { ROOM_IDS } = await import('/src/domain/rooms.ts')
    const studio = acquireStudio()
    if (!studio) throw new Error('Cannot render creatures without WebGL2')
    if (!(await studio.ready)) throw new Error('Failed to prepare creature meshes')
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = SIZE
    const ctx = canvas.getContext('2d')
    const result = {}
    for (const id of ROOM_IDS) {
      const pose = { id, active: 0, time: 0, night: false, look: 0, roll: 0, pitch: 0, swing: 0 }
      if (!studio.draw(ctx, pose)) throw new Error('Lost WebGL context')
      result[id] = canvas.toDataURL('image/webp', 0.89).split(',')[1]
    }
    studio.release()
    return result
  })
  await mkdir('public/creatures', { recursive: true })
  await Promise.all(
    Object.entries(images).map(([id, data]) =>
      writeFile(`public/creatures/${id}.webp`, Buffer.from(data, 'base64')),
    ),
  )
} finally {
  await browser?.close()
  await server.close()
}
