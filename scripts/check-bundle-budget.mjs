import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'

const DIST_ASSETS_DIR = resolve(process.cwd(), 'dist', 'assets')

// Phase 0 initial ceilings (generous headroom over committed baseline ~727 KB raw / ~233 KB gz).
// Wave 3 target ceilings once lazy chunks & CSS refactor land:
//   - Total raw: < 540 KB
//   - Total gzip: < 185 KB
//   - JS raw: < 470 KB
//   - CSS raw: < 70 KB
const BUDGETS = {
  totalRawKb: Number(process.env.BUDGET_TOTAL_RAW_KB ?? 760),
  totalGzipKb: Number(process.env.BUDGET_TOTAL_GZIP_KB ?? 250),
  jsRawKb: Number(process.env.BUDGET_JS_RAW_KB ?? 670),
  cssRawKb: Number(process.env.BUDGET_CSS_RAW_KB ?? 110),
}

const WARN_RATIO = 0.92

if (!existsSync(DIST_ASSETS_DIR)) {
  console.error('[check:budget] ERROR — dist/assets does not exist. Run `pnpm build` first.')
  process.exit(1)
}

const assetFiles = readdirSync(DIST_ASSETS_DIR)
  .filter((name) => {
    const ext = extname(name).toLowerCase()
    return ext === '.js' || ext === '.css'
  })
  .sort()

if (assetFiles.length === 0) {
  console.error('[check:budget] ERROR — no .js or .css assets found in dist/assets.')
  process.exit(1)
}

const rows = assetFiles.map((name) => {
  const buf = readFileSync(join(DIST_ASSETS_DIR, name))
  const rawBytes = buf.byteLength
  const gzipBytes = gzipSync(buf, { level: 9 }).byteLength
  const kind = extname(name).slice(1).toUpperCase()
  return {
    name,
    kind,
    rawKb: rawBytes / 1024,
    gzipKb: gzipBytes / 1024,
  }
})

const jsRawKb = rows.filter((r) => r.kind === 'JS').reduce((acc, r) => acc + r.rawKb, 0)
const jsGzipKb = rows.filter((r) => r.kind === 'JS').reduce((acc, r) => acc + r.gzipKb, 0)
const cssRawKb = rows.filter((r) => r.kind === 'CSS').reduce((acc, r) => acc + r.rawKb, 0)
const cssGzipKb = rows.filter((r) => r.kind === 'CSS').reduce((acc, r) => acc + r.gzipKb, 0)
const totalRawKb = jsRawKb + cssRawKb
const totalGzipKb = jsGzipKb + cssGzipKb

const nameWidth = Math.max(28, ...rows.map((r) => r.name.length))
const fmtKb = (val) => `${val.toFixed(2).padStart(7)} KB`
const divider = `${'-'.repeat(nameWidth)}  ----  ----------  ----------`

console.log('\n[check:budget] Production Bundle Report (dist/assets)')
console.log(divider)
console.log(`${'Asset'.padEnd(nameWidth)}  Type  ${'Raw'.padStart(10)}  ${'Gzip'.padStart(10)}`)
console.log(divider)
for (const row of rows) {
  console.log(
    `${row.name.padEnd(nameWidth)}  ${row.kind.padEnd(4)}  ${fmtKb(row.rawKb)}  ${fmtKb(row.gzipKb)}`,
  )
}
console.log(divider)
console.log(
  `${'JS Total'.padEnd(nameWidth)}  JS    ${fmtKb(jsRawKb)}  ${fmtKb(jsGzipKb)}  (ceiling ${BUDGETS.jsRawKb} KB raw)`,
)
console.log(
  `${'CSS Total'.padEnd(nameWidth)}  CSS   ${fmtKb(cssRawKb)}  ${fmtKb(cssGzipKb)}  (ceiling ${BUDGETS.cssRawKb} KB raw)`,
)
console.log(
  `${'Combined Total'.padEnd(nameWidth)}  ALL   ${fmtKb(totalRawKb)}  ${fmtKb(totalGzipKb)}  (ceiling ${BUDGETS.totalRawKb} KB raw / ${BUDGETS.totalGzipKb} KB gz)`,
)
console.log(`${divider}\n`)

const checks = [
  { label: 'Combined raw', actual: totalRawKb, ceiling: BUDGETS.totalRawKb },
  { label: 'Combined gzip', actual: totalGzipKb, ceiling: BUDGETS.totalGzipKb },
  { label: 'JS raw', actual: jsRawKb, ceiling: BUDGETS.jsRawKb },
  { label: 'CSS raw', actual: cssRawKb, ceiling: BUDGETS.cssRawKb },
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

console.log('[check:budget] PASS — all bundle budgets within limits.')
