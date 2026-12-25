import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import { buildBootInlineScript } from './src/platform/bootConfig.ts'

const CSP_PLACEHOLDER = '<!-- @csp-meta -->'
const BOOT_PLACEHOLDER = '<!-- @boot-script -->'
const NOT_FOUND_ZH_TITLE = '404 — 页面未找到 · Andy'

function sha256CspHash(scriptContent: string): string {
  return `'sha256-${createHash('sha256').update(scriptContent, 'utf8').digest('base64')}'`
}

function buildCspPolicy(scriptHash: string, isDev: boolean): string {
  const scriptSrc = isDev ? `'self' 'unsafe-inline' ${scriptHash}` : `'self' ${scriptHash}`
  const connectSrc = isDev ? "'self' ws: wss:" : "'self'"

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "img-src 'self' data: blob:",
    `connect-src ${connectSrc}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
  ]

  return directives.join('; ')
}

function injectBootAndCsp(
  html: string,
  scriptContent: string,
  isDev: boolean,
): string {
  const hash = sha256CspHash(scriptContent)
  const cspMeta = `<meta http-equiv="Content-Security-Policy" content="${buildCspPolicy(hash, isDev)}" />`
  const scriptTag = `<script>${scriptContent}</script>`

  return html
    .replace(CSP_PLACEHOLDER, cspMeta)
    .replace(BOOT_PLACEHOLDER, scriptTag)
}

function bootScriptAndCspPlugin(): Plugin {
  const indexScript = buildBootInlineScript()
  const notFoundScript = buildBootInlineScript({ zhTitle: NOT_FOUND_ZH_TITLE })
  let isDev = false
  let rootDir = process.cwd()
  let outDir = 'dist'

  return {
    name: 'portfolio-boot-script-and-csp',
    configResolved(config) {
      isDev = config.command === 'serve'
      rootDir = config.root
      outDir = config.build.outDir
    },
    transformIndexHtml(html) {
      return injectBootAndCsp(html, indexScript, isDev)
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url !== '/404.html') {
          next()
          return
        }
        const sourcePath = resolve(rootDir, 'public', '404.html')
        if (!existsSync(sourcePath)) {
          next()
          return
        }
        const raw = readFileSync(sourcePath, 'utf8')
        const html = injectBootAndCsp(raw, notFoundScript, true)
        res.setHeader('Content-Type', 'text/html; charset=utf-8')
        res.end(html)
      })
    },
    closeBundle() {
      if (isDev) return
      const builtNotFound = resolve(rootDir, outDir, '404.html')
      if (!existsSync(builtNotFound)) return
      const raw = readFileSync(builtNotFound, 'utf8')
      const html = injectBootAndCsp(raw, notFoundScript, false)
      writeFileSync(builtNotFound, html, 'utf8')
    },
  }
}

// Keep shader sources readable during development. In release builds discard
// standalone explanations and indentation, retaining line numbers for WebGL errors.
function compactShaderSources(): Plugin {
  return {
    name: 'portfolio-shader-sources',
    apply: 'build',
    enforce: 'pre',
    load(id) {
      if (!/\/graphics\/pane\/shaders\/[^/]+\.(frag|vert)\?raw$/.test(id)) return
      const path = id.slice(0, -'?raw'.length)
      this.addWatchFile(path)
      const source = readFileSync(path, 'utf8')
        .replace(/^[ \t]+/gm, '')
        .replace(/^\/\/ .+$/gm, '')
      return 'export default ' + JSON.stringify(source)
    },
  }
}

const reactPackages = ['react', 'react-dom', 'scheduler']

function resolveManualChunk(id: string): string | undefined {
  const normalized = id.replace(/\\/g, '/')
  if (reactPackages.some(name => normalized.includes(`/node_modules/${name}/`))) {
    return 'vendor-react'
  }
  if (normalized.includes('/node_modules/@ui-sdk/') && !normalized.includes('/toast')) {
    return 'vendor-ui-sdk'
  }
  return undefined
}

// https://vite.dev/config/
export default defineConfig({
  base: '/',
  plugins: [tailwindcss(), react(), bootScriptAndCspPlugin(), compactShaderSources()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    chunkSizeWarningLimit: 350,
    rolldownOptions: {
      output: {
        manualChunks: resolveManualChunk,
      },
    },
  },
})
