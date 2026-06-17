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
    // Dedupe all client-side packages that use React so they all share the same
    // React instance as react-dom and @testing-library/react (both in root
    // node_modules). Without dedupe, packages in client/node_modules (lucide-react,
    // framer-motion, @tanstack/react-query, zustand) load their own copy of React,
    // causing "Invalid hook call" (duplicate React instance #Rule1-Bug).
    // All these packages are installed at root as devDeps to ensure vitest finds
    // them in the same node_modules tree as react-dom.
    dedupe: [
      'react',
      'react-dom',
      'lucide-react',
      'framer-motion',
      '@tanstack/react-query',
      'zustand',
      // Radix UI packages installed in client/node_modules use React hooks;
      // dedupe ensures they share the root React instance (#Rule1-Bug parity).
      '@radix-ui/react-scroll-area',
      '@radix-ui/react-separator',
      '@radix-ui/react-tooltip',
      // New Radix packages added in Phase 04-05 (popover + command):
      '@radix-ui/react-popover',
      '@radix-ui/react-dialog',
      '@radix-ui/react-context',
      'cmdk',
    ],
  },
})
