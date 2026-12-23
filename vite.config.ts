import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'

const GLASS_CORE_FILES = [
  'src/components/liquid-glass/engine.ts',
  'src/components/liquid-glass/dom-snapshot.ts',
  'src/components/liquid-glass/glass-layer.tsx',
  'src/components/liquid-glass/glass-lens.tsx',
  'src/components/liquid-glass/glass-tabs.tsx',
] as const

// https://vite.dev/config/
export default defineConfig({
  base: '/',
  plugins: [tailwindcss(), react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    chunkSizeWarningLimit: 350,
    rolldownOptions: {
      output: {
        manualChunks(id) {
          const normalized = id.replace(/\\/g, '/')

          if (
            normalized.includes('/node_modules/react/') ||
            normalized.includes('/node_modules/react-dom/') ||
            normalized.includes('/node_modules/scheduler/')
          ) {
            return 'vendor-react'
          }

          if (
            normalized.includes('/node_modules/@ui-sdk/') &&
            !normalized.includes('/toast')
          ) {
            return 'vendor-ui-sdk'
          }

          if (GLASS_CORE_FILES.some((file) => normalized.endsWith(file))) {
            return 'glass-core'
          }

          return undefined
        },
      },
    },
  },
})
