import path from 'path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  // Config lives in client/ but is invoked from the repo root via the root `dev`/`build`
  // scripts, so Vite's root would otherwise default to cwd (repo root) and fail to resolve
  // client/index.html. Pin root to this config's directory.
  root: __dirname,
  build: { outDir: 'dist', emptyOutDir: true },
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
})
