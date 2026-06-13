/**
 * Zustand UI state store — client-side UI-only state.
 *
 * Holds lastOpenedAt (populated on /api/load success) and panel UI state.
 * Server state (query data, loading, error) stays in TanStack Query — not duplicated here.
 *
 * Zustand 5.x: use create() with explicit types.
 */
import { create } from 'zustand'

interface UIState {
  /** Timestamp string from the last /api/load response (null if never opened before) */
  lastOpenedAt: string | null
  /** Set the lastOpenedAt from the /api/load response */
  setLastOpenedAt: (ts: string | null) => void
}

export const useUIStore = create<UIState>((set) => ({
  lastOpenedAt: null,
  setLastOpenedAt: (ts) => set({ lastOpenedAt: ts }),
}))
