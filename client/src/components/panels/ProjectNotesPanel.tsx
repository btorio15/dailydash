/**
 * ProjectNotesPanel — morning briefing for configured projects.
 *
 * Consumes useNotes() and renders one compact project block per configured
 * projectDir, per the UI-SPEC 03-UI-SPEC.md § Panel B.
 * Handles all five panel states:
 *   1. Loading (initial fetch, no data yet) — NotesSkeleton
 *   2. Refresh (data present, background refetch) — content fades to 60% opacity
 *   3. Error — centered error block with Retry Connection
 *   4. Empty — "No projects configured" centered block with config path
 *   5. Populated — scrollable list of ProjectBlock per project
 *
 * PanelShell is NEVER conditionally unmounted (D-09, Pitfall 5).
 * All colors via CSS variables — no hex, no Tailwind color utilities.
 * T-03-10: project name/status/TODO text rendered as React text children
 *   (auto-escaped) — never via dangerouslySetInnerHTML.
 * statusDot is always 'unknown' — notes have no health semantics (UI-SPEC § Caption Dot).
 */
import { useState } from 'react'
import { FolderOpen, AlertCircle } from 'lucide-react'
import { useNotes } from '@/lib/api'
import type { NoteProject } from '@/lib/api'
import { formatRelativeTime } from '@/lib/format'
import { PanelShell } from './PanelShell'
import { NotesSkeleton } from './PanelSkeletons'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'

// ─── Status line builder (UI-SPEC § Status Line) ─────────────────────────────

/**
 * Builds the status line string for a project block.
 * Format: [{milestone_name} / ]Phase {N} · {status} · {relative_time}
 *
 * Milestone prefix: only when milestone_name is non-null and not 'milestone'
 * (server normalizes sentinel to null, but guard here for safety).
 * Relative time: formatRelativeTime applied to the already-normalized last_activity ISO
 * string — bare, multi-tier output (e.g. `2d ago`) with no "Updated" prefix, per
 * 03-UI-SPEC § Status Line. (formatLastUpdated, with its "Updated …" prefix, is reserved
 * for caption rows.)
 */
function buildStatusLine(project: NoteProject): string {
  const phaseLabel = project.phase != null ? `Phase ${project.phase}` : 'Phase ?'
  const statusText = project.status ?? '—'
  const relativeTime = project.last_activity ? formatRelativeTime(project.last_activity) : '—'

  const base = `${phaseLabel} · ${statusText} · ${relativeTime}`

  // Pitfall 3 guard: never surface the sentinel string 'milestone' as a milestone prefix
  if (project.milestone_name && project.milestone_name !== 'milestone') {
    return `${project.milestone_name} / ${base}`
  }

  return base
}

// ─── Project block sub-component (UI-SPEC § Project Block Anatomy) ───────────

function ProjectBlock({ project }: { project: NoteProject }) {
  const statusLine = buildStatusLine(project)
  const hasTodos = project.todosAvailable && project.todos.length > 0
  // Hover state — inline styles cannot trigger :hover, so toggle the accent
  // background via mouse handlers (UI-SPEC § Project Block Container: hover → --accent).
  const [isHovered, setIsHovered] = useState(false)

  return (
    <div
      role="listitem"
      aria-label={`${project.name} project`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-1)',
        backgroundColor: isHovered ? 'var(--accent)' : 'transparent',
        transition: 'background 120ms ease-out',
        borderRadius: 'var(--radius-sm)',
      }}
    >
      {/* Project name — weight 600, truncated */}
      <span
        style={{
          fontSize: 'var(--text-body)',
          fontWeight: 600,
          color: 'var(--foreground)',
          overflow: 'hidden',
          whiteSpace: 'nowrap',
          textOverflow: 'ellipsis',
          lineHeight: 1.3,
        }}
      >
        {project.name}
      </span>

      {/* Status line — --text-label, --muted-foreground, truncated */}
      <span
        style={{
          fontSize: 'var(--text-label)',
          color: 'var(--muted-foreground)',
          overflow: 'hidden',
          whiteSpace: 'nowrap',
          textOverflow: 'ellipsis',
          lineHeight: 1.4,
        }}
      >
        {project.stateAvailable ? statusLine : 'No status'}
      </span>

      {/* TODO items or "No TODOs" */}
      {hasTodos ? (
        <ul
          role="list"
          style={{
            listStyle: 'none',
            padding: 0,
            margin: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-1)',
            marginTop: 'var(--space-1)',
          }}
        >
          {project.todos.map((todo, i) => (
            <li
              key={i}
              style={{
                fontSize: 'var(--text-label)',
                color: 'var(--foreground)',
                overflow: 'hidden',
                whiteSpace: 'nowrap',
                textOverflow: 'ellipsis',
                lineHeight: 1.4,
              }}
            >
              {`– ${todo}`}
            </li>
          ))}
        </ul>
      ) : (
        <span
          style={{
            fontSize: 'var(--text-label)',
            color: 'var(--muted-foreground)',
            lineHeight: 1.4,
          }}
        >
          No TODOs
        </span>
      )}
    </div>
  )
}

