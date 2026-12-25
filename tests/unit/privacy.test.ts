// @vitest-environment node
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'

let root: string

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'portfolio-privacy-'))
  mkdirSync(join(root, 'src'))
})

afterEach(() => rmSync(root, { recursive: true, force: true }))

function check(denylist = '') {
  const result = spawnSync(process.execPath, [resolve('scripts/check-privacy.mjs')], {
    cwd: root,
    env: { ...process.env, PRIVACY_DENYLIST: denylist },
    encoding: 'utf8',
  })
  if (result.error) throw result.error
  return result
}

it('allows the public contact, GitHub noreply, and complete rel attributes in HTML and JSX', () => {
  writeFileSync(join(root, 'index.html'), '<a target="_blank" rel="noreferrer NOOPENER">andy.chianghotin@gmail.com</a>')
  writeFileSync(join(root, 'src', 'link.tsx'), '<a rel={"noopener noreferrer"} target={"_blank"}>42@users.noreply.github.com</a>')
  const result = check()
  expect(result.status).toBe(0)
  expect(result.stdout).toContain('scanned 2 files')
})

it('reports every occurrence with its line and keeps private denylist terms out of logs', () => {
  writeFileSync(join(root, '.privacy-denylist.local'), '# comment\nprivate.name\n')
  writeFileSync(join(root, 'src', 'link.tsx'), [
    'first@example.com another@example.com',
    '<a target="_blank" rel="noopener">link</a>',
    'private.name internal-reference',
    'linkedin.com',
  ].join('\n'))
  const result = check('internal-reference')
  expect(result.status).toBe(1)
  expect(result.stderr).toContain('6 issue(s)')
  expect(result.stderr.match(/link\.tsx:1  \[Email address\]/g)).toHaveLength(2)
  expect(result.stderr).toContain('link.tsx:2  [Unsafe target="_blank"]')
  expect(result.stderr.match(/link\.tsx:3  \[Denylist match\]/g)).toHaveLength(2)
  expect(result.stderr).not.toMatch(/private\.name|internal-reference/)
  expect(result.stderr).toContain('link.tsx:4  [LinkedIn URL]')
})
