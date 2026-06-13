/**
 * PanelProvider<TData> — contract every Phase 2+ panel data provider implements.
 * Defined here in Phase 1; no concrete implementations yet.
 */
export interface PanelProvider<TData> {
  /** Unique panel identifier — matches the panel slot key */
  readonly id: string

  /**
   * Fetch fresh data from the upstream source.
   * Throws on unrecoverable error; returns the upstream data on success.
   * Panel routes never call this directly — use getOrFetch().
   */
  fetch(): Promise<TData>

  /**
   * Return cached data if still fresh (within maxAgeMs), else call fetch().
   * This is the method panel routes use.
   */
  getOrFetch(maxAgeMs: number): Promise<TData>

  /**
   * Timestamp of the last successful fetch. null if never fetched.
   */
  lastFetchedAt: Date | null
}

/**
 * PanelResponse<TData> — shape every Hono panel route returns to the browser.
 * Ensures uniform error handling across all panel endpoints.
 */
export interface PanelResponse<TData> {
  data: TData | null
  lastFetchedAt: string | null // ISO 8601
  error: string | null
}
