import { useCallback, useEffect, useMemo, useState } from 'react'
import { Kanban, List, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useBots, useBotsEnabled } from '@/lib/bot-catalog'
import { useOpcInboxBadgeCount } from '@/lib/opc-inbox-store'
import {
  createOpcIssue,
  deleteOpcIssueById,
  updateOpcIssue,
  useOpcIssuesSnapshot,
  type OpcIssueMutationResponse
} from '@/lib/opc-issues-store'
import { useAppStore } from '@/store/index'
import type { Bot } from '../../../../../shared/bot-types'
import {
  OPC_ISSUE_OWNER_ID,
  countNeedsHumanIssues,
  type OpcIssue,
  type OpcIssueCreateInput,
  type OpcIssuePriority,
  type OpcIssueStatus,
  type OpcIssueUpdateInput
} from '../../../../../shared/opc'
import type { Repo } from '../../../../../shared/repository/repo-types'
import { OpcQuickCreateDialog } from './OpcQuickCreateDialog'
import { OpcTaskBoardView } from './OpcTaskBoardView'
import { OpcTaskListView } from './OpcTaskListView'
import { OpcTaskPreviewSheet } from './OpcTaskPreviewSheet'
import { OpcTaskSidebar } from './OpcTaskSidebar'
import {
  OPC_STATUS_LABELS,
  deriveAgentRuntimeState,
  filterOpcIssues,
  isEditableKeyboardTarget,
  isOpcTaskViewMode,
  resolveAssigneeDisplayName,
  type OpcAgentRuntimeState,
  type OpcTaskQuickFilter,
  type OpcTaskViewMode
} from './opc-task-presentation'

export type OpcTasksPageProps = {
  /** Optional overrides for isolated testing or embedded Phase 7.3 integration. */
  issuesOverride?: readonly OpcIssue[]
  botsOverride?: readonly Bot[]
  reposOverride?: readonly Repo[]
  inboxCountOverride?: number
  onCreateIssue?: (input: OpcIssueCreateInput) => Promise<OpcIssueMutationResponse | null>
  onUpdateIssue?: (input: OpcIssueUpdateInput) => Promise<OpcIssueMutationResponse | null>
  onDeleteIssue?: (issueId: string) => Promise<boolean>
  /** Extension hook for Phase 7.3's 4-tab Issue Detail workbench. */
  onSelectIssue?: (issue: OpcIssue) => void
  onOpenInbox?: () => void
}

const QUICK_FILTERS: readonly { id: OpcTaskQuickFilter; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'running', label: 'Agent 执行中' },
  { id: 'needs', label: '待我处理' }
]

