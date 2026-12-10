import { useCallback, useMemo, useState } from 'react'
import { ArrowLeft, GitBranch, Play } from 'lucide-react'
import { OpcWorktreeWorkbenchShell } from '@/components/opc/worktree-workbench/OpcWorktreeWorkbenchShell'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useAppStore } from '@/store/index'
import type {
  OpcIssueDetailTab,
  OpcWorktreeWorkbenchMode
} from '@/store/slices/ui/ui-slice-contract-core'
import type { Bot } from '../../../../../../shared/bot-types'
import type { OpcIssue, OpcIssuePriority, OpcIssueStatus } from '../../../../../../shared/opc'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../../shared/worktree/types'
import type { OpcAgentRuntimeState } from '../opc-task-presentation'
import { OpcIssueCommentComposer } from './OpcIssueCommentComposer'
import { OpcIssueDiffGateBar } from './OpcIssueDiffGateBar'
import { OpcIssueEmbeddedTerminal } from './OpcIssueEmbeddedTerminal'
import { OpcIssuePropertiesSidebar } from './OpcIssuePropertiesSidebar'
import { OpcIssueTimelineTab } from './OpcIssueTimelineTab'
import {
  isDetailTab,
  mapDetailTabToWorkbenchMode,
  mapWorkbenchModeToDetailTab,
  resolveBoundWorktreePair,
  type KeepAliveWorkbenchEntry
} from './opc-issue-detail-helpers'

const MAX_KEEP_ALIVE_WORKBENCHES = 12

