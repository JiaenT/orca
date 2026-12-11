import type React from 'react'
import {
  Activity,
  ArrowUpRight,
  Check,
  Copy,
  FileDiff,
  GitBranch,
  Link2,
  Terminal as TerminalIcon
} from 'lucide-react'
import { startTransition, useRef, useState } from 'react'
import { toast } from 'sonner'
import { OpcGlassLens } from '../liquid-glass/OpcGlassLens'
import { CarriedBotAvatar } from '@/components/bots/BotAvatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { OpcWorktreeWorkbenchMode } from '@/store/slices/ui/ui-slice-contract-core'
import type { BotWorktreeWorkbenchSnapshot } from '../../../../../shared/bots/bot-worktree-workbench'
import type { Repo } from '../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../shared/worktree/types'

const DRAG_REGION_STYLE: React.CSSProperties & { WebkitAppRegion: 'drag' } = {
  WebkitAppRegion: 'drag'
}

const NO_DRAG_STYLE: React.CSSProperties & { WebkitAppRegion: 'no-drag' } = {
  WebkitAppRegion: 'no-drag'
}

function isWorkbenchMode(value: string): value is OpcWorktreeWorkbenchMode {
  return value === 'activity' || value === 'diff' || value === 'terminal'
}

export function OpcWorktreeHeader({
  worktree,
  repo,
  collapsedSidebarHeaderWidth,
  rightSidebarOpen,
  mode,
  snapshot,
  changedFileCount,
  onModeChange,
  onOpenLinkTask,
  onOpenGroup
}: {
  worktree: Worktree
  repo: Repo
  collapsedSidebarHeaderWidth: number
  rightSidebarOpen: boolean
  mode: OpcWorktreeWorkbenchMode
  snapshot: BotWorktreeWorkbenchSnapshot
  changedFileCount: number
  onModeChange: (next: OpcWorktreeWorkbenchMode) => void
  onOpenLinkTask: () => void
  onOpenGroup: (groupId: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [copied, setCopied] = useState(false)
  const modeHostRef = useRef<HTMLDivElement | null>(null)

  const displayBranch =
    worktree.branch.replace(/^refs\/heads\//, '') || worktree.displayName || repo.displayName
  const primaryTask = snapshot.linkedTasks[0] ?? null

  const copyWorktreePath = (): void => {
    void navigator.clipboard.writeText(worktree.path).then(() => {
      setCopied(true)
      toast.success(t('opc.worktree.pathCopied', 'Worktree path copied'))
      window.setTimeout(() => setCopied(false), 1500)
    })
  }

  return (
    <header
      data-opc-worktree-header=""
      className={cn(
        'flex min-h-(--app-header-height) shrink-0 items-center justify-between gap-3 border-b border-border bg-background px-3 py-1.5',
        !rightSidebarOpen && 'pr-[calc(var(--window-controls-width)+44px)]'
      )}
      style={
        collapsedSidebarHeaderWidth > 0
          ? { ...DRAG_REGION_STYLE, paddingLeft: collapsedSidebarHeaderWidth + 12 }
          : DRAG_REGION_STYLE
      }
    >
      <div className="flex min-w-0 flex-1 items-center gap-2" style={NO_DRAG_STYLE}>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button type="button" variant="ghost" size="xs" onClick={copyWorktreePath}>
              <GitBranch className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              <span className="max-w-44 truncate font-mono">{displayBranch}</span>
              {copied ? (
                <Check className="size-3 shrink-0 text-primary" aria-hidden />
              ) : (
                <Copy className="size-3 shrink-0 text-muted-foreground" aria-hidden />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6}>
            <span className="block max-w-md font-mono text-[11px]">{worktree.path}</span>
          </TooltipContent>
        </Tooltip>

        {primaryTask ? (
          <div className="flex min-w-0 items-center gap-1.5">
            <Badge variant="compactOutline">
              <span className="font-mono tabular-nums">{primaryTask.item.code}</span>
            </Badge>
            <span className="min-w-0 truncate text-xs font-medium text-foreground">
              {primaryTask.item.title}
            </span>
            {primaryTask.assignee ? (
              <span className="hidden shrink-0 items-center gap-1 text-xs text-muted-foreground md:inline-flex">
                <CarriedBotAvatar
                  name={primaryTask.assignee.name}
                  avatar={primaryTask.assignee.avatar}
                  className="size-4 text-[9px]"
                />
                <span className="max-w-24 truncate">{primaryTask.assignee.name}</span>
              </span>
            ) : null}
            {primaryTask.groupId ? (
              <Button
                type="button"
                variant="ghost-muted"
                size="xs"
                onClick={() => onOpenGroup(primaryTask.groupId!)}
              >
                <span className="hidden sm:inline">
                  {t('opc.worktree.openProjectRoom', 'Open room')}
                </span>
                <ArrowUpRight className="size-3.5 shrink-0" aria-hidden />
              </Button>
            ) : null}
          </div>
        ) : snapshot.candidateGroups.length > 0 ? (
          <Button type="button" variant="outline" size="xs" onClick={onOpenLinkTask}>
            <Link2 className="size-3.5 shrink-0" aria-hidden />
            <span>{t('opc.worktree.linkTaskAction', 'Link project task')}</span>
          </Button>
        ) : null}
      </div>

      <div
        ref={modeHostRef}
        data-opc-glass-host=""
        className="relative shrink-0"
        style={NO_DRAG_STYLE}
      >
        <OpcGlassLens
          activeKey={mode}
          hostRef={modeHostRef}
          orientation="horizontal"
          onSelectKey={(next) => {
            if (isWorkbenchMode(next)) {
              startTransition(() => onModeChange(next))
            }
          }}
        />
        <ToggleGroup
          type="single"
          variant="segmented-pill"
          size="xs"
          value={mode}
          onValueChange={(next) => {
            if (isWorkbenchMode(next)) {
              startTransition(() => onModeChange(next))
            }
          }}
          aria-label={t('opc.worktree.modeSwitchLabel', 'Worktree view mode')}
        >
          <ToggleGroupItem value="activity" data-opc-glass-key="activity">
            <span className="inline-flex items-center gap-1.5">
              <Activity className="size-3.5 shrink-0" aria-hidden />
              <span>{t('opc.worktree.modeActivity', 'Activity & chats')}</span>
            </span>
          </ToggleGroupItem>
          <ToggleGroupItem value="diff" data-opc-glass-key="diff">
            <span className="inline-flex items-center gap-1.5">
              <FileDiff className="size-3.5 shrink-0" aria-hidden />
              <span>{t('opc.worktree.modeDiff', 'Diff')}</span>
              {changedFileCount > 0 ? (
                <Badge variant="compactMuted">
                  <span className="tabular-nums">
                    {changedFileCount > 99 ? '99+' : changedFileCount}
                  </span>
                </Badge>
              ) : null}
            </span>
          </ToggleGroupItem>
          <ToggleGroupItem value="terminal" data-opc-glass-key="terminal">
            <span className="inline-flex items-center gap-1.5">
              <TerminalIcon className="size-3.5 shrink-0" aria-hidden />
              <span>{t('opc.worktree.modeTerminal', 'Terminal')}</span>
            </span>
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
    </header>
  )
}
