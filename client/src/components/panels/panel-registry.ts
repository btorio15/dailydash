/**
 * Panel registry — drives all 8 dashboard slots.
 * Source: 01-PLAN.md interfaces + UI-SPEC layout matrix + RESEARCH Pattern 7.
 *
 * Stagger index order (D-04 column-by-column, top-to-bottom):
 *   Uptime=0, Notes=1, Agents=2, Email=3, Calendar=4, Weather=5, Destination=6, QuickLinks=7.
 *
 * Layout (D-04):
 *   col1 = Uptime (0 0 auto) → Notes (1 1 0) → Agents (1 1 0)
 *   col2 = Email (2 1 0) → Calendar (1 1 0)
 *   col3 = Weather (1 1 0) → Destination (2 1 0, tall hero) → QuickLinks (1 1 0)
 */

export const PANEL_REGISTRY = [
  {
    id: 'uptime',
    label: 'UPTIME',
    icon: 'Activity',
    colSpan: 1,
    rowSpan: 2,
    staggerIndex: 0,
  },
  {
    id: 'email',
    label: 'EMAIL',
    icon: 'Mail',
    colSpan: 1,
    rowSpan: 2,
    staggerIndex: 3,
  },
  {
    id: 'weather',
    label: 'WEATHER',
    icon: 'Cloud',
    colSpan: 1,
    rowSpan: 1,
    staggerIndex: 5,
  },
  {
    id: 'agents',
    label: 'AGENTS',
    icon: 'Bot',
    colSpan: 1,
    rowSpan: 1,
    staggerIndex: 2,
  },
  {
    id: 'notes',
    label: 'NOTES',
    icon: 'FileText',
    colSpan: 1,
    rowSpan: 1,
    staggerIndex: 1,
  },
  {
    id: 'calendar',
    label: 'CALENDAR',
    icon: 'Calendar',
    colSpan: 1,
    rowSpan: 1,
    staggerIndex: 4,
  },
  {
    id: 'quicklinks',
    label: 'QUICK LINKS',
    icon: 'Link',
    colSpan: 1,
    rowSpan: 1,
    staggerIndex: 7,
  },
  {
    id: 'destination',
    label: "TODAY'S DESTINATION",
    icon: 'MapPin',
    colSpan: 1,
    rowSpan: 2,
    staggerIndex: 6,
  },
] as const

export type PanelId = (typeof PANEL_REGISTRY)[number]['id']
export type PanelEntry = (typeof PANEL_REGISTRY)[number]
