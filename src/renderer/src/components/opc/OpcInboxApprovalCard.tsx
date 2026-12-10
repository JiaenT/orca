import { useState } from 'react'
import { ArrowUpRight, Check, X } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatUiShortTimeAgo } from '@/i18n/short-time-ago'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { useBots } from '@/lib/bot-catalog'
import { openBotGroup } from '@/lib/bot-group-catalog'
import { useBotGroups } from '@/lib/bot-group-list'
import { resolveOpcApproval } from '@/lib/opc-inbox-store'
import { useAppStore } from '@/store/index'
import type {
  BotApprovalKind,
  BotApprovalRecord,
  BotApprovalStatus
} from '../../../../shared/bots/bot-group'
import { botErrorMessage } from '../bots/bot-presentation'

function approvalKindLabel(kind: BotApprovalKind, t: ReturnType<typeof useTranslate>): string {
  switch (kind) {
    case 'add_group_members':
      return t('opc.inbox.kindAddMembers', 'Add members')
    case 'create_group_task':
      return t('opc.inbox.kindCreateTask', 'Create task')
    case 'delegate_handoff':
      return t('opc.inbox.kindDelegateHandoff', 'Delegation')
    case 'decision':
      return t('opc.inbox.kindDecision', 'Decision')
  }
}

function approvalStatusLabel(
  status: BotApprovalStatus,
  t: ReturnType<typeof useTranslate>
): string {
  switch (status) {
    case 'pending':
      return t('opc.inbox.statusPending', 'Pending')
    case 'approved':
      return t('opc.inbox.statusApproved', 'Approved')
    case 'rejected':
      return t('opc.inbox.statusRejected', 'Rejected')
    case 'failed':
      return t('opc.inbox.statusFailed', 'Failed')
  }
}

function ApprovalPayloadDetails({
  record
}: {
  record: BotApprovalRecord
}): React.JSX.Element | null {
  const t = useTranslate()
  const bots = useBots()
  const botName = (id: string) => bots.find((bot) => bot.id === id)?.name ?? id
  const { payload } = record

  switch (payload.kind) {
    case 'add_group_members':
      return (
        <div className="mt-2 rounded-mc-sm border border-border bg-mc-surface-subtle px-2.5 py-2 text-xs text-foreground">
          <span className="font-medium">{t('opc.inbox.detailMembers', 'Members')}: </span>
          <span>{payload.botIds.map(botName).join(', ')}</span>
          {payload.reason ? <p className="mt-1 text-muted-foreground">{payload.reason}</p> : null}
        </div>
      )
    case 'create_group_task':
      return (
        <div className="mt-2 space-y-1 rounded-mc-sm border border-border bg-mc-surface-subtle px-2.5 py-2 text-xs text-foreground">
          <div className="font-medium">
            {payload.code ? `[${payload.code}] ` : ''}
            {payload.title}
          </div>
          {payload.assigneeBotId || payload.branch ? (
            <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-muted-foreground">
              {payload.assigneeBotId ? (
                <span>
                  {t('opc.inbox.detailAssignee', 'Assignee')}: {botName(payload.assigneeBotId)}
                </span>
              ) : null}
              {payload.branch ? (
                <span className="font-mono">
                  {t('opc.inbox.detailBranch', 'Branch')}: {payload.branch}
                </span>
              ) : null}
            </div>
          ) : null}
          {payload.description ? (
            <p className="whitespace-pre-wrap text-muted-foreground">{payload.description}</p>
          ) : null}
        </div>
      )
    case 'delegate_handoff':
      return (
        <div className="mt-2 space-y-1 rounded-mc-sm border border-border bg-mc-surface-subtle px-2.5 py-2 text-xs text-foreground">
          <div className="font-medium">
            {botName(payload.fromBotId)} → {botName(payload.toBotId)}
            {payload.subject ? ` · ${payload.subject}` : ''}
          </div>
          <p className="max-h-24 overflow-y-auto scrollbar-sleek whitespace-pre-wrap text-muted-foreground">
            {payload.body}
          </p>
        </div>
      )
    case 'decision':
      return (
        <div className="mt-2 space-y-1 rounded-mc-sm border border-border bg-mc-surface-subtle px-2.5 py-2 text-xs text-foreground">
          <div>{payload.question}</div>
          {payload.recommendation ? (
            <p className="text-muted-foreground">
              {t('opc.inbox.detailRecommendation', 'Recommendation')}: {payload.recommendation}
            </p>
          ) : null}
        </div>
      )
  }
}

