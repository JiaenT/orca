import {
  ArrowUpRight,
  Link2,
  MessageSquare,
  Plus,
  RefreshCw,
  Terminal as TerminalIcon
} from 'lucide-react'
import { CarriedBotAvatar } from '@/components/bots/BotAvatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type {
  BotWorktreeAgentSession,
  BotWorktreeWorkbenchSnapshot
} from '../../../../../shared/bots/bot-worktree-workbench'
import type { Worktree } from '../../../../../shared/worktree/types'
import {
  WorktreeApprovalRow,
  WorktreeDelegationRow,
  WorktreeGroupMessageCard
} from './OpcWorktreeFeedCards'
import { WorktreeSessionCard, WorktreeTaskStatusBadge } from './OpcWorktreeSessionCard'
import { OpcWorktreeDirectiveBar } from './OpcWorktreeDirectiveBar'

export function OpcWorktreeActivityView({
  worktree,
  snapshot,
  loading,
  onRefresh,
  onOpenGroup,
  onOpenSession,
  onOpenLinkTask,
  onSwitchToTerminal,
  hideDirectiveBar = false
}: {
  worktree: Worktree
  snapshot: BotWorktreeWorkbenchSnapshot
  loading: boolean
  onRefresh: () => void
  onOpenGroup: (groupId: string) => void
  onOpenSession: (session: BotWorktreeAgentSession) => void
  onOpenLinkTask: () => void
  onSwitchToTerminal: () => void
  hideDirectiveBar?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const { linkedTasks, sessions, groupMessages, approvals, delegations, candidateGroups } = snapshot
  const hasTimelineContent =
    linkedTasks.length > 0 ||
    sessions.length > 0 ||
    groupMessages.length > 0 ||
    approvals.length > 0 ||
    delegations.length > 0

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-background">
      <div className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto px-5 py-4">
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
          {!hasTimelineContent ? (
            <div className="flex flex-col items-center justify-center rounded-mc-card border border-dashed border-border bg-mc-surface-subtle px-6 py-12 text-center">
              <MessageSquare className="size-8 text-muted-foreground/70" aria-hidden />
              <h2 className="mt-3 text-sm font-semibold text-foreground">
                {t(
                  'opc.worktree.emptyTitle',
                  'No Agent activity or linked tasks on this worktree yet'
                )}
              </h2>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted-foreground">
                {t(
                  'opc.worktree.emptyDescription',
                  'Link this worktree to a project room task to track Bot conversations, handoffs, and progress here, or open the terminal tab for direct shell commands.'
                )}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {candidateGroups.length > 0 ? (
                  <Button type="button" size="sm" onClick={onOpenLinkTask}>
                    <Link2 className="size-3.5" aria-hidden />
                    <span>{t('opc.worktree.linkTaskAction', 'Link project task')}</span>
                  </Button>
                ) : null}
                <Button type="button" variant="outline" size="sm" onClick={onSwitchToTerminal}>
                  <TerminalIcon className="size-3.5" aria-hidden />
                  <span>{t('opc.worktree.switchToTerminal', 'Open terminal')}</span>
                </Button>
              </div>
            </div>
          ) : null}

          {linkedTasks.length > 0 ? (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  {t('opc.worktree.linkedTasksHeading', 'Linked tasks')}
                </h2>
                {candidateGroups.length > 0 ? (
                  <Button type="button" variant="ghost-muted" size="xs" onClick={onOpenLinkTask}>
                    <Plus className="size-3.5" aria-hidden />
                    <span>{t('opc.worktree.addLinkedTask', 'Link task')}</span>
                  </Button>
                ) : null}
              </div>
              <div className="grid gap-2.5">
                {linkedTasks.map((entry) => (
                  <div
                    key={`${entry.groupId ?? 'bot'}:${entry.item.uid}`}
                    className="rounded-mc-card border border-border bg-card p-3.5 shadow-mc-card"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <Badge variant="compactOutline">
                          <span className="font-mono tabular-nums">{entry.item.code}</span>
                        </Badge>
                        <span className="truncate text-sm font-semibold text-foreground">
                          {entry.item.title}
                        </span>
                        <WorktreeTaskStatusBadge status={entry.item.status} />
                      </div>
                      {entry.groupId && entry.groupName ? (
                        <Button
                          type="button"
                          variant="ghost-muted"
                          size="xs"
                          onClick={() => onOpenGroup(entry.groupId!)}
                        >
                          <span>{entry.groupName}</span>
                          <ArrowUpRight className="size-3.5" aria-hidden />
                        </Button>
                      ) : null}
                    </div>
                    {entry.item.description ? (
                      <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">
                        {entry.item.description}
                      </p>
                    ) : null}
                    {entry.assignee ? (
                      <div className="mt-2.5 flex items-center gap-2 text-xs text-muted-foreground">
                        <CarriedBotAvatar
                          name={entry.assignee.name}
                          avatar={entry.assignee.avatar}
                          className="size-5 text-[10px]"
                        />
                        <span className="font-medium text-foreground">{entry.assignee.name}</span>
                        {entry.assignee.title ? <span>· {entry.assignee.title}</span> : null}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  {t('opc.worktree.sessionsHeading', 'Agent runs in this worktree')}
                </h2>
                <Badge variant="compactMuted">
                  <span className="tabular-nums">{sessions.length}</span>
                </Badge>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                disabled={loading}
                onClick={onRefresh}
                aria-label={t('opc.worktree.refreshLabel', 'Refresh')}
              >
                <RefreshCw className={loading ? 'size-3.5 animate-spin' : 'size-3.5'} aria-hidden />
              </Button>
            </div>
            {sessions.length === 0 ? (
              <p className="rounded-mc-card border border-border bg-mc-surface-subtle px-3 py-2.5 text-xs text-muted-foreground">
                {t(
                  'opc.worktree.sessionsEmpty',
                  'No Agent chat sessions recorded directly in this worktree directory.'
                )}
              </p>
            ) : (
              <div className="space-y-2">
                {sessions.map((session) => (
                  <WorktreeSessionCard
                    key={session.sessionId}
                    session={session}
                    onOpen={onOpenSession}
                  />
                ))}
              </div>
            )}
          </section>

          {approvals.length > 0 ? (
            <section className="space-y-2">
              <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {t('opc.worktree.approvalsHeading', 'Approvals')}
              </h2>
              <div className="space-y-2">
                {approvals.map((approval) => (
                  <WorktreeApprovalRow
                    key={approval.id}
                    approval={approval}
                    onSettled={onRefresh}
                  />
                ))}
              </div>
            </section>
          ) : null}

          {delegations.length > 0 ? (
            <section className="space-y-2">
              <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {t('opc.worktree.delegationsHeading', 'Delegations')}
              </h2>
              <div className="space-y-1.5">
                {delegations.map((item) => (
                  <WorktreeDelegationRow key={item.messageId} delegation={item} />
                ))}
              </div>
            </section>
          ) : null}

          {groupMessages.length > 0 ? (
            <section className="space-y-2.5">
              <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {t('opc.worktree.groupMessagesHeading', 'Project room discussion')}
              </h2>
              <div className="space-y-2">
                {groupMessages.map((msg) => (
                  <WorktreeGroupMessageCard key={msg.id} message={msg} onOpenGroup={onOpenGroup} />
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </div>

      {hideDirectiveBar ? null : (
        <OpcWorktreeDirectiveBar
          worktree={worktree}
          linkedTasks={linkedTasks}
          candidateGroups={candidateGroups}
          onSent={onRefresh}
          onOpenLinkTask={onOpenLinkTask}
          onSwitchToTerminal={onSwitchToTerminal}
        />
      )}
    </div>
  )
}
