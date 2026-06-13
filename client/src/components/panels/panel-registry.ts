/**
 * Panel registry — drives all 7 dashboard slots.
 * Source: 01-PLAN.md interfaces + UI-SPEC layout matrix + RESEARCH Pattern 7.
 *
 * Stagger index order (UI-SPEC): Uptime=0, Email=1, Weather=2, Agents=3,
 * Notes=4, Calendar=5, QuickLinks=6.
 *
 * Layout (UI-SPEC):
 *   col1 = Uptime[1x2] over Agents[1x1]
 *   col2 = Email[1x2] over Notes[1x1]
 *   col3 = Weather[1x1] over Calendar[1x1] over QuickLinks[1x1]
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
    staggerIndex: 1,
  },
  {
    id: 'weather',
    label: 'WEATHER',
    icon: 'Cloud',
    colSpan: 1,
    rowSpan: 1,
    staggerIndex: 2,
  },
  {
    id: 'agents',
    label: 'AGENTS',
    icon: 'Bot',
    colSpan: 1,
    rowSpan: 1,
    staggerIndex: 3,
  },
  {
    id: 'notes',
    label: 'NOTES',
    icon: 'FileText',
    colSpan: 1,
    rowSpan: 1,
    staggerIndex: 4,
  },
  {
    id: 'calendar',
    label: 'CALENDAR',
    icon: 'Calendar',
    colSpan: 1,
    rowSpan: 1,
    staggerIndex: 5,
  },
  {
    id: 'quicklinks',
    label: 'QUICK LINKS',
    icon: 'Link',
    colSpan: 1,
    rowSpan: 1,
    staggerIndex: 6,
  },
] as const

export type PanelId = (typeof PANEL_REGISTRY)[number]['id']
export type PanelEntry = (typeof PANEL_REGISTRY)[number]
