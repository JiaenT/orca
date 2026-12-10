import { ChevronRight } from 'lucide-react'
import { OpcStatusIcon } from '@/components/opc/OpcStatusIcon'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { cn } from '@/lib/class-names'
import type { BotItemBoardEntry } from '../../../../../shared/bots/bot-items-board'

export function OpcSidebarSectionCollapsible({
  sectionId,
  label,
  open,
  onOpenChange,
  toggleAriaLabel,
  action,
  children
}: {
  sectionId: 'views' | 'projects'
  label: string
  open: boolean
  onOpenChange: (open: boolean) => void
  toggleAriaLabel: string
  action?: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <section className="flex flex-col gap-1" data-opc-sidebar-section={sectionId}>
      <Collapsible open={open} onOpenChange={onOpenChange}>
        <div className="flex items-center justify-between gap-1 pb-0.5">
          <div className="min-w-0 flex-1">
            <CollapsibleTrigger asChild>
              <Button
                type="button"
                variant="mc-nav"
                size="xs"
                data-opc-sidebar-section-toggle={sectionId}
                aria-label={toggleAriaLabel}
                className="w-full justify-start"
              >
                <ChevronRight
                  className={cn(
                    'size-3 shrink-0 text-mc-fg-muted transition-transform',
                    open && 'rotate-90'
                  )}
                  aria-hidden
                />
                <span className="truncate text-[11px] font-medium text-mc-fg-muted">{label}</span>
              </Button>
            </CollapsibleTrigger>
          </div>
          {action}
        </div>
        <CollapsibleContent animation="fade">{children}</CollapsibleContent>
      </Collapsible>
    </section>
  )
}

export function OpcSidebarBranchCollapsible({
  branchId,
  open,
  onOpenChange,
  toggleAriaLabel,
  row,
  children
}: {
  branchId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  toggleAriaLabel: string
  row: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <Collapsible open={open} onOpenChange={onOpenChange}>
      <div className="flex items-center gap-0.5">
        <CollapsibleTrigger asChild>
          <Button
            type="button"
            variant="ghost-muted"
            size="icon-xs"
            data-opc-branch-toggle={branchId}
            aria-label={toggleAriaLabel}
            title={toggleAriaLabel}
          >
            <ChevronRight
              className={cn(
                'size-3 shrink-0 text-mc-fg-muted transition-transform',
                open && 'rotate-90'
              )}
              aria-hidden
            />
          </Button>
        </CollapsibleTrigger>
        <div className="min-w-0 flex-1">{row}</div>
      </div>
      <CollapsibleContent animation="fade">{children}</CollapsibleContent>
    </Collapsible>
  )
}

export function SidebarPreviewBranch({
  entries,
  emptyLabel,
  onSelectEntry
}: {
  entries: readonly BotItemBoardEntry[]
  emptyLabel: string
  onSelectEntry: (entry: BotItemBoardEntry) => void
}): React.JSX.Element {
  return (
    <div className="ml-[11px] flex flex-col gap-0.5 border-l border-mc-border py-0.5 pl-3">
      {entries.length === 0 ? (
        <div className="px-2 py-0.5 text-[11.5px] text-mc-fg-muted">{emptyLabel}</div>
      ) : (
        entries.map((entry) => (
          <Button
            key={entry.item.uid}
            type="button"
            variant="mc-nav"
            size="xs"
            data-opc-sidebar-preview={entry.item.uid}
            onClick={() => onSelectEntry(entry)}
            className="w-full justify-start"
          >
            <OpcStatusIcon status={entry.item.status} size={12} />
            <span className="min-w-0 truncate font-normal text-mc-fg-secondary">
              {entry.item.title}
            </span>
          </Button>
        ))
      )}
    </div>
  )
}