export function OpcIssueDetailView({
  issue,
  activeTab,
  bots,
  botById,
  repos,
  projectNameById,
  agentRuntimeStateById,
  worktreesOverride,
  submittingComment = false,
  onTabChange,
  onClose,
  onChangeStatus,
  onChangeAssignee,
  onChangePriority,
  onDelete,
  onSubmitComment
}: {
  issue: OpcIssue | null
  activeTab: OpcIssueDetailTab
  bots: readonly Bot[]
  botById: ReadonlyMap<string, Bot>
  repos: readonly Repo[]
  projectNameById: ReadonlyMap<string, string>
  agentRuntimeStateById: ReadonlyMap<string, OpcAgentRuntimeState>
  worktreesOverride?: readonly Worktree[]
  submittingComment?: boolean
  onTabChange: (tab: OpcIssueDetailTab) => void
  onClose: () => void
  onChangeStatus: (issueId: string, nextStatus: OpcIssueStatus) => void
  onChangeAssignee: (issueId: string, assigneeId: string) => void
  onChangePriority: (issueId: string, priority: OpcIssuePriority) => void
  onDelete: (issueId: string) => void
  onSubmitComment: (
    issueId: string,
    payload: { body: string; dispatchToAgent: boolean }
  ) => Promise<boolean>
}): React.JSX.Element {
  const storeWorktreesByRepo = useAppStore((s) => s.worktreesByRepo)
  const [keepAliveEntries, setKeepAliveEntries] = useState<KeepAliveWorkbenchEntry[]>([])

  const activeBoundPair = useMemo(
    () => resolveBoundWorktreePair(issue, repos, storeWorktreesByRepo, worktreesOverride),
    [issue, repos, storeWorktreesByRepo, worktreesOverride]
  )

  const activeWorktreeId = activeBoundPair?.worktree.id ?? null
  const activeWorkbenchMode = mapDetailTabToWorkbenchMode(activeTab)
  const isWorkbenchTabVisible =
    issue !== null && activeBoundPair !== null && activeTab !== 'timeline'

  // Register visited bound worktrees into the keep-alive cache during render so switching
  // across the 4 tabs or returning to Board/List never unmounts running workbench surfaces.
  if (isWorkbenchTabVisible && activeBoundPair) {
    const existingIndex = keepAliveEntries.findIndex(
      (entry) => entry.worktree.id === activeBoundPair.worktree.id
    )
    if (existingIndex === -1) {
      setKeepAliveEntries((prev) => {
        if (prev.some((entry) => entry.worktree.id === activeBoundPair.worktree.id)) {
          return prev
        }
        return [
          ...prev,
          {
            worktree: activeBoundPair.worktree,
            repo: activeBoundPair.repo,
            lastMode: activeWorkbenchMode
          }
        ].slice(-MAX_KEEP_ALIVE_WORKBENCHES)
      })
    } else if (keepAliveEntries[existingIndex]?.lastMode !== activeWorkbenchMode) {
      setKeepAliveEntries((prev) =>
        prev.map((entry) =>
          entry.worktree.id === activeBoundPair.worktree.id
            ? {
                ...entry,
                worktree: activeBoundPair.worktree,
                repo: activeBoundPair.repo,
                lastMode: activeWorkbenchMode
              }
            : entry
        )
      )
    }
  }

  const handleWorkbenchModeChange = useCallback(
    (nextMode: OpcWorktreeWorkbenchMode) => {
      onTabChange(mapWorkbenchModeToDetailTab(nextMode))
    },
    [onTabChange]
  )

  const diffAdd = issue?.telemetry.diffAdd ?? 0
  const diffDel = issue?.telemetry.diffDel ?? 0
  const hasDiffStats = diffAdd > 0 || diffDel > 0
  const assignedBot =
    issue && issue.assigneeType === 'agent' ? botById.get(issue.assigneeId) : undefined
  const isOpen = issue !== null

  return (
    <section
      aria-label={issue ? `${issue.id} ${issue.title}` : '任务详情'}
      data-opc-issue-detail={issue?.id ?? ''}
      data-opc-issue-detail-open={isOpen ? 'true' : 'false'}
      data-opc-issue-detail-tab={activeTab}
      inert={!isOpen}
      aria-hidden={!isOpen}
      className={
        isOpen
          ? 'absolute inset-0 z-20 flex min-h-0 flex-col overflow-hidden bg-mc-page-canvas'
          : 'hidden'
      }
    >
      {issue ? (
        <header className="flex h-[46px] shrink-0 items-center justify-between gap-3 border-b border-mc-border px-4">
          <div className="flex min-w-0 items-center gap-2 text-[12.5px] text-mc-fg-muted">
            <Button
              type="button"
              variant="outline"
              size="xs"
              data-opc-detail-back=""
              onClick={onClose}
            >
              <ArrowLeft className="size-3" aria-hidden />
              <span>返回</span>
            </Button>
            <span className="shrink-0 font-mono text-[11.5px] tabular-nums text-mc-fg-muted">
              {issue.id}
            </span>
            <span aria-hidden>/</span>
            <span className="max-w-[260px] truncate font-medium text-mc-fg" title={issue.title}>
              {issue.title}
            </span>
          </div>

          <ToggleGroup
            type="single"
            variant="segmented-pill"
            size="xs"
            value={activeTab}
            aria-label="详情工作区标签"
            onValueChange={(next) => {
              if (isDetailTab(next)) {
                onTabChange(next)
              }
            }}
          >
            <ToggleGroupItem value="timeline" data-opc-detail-tab="timeline">
              概览与时间线
            </ToggleGroupItem>
            <ToggleGroupItem value="chat" data-opc-detail-tab="chat">
              工作记录与对话
            </ToggleGroupItem>
            <ToggleGroupItem value="diff" data-opc-detail-tab="diff">
              <span className="inline-flex items-center gap-1">
                <span>Diff</span>
                {hasDiffStats ? (
                  <span className="font-mono text-[10.5px] whitespace-nowrap tabular-nums">
                    <span className="text-mc-green">+{diffAdd}</span>
                    {diffDel > 0 ? <span className="ml-0.5 text-mc-red">-{diffDel}</span> : null}
                  </span>
                ) : null}
              </span>
            </ToggleGroupItem>
            <ToggleGroupItem value="terminal" data-opc-detail-tab="terminal">
              终端
            </ToggleGroupItem>
          </ToggleGroup>
        </header>
      ) : null}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {issue && activeTab === 'timeline' ? (
            <OpcIssueTimelineTab
              issue={issue}
              botById={botById}
              agentRuntimeStateById={agentRuntimeStateById}
              onJumpToChat={() => onTabChange('chat')}
            />
          ) : null}

          {issue && activeTab !== 'timeline' && !activeBoundPair ? (
            <div
              data-opc-unbound-worktree=""
              className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-6 text-center"
            >
              <div className="flex size-10 items-center justify-center rounded-mc-card border border-mc-border bg-mc-surface-subtle text-mc-fg-muted">
                <GitBranch className="size-4" aria-hidden />
              </div>
              <div className="flex flex-col gap-1">
                <h3 className="text-[14px] font-semibold text-mc-fg">尚未绑定 1:1 隔离 Worktree</h3>
                <p className="max-w-md text-xs leading-relaxed text-mc-fg-secondary">
                  将该任务移入 <span className="font-medium text-mc-fg">In Progress</span>{' '}
                  后，系统会自动创建并绑定专属 Git Worktree（`wt/opc-...`），并唤醒指派的 Agent
                  在此工作台中持续执行。
                </p>
              </div>
              {issue.status !== 'in_progress' ? (
                <Button
                  type="button"
                  variant="mc-accent"
                  size="sm"
                  data-opc-unbound-dispatch-cta=""
                  onClick={() => onChangeStatus(issue.id, 'in_progress')}
                >
                  <Play className="size-3.5" aria-hidden />
                  <span>
                    {assignedBot
                      ? `移入 In Progress 并自动派发给 ${assignedBot.name}`
                      : '移入 In Progress'}
                  </span>
                </Button>
              ) : null}
            </div>
          ) : null}

          {keepAliveEntries.length > 0 ? (
            <div
              data-opc-workbench-keepalive-pool=""
              className={
                isWorkbenchTabVisible ? 'flex min-h-0 flex-1 flex-col overflow-hidden' : 'hidden'
              }
              inert={!isWorkbenchTabVisible}
              aria-hidden={!isWorkbenchTabVisible}
            >
              {keepAliveEntries.map((entry) => {
                const isThisVisible =
                  isWorkbenchTabVisible && entry.worktree.id === activeWorktreeId
                const effectiveMode = isThisVisible ? activeWorkbenchMode : entry.lastMode
                return (
                  <div
                    key={entry.worktree.id}
                    data-opc-keepalive-worktree={entry.worktree.id}
                    data-opc-keepalive-visible={isThisVisible ? 'true' : 'false'}
                    className={
                      isThisVisible ? 'flex min-h-0 flex-1 flex-col overflow-hidden' : 'hidden'
                    }
                    inert={!isThisVisible}
                    aria-hidden={!isThisVisible}
                  >
                    <OpcWorktreeWorkbenchShell
                      worktree={entry.worktree}
                      repo={entry.repo}
                      mode={effectiveMode}
                      onModeChange={handleWorkbenchModeChange}
                      hideHeader
                      hideDirectiveBar
                      keepTabsMounted
                      diffHeaderSlot={
                        issue && isThisVisible ? (
                          <OpcIssueDiffGateBar
                            issue={issue}
                            onApproveToDone={() => onChangeStatus(issue.id, 'done')}
                          />
                        ) : null
                      }
                      terminalContent={
                        <OpcIssueEmbeddedTerminal
                          worktree={entry.worktree}
                          isVisible={isThisVisible && effectiveMode === 'terminal'}
                        />
                      }
                    />
                  </div>
                )
              })}
            </div>
          ) : null}

          {issue ? (
            <OpcIssueCommentComposer
              issue={issue}
              assignedBot={assignedBot}
              submitting={submittingComment}
              onSubmit={(payload) => onSubmitComment(issue.id, payload)}
            />
          ) : null}
        </div>

        {issue ? (
          <OpcIssuePropertiesSidebar
            issue={issue}
            bots={bots}
            projectName={projectNameById.get(issue.projectId)}
            onChangeStatus={onChangeStatus}
            onChangeAssignee={onChangeAssignee}
            onChangePriority={onChangePriority}
            onJumpToDiff={() => onTabChange('diff')}
            onJumpToTerminal={() => onTabChange('terminal')}
            onDelete={(issueId) => {
              onDelete(issueId)
              onClose()
            }}
          />
        ) : null}
      </div>
    </section>
  )
}
