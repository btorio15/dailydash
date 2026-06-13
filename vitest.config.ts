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
    // Dedupe React and lucide-react so all packages share the same instance.
    // This monorepo has react in both root/node_modules (used by react-dom,
    // @testing-library/react) and client/node_modules (used by client build).
    // lucide-react is also installed at root (devDep) so vitest finds it in
    // the same node_modules as react-dom — preventing "Invalid hook call"
    // from duplicate React instances (#Rule1-Bug).
    dedupe: ['react', 'react-dom', 'lucide-react'],
  },
})
