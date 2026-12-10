import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Inbox, RefreshCw, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useTranslate } from '@/i18n/use-translate'
import { useBots, useBotsEnabled } from '@/lib/bot-catalog'
import { cn } from '@/lib/class-names'
import { refreshOpcInbox, useOpcInboxSnapshot } from '@/lib/opc-inbox-store'
import {
  refreshOpcIssues,
  updateOpcIssue,
  type OpcIssueMutationResponse
} from '@/lib/opc-issues-store'
import { useAppStore } from '@/store/index'
import type { Bot } from '../../../../shared/bot-types'
import type { BotApprovalRecord, BotInboxNeedsYouItem } from '../../../../shared/bots/bot-group'
import type { OpcIssue, OpcIssueDiffPreview, OpcIssueUpdateInput } from '../../../../shared/opc'
import type { Repo } from '../../../../shared/repository/repo-types'
import { OpcInboxApprovalCard } from './OpcInboxApprovalCard'
import { OpcInboxNeedsYouCard } from './OpcInboxNeedsYouCard'
import { OpcInboxIssueDetailPane } from './inbox/OpcInboxIssueDetailPane'
import { OpcInboxListPane } from './inbox/OpcInboxListPane'
import { buildInboxAttentionItems } from './inbox/opc-inbox-items'
import {
  deriveAgentRuntimeState,
  isEditableKeyboardTarget,
  resolveAssigneeDisplayName
} from './tasks/opc-task-presentation'

type InboxTab = 'pending' | 'resolved'

function isInboxTab(value: string): value is InboxTab {
  return value === 'pending' || value === 'resolved'
}

export type OpcInboxPageProps = {
  /** Optional overrides for isolated testing. */
  issuesOverride?: readonly OpcIssue[]
  approvalsOverride?: readonly BotApprovalRecord[]
  needsYouOverride?: readonly BotInboxNeedsYouItem[]
  botsOverride?: readonly Bot[]
  reposOverride?: readonly Repo[]
  onUpdateIssue?: (input: OpcIssueUpdateInput) => Promise<OpcIssueMutationResponse | null>
  onOpenIssueDiff?: (issue: OpcIssue) => void
  onFetchDiffPreview?: (issueId: string) => Promise<OpcIssueDiffPreview | null>
  onClose?: () => void
}

