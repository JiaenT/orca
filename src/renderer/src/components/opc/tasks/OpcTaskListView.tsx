import { Badge } from '@/components/ui/badge'
import { OpcStatusIcon } from '@/components/opc/OpcStatusIcon'
import type { Bot } from '../../../../../shared/bot-types'
import { OPC_ISSUE_LIST_STATUS_ORDER, type OpcIssue } from '../../../../../shared/opc'
import { OpcAssigneeAvatar, OpcPriorityIcon } from './OpcPriorityIcon'
import { OPC_STATUS_LABELS, type OpcAgentRuntimeState } from './opc-task-presentation'

export function OpcTaskListView({
  issues,
  botById,
  projectNameById,
  agentRuntimeStateById,
  onSelectIssue
}: {
  issues: readonly OpcIssue[]
  botById: ReadonlyMap<string, Bot>
  projectNameById: ReadonlyMap<string, string>
  agentRuntimeStateById: ReadonlyMap<string, OpcAgentRuntimeState>
  onSelectIssue: (issue: OpcIssue) => void
}): React.JSX.Element {
  const nonEmptyGroups = OPC_ISSUE_LIST_STATUS_ORDER.map((status) => ({
    status,
    items: issues.filter((issue) => issue.status === status)
  })).filter((group) => group.items.length > 0)

  if (nonEmptyGroups.length === 0) {
    return (
      <div
        data-opc-task-view="list"
        className="flex min-h-0 flex-1 flex-col items-center justify-center gap-1.5 px-6 text-center"
      >
        <div className="text-[13.5px] font-medium text-mc-fg">当前筛选条件下暂无任务</div>
        <p className="text-xs text-mc-fg-muted">
          按 C 键或点击右上角「+ 新建任务」即可派单并自动执行。
        </p>
      </div>
    )
  }

  return (
    <div data-opc-task-view="list" className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto pb-4">
      {nonEmptyGroups.map((group) => (
        <section key={group.status} data-opc-list-group={group.status}>
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-mc-border bg-mc-surface-subtle px-4 py-2 text-xs font-medium text-mc-fg">
            <div className="flex items-center gap-2">
              <OpcStatusIcon status={group.status} size={14} />
              <span>{OPC_STATUS_LABELS[group.status]}</span>
              <span className="font-mono text-[11px] font-normal tabular-nums text-mc-fg-muted">
                {group.items.length}
              </span>
            </div>
          </div>

          {group.items.map((issue) => {
            const diffAdd = issue.telemetry.diffAdd ?? 0
            const diffDel = issue.telemetry.diffDel ?? 0
            const hasDiff = diffAdd > 0 || diffDel > 0
            const isAgentRunning = issue.status === 'in_progress' && issue.assigneeType === 'agent'
            const projectName = projectNameById.get(issue.projectId)

            return (
              <div
                key={issue.id}
                role="button"
                tabIndex={0}
                data-opc-list-row={issue.id}
                aria-label={`${issue.id} ${issue.title}`}
                onClick={() => onSelectIssue(issue)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    onSelectIssue(issue)
                  }
                }}
                className="grid h-10 cursor-pointer grid-cols-[18px_64px_18px_minmax(180px,1fr)_auto_auto_72px_22px] items-center gap-2.5 border-b border-mc-border px-4 transition-colors outline-none hover:bg-mc-surface-hover focus-visible:bg-mc-surface-hover"
              >
                <OpcPriorityIcon priority={issue.priority} />
                <span className="font-mono text-[11px] tabular-nums text-mc-fg-muted">
                  {issue.id}
                </span>
                <OpcStatusIcon status={issue.status} size={14} />
                <span className="min-w-0 truncate text-[13px] text-mc-fg">{issue.title}</span>

                <div>
                  {issue.needsHuman ? (
                    <Badge variant="mcAmber">
                      <span
                        aria-hidden
                        className="size-1.5 animate-pulse rounded-full bg-mc-amber"
                      />
                      <span>待处理</span>
                    </Badge>
                  ) : isAgentRunning ? (
                    <Badge variant="mcRunning">
                      <span
                        aria-hidden
                        className="size-1.5 animate-pulse rounded-full bg-mc-accent"
                      />
                      <span>运行中</span>
                    </Badge>
                  ) : null}
                </div>

                <div>
                  {projectName ? (
                    <Badge variant="mcMonoChip">
                      <span className="truncate">{projectName}</span>
                    </Badge>
                  ) : null}
                </div>

                <span className="text-right font-mono text-[10.5px] whitespace-nowrap tabular-nums text-mc-fg-muted">
                  {hasDiff ? (
                    <>
                      <span className="text-mc-green">+{diffAdd}</span>
                      <span className="ml-[3px] text-mc-red">-{diffDel}</span>
                    </>
                  ) : (
                    '—'
                  )}
                </span>

                <OpcAssigneeAvatar
                  assigneeId={issue.assigneeId}
                  assigneeType={issue.assigneeType}
                  bot={botById.get(issue.assigneeId)}
                  runtimeState={agentRuntimeStateById.get(issue.assigneeId) ?? 'idle'}
                  showDot
                />
              </div>
            )
          })}
        </section>
      ))}
    </div>
  )
}