export function OpcInboxApprovalCard({
  record,
  compact = false
}: {
  record: BotApprovalRecord
  compact?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const groups = useBotGroups()
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState<'approve' | 'reject' | null>(null)

  const targetGroup = record.groupId
    ? groups.find((entry) => entry.id === record.groupId)
    : undefined

  const handleOpenGroup = (): void => {
    if (!targetGroup) {
      return
    }
    void openBotGroup(targetGroup).then(() => {
      const store = useAppStore.getState()
      store.setOpcSidebarMode('messages')
      store.setActiveView('terminal')
    })
  }

  const handleResolve = async (decision: 'approve' | 'reject'): Promise<void> => {
    if (busy) {
      return
    }
    setBusy(decision)
    try {
      const updated = await resolveOpcApproval(record.id, decision, note)
      if (updated.status === 'failed') {
        toast.error(updated.errorMessage || t('opc.inbox.resolveFailed', 'Execution failed.'))
      } else {
        toast.success(
          decision === 'approve'
            ? t('opc.inbox.approvedToast', 'Approved and executed.')
            : t('opc.inbox.rejectedToast', 'Rejected.')
        )
      }
      setNote('')
    } catch (error) {
      toast.error(botErrorMessage(error))
    } finally {
      setBusy(null)
    }
  }

  const statusVariant =
    record.status === 'approved'
      ? 'success'
      : record.status === 'failed'
        ? 'destructive'
        : 'compactMuted'

  return (
    <article
      data-inbox-approval-card={record.id}
      className="rounded-mc-card border border-border bg-card p-3.5 shadow-mc-card"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant={record.kind === 'decision' ? 'compactWarning' : 'compactOutline'}>
          {approvalKindLabel(record.kind, t)}
        </Badge>
        {record.status !== 'pending' ? (
          <Badge variant={statusVariant}>{approvalStatusLabel(record.status, t)}</Badge>
        ) : null}
        <span className="text-xs font-medium text-muted-foreground">{record.requesterBotName}</span>
        {targetGroup && !compact ? (
          <Button type="button" variant="ghost" size="xs" onClick={handleOpenGroup}>
            <span className="truncate">{targetGroup.name}</span>
            <ArrowUpRight className="size-3 shrink-0" aria-hidden />
          </Button>
        ) : record.groupName && !compact ? (
          <span className="text-xs text-muted-foreground">· {record.groupName}</span>
        ) : null}
        <span className="ml-auto font-mono text-[11px] tabular-nums text-muted-foreground">
          {formatUiShortTimeAgo(record.createdAt, intlLocale)}
        </span>
      </div>

      <h3 className="mt-1.5 text-sm font-semibold leading-snug text-foreground">{record.title}</h3>
      {record.summary && record.summary !== record.title && !compact ? (
        <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">
          {record.summary}
        </p>
      ) : null}

      {!compact ? <ApprovalPayloadDetails record={record} /> : null}

      {record.status === 'pending' ? (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
          {!compact ? (
            <div className="min-w-0 flex-1">
              <Input
                type="text"
                density="compact"
                disabled={busy !== null}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder={t('opc.inbox.notePlaceholder', 'Optional note or rejection reason…')}
              />
            </div>
          ) : null}
          <div className="flex shrink-0 items-center justify-end gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={busy !== null}
              onClick={() => void handleResolve('reject')}
            >
              <X className="size-3.5" aria-hidden />
              <span>
                {busy === 'reject'
                  ? t('opc.inbox.rejecting', 'Rejecting…')
                  : t('opc.inbox.reject', 'Reject')}
              </span>
            </Button>
            <Button
              type="button"
              size="xs"
              disabled={busy !== null}
              onClick={() => void handleResolve('approve')}
            >
              <Check className="size-3.5" aria-hidden />
              <span>
                {busy === 'approve'
                  ? t('opc.inbox.approving', 'Executing…')
                  : t('opc.inbox.approveAndExecute', 'Approve & execute')}
              </span>
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-2 space-y-1 text-xs text-muted-foreground">
          {record.executionSummary ? (
            <p className="text-foreground">{record.executionSummary}</p>
          ) : null}
          {record.resolutionNote ? (
            <p>
              {t('opc.inbox.resolutionNoteLabel', 'Note')}: {record.resolutionNote}
            </p>
          ) : null}
          {record.errorMessage ? (
            <p className="text-destructive">
              {t('opc.inbox.errorLabel', 'Error')}: {record.errorMessage}
            </p>
          ) : null}
        </div>
      )}
    </article>
  )
}