export default function OpcInboxPage({
  issuesOverride,
  approvalsOverride,
  needsYouOverride,
  botsOverride,
  reposOverride,
  onUpdateIssue,
  onOpenIssueDiff,
  onFetchDiffPreview,
  onClose
}: OpcInboxPageProps = {}): React.JSX.Element {
  const t = useTranslate()
  const botsEnabled = useBotsEnabled()
  const storeRepos = useAppStore((s) => s.repos)
  const closeInboxPage = useAppStore((s) => s.closeInboxPage)
  const openOpcIssueDetail = useAppStore((s) => s.openOpcIssueDetail)

  const useLiveInbox =
    issuesOverride === undefined &&
    approvalsOverride === undefined &&
    needsYouOverride === undefined
  const snapshot = useOpcInboxSnapshot(botsEnabled && useLiveInbox)
  const liveBots = useBots(botsEnabled && botsOverride === undefined)

  const issues = issuesOverride ?? snapshot.needsHumanIssues
  const approvals = approvalsOverride ?? snapshot.approvals
  const needsYouItems = needsYouOverride ?? snapshot.needsYouItems
  const bots = botsOverride ?? liveBots
  const repos = reposOverride ?? storeRepos

  const [tab, setTab] = useState<InboxTab>('pending')
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [busyAction, setBusyAction] = useState<'approve' | 'rework' | null>(null)

  const pendingApprovals = useMemo(
    () => approvals.filter((entry) => entry.status === 'pending'),
    [approvals]
  )
  const resolvedApprovals = useMemo(
    () => approvals.filter((entry) => entry.status !== 'pending'),
    [approvals]
  )

  const attentionItems = useMemo(
    () =>
      buildInboxAttentionItems({
        issues,
        pendingApprovals,
        needsYouItems
      }),
    [issues, needsYouItems, pendingApprovals]
  )

  const projectNameById = useMemo(
    () => new Map(repos.map((repo) => [repo.id, repo.displayName])),
    [repos]
  )

  const activeItem = useMemo(() => {
    if (attentionItems.length === 0) {
      return null
    }
    if (selectedKey) {
      const matched = attentionItems.find((entry) => entry.key === selectedKey)
      if (matched) {
        return matched
      }
    }
    return attentionItems[0] ?? null
  }, [attentionItems, selectedKey])

  // Non-intrusive J/K keyboard triage navigation in Pending view (suppressed inside editable inputs).
  useEffect(() => {
    if (tab !== 'pending' || attentionItems.length <= 1) {
      return
    }
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (
        event.isComposing ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        isEditableKeyboardTarget(event.target)
      ) {
        return
      }
      if (event.key !== 'j' && event.key !== 'J' && event.key !== 'k' && event.key !== 'K') {
        return
      }
      event.preventDefault()
      const currentIndex = activeItem
        ? attentionItems.findIndex((entry) => entry.key === activeItem.key)
        : 0
      const delta = event.key === 'j' || event.key === 'J' ? 1 : -1
      const nextIndex = Math.max(0, Math.min(attentionItems.length - 1, currentIndex + delta))
      const nextItem = attentionItems[nextIndex]
      if (nextItem) {
        setSelectedKey(nextItem.key)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [activeItem, attentionItems, tab])

  const handleOpenIssueDiff = useCallback(
    (issue: OpcIssue) => {
      if (onOpenIssueDiff) {
        onOpenIssueDiff(issue)
        return
      }
      openOpcIssueDetail(issue.id, { initialTab: 'diff', returnToView: 'inbox' })
    },
    [onOpenIssueDiff, openOpcIssueDetail]
  )

  const handleApproveIssue = useCallback(
    async (issue: OpcIssue) => {
      if (busyAction !== null) {
        return
      }
      setBusyAction('approve')
      const mutate = onUpdateIssue ?? updateOpcIssue
      try {
        const res = await mutate({ issueId: issue.id, status: 'done', actor: 'human' })
        if (res) {
          toast.success(`✓ ${issue.id} 已验收通过并移入 Done`)
          if (useLiveInbox) {
            void Promise.all([refreshOpcInbox(), refreshOpcIssues()])
          }
        }
      } catch (error) {
        toast.error(error instanceof Error ? error.message : String(error))
      } finally {
        setBusyAction(null)
      }
    },
    [busyAction, onUpdateIssue, useLiveInbox]
  )

  const handleReworkIssue = useCallback(
    async (issue: OpcIssue) => {
      if (busyAction !== null) {
        return
      }
      setBusyAction('rework')
      const mutate = onUpdateIssue ?? updateOpcIssue
      try {
        const res = await mutate({
          issueId: issue.id,
          status: 'in_progress',
          forceDispatch: true,
          actor: 'human'
        })
        if (res) {
          const assigneeName = resolveAssigneeDisplayName(res.issue, bots)
          if (res.dispatchError) {
            toast.warning(`已退回 ${issue.id} 至 In Progress：${res.dispatchError}`)
          } else {
            toast.success(`↩ 已退回 ${issue.id} 给 ${assigneeName} 继续修改`)
          }
          if (useLiveInbox) {
            void Promise.all([refreshOpcInbox(), refreshOpcIssues()])
          }
        }
      } catch (error) {
        toast.error(error instanceof Error ? error.message : String(error))
      } finally {
        setBusyAction(null)
      }
    },
    [bots, busyAction, onUpdateIssue, useLiveInbox]
  )

  const totalPending = attentionItems.length

  return (
    <div data-opc-inbox-page="" className="flex min-h-0 flex-1 overflow-hidden bg-mc-app-shell p-2">
      <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-mc-canvas border border-mc-border-canvas bg-mc-page-canvas">
        <header className="flex h-[46px] shrink-0 items-center justify-between gap-3 border-b border-mc-border px-4">
          <div className="flex min-w-0 items-center gap-2">
            <Button
              type="button"
              variant="ghost-muted"
              size="icon-xs"
              onClick={onClose ?? closeInboxPage}
              aria-label={t('bots.org.back', 'Back')}
              title={t('bots.org.back', 'Back')}
            >
              <ArrowLeft aria-hidden />
            </Button>
            <Inbox className="size-4 shrink-0 text-mc-fg-muted" aria-hidden />
            <h1 className="truncate text-[13.5px] font-semibold text-mc-fg">收件箱 Inbox</h1>
            <Badge variant={totalPending > 0 ? 'mcAmber' : 'compactMuted'} data-opc-inbox-count="">
              <span className="font-mono tabular-nums">{totalPending}</span>
            </Badge>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <ToggleGroup
              type="single"
              variant="segmented-pill"
              size="xs"
              value={tab}
              aria-label="收件箱视图切换"
              onValueChange={(next) => {
                if (isInboxTab(next)) {
                  setTab(next)
                }
              }}
            >
              <ToggleGroupItem value="pending" data-opc-inbox-tab="pending">
                待处理 ({totalPending})
              </ToggleGroupItem>
              <ToggleGroupItem value="resolved" data-opc-inbox-tab="resolved">
                已处理 ({resolvedApprovals.length})
              </ToggleGroupItem>
            </ToggleGroup>

            <Button
              type="button"
              variant="ghost-muted"
              size="icon-xs"
              disabled={snapshot.loading}
              aria-label={t('opc.inbox.refresh', 'Refresh inbox')}
              onClick={() => void Promise.all([refreshOpcInbox(), refreshOpcIssues()])}
            >
              <RefreshCw
                className={cn('size-3.5', snapshot.loading && 'animate-spin')}
                aria-hidden
              />
            </Button>
          </div>
        </header>

        {tab === 'pending' ? (
          totalPending === 0 ? (
            <div
              data-opc-inbox-zero=""
              className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-6 text-center"
            >
              <div className="flex size-10 items-center justify-center rounded-mc-card border border-mc-border bg-mc-surface-subtle text-mc-fg-muted">
                <Sparkles className="size-5" aria-hidden />
              </div>
              <div className="text-[14px] font-medium text-mc-fg">收件箱已清零</div>
              <p className="text-xs text-mc-fg-muted">所有 Agent 都在安静推进中，无需你介入。</p>
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 overflow-hidden" data-opc-inbox-two-pane="">
              <OpcInboxListPane
                items={attentionItems}
                activeKey={activeItem?.key ?? null}
                bots={bots}
                onSelect={setSelectedKey}
              />

              <div
                data-opc-inbox-detail=""
                className="scrollbar-sleek min-w-0 flex-1 overflow-y-auto px-6 py-5"
              >
                {activeItem?.kind === 'issue' ? (
                  <OpcInboxIssueDetailPane
                    issue={activeItem.issue}
                    bots={bots}
                    projectName={projectNameById.get(activeItem.issue.projectId)}
                    runtimeState={deriveAgentRuntimeState(issues, activeItem.issue.assigneeId)}
                    busyAction={busyAction}
                    onOpenWorktreeDiff={handleOpenIssueDiff}
                    onApproveToDone={(target) => void handleApproveIssue(target)}
                    onReturnToInProgress={(target) => void handleReworkIssue(target)}
                    onFetchDiffPreview={onFetchDiffPreview}
                  />
                ) : activeItem?.kind === 'approval' ? (
                  <div className="mx-auto max-w-2xl">
                    <OpcInboxApprovalCard record={activeItem.record} />
                  </div>
                ) : activeItem?.kind === 'needs_you' ? (
                  <div className="mx-auto max-w-2xl">
                    <OpcInboxNeedsYouCard entry={activeItem.entry} />
                  </div>
                ) : null}
              </div>
            </div>
          )
        ) : (
          <div className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto px-6 py-5">
            <div className="mx-auto max-w-3xl space-y-2.5">
              {resolvedApprovals.length === 0 ? (
                <div className="mt-12 rounded-mc-card border border-dashed border-mc-border bg-mc-surface-subtle p-6 text-center">
                  <div className="text-sm font-medium text-mc-fg">
                    {t('opc.inbox.emptyResolvedTitle', 'No resolved approvals yet')}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-mc-fg-muted">
                    {t(
                      'opc.inbox.emptyResolvedDesc',
                      'Approved and rejected items will stay recorded here.'
                    )}
                  </p>
                </div>
              ) : (
                resolvedApprovals.map((record) => (
                  <OpcInboxApprovalCard key={record.id} record={record} />
                ))
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
