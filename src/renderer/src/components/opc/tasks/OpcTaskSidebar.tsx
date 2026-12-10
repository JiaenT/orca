import { Inbox, Kanban, Plus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/class-names'
import type { Bot } from '../../../../../shared/bot-types'
import type { OpcIssue } from '../../../../../shared/opc'
import type { Repo } from '../../../../../shared/repository/repo-types'
import { OpcAssigneeAvatar } from './OpcPriorityIcon'
import { countOpenIssuesForAgent, type OpcAgentRuntimeState } from './opc-task-presentation'

const REPO_DOT_CLASSES = ['bg-mc-accent', 'bg-mc-purple', 'bg-mc-green', 'bg-mc-amber'] as const

export function OpcTaskSidebar({
  issues,
  bots,
  repos,
  inboxBadgeCount,
  selectedAgentId,
  selectedProjectId,
  agentRuntimeStateById,
  onOpenInbox,
  onSelectAllTasks,
  onToggleAgentFilter,
  onSelectProject,
  onOpenQuickCreate
}: {
  issues: readonly OpcIssue[]
  bots: readonly Bot[]
  repos: readonly Repo[]
  inboxBadgeCount: number
  selectedAgentId: string | null
  selectedProjectId: string | 'all'
  agentRuntimeStateById: ReadonlyMap<string, OpcAgentRuntimeState>
  onOpenInbox: () => void
  onSelectAllTasks: () => void
  onToggleAgentFilter: (agentId: string) => void
  onSelectProject: (projectId: string | 'all') => void
  onOpenQuickCreate: () => void
}): React.JSX.Element {
  return (
    <aside
      aria-label="任务导航与筛选"
      data-opc-task-sidebar=""
      className="scrollbar-sleek flex w-[212px] shrink-0 flex-col gap-3.5 overflow-y-auto bg-mc-app-shell px-2.5 pt-2 pb-3"
    >
      <div className="flex items-center justify-between px-2 py-1">
        <span className="truncate text-[13px] font-semibold text-mc-fg">OPC 个人公司</span>
        <Button
          type="button"
          variant="outline"
          size="icon-xs"
          aria-label="新建任务 (C)"
          title="新建任务 (C)"
          onClick={onOpenQuickCreate}
        >
          <Plus aria-hidden />
        </Button>
      </div>

      <div className="flex flex-col gap-0.5">
        <Button
          type="button"
          variant="mc-nav"
          size="sm"
          data-opc-sidebar-nav="inbox"
          onClick={onOpenInbox}
          className="w-full justify-between"
        >
          <span className="flex min-w-0 items-center gap-2">
            <Inbox className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">收件箱 Inbox</span>
          </span>
          {inboxBadgeCount > 0 ? (
            <Badge variant="mcAmber" data-opc-sidebar-inbox-badge="">
              <span className="font-mono tabular-nums">{inboxBadgeCount}</span>
            </Badge>
          ) : null}
        </Button>

        <Button
          type="button"
          variant={selectedAgentId === null ? 'mc-nav-active' : 'mc-nav'}
          size="sm"
          data-opc-sidebar-nav="all-tasks"
          onClick={onSelectAllTasks}
          className="w-full justify-between"
        >
          <span className="flex min-w-0 items-center gap-2">
            <Kanban className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">全部任务</span>
          </span>
          <span className="font-mono text-[11px] tabular-nums text-mc-fg-muted">
            {issues.length}
          </span>
        </Button>
      </div>

      <div className="flex flex-col gap-0.5">
        <div className="px-2 pb-1 text-[11px] font-medium text-mc-fg-muted">Agent 成员</div>
        {bots.length === 0 ? (
          <div className="px-2 py-1 text-[11.5px] text-mc-fg-muted">暂无已创建的 Agent</div>
        ) : (
          bots.map((bot) => {
            const active = selectedAgentId === bot.id
            const openCount = countOpenIssuesForAgent(issues, bot.id)
            const runtimeState = agentRuntimeStateById.get(bot.id) ?? 'idle'
            return (
              <Button
                key={bot.id}
                type="button"
                variant={active ? 'mc-nav-active' : 'mc-nav'}
                size="sm"
                data-opc-agent-filter={bot.id}
                aria-pressed={active}
                onClick={() => onToggleAgentFilter(bot.id)}
                className="w-full justify-between"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <OpcAssigneeAvatar
                    assigneeId={bot.id}
                    assigneeType="agent"
                    bot={bot}
                    runtimeState={runtimeState}
                    showDot
                  />
                  <span className="truncate">{bot.name}</span>
                </span>
                <span className="font-mono text-[10.5px] tabular-nums text-mc-fg-muted">
                  {openCount}
                </span>
              </Button>
            )
          })
        )}
      </div>

      <div className="flex flex-col gap-0.5">
        <div className="px-2 pb-1 text-[11px] font-medium text-mc-fg-muted">项目仓库</div>
        <Button
          type="button"
          variant={selectedProjectId === 'all' ? 'mc-nav-active' : 'mc-nav'}
          size="sm"
          data-opc-project-filter="all"
          aria-pressed={selectedProjectId === 'all'}
          onClick={() => onSelectProject('all')}
          className="w-full justify-start"
        >
          <span className="size-[7px] shrink-0 rounded-[2px] bg-mc-fg-muted" aria-hidden />
          <span className="truncate">全部仓库</span>
        </Button>

        {repos.map((repo, index) => {
          const active = selectedProjectId === repo.id
          const dotColor = REPO_DOT_CLASSES[index % REPO_DOT_CLASSES.length]
          return (
            <Button
              key={repo.id}
              type="button"
              variant={active ? 'mc-nav-active' : 'mc-nav'}
              size="sm"
              data-opc-project-filter={repo.id}
              aria-pressed={active}
              onClick={() => onSelectProject(repo.id)}
              className="w-full justify-start"
            >
              <span className={cn('size-[7px] shrink-0 rounded-[2px]', dotColor)} aria-hidden />
              <span className="truncate">{repo.displayName}</span>
            </Button>
          )
        })}
      </div>
    </aside>
  )
}
