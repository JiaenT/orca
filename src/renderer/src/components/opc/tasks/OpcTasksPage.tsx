import { useCallback, useEffect, useMemo, useState } from 'react'
import { Kanban, List, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useBots, useBotsEnabled } from '@/lib/bot-catalog'
import { useOpcInboxBadgeCount } from '@/lib/opc-inbox-store'
import { useOpcIssuesSnapshot, type OpcIssueMutationResponse } from '@/lib/opc-issues-store'
import { useAppStore } from '@/store/index'
import type { OpcIssueDetailTab } from '@/store/slices/ui/ui-slice-contract-core'
import type { Bot } from '../../../../../shared/bot-types'
import {
  OPC_ISSUE_OWNER_ID,
  countNeedsHumanIssues,
  type OpcIssue,
  type OpcIssueAddCommentInput,
  type OpcIssueCreateInput,
  type OpcIssueStatus,
  type OpcIssueUpdateInput
} from '../../../../../shared/opc'
import type { Repo } from '../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../shared/worktree/types'
import { OpcQuickCreateDialog } from './OpcQuickCreateDialog'
import { OpcTaskBoardView } from './OpcTaskBoardView'
import { OpcTaskListView } from './OpcTaskListView'
import { OpcTaskSidebar } from './OpcTaskSidebar'
import { OpcIssueDetailView } from './detail/OpcIssueDetailView'
import {
  deriveAgentRuntimeState,
  filterOpcIssues,
  isEditableKeyboardTarget,
  isOpcTaskViewMode,
  type OpcAgentRuntimeState,
  type OpcTaskQuickFilter,
  type OpcTaskViewMode
} from './opc-task-presentation'
import { useOpcTasksActions } from './use-opc-tasks-actions'

export type OpcTasksPageProps = {
  /** Optional overrides for isolated testing or embedded integration. */
  issuesOverride?: readonly OpcIssue[]
  botsOverride?: readonly Bot[]
  reposOverride?: readonly Repo[]
  worktreesOverride?: readonly Worktree[]
  inboxCountOverride?: number
  initialDetailIssueId?: string | null
  initialDetailTab?: OpcIssueDetailTab
  onCreateIssue?: (input: OpcIssueCreateInput) => Promise<OpcIssueMutationResponse | null>
  onUpdateIssue?: (input: OpcIssueUpdateInput) => Promise<OpcIssueMutationResponse | null>
  onAddComment?: (input: OpcIssueAddCommentInput) => Promise<OpcIssueMutationResponse | null>
  onDeleteIssue?: (issueId: string) => Promise<boolean>
  /** Optional custom click handler; when omitted, opens the full-canvas 4-tab Issue Detail view. */
  onSelectIssue?: (issue: OpcIssue) => void
  onOpenInbox?: () => void
}

const QUICK_FILTERS: readonly { id: OpcTaskQuickFilter; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'running', label: 'Agent 执行中' },
  { id: 'needs', label: '待我处理' }
]

function hasOpenNestedFloatingOverlay(): boolean {
  return Boolean(
    document.querySelector(
      '[data-slot="select-content"][data-state="open"], [data-slot="popover-content"][data-state="open"], [data-slot="dropdown-menu-content"][data-state="open"], [role="listbox"]'
    )
  )
}

