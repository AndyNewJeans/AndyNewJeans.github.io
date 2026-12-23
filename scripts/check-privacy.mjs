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

function collectFiles(targetPath, out) {
  const fullPath = join(ROOT, targetPath)
  if (!existsSync(fullPath)) return

  const stat = statSync(fullPath)
  if (stat.isFile()) {
    if (TEXT_EXTENSIONS.has(extname(fullPath).toLowerCase())) {
      out.push(fullPath)
    }
    return
  }

  if (!stat.isDirectory()) return

  for (const entry of readdirSync(fullPath, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue
    collectFiles(join(targetPath, entry.name), out)
  }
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
      term,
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

function scanEmails(relPath, content, findings) {
  EMAIL_RE.lastIndex = 0
  let match = EMAIL_RE.exec(content)
  while (match !== null) {
    const value = match[0]
    const lower = value.toLowerCase()
    if (!lower.endsWith('@users.noreply.github.com') && !ALLOWED_PUBLIC_EMAILS.has(lower)) {
      findings.push({
        file: relPath,
        line: lineNumberAt(content, match.index),
        rule: 'Email address',
        detail: value,
      })
    }
    match = EMAIL_RE.exec(content)
  }
}

function scanPatternRules(relPath, content, denylist, findings) {
  for (const pattern of SECRET_PATTERNS) {
    pattern.regex.lastIndex = 0
    let hit = pattern.regex.exec(content)
    while (hit !== null) {
      findings.push({
        file: relPath,
        line: lineNumberAt(content, hit.index),
        rule: pattern.name,
        detail: hit[0].slice(0, 48),
      })
      hit = pattern.regex.exec(content)
    }
  }

  for (const entry of denylist) {
    entry.regex.lastIndex = 0
    let hit = entry.regex.exec(content)
    while (hit !== null) {
      findings.push({
        file: relPath,
        line: lineNumberAt(content, hit.index),
        rule: 'Denylist match',
        detail: `matched external denylist entry (${entry.term.length} chars)`,
      })
      hit = entry.regex.exec(content)
    }
  }
}

function scanBlankTargetLinks(relPath, content, findings) {
  BLANK_TARGET_TAG_RE.lastIndex = 0
  let tagMatch = BLANK_TARGET_TAG_RE.exec(content)
  while (tagMatch !== null) {
    const relMatch = REL_ATTR_RE.exec(tagMatch[0])
    const relTokens = (relMatch?.[1] ?? relMatch?.[2] ?? relMatch?.[3] ?? '')
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean)
    if (!relTokens.includes('noopener') || !relTokens.includes('noreferrer')) {
      findings.push({
        file: relPath,
        line: lineNumberAt(content, tagMatch.index),
        rule: 'Unsafe target="_blank"',
        detail: 'Missing rel="noopener noreferrer"',
      })
    }
    tagMatch = BLANK_TARGET_TAG_RE.exec(content)
  }
}

function scanFile(filePath, denylist, findings) {
  const relPath = relative(ROOT, filePath)
  const content = readFileSync(filePath, 'utf8')
  const ext = extname(filePath).toLowerCase()

  scanEmails(relPath, content, findings)
  scanPatternRules(relPath, content, denylist, findings)
  if (MARKUP_EXTENSIONS.has(ext)) {
    scanBlankTargetLinks(relPath, content, findings)
  }
}

const files = []
for (const target of SCAN_TARGETS) {
  collectFiles(target, files)
}

const denylist = loadDenylist()
const findings = []
for (const file of files) {
  scanFile(file, denylist, findings)
}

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