// ─── Panel states (non-populated) ────────────────────────────────────────────

function ErrorBlock({ onRetry }: { onRetry: () => void }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 'var(--space-2)',
        textAlign: 'center',
        height: '100%',
      }}
    >
      <AlertCircle
        style={{ width: '16px', height: '16px', color: 'var(--status-down)', flexShrink: 0 }}
        aria-hidden="true"
      />
      <p
        style={{
          fontSize: 'var(--text-body)',
          fontWeight: 400,
          color: 'var(--foreground)',
          margin: 0,
        }}
      >
        Could not load NOTES
      </p>
      <p
        style={{
          fontSize: 'var(--text-label)',
          color: 'var(--muted-foreground)',
          margin: 0,
        }}
      >
        Check the backend is running, then retry.
      </p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        Retry Connection
      </Button>
    </div>
  )
}

function EmptyBlock() {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 'var(--space-2)',
        textAlign: 'center',
        height: '100%',
      }}
    >
      <FolderOpen
        style={{ width: '16px', height: '16px', color: 'var(--muted-foreground)', flexShrink: 0 }}
        aria-hidden="true"
      />
      <p
        style={{
          fontSize: 'var(--text-body)',
          fontWeight: 400,
          color: 'var(--foreground)',
          margin: 0,
        }}
      >
        No projects configured
      </p>
      <p
        style={{
          fontSize: 'var(--text-label)',
          color: 'var(--muted-foreground)',
          margin: 0,
        }}
      >
        Add project paths to
      </p>
      <code
        style={{
          fontFamily: 'ui-monospace, monospace',
          fontSize: 'var(--text-label)',
          color: 'var(--muted-foreground)',
        }}
      >
        ~/.config/dailydash/config.json
      </code>
    </div>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export function ProjectNotesPanel() {
  const { data: resp, isLoading, isFetching, isError, refetch } = useNotes()

  const projects = resp?.data?.projects ?? []
  const lastFetchedAt = resp?.lastFetchedAt ?? null

  // WR-02 pattern: base hasData on real populated flag
  const hasData = !isLoading && resp?.data != null && projects.length > 0
  const contentOpacity = isFetching && hasData ? 0.6 : 1

  return (
    <PanelShell
      name="NOTES"
      Icon={FolderOpen}
      refreshLabel="Refresh NOTES"
      isLoading={isLoading}
      isFetching={isFetching}
      onRefresh={() => refetch()}
      lastFetchedAt={lastFetchedAt}
      statusDot="unknown"
    >
      {/* State 1: Initial load — show skeleton */}
      {isLoading ? (
        <NotesSkeleton />
      ) : (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            transition: 'opacity 150ms ease-out',
            opacity: contentOpacity,
          }}
        >
          {/* State 3: Error (isError OR envelope error field) */}
          {(isError || resp?.error) ? (
            <ErrorBlock onRetry={() => refetch()} />
          ) : /* State 4: Empty — no projects configured */
          projects.length === 0 ? (
            <EmptyBlock />
          ) : (
            /* State 5: Populated — scrollable project block list */
            <ScrollArea
              aria-label="Project list"
              style={{ flex: 1, minHeight: 0 }}
            >
              <div role="list">
                {projects.map((project, index) => (
                  <div key={project.projectDir}>
                    <ProjectBlock project={project} />
                    {/* Separator between blocks but NOT after the last */}
                    {index < projects.length - 1 && (
                      <Separator
                        style={{
                          background: 'var(--border)',
                          flexShrink: 0,
                          margin: 'var(--space-2) 0',
                        }}
                      />
                    )}
                  </div>
                ))}
              </div>
            </ScrollArea>
          )}
        </div>
      )}
    </PanelShell>
  )
}
