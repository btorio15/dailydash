import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./client/src/test-setup.ts'],
    include: [
      'client/src/**/*.test.{ts,tsx}',
      'server/**/*.test.ts',
    ],
    environmentMatchGlobs: [
      // Server tests run in node environment
      ['server/**/*.test.ts', 'node'],
      // Client tests run in jsdom
      ['client/src/**/*.test.{ts,tsx}', 'jsdom'],
    ],
  },
  resolve: {
    alias: { '@': path.resolve(__dirname, './client/src') },
  },
})
