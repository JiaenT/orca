import { ArrowRight, ArrowUpRight, Check, ChevronDown, X } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { CarriedBotAvatar } from '@/components/bots/BotAvatar'
import { botErrorText } from '@/components/bots/bot-presentation'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { resolveOpcApproval } from '@/lib/opc-inbox-store'
import type { BotDelegationSummary } from '../../../../../shared/bot-types'
import type { BotApprovalRecord } from '../../../../../shared/bots/bot-group'
import type { BotWorktreeGroupMessage } from '../../../../../shared/bots/bot-worktree-workbench'
import { formatWorktreeRelativeTime } from './OpcWorktreeSessionCard'

export function WorktreeGroupMessageCard({
  message,
  onOpenGroup
}: {
  message: BotWorktreeGroupMessage
  onOpenGroup: (groupId: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [expanded, setExpanded] = useState(false)
  const authorLabel =
    message.authorKind === 'owner' ? t('opc.worktree.ownerAuthor', 'You') : message.authorName

  return (
    <div className="rounded-mc-card border border-border bg-card p-3 shadow-mc-card">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {message.authorKind === 'bot' ? (
            <CarriedBotAvatar
              name={message.authorName}
              avatar={message.authorAvatar ?? null}
              className="size-5 shrink-0 text-[10px]"
            />
          ) : (
            <span className="flex size-5 shrink-0 items-center justify-center rounded-md border border-border bg-primary/10 text-[10px] font-semibold text-primary">
              U
            </span>
          )}
          <span className="truncate text-xs font-medium text-foreground">{authorLabel}</span>
          <span className="truncate text-[11px] text-muted-foreground">· {message.groupName}</span>
          {message.matchedTaskCodes.map((code) => (
            <Badge key={code} variant="compactOutline">
              <span className="font-mono tabular-nums">{code}</span>
            </Badge>
          ))}
          {message.approvalDecision ? (
            <Badge variant={message.approvalDecision === 'approved' ? 'success' : 'compactWarning'}>
              {message.approvalDecision === 'approved'
                ? t('opc.inbox.statusApproved', 'Approved')
                : t('opc.inbox.statusRejected', 'Rejected')}
            </Badge>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="text-[11px] text-muted-foreground tabular-nums">
            {formatWorktreeRelativeTime(t, message.createdAt)}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => onOpenGroup(message.groupId)}
            aria-label={t('opc.worktree.openProjectRoom', 'Open room')}
          >
            <ArrowUpRight className="size-3" aria-hidden />
          </Button>
        </div>
      </div>

      <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-foreground">
        {message.text}
      </p>

      {message.turnReplies && message.turnReplies.length > 0 ? (
        <Collapsible open={expanded} onOpenChange={setExpanded} className="mt-2">
          <CollapsibleTrigger asChild>
            <Button type="button" variant="ghost-muted" size="xs">
              <ChevronDown
                className={cn('size-3 transition-transform', expanded && 'rotate-180')}
                aria-hidden
              />
              <span>
                {t('opc.worktree.turnRepliesCount', '{{count}} Agent replies', {
                  count: message.turnReplies.length
                })}
              </span>
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="mt-2 space-y-2 border-l-2 border-border pl-3">
              {message.turnReplies.map((reply) => (
                <div key={`${reply.botId}:${reply.text}`} className="space-y-1 text-xs">
                  <div className="flex items-center gap-1.5 font-medium text-foreground">
                    <CarriedBotAvatar
                      name={reply.botName}
                      avatar={reply.avatar}
                      className="size-4 text-[9px]"
                    />
                    <span>{reply.botName}</span>
                  </div>
                  <p className="whitespace-pre-wrap text-muted-foreground">{reply.text}</p>
                </div>
              ))}
            </div>
          </CollapsibleContent>
        </Collapsible>
      ) : null}
    </div>
  )
}

export function WorktreeApprovalRow({
  approval,
  onSettled
}: {
  approval: BotApprovalRecord
  onSettled: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [busy, setBusy] = useState(false)

  const settle = async (decision: 'approve' | 'reject'): Promise<void> => {
    setBusy(true)
    try {
      await resolveOpcApproval(approval.id, decision)
      onSettled()
    } catch (error) {
      toast.error(botErrorText(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex items-center justify-between gap-2 rounded-mc-card border border-border bg-card px-3 py-2 shadow-mc-card">
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <Badge variant={approval.status === 'pending' ? 'compactWarning' : 'compactOutline'}>
            {approval.requesterBotName}
          </Badge>
          <span className="truncate text-xs font-medium text-foreground">{approval.title}</span>
        </div>
        {approval.summary ? (
          <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{approval.summary}</p>
        ) : null}
      </div>
      {approval.status === 'pending' ? (
        <div className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            variant="outline"
            size="xs"
            disabled={busy}
            onClick={() => void settle('reject')}
          >
            <X className="size-3" aria-hidden />
            <span>{t('opc.inbox.reject', 'Reject')}</span>
          </Button>
          <Button
            type="button"
            variant="default"
            size="xs"
            disabled={busy}
            onClick={() => void settle('approve')}
          >
            <Check className="size-3" aria-hidden />
            <span>{t('opc.worktree.approveShort', 'Approve')}</span>
          </Button>
        </div>
      ) : (
        <Badge variant="compactOutline">{approval.status}</Badge>
      )}
    </div>
  )
}

export function WorktreeDelegationRow({
  delegation
}: {
  delegation: BotDelegationSummary
}): React.JSX.Element {
  return (
    <div className="flex items-center justify-between gap-2 rounded-mc-card border border-border bg-card px-3 py-2 text-xs shadow-mc-card">
      <div className="flex min-w-0 items-center gap-1.5">
        <span className="font-medium text-foreground">{delegation.fromBotName}</span>
        <ArrowRight className="size-3 shrink-0 text-muted-foreground" aria-hidden />
        <span className="font-medium text-foreground">{delegation.toBotName}</span>
        {delegation.subject ? (
          <span className="truncate text-muted-foreground">· {delegation.subject}</span>
        ) : null}
      </div>
      <Badge variant="compactOutline">{delegation.status}</Badge>
    </div>
  )
}