export default function OpcTasksPage({
  issuesOverride,
  botsOverride,
  reposOverride,
  inboxCountOverride,
  onCreateIssue,
  onUpdateIssue,
  onDeleteIssue,
  onSelectIssue,
  onOpenInbox
}: OpcTasksPageProps = {}): React.JSX.Element {
  const botsEnabled = useBotsEnabled()
  const storeRepos = useAppStore((s) => s.repos)
  const openInboxPage = useAppStore((s) => s.openInboxPage)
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
  const [previewIssueId, setPreviewIssueId] = useState<string | null>(null)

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

  const previewIssue = useMemo(
    () => (previewIssueId ? (issues.find((entry) => entry.id === previewIssueId) ?? null) : null),
    [issues, previewIssueId]
  )

  const openQuickCreate = useCallback((defaultStatus: OpcIssueStatus = 'in_progress') => {
    setQuickCreateStatus(defaultStatus)
    setQuickCreateOpen(true)
  }, [])

  // Global keyboard shortcuts: `C` opens Quick Create (suppressed inside inputs); `Esc` closes overlays.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        if (quickCreateOpen) {
          event.preventDefault()
          setQuickCreateOpen(false)
        } else if (previewIssueId) {
          event.preventDefault()
          setPreviewIssueId(null)
        }
        return
      }
      if (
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
  }, [openQuickCreate, previewIssueId, quickCreateOpen])

  const handleSelectIssue = useCallback(
    (issue: OpcIssue) => {
      if (onSelectIssue) {
        onSelectIssue(issue)
        return
      }
      setPreviewIssueId(issue.id)
    },
    [onSelectIssue]
  )

  const handleMoveStatus = useCallback(
    async (issueId: string, nextStatus: OpcIssueStatus) => {
      const target = issues.find((entry) => entry.id === issueId)
      if (!target || target.status === nextStatus) {
        return
      }
      const mutate = onUpdateIssue ?? updateOpcIssue
      try {
        const res = await mutate({ issueId, status: nextStatus, actor: 'human' })
        if (!res) {
          return
        }
        const assigneeName = resolveAssigneeDisplayName(res.issue, bots)
        if (res.dispatched) {
          toast.success(
            `⚡ ${res.issue.id} 进入 In Progress：已绑定 ${res.issue.branch ?? 'Worktree'} 并唤醒 ${assigneeName}`
          )
        } else if (res.dispatchError) {
          toast.warning(`${res.issue.id}：${res.dispatchError}`)
        } else if (nextStatus === 'done') {
          toast.success(`✓ ${res.issue.id} 已验收完成并移入 Done`)
        } else if (nextStatus === 'in_review') {
          toast.info(`${res.issue.id} 已移入 In Review 并同步至 Inbox`)
        } else {
          toast.info(`${res.issue.id} 已移动至 ${OPC_STATUS_LABELS[nextStatus]}`)
        }
      } catch (error) {
        toast.error(error instanceof Error ? error.message : String(error))
      }
    },
    [bots, issues, onUpdateIssue]
  )

  const handleChangeAssignee = useCallback(
    async (issueId: string, assigneeId: string) => {
      const mutate = onUpdateIssue ?? updateOpcIssue
      try {
        await mutate({
          issueId,
          assigneeType: assigneeId === OPC_ISSUE_OWNER_ID ? 'human' : 'agent',
          assigneeId,
          actor: 'human'
        })
      } catch (error) {
        toast.error(error instanceof Error ? error.message : String(error))
      }
    },
    [onUpdateIssue]
  )

  const handleChangePriority = useCallback(
    async (issueId: string, priority: OpcIssuePriority) => {
      const mutate = onUpdateIssue ?? updateOpcIssue
      try {
        await mutate({ issueId, priority, actor: 'human' })
      } catch (error) {
        toast.error(error instanceof Error ? error.message : String(error))
      }
    },
    [onUpdateIssue]
  )

  const handleDeleteIssue = useCallback(
    async (issueId: string) => {
      const del = onDeleteIssue ?? deleteOpcIssueById
      try {
        const removed = await del(issueId)
        if (removed) {
          toast.info(`已删除任务 ${issueId}`)
        }
      } catch (error) {
        toast.error(error instanceof Error ? error.message : String(error))
      }
    },
    [onDeleteIssue]
  )

  const handleCreateIssue = useCallback(
    async (input: OpcIssueCreateInput): Promise<boolean> => {
      const create = onCreateIssue ?? createOpcIssue
      try {
        const res = await create({ ...input, actor: 'human' })
        if (!res) {
          return false
        }
        const assigneeName = resolveAssigneeDisplayName(res.issue, bots)
        if (res.dispatched) {
          toast.success(
            `⚡ 已创建 ${res.issue.id}，绑定 ${res.issue.branch ?? 'Worktree'} 并唤醒 ${assigneeName}`
          )
        } else if (res.dispatchError) {
          toast.warning(`已创建 ${res.issue.id}，但自动执行未完成：${res.dispatchError}`)
        } else {
          toast.success(`已创建任务 ${res.issue.id}`)
        }
        return true
      } catch (error) {
        toast.error(error instanceof Error ? error.message : String(error))
        return false
      }
    },
    [bots, onCreateIssue]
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
        onSelectAllTasks={() => setSelectedAgentId(null)}
        onToggleAgentFilter={(agentId) =>
          setSelectedAgentId((prev) => (prev === agentId ? null : agentId))
        }
        onSelectProject={setSelectedProjectId}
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

      <OpcTaskPreviewSheet
        issue={previewIssue}
        bots={bots}
        projectName={previewIssue ? projectNameById.get(previewIssue.projectId) : undefined}
        onClose={() => setPreviewIssueId(null)}
        onChangeStatus={(issueId, nextStatus) => void handleMoveStatus(issueId, nextStatus)}
        onChangeAssignee={(issueId, assigneeId) => void handleChangeAssignee(issueId, assigneeId)}
        onChangePriority={(issueId, priority) => void handleChangePriority(issueId, priority)}
        onDelete={(issueId) => void handleDeleteIssue(issueId)}
      />
    </div>
  )
}
