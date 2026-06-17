/**
 * LabelPicker — Gmail label combobox using shadcn Popover + Command.
 *
 * Renders a "Label" button that opens a searchable popover listing all
 * Gmail labels. Selecting a label calls onSelect(labelId) and closes the popover.
 *
 * New shadcn components required for this component (installed in Plan 05):
 *   - Popover / PopoverContent / PopoverTrigger (client/src/components/ui/popover.tsx)
 *   - Command / CommandInput / CommandList / CommandItem / CommandEmpty
 *     (client/src/components/ui/command.tsx)
 *
 * T-04-18: label names are rendered as text children in CommandItem — never via
 * dangerouslySetInnerHTML.
 *
 * Accessibility: PopoverTrigger button carries aria-label per UI-SPEC § Email Panel
 * Accessibility; CommandInput carries aria-label for screen readers.
 *
 * Styling: CSS-variable design tokens only — no hardcoded hex values.
 */
import { useState } from 'react'
import { Tag, ChevronDown, Check } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { Button } from '@/components/ui/button'
import type { Label } from '@/lib/api'

interface LabelPickerProps {
  /** Full list of Gmail labels from /api/labels */
  labels: Label[]
  /** Called with the selected labelId when user picks a label */
  onSelect: (labelId: string) => void
  /** Sender name used to construct the aria-label */
  senderName: string
}

export function LabelPicker({ labels, onSelect, senderName }: LabelPickerProps) {
  const [open, setOpen] = useState(false)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Apply label to email from ${senderName}`}
          style={{
            height: '24px',
            fontSize: 'var(--text-label)',
            color: 'var(--muted-foreground)',
            gap: 'var(--space-1)',
            paddingLeft: 'var(--space-2)',
            paddingRight: 'var(--space-2)',
          }}
        >
          <Tag
            style={{ width: '12px', height: '12px', flexShrink: 0 }}
            aria-hidden="true"
          />
          Label
          <ChevronDown
            style={{ width: '10px', height: '10px', flexShrink: 0 }}
            aria-hidden="true"
          />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="start"
        style={{
          width: '200px',
          padding: 0,
          background: 'var(--popover)',
          border: '1px solid var(--border)',
          boxShadow: 'var(--shadow-elevated)',
          borderRadius: 'var(--radius)',
        }}
      >
        <Command>
          <CommandInput
            placeholder="Search labels…"
            aria-label="Search and select Gmail label"
            style={{ fontSize: 'var(--text-body)' }}
          />
          <CommandList>
            <CommandEmpty
              style={{
                fontSize: 'var(--text-label)',
                color: 'var(--muted-foreground)',
              }}
            >
              No labels found.
            </CommandEmpty>
            {labels.map((label) => (
              <CommandItem
                key={label.id}
                value={label.name}
                onSelect={() => {
                  onSelect(label.id)
                  setOpen(false)
                }}
                style={{
                  height: '28px',
                  fontSize: 'var(--text-body)',
                  color: 'var(--foreground)',
                  gap: 'var(--space-2)',
                  cursor: 'pointer',
                }}
              >
                <Check
                  style={{
                    width: '12px',
                    height: '12px',
                    color: 'var(--primary)',
                    opacity: 0,
                    flexShrink: 0,
                  }}
                  aria-hidden="true"
                />
                {label.name}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
