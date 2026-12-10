import { Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { formatUiShortTimeAgo } from '@/i18n/short-time-ago'
import { useIntlLocale, useTranslate, type Translate } from '@/i18n/use-translate'
import type { BotItemDecision } from '../../../../../shared/bots/bot-item-ask'
import {
  BOT_ITEM_STATUSES,
  type BotItemEvent,
  type BotItemStatus
} from '../../../../../shared/bots/bot-items'

export function itemStatusLabel(t: Translate, status: BotItemStatus): string {
  switch (status) {
    case 'planned':
      return t('opc.tasks.colPlanned', 'Planned')
    case 'working':
      return t('opc.tasks.colWorking', 'In progress')
    case 'needs_you':
      return t('opc.tasks.statusNeedsYou', 'Needs you')
    case 'waiting':
      return t('opc.tasks.statusWaiting', 'Waiting')
    case 'done':
      return t('opc.tasks.colDone', 'Done')
    case 'canceled':
      return t('opc.tasks.statusCanceled', 'Canceled')
  }
}

function eventSummaryText(t: Translate, event: BotItemEvent): string {
  if (event.kind === 'commented' && typeof event.data.text === 'string') {
    return event.data.text
  }
  if (event.kind === 'status' && typeof event.data.to === 'string') {
    const matched = BOT_ITEM_STATUSES.find((status) => status === event.data.to)
    const label = matched ? itemStatusLabel(t, matched) : event.data.to
    const note = typeof event.data.note === 'string' ? ` · ${event.data.note}` : ''
    return `${t('opc.tasks.eventMovedTo', 'Moved to {{label}}', { label })}${note}`
  }
  if (event.kind === 'made') {
    return t('opc.tasks.eventCreated', 'Created task')
  }
  if (event.kind === 'reassigned') {
    return t('opc.tasks.eventReassigned', 'Reassigned task')
  }
  if (event.kind === 'linked') {
    return t('opc.tasks.eventLinked', 'Linked work reference')
  }
  if (event.kind === 'edited') {
    return t('opc.tasks.eventEdited', 'Updated details')
  }
  return event.kind
}

export function OpcBotItemDecisions({
  decisions,
  busy,
  onReply
}: {
  decisions: readonly BotItemDecision[]
  busy: boolean
  onReply: (label: string) => void
}): React.JSX.Element {
  return (
    <div
      data-opc-detail-decisions=""
      className="space-y-2.5 rounded-lg border border-mc-border bg-mc-surface-subtle p-3"
    >
      {decisions.map((decision) => (
        <div key={decision.question} className="space-y-1.5">
          <div className="text-xs font-medium text-mc-fg">{decision.question}</div>
          <div className="flex flex-wrap gap-1.5">
            {decision.replies.map((reply) => (
              <Button
                key={reply.label}
                type="button"
                variant={reply.recommended ? 'default' : 'outline'}
                size="xs"
                disabled={busy}
                onClick={() => onReply(reply.label)}
              >
                {reply.label}
              </Button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

export function OpcBotItemTimeline({
  events,
  botName
}: {
  events: readonly BotItemEvent[]
  botName: string
}): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()

  return (
    <section className="space-y-2 pt-1">
      <div className="text-[11px] font-medium text-mc-fg-muted">
        {t('bots.items.view.activity', 'Activity')}
      </div>
      {events.length === 0 ? (
        <div className="text-xs text-mc-fg-muted">
          {t('opc.tasks.activityLoadingOrEmpty', 'No detailed activity yet.')}
        </div>
      ) : (
        <div className="space-y-2">
          {events.map((event) => {
            const actorLabel =
              event.actor.kind === 'owner'
                ? t('opc.worktree.ownerAuthor', 'You')
                : event.actor.kind === 'bot'
                  ? botName
                  : 'Orca'
            return (
              <div
                key={event.id}
                className="rounded-lg border border-mc-border/70 bg-mc-surface px-3 py-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-mc-fg-muted">
                  <span className="font-medium text-mc-fg-secondary">{actorLabel}</span>
                  <span className="font-mono tabular-nums">
                    {formatUiShortTimeAgo(event.at, intlLocale)}
                  </span>
                </div>
                <p className="mt-1 whitespace-pre-wrap text-mc-fg">{eventSummaryText(t, event)}</p>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}

export function OpcBotItemCommentComposer({
  draft,
  hasQuestion,
  busy,
  onChangeDraft,
  onSubmit
}: {
  draft: string
  hasQuestion: boolean
  busy: boolean
  onChangeDraft: (next: string) => void
  onSubmit: () => void
}): React.JSX.Element {
  const t = useTranslate()

  return (
    <div className="shrink-0 border-t border-mc-border p-3">
      <div className="flex flex-col gap-2">
        <Textarea
          rows={2}
          value={draft}
          onChange={(event) => onChangeDraft(event.target.value)}
          onKeyDown={(event) => {
            if (
              (event.metaKey || event.ctrlKey) &&
              event.key === 'Enter' &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault()
              onSubmit()
            }
          }}
          placeholder={
            hasQuestion
              ? t('opc.tasks.replyPlaceholder', 'Reply to this Agent question…')
              : t('opc.tasks.commentPlaceholder', 'Write a comment or instruction…')
          }
          data-opc-detail-comment-input=""
        />
        <div className="flex justify-end">
          <Button
            type="button"
            size="xs"
            disabled={!draft.trim() || busy}
            onClick={onSubmit}
            data-opc-detail-comment-submit=""
          >
            <Send className="size-3" aria-hidden />
            <span>{t('opc.tasks.sendComment', 'Send')}</span>
          </Button>
        </div>
      </div>
    </div>
  )
}
