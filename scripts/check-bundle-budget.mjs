import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, extname, join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'

const DIST_DIR = resolve(process.cwd(), 'dist')
const DIST_INDEX_HTML = join(DIST_DIR, 'index.html')
const DIST_ASSETS_DIR = join(DIST_DIR, 'assets')

const BUDGETS = {
  entryJsRawKb: Number(process.env.BUDGET_ENTRY_JS_RAW_KB ?? 485),
  entryJsGzipKb: Number(process.env.BUDGET_ENTRY_JS_GZIP_KB ?? 165),
  cssRawKb: Number(process.env.BUDGET_CSS_RAW_KB ?? 110),
  maxJsChunkRawKb: Number(process.env.BUDGET_MAX_JS_CHUNK_RAW_KB ?? 300),
  totalRawKb: Number(process.env.BUDGET_TOTAL_RAW_KB ?? 760),
  totalGzipKb: Number(process.env.BUDGET_TOTAL_GZIP_KB ?? 250),
}

const WARN_RATIO = 0.92

if (!existsSync(DIST_INDEX_HTML) || !existsSync(DIST_ASSETS_DIR)) {
  console.error(
    '[check:budget] ERROR — dist/index.html or dist/assets does not exist. Run `pnpm build` first.',
  )
  process.exit(1)
}

