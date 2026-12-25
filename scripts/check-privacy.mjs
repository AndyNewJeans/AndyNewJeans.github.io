import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, relative, resolve } from 'node:path'

const ROOT = resolve(process.cwd())

const SCAN_TARGETS = ['src', 'public', 'index.html', 'dist']
const TEXT_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.css',
  '.html',
  '.htm',
  '.json',
  '.svg',
  '.md',
  '.txt',
  '.xml',
  '.webmanifest',
])
const MARKUP_EXTENSIONS = new Set(['.tsx', '.jsx', '.html', '.htm'])

const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g
const ALLOWED_PUBLIC_EMAILS = new Set(['andy.chianghotin@gmail.com'])
const SECRET_PATTERNS = [
  {
    name: 'Private key block',
    regex: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----/g,
  },
  {
    name: 'GitHub token',
    regex: /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g,
  },
  {
    name: 'API secret key',
    regex: /\b(?:sk-(?:proj-|ant-|live-|test-)?[A-Za-z0-9_-]{20,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35})\b/g,
  },
  {
    name: 'LinkedIn URL',
    regex: /\blinkedin\.com\b/gi,
  },
  {
    name: 'Forbidden role title',
    regex: /\b(?:co-)?founder\b|\bceo\b/gi,
  },
]

const BLANK_TARGET_TAG_RE = /<a\b[^>]*\btarget\s*=\s*(?:"_blank"|'_blank'|\{\s*['"]_blank['"]\s*\})[^>]*>/gi
const REL_ATTR_RE = /\brel\s*=\s*(?:"([^"]*)"|'([^']*)'|\{\s*['"]([^'"]*)['"]\s*\})/i

const SKIP_NAMES = new Set(['node_modules', '.git'])

function collectFiles(path) {
  const stat = statSync(path, { throwIfNoEntry: false })
  if (!stat) return []
  if (stat.isFile()) return [path]
  if (!stat.isDirectory()) return []
  return readdirSync(path)
    .filter(name => !SKIP_NAMES.has(name))
    .flatMap(name => collectFiles(join(path, name)))
}

function loadDenylist() {
  const terms = new Set()
  const parseTerms = (raw) => {
    for (const piece of raw.split(/[\r\n,]+/)) {
      const cleaned = piece.trim()
      if (!cleaned || cleaned.startsWith('#')) continue
      terms.add(cleaned)
    }
  }

  if (process.env.PRIVACY_DENYLIST) {
    parseTerms(process.env.PRIVACY_DENYLIST)
  }

  const localPath = join(ROOT, '.privacy-denylist.local')
  if (existsSync(localPath)) {
    parseTerms(readFileSync(localPath, 'utf8'))
  }

  return Array.from(terms).map((term) => {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const asciiWord = /^[A-Za-z0-9]/.test(term) && /[A-Za-z0-9]$/.test(term)
    return {
      name: 'Denylist match',
      describe: () => `matched external denylist entry (${term.length} chars)`,
      regex: new RegExp(asciiWord ? `\\b${escaped}\\b` : escaped, 'gi'),
    }
  })
}

function lineNumberAt(content, index) {
  let line = 1
  for (let i = 0; i < index; i++) {
    if (content.charCodeAt(i) === 10) line++
  }
  return line
}

// Each rule describes a match or returns null for an allowed value.
function describeEmail(value) {
  const lower = value.toLowerCase()
  if (lower.endsWith('@users.noreply.github.com') || ALLOWED_PUBLIC_EMAILS.has(lower)) return null
  return value
}

function describeLink(tag) {
  const rel = tag.match(REL_ATTR_RE)?.slice(1).find(Boolean) ?? ''
  const tokens = new Set(rel.toLowerCase().split(/\s+/))
  if (tokens.has('noopener') && tokens.has('noreferrer')) return null
  return 'Missing rel="noopener noreferrer"'
}

function describePattern(value) {
  return value.slice(0, 48)
}

function scanFile(path, rules) {
  const file = relative(ROOT, path)
  const content = readFileSync(path, 'utf8')
  const findings = []
  for (const { name, regex, describe = describePattern } of rules) {
    for (const match of content.matchAll(regex)) {
      const detail = describe(match[0])
      if (detail) findings.push({ file, line: lineNumberAt(content, match.index), rule: name, detail })
    }
  }
  return findings
}

const denylist = loadDenylist()
const textRules = [
  { name: 'Email address', regex: EMAIL_RE, describe: describeEmail },
  ...SECRET_PATTERNS,
  ...denylist,
]
const markupRules = [
  ...textRules,
  { name: 'Unsafe target="_blank"', regex: BLANK_TARGET_TAG_RE, describe: describeLink },
]

const files = SCAN_TARGETS
  .flatMap(target => collectFiles(join(ROOT, target)))
  .filter(path => TEXT_EXTENSIONS.has(extname(path).toLowerCase()))
const findings = files.flatMap(path =>
  scanFile(path, MARKUP_EXTENSIONS.has(extname(path).toLowerCase()) ? markupRules : textRules),
)

if (findings.length > 0) {
  console.error(`\n[check:privacy] FAILED — ${findings.length} issue(s) across ${files.length} files:\n`)
  for (const f of findings) {
    console.error(`  ${f.file}:${f.line}  [${f.rule}] ${f.detail}`)
  }
  console.error('')
  process.exit(1)
}

console.log(
  `[check:privacy] PASS — scanned ${files.length} files (${denylist.length} external denylist rule(s) active).`,
)
