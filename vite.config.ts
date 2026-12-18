import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import electron from 'vite-plugin-electron/simple' // <- confira este import
import path from 'node:path'

export default defineConfig({
  plugins: [
    react(),
    electron({
      main: {
        entry: 'electron/main.ts',
      },
      preload: {
        input: path.join(__dirname, 'electron/preload.ts'),
        vite: {
          build: {
            rollupOptions: {
              external: ['electron'],
              output: {
                format: 'cjs',               // força CommonJS
                entryFileNames: 'preload.cjs', // gera .js (não .mjs)
              },
            },
          },
        },
      },
      // renderer removido (veja abaixo)
    }),
  ],
})