import { ArrowRight } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { BotDelegationStatus, BotDelegationSummary } from '../../../../../shared/bot-types'

function statusTone(status: BotDelegationStatus): string {
  if (status === 'in_progress') {
    return 'border-status-warning-border bg-status-warning-background text-status-warning-foreground'
  }
  if (status === 'answered' || status === 'posted') {
    return 'border-border bg-muted text-foreground'
  }
  return 'border-border bg-muted/60 text-muted-foreground'
}

export function BotOrgDelegationFeed({
  delegations,
  loading,
  error
}: {
  delegations: readonly BotDelegationSummary[]
  loading: boolean
  error: string | null
}): React.JSX.Element {
  const t = useTranslate()

  const statusLabel = (status: BotDelegationStatus): string => {
    switch (status) {
      case 'answered':
        return t('bots.org.delegationAnswered', 'Answered')
      case 'posted':
        return t('bots.org.delegationPosted', 'Posted')
      case 'unanswered':
        return t('bots.org.delegationUnanswered', 'Unanswered')
      case 'dropped':
        return t('bots.org.delegationDropped', 'Dropped')
      case 'in_progress':
        return t('bots.org.delegationInProgress', 'In progress')
    }
  }

  return (
    <aside className="flex h-full w-80 shrink-0 flex-col border-l border-border bg-background">
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <span className="text-xs font-semibold text-foreground">
          {t('bots.org.delegationsTitle', 'Recent Delegations')}
        </span>
        <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
          {delegations.length}
        </span>
      </div>

      <div className="scrollbar-sleek flex-1 overflow-y-auto p-3">
        {error ? (
          <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
            {error}
          </div>
        ) : loading && delegations.length === 0 ? (
          <div className="py-8 text-center text-xs text-muted-foreground">
            {t('common.loading', 'Loading…')}
          </div>
        ) : delegations.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border p-4 text-xs leading-relaxed text-muted-foreground">
            {t(
              'bots.org.delegationsEmpty',
              'No task delegations recorded yet. When a manager hands off work via orchestration (--type handoff), it will appear here.'
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {delegations.map((entry) => (
              <div
                key={entry.messageId}
                className="flex flex-col gap-1.5 rounded-lg border border-border bg-card p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1 text-xs font-medium text-foreground">
                    <span className="truncate">{entry.fromBotName}</span>
                    <ArrowRight className="size-3 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="truncate">{entry.toBotName}</span>
                  </div>
                  <span
                    className={cn(
                      'shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-medium leading-none',
                      statusTone(entry.status)
                    )}
                  >
                    {statusLabel(entry.status)}
                  </span>
                </div>
                <div className="line-clamp-2 text-xs text-muted-foreground">
                  {entry.subject || t('bots.org.delegationNoSubject', 'Task handoff')}
                </div>
                <div className="font-mono text-[10px] text-muted-foreground/80">
                  {entry.createdAt}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  )
}
