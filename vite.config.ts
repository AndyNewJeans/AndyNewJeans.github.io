import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import { buildBootInlineScript } from './src/platform/bootConfig.ts'

const GLASS_CORE_FILES = [
  'src/components/liquid-glass/engine.ts',
  'src/components/liquid-glass/dom-snapshot.ts',
  'src/components/liquid-glass/glass-layer.tsx',
  'src/components/liquid-glass/glass-lens.tsx',
  'src/components/liquid-glass/glass-tabs.tsx',
] as const

const CSP_PLACEHOLDER = '<!-- @csp-meta -->'
const BOOT_PLACEHOLDER = '<!-- @boot-script -->'
const NOT_FOUND_ZH_TITLE = '404 — 页面未找到 · Andy'

function sha256CspHash(scriptContent: string): string {
  return `'sha256-${createHash('sha256').update(scriptContent, 'utf8').digest('base64')}'`
}

function buildCspPolicy(scriptHash: string, isDev: boolean, includeGoogleFonts: boolean): string {
  const scriptSrc = isDev ? `'self' 'unsafe-inline' ${scriptHash}` : `'self' ${scriptHash}`
  const styleSrc = includeGoogleFonts
    ? "'self' 'unsafe-inline' https://fonts.googleapis.com"
    : "'self' 'unsafe-inline'"
  const connectSrc = isDev ? "'self' ws: wss:" : "'self'"

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    `style-src ${styleSrc}`,
    ...(includeGoogleFonts ? ["font-src 'self' https://fonts.gstatic.com"] : []),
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
  includeGoogleFonts: boolean,
): string {
  const hash = sha256CspHash(scriptContent)
  const cspMeta = `<meta http-equiv="Content-Security-Policy" content="${buildCspPolicy(hash, isDev, includeGoogleFonts)}" />`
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
      return injectBootAndCsp(html, indexScript, isDev, true)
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
        const html = injectBootAndCsp(raw, notFoundScript, true, false)
        res.setHeader('Content-Type', 'text/html; charset=utf-8')
        res.end(html)
      })
    },
    closeBundle() {
      if (isDev) return
      const builtNotFound = resolve(rootDir, outDir, '404.html')
      if (!existsSync(builtNotFound)) return
      const raw = readFileSync(builtNotFound, 'utf8')
      const html = injectBootAndCsp(raw, notFoundScript, false, false)
      writeFileSync(builtNotFound, html, 'utf8')
    },
  }
}

function resolveManualChunk(id: string): string | undefined {
  const normalized = id.replace(/\\/g, '/')
  if (
    normalized.includes('/node_modules/react/') ||
    normalized.includes('/node_modules/react-dom/') ||
    normalized.includes('/node_modules/scheduler/')
  ) {
    return 'vendor-react'
  }
  if (normalized.includes('/node_modules/@ui-sdk/') && !normalized.includes('/toast')) {
    return 'vendor-ui-sdk'
  }
  if (GLASS_CORE_FILES.some((file) => normalized.endsWith(file))) {
    return 'glass-core'
  }
  return undefined
}

// https://vite.dev/config/
export default defineConfig({
  base: '/',
  plugins: [tailwindcss(), react(), bootScriptAndCspPlugin()],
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