function parseEntryJsAssets(indexHtml) {
  const entryFiles = new Set()
  const scriptSrcRe = /<script\b[^>]*\bsrc=["']([^"']+\.js)["'][^>]*>/gi
  const preloadRe = /<link\b[^>]*\brel=["']modulepreload["'][^>]*\bhref=["']([^"']+\.js)["'][^>]*>/gi
  const preloadAltRe = /<link\b[^>]*\bhref=["']([^"']+\.js)["'][^>]*\brel=["']modulepreload["'][^>]*>/gi

  for (const re of [scriptSrcRe, preloadRe, preloadAltRe]) {
    let match = re.exec(indexHtml)
    while (match !== null) {
      entryFiles.add(basename(match[1]))
      match = re.exec(indexHtml)
    }
  }
  return entryFiles
}

const indexHtml = readFileSync(DIST_INDEX_HTML, 'utf8')
const entryJsSet = parseEntryJsAssets(indexHtml)

const assetFiles = readdirSync(DIST_ASSETS_DIR)
  .filter((name) => {
    const ext = extname(name).toLowerCase()
    return ext === '.js' || ext === '.css'
  })
  .sort()

if (assetFiles.length === 0 || entryJsSet.size === 0) {
  console.error('[check:budget] ERROR — missing built JS/CSS assets or entry script references.')
  process.exit(1)
}

const rows = assetFiles.map((name) => {
  const buf = readFileSync(join(DIST_ASSETS_DIR, name))
  const ext = extname(name).toLowerCase()
  const rawKb = buf.byteLength / 1024
  const gzipKb = gzipSync(buf, { level: 9 }).byteLength / 1024
  const tier = ext === '.css' ? 'CSS' : entryJsSet.has(name) ? 'ENTRY' : 'ASYNC'
  return { name, ext, tier, rawKb, gzipKb }
})

const sum = (list, key) => list.reduce((acc, item) => acc + item[key], 0)
const entryJsRows = rows.filter((r) => r.tier === 'ENTRY')
const asyncJsRows = rows.filter((r) => r.tier === 'ASYNC')
const cssRows = rows.filter((r) => r.tier === 'CSS')
const allJsRows = rows.filter((r) => r.ext === '.js')

const entryJsRawKb = sum(entryJsRows, 'rawKb')
const entryJsGzipKb = sum(entryJsRows, 'gzipKb')
const asyncJsRawKb = sum(asyncJsRows, 'rawKb')
const asyncJsGzipKb = sum(asyncJsRows, 'gzipKb')
const cssRawKb = sum(cssRows, 'rawKb')
const cssGzipKb = sum(cssRows, 'gzipKb')
const totalRawKb = entryJsRawKb + asyncJsRawKb + cssRawKb
const totalGzipKb = entryJsGzipKb + asyncJsGzipKb + cssGzipKb
const largestJsChunk = allJsRows.reduce(
  (best, item) => (item.rawKb > best.rawKb ? item : best),
  allJsRows[0],
)

const nameWidth = Math.max(30, ...rows.map((r) => r.name.length))
const fmtKb = (val) => `${val.toFixed(2).padStart(7)} KB`
const divider = `${'-'.repeat(nameWidth)}  -----  ----------  ----------`

function printSection(title, list) {
  console.log(`\n${title}`)
  console.log(divider)
  for (const row of list) {
    console.log(
      `${row.name.padEnd(nameWidth)}  ${row.tier.padEnd(5)}  ${fmtKb(row.rawKb)}  ${fmtKb(row.gzipKb)}`,
    )
  }
}

console.log('\n[check:budget] Production Bundle Report (dist/index.html + dist/assets)')
printSection('Entry / First-Paint JS', entryJsRows)
printSection('Deferred Async / Worker JS', asyncJsRows)
printSection('Stylesheets (CSS)', cssRows)

console.log(`\n${divider}`)
console.log(
  `${'Entry / First-Paint JS'.padEnd(nameWidth)}  ENTRY  ${fmtKb(entryJsRawKb)}  ${fmtKb(entryJsGzipKb)}  (ceiling ${BUDGETS.entryJsRawKb} KB raw / ${BUDGETS.entryJsGzipKb} KB gz)`,
)
console.log(
  `${'Deferred Async / Worker JS'.padEnd(nameWidth)}  ASYNC  ${fmtKb(asyncJsRawKb)}  ${fmtKb(asyncJsGzipKb)}  (lazy / off-first-paint)`,
)
console.log(
  `${'Stylesheets Total'.padEnd(nameWidth)}  CSS    ${fmtKb(cssRawKb)}  ${fmtKb(cssGzipKb)}  (ceiling ${BUDGETS.cssRawKb} KB raw)`,
)
console.log(
  `${'Max Single JS Chunk'.padEnd(nameWidth)}  MAX    ${fmtKb(largestJsChunk.rawKb)}  ${fmtKb(largestJsChunk.gzipKb)}  (${largestJsChunk.name}, ceiling ${BUDGETS.maxJsChunkRawKb} KB raw)`,
)
console.log(
  `${'Combined All Assets'.padEnd(nameWidth)}  ALL    ${fmtKb(totalRawKb)}  ${fmtKb(totalGzipKb)}  (ceiling ${BUDGETS.totalRawKb} KB raw / ${BUDGETS.totalGzipKb} KB gz)`,
)
console.log(`${divider}\n`)

const checks = [
  { label: 'Entry JS raw', actual: entryJsRawKb, ceiling: BUDGETS.entryJsRawKb },
  { label: 'Entry JS gzip', actual: entryJsGzipKb, ceiling: BUDGETS.entryJsGzipKb },
  { label: 'CSS raw', actual: cssRawKb, ceiling: BUDGETS.cssRawKb },
  { label: `Max JS chunk (${largestJsChunk.name})`, actual: largestJsChunk.rawKb, ceiling: BUDGETS.maxJsChunkRawKb },
  { label: 'Combined raw', actual: totalRawKb, ceiling: BUDGETS.totalRawKb },
  { label: 'Combined gzip', actual: totalGzipKb, ceiling: BUDGETS.totalGzipKb },
]

const failures = []
for (const check of checks) {
  if (check.actual > check.ceiling) {
    failures.push(`${check.label}: ${check.actual.toFixed(2)} KB > ${check.ceiling} KB`)
  } else if (check.actual > check.ceiling * WARN_RATIO) {
    console.warn(
      `[check:budget] WARN — ${check.label} (${check.actual.toFixed(2)} KB) is above ${Math.round(WARN_RATIO * 100)}% of ${check.ceiling} KB ceiling.`,
    )
  }
}

if (failures.length > 0) {
  console.error('[check:budget] FAILED — bundle exceeded budget:')
  for (const msg of failures) {
    console.error(`  - ${msg}`)
  }
  process.exit(1)
}

console.log('[check:budget] PASS — all entry, chunk, CSS, and total budgets within limits.')
