import { ArrowUpRight, Bot as BotIcon, ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { CarriedBotAvatar } from '@/components/bots/BotAvatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { BotGroupTaskStatus } from '../../../../../shared/bots/bot-group'
import type { BotWorktreeAgentSession } from '../../../../../shared/bots/bot-worktree-workbench'

export function formatWorktreeRelativeTime(t: Translate, timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000))
  if (diffSec < 60) {
    return t('opc.worktree.timeJustNow', 'Just now')
  }
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) {
    return t('opc.worktree.timeMinutesAgo', '{{count}}m ago', { count: diffMin })
  }
  const diffHours = Math.floor(diffMin / 60)
  if (diffHours < 24) {
    return t('opc.worktree.timeHoursAgo', '{{count}}h ago', { count: diffHours })
  }
  const diffDays = Math.floor(diffHours / 24)
  return t('opc.worktree.timeDaysAgo', '{{count}}d ago', { count: diffDays })
}

export function WorktreeTaskStatusBadge({
  status
}: {
  status: BotGroupTaskStatus
}): React.JSX.Element {
  const t = useTranslate()
  const label =
    status === 'in_progress'
      ? t('bots.groups.tasks.statusInProgress', 'In Progress')
      : status === 'in_review'
        ? t('bots.groups.tasks.statusInReview', 'In Review')
        : status === 'done'
          ? t('bots.groups.tasks.statusDone', 'Done')
          : t('bots.groups.tasks.statusTodo', 'Todo')
  const dotClass =
    status === 'in_progress'
      ? 'bg-workspace-status-progress'
      : status === 'in_review'
        ? 'bg-status-warning-foreground'
        : status === 'done'
          ? 'bg-muted-foreground/50'
          : 'bg-foreground/45'

  return (
    <Badge variant="compactOutline">
      <span aria-hidden className={cn('size-1.5 rounded-full', dotClass)} />
      <span>{label}</span>
    </Badge>
  )
}

export function WorktreeSessionCard({
  session,
  onOpen
}: {
  session: BotWorktreeAgentSession
  onOpen: (session: BotWorktreeAgentSession) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [expanded, setExpanded] = useState(false)
  const displayName = session.bot?.name ?? session.title ?? session.provider
  const summaryText = session.lastReply ?? session.lastPrompt ?? ''
  const hasDetails = Boolean(session.lastPrompt && session.lastReply) || summaryText.length > 180

  const statusText =
    session.status === 'running'
      ? t('opc.worktree.sessionRunning', 'Running')
      : session.status === 'error'
        ? t('opc.worktree.sessionError', 'Attention')
        : t('opc.worktree.sessionIdle', 'Completed')

  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {session.bot ? (
            <CarriedBotAvatar
              name={session.bot.name}
              avatar={session.bot.avatar}
              className="size-6 shrink-0"
            />
          ) : (
            <span className="flex size-6 shrink-0 items-center justify-center rounded-md border border-border bg-muted text-muted-foreground">
              <BotIcon className="size-3.5" aria-hidden />
            </span>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="truncate text-xs font-semibold text-foreground">{displayName}</span>
              <Badge variant="compactOutline">
                <span className="font-mono uppercase">{session.provider}</span>
              </Badge>
              {session.bot?.isProjectManager ? (
                <Badge variant="compactWarning">{t('bots.org.badgePmo', 'PMO')}</Badge>
              ) : null}
              <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                <span
                  aria-hidden
                  className={cn(
                    'size-1.5 rounded-full',
                    session.status === 'running'
                      ? 'animate-pulse bg-workspace-status-progress'
                      : session.status === 'error'
                        ? 'bg-destructive'
                        : 'bg-muted-foreground/50'
                  )}
                />
                <span>{statusText}</span>
              </span>
            </div>
            {session.title && session.bot ? (
              <p className="truncate text-[11px] text-muted-foreground">{session.title}</p>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <span className="text-[11px] text-muted-foreground tabular-nums">
            {formatWorktreeRelativeTime(t, session.updatedAt)}
          </span>
          <Button type="button" variant="ghost-muted" size="xs" onClick={() => onOpen(session)}>
            <span>{t('opc.worktree.openSession', 'Open chat')}</span>
            <ArrowUpRight className="size-3 shrink-0" aria-hidden />
          </Button>
        </div>
      </div>

      {summaryText ? (
        <div className="mt-2">
          <p className="line-clamp-2 whitespace-pre-wrap text-xs text-muted-foreground">
            {summaryText}
          </p>
          {hasDetails ? (
            <Collapsible open={expanded} onOpenChange={setExpanded} className="mt-1.5">
              <CollapsibleTrigger asChild>
                <Button type="button" variant="ghost-muted" size="xs">
                  <ChevronDown
                    className={cn('size-3 transition-transform', expanded && 'rotate-180')}
                    aria-hidden
                  />
                  <span>
                    {expanded
                      ? t('opc.worktree.collapseDetails', 'Hide details')
                      : t('opc.worktree.expandDetails', 'Expand details')}
                  </span>
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <div className="mt-2 space-y-2 rounded-md border border-border/70 bg-muted/30 p-2.5 text-xs">
                  {session.lastPrompt ? (
                    <div>
                      <div className="text-[10px] font-medium text-muted-foreground">
                        {t('opc.worktree.promptLabel', 'Prompt')}
                      </div>
                      <p className="mt-0.5 whitespace-pre-wrap text-foreground">
                        {session.lastPrompt}
                      </p>
                    </div>
                  ) : null}
                  {session.lastReply ? (
                    <div>
                      <div className="text-[10px] font-medium text-muted-foreground">
                        {t('opc.worktree.replyLabel', 'Latest reply')}
                      </div>
                      <p className="mt-0.5 whitespace-pre-wrap text-foreground">
                        {session.lastReply}
                      </p>
                    </div>
                  ) : null}
                </div>
              </CollapsibleContent>
            </Collapsible>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
