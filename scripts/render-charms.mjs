// Bake the bevel, transparent rim and studio reflections once so the browser
// only needs a small image for each pendant, including reduced-motion devices.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'
import { PROJECT_ROOM_IDS, ROOM_IDS } from '../src/domain/roomIds.ts'
import { castCharm } from './charms/acrylic.mjs'

const output = new URL('../public/charms/', import.meta.url)
await mkdir(output, { recursive: true })
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  await Promise.all(ROOM_IDS.map(async id => {
    const file = PROJECT_ROOM_IDS.includes(id)
      ? '../src/features/rooms/case-study/' + id + '/images/icon.svg'
      : './charms/' + id + '.svg'
    const svg = await readFile(new URL(file, import.meta.url), 'utf8')
    const data = await page.evaluate(castCharm, svg)
    const bytes = Buffer.from(data.split(',')[1], 'base64')
    await writeFile(new URL(id + '.webp', output), bytes)
    console.log(id, bytes.length, 'bytes')
  }))
} finally {
  await browser.close()
}