export default function OpcTasksPage({
  issuesOverride,
  botsOverride,
  reposOverride,
  worktreesOverride,
  inboxCountOverride,
  initialDetailIssueId = null,
  initialDetailTab = 'timeline',
  onCreateIssue,
  onUpdateIssue,
  onAddComment,
  onDeleteIssue,
  onSelectIssue,
  onOpenInbox
}: OpcTasksPageProps = {}): React.JSX.Element {
  const botsEnabled = useBotsEnabled()
  const storeRepos = useAppStore((s) => s.repos)
  const openInboxPage = useAppStore((s) => s.openInboxPage)
  const pendingOpcIssueDetail = useAppStore((s) => s.pendingOpcIssueDetail)
  const clearPendingOpcIssueDetail = useAppStore((s) => s.clearPendingOpcIssueDetail)
  const liveSnapshot = useOpcIssuesSnapshot(issuesOverride === undefined)
  const liveBots = useBots(botsEnabled && botsOverride === undefined)
  const liveInboxCount = useOpcInboxBadgeCount(botsEnabled && inboxCountOverride === undefined)

  const issues = issuesOverride ?? liveSnapshot.issues
  const bots = botsOverride ?? liveBots
  const repos = reposOverride ?? storeRepos
  const inboxBadgeCount =
    inboxCountOverride ??
    (issuesOverride !== undefined ? countNeedsHumanIssues(issuesOverride) : liveInboxCount)

  const [viewMode, setViewMode] = useState<OpcTaskViewMode>('board')
  const [quickFilter, setQuickFilter] = useState<OpcTaskQuickFilter>('all')
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null)
  const [selectedProjectId, setSelectedProjectId] = useState<string | 'all'>('all')
  const [quickCreateOpen, setQuickCreateOpen] = useState(false)
  const [quickCreateStatus, setQuickCreateStatus] = useState<OpcIssueStatus>('in_progress')
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(initialDetailIssueId)
  const [detailTab, setDetailTab] = useState<OpcIssueDetailTab>(initialDetailTab)
  const [detailReturnView, setDetailReturnView] = useState<'inbox' | 'opc-tasks' | null>(null)

  const {
    submittingComment,
    handleMoveStatus,
    handleChangeAssignee,
    handleChangePriority,
    handleSubmitComment,
    handleDeleteIssue,
    handleCreateIssue
  } = useOpcTasksActions({
    issues,
    bots,
    onCreateIssue,
    onUpdateIssue,
    onAddComment,
    onDeleteIssue
  })

  // Consume deep-link requests (e.g. Inbox "进入 Worktree 审 Diff →" opening directly on the Diff tab).
  useEffect(() => {
    if (!pendingOpcIssueDetail) {
      return
    }
    setSelectedIssueId(pendingOpcIssueDetail.issueId)
    setDetailTab(pendingOpcIssueDetail.initialTab)
    setDetailReturnView(pendingOpcIssueDetail.returnToView ?? null)
    clearPendingOpcIssueDetail()
  }, [clearPendingOpcIssueDetail, pendingOpcIssueDetail])

  const botById = useMemo(() => new Map(bots.map((bot) => [bot.id, bot])), [bots])
  const projectNameById = useMemo(
    () => new Map(repos.map((repo) => [repo.id, repo.displayName])),
    [repos]
  )
  const agentRuntimeStateById = useMemo(() => {
    const map = new Map<string, OpcAgentRuntimeState>()
    for (const bot of bots) {
      map.set(bot.id, deriveAgentRuntimeState(issues, bot.id))
    }
    return map
  }, [bots, issues])

  const filteredIssues = useMemo(
    () =>
      filterOpcIssues(issues, {
        projectId: selectedProjectId,
        agentId: selectedAgentId,
        quickFilter
      }),
    [issues, quickFilter, selectedAgentId, selectedProjectId]
  )

  const selectedIssue = useMemo(
    () => (selectedIssueId ? (issues.find((entry) => entry.id === selectedIssueId) ?? null) : null),
    [issues, selectedIssueId]
  )

  const openQuickCreate = useCallback((defaultStatus: OpcIssueStatus = 'in_progress') => {
    setQuickCreateStatus(defaultStatus)
    setQuickCreateOpen(true)
  }, [])

  const handleCloseDetail = useCallback(() => {
    const returnView = detailReturnView
    setSelectedIssueId(null)
    setDetailReturnView(null)
    if (returnView === 'inbox') {
      ;(onOpenInbox ?? openInboxPage)()
    }
  }, [detailReturnView, onOpenInbox, openInboxPage])

  // Global keyboard shortcuts: `C` opens Quick Create (suppressed inside inputs/detail); `Esc` closes overlays.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.isComposing) {
        return
      }
      if (event.key === 'Escape') {
        if (hasOpenNestedFloatingOverlay()) {
          return
        }
        if (quickCreateOpen) {
          event.preventDefault()
          setQuickCreateOpen(false)
        } else if (selectedIssueId) {
          event.preventDefault()
          handleCloseDetail()
        }
        return
      }
      if (
        !selectedIssueId &&
        (event.key === 'c' || event.key === 'C') &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !isEditableKeyboardTarget(event.target)
      ) {
        event.preventDefault()
        openQuickCreate('in_progress')
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleCloseDetail, openQuickCreate, quickCreateOpen, selectedIssueId])

  const handleSelectIssue = useCallback(
    (issue: OpcIssue) => {
      if (onSelectIssue) {
        onSelectIssue(issue)
        return
      }
      setSelectedIssueId(issue.id)
      setDetailTab('timeline')
      setDetailReturnView(null)
    },
    [onSelectIssue]
  )

  const activeAgent = selectedAgentId ? botById.get(selectedAgentId) : undefined
  const headerTitle = activeAgent ? `${activeAgent.name} 负责的任务` : '全部任务'
  const defaultCreateProjectId =
    selectedProjectId !== 'all' ? selectedProjectId : (repos[0]?.id ?? '')
  const defaultCreateAssigneeId = selectedAgentId ?? bots[0]?.id ?? OPC_ISSUE_OWNER_ID

  return (
    <div
      data-opc-tasks-page=""
      className="flex min-h-0 flex-1 overflow-hidden bg-mc-app-shell pr-2 pb-2"
    >
      <OpcTaskSidebar
        issues={issues}
        bots={bots}
        repos={repos}
        inboxBadgeCount={inboxBadgeCount}
        selectedAgentId={selectedAgentId}
        selectedProjectId={selectedProjectId}
        agentRuntimeStateById={agentRuntimeStateById}
        onOpenInbox={onOpenInbox ?? openInboxPage}
        onSelectAllTasks={() => {
          setSelectedAgentId(null)
          setSelectedIssueId(null)
          setDetailReturnView(null)
        }}
        onToggleAgentFilter={(agentId) => {
          setSelectedAgentId((prev) => (prev === agentId ? null : agentId))
          setSelectedIssueId(null)
          setDetailReturnView(null)
        }}
        onSelectProject={(projectId) => {
          setSelectedProjectId(projectId)
          setSelectedIssueId(null)
          setDetailReturnView(null)
        }}
        onOpenQuickCreate={() => openQuickCreate('in_progress')}
      />

      <main className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-mc-canvas border border-mc-border-canvas bg-mc-page-canvas">
        <header className="flex h-[46px] shrink-0 items-center justify-between gap-2.5 border-b border-mc-border px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <h1 className="truncate text-[13.5px] font-semibold text-mc-fg">{headerTitle}</h1>
            <div className="flex items-center gap-1" role="group" aria-label="快捷筛选">
              {QUICK_FILTERS.map((item) => (
                <Button
                  key={item.id}
                  type="button"
                  variant={quickFilter === item.id ? 'mc-filter-active' : 'mc-filter'}
                  size="xs"
                  data-opc-quick-filter={item.id}
                  aria-pressed={quickFilter === item.id}
                  onClick={() => setQuickFilter(item.id)}
                >
                  {item.label}
                </Button>
              ))}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <ToggleGroup
              type="single"
              variant="segmented-pill"
              size="xs"
              value={viewMode}
              aria-label="切换视图"
              onValueChange={(next) => {
                if (isOpcTaskViewMode(next)) {
                  setViewMode(next)
                }
              }}
            >
              <ToggleGroupItem value="board" data-opc-view-switch="board">
                <Kanban className="size-3" aria-hidden />
                <span>Board</span>
              </ToggleGroupItem>
              <ToggleGroupItem value="list" data-opc-view-switch="list">
                <List className="size-3" aria-hidden />
                <span>List</span>
              </ToggleGroupItem>
            </ToggleGroup>

            <Button
              type="button"
              variant="mc-accent"
              size="xs"
              data-opc-new-issue-cta=""
              onClick={() => openQuickCreate('in_progress')}
            >
              <Plus aria-hidden />
              <span>新建任务</span>
            </Button>
          </div>
        </header>

        {viewMode === 'board' ? (
          <OpcTaskBoardView
            issues={filteredIssues}
            botById={botById}
            projectNameById={projectNameById}
            agentRuntimeStateById={agentRuntimeStateById}
            onSelectIssue={handleSelectIssue}
            onMoveIssueStatus={(issueId, nextStatus) => void handleMoveStatus(issueId, nextStatus)}
            onQuickCreateInStatus={openQuickCreate}
          />
        ) : (
          <OpcTaskListView
            issues={filteredIssues}
            botById={botById}
            projectNameById={projectNameById}
            agentRuntimeStateById={agentRuntimeStateById}
            onSelectIssue={handleSelectIssue}
          />
        )}

        <OpcIssueDetailView
          issue={selectedIssue}
          activeTab={detailTab}
          bots={bots}
          botById={botById}
          repos={repos}
          projectNameById={projectNameById}
          agentRuntimeStateById={agentRuntimeStateById}
          worktreesOverride={worktreesOverride}
          submittingComment={submittingComment}
          onTabChange={setDetailTab}
          onClose={handleCloseDetail}
          onChangeStatus={(issueId, nextStatus) => void handleMoveStatus(issueId, nextStatus)}
          onChangeAssignee={(issueId, assigneeId) => void handleChangeAssignee(issueId, assigneeId)}
          onChangePriority={(issueId, priority) => void handleChangePriority(issueId, priority)}
          onDelete={(issueId) => void handleDeleteIssue(issueId)}
          onSubmitComment={handleSubmitComment}
        />
      </main>

      <OpcQuickCreateDialog
        open={quickCreateOpen}
        defaultStatus={quickCreateStatus}
        defaultProjectId={defaultCreateProjectId}
        defaultAssigneeId={defaultCreateAssigneeId}
        bots={bots}
        repos={repos}
        onOpenChange={setQuickCreateOpen}
        onSubmit={handleCreateIssue}
      />
    </div>
  )
}
