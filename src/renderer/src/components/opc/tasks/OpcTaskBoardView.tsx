import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { OpcStatusIcon } from '@/components/opc/OpcStatusIcon'
import { cn } from '@/lib/class-names'
import type { Bot } from '../../../../../shared/bot-types'
import { OPC_ISSUE_STATUSES, type OpcIssue, type OpcIssueStatus } from '../../../../../shared/opc'
import { OpcTaskCard } from './OpcTaskCard'
import { OPC_STATUS_LABELS, type OpcAgentRuntimeState } from './opc-task-presentation'

export function OpcTaskBoardView({
  issues,
  botById,
  projectNameById,
  agentRuntimeStateById,
  onSelectIssue,
  onMoveIssueStatus,
  onQuickCreateInStatus
}: {
  issues: readonly OpcIssue[]
  botById: ReadonlyMap<string, Bot>
  projectNameById: ReadonlyMap<string, string>
  agentRuntimeStateById: ReadonlyMap<string, OpcAgentRuntimeState>
  onSelectIssue: (issue: OpcIssue) => void
  onMoveIssueStatus: (issueId: string, nextStatus: OpcIssueStatus) => void
  onQuickCreateInStatus: (status: OpcIssueStatus) => void
}): React.JSX.Element {
  const [dragOverStatus, setDragOverStatus] = useState<OpcIssueStatus | null>(null)

  return (
    <div
      data-opc-task-view="board"
      className="scrollbar-sleek flex min-h-0 flex-1 gap-2.5 overflow-x-auto overflow-y-hidden px-3.5 py-3"
    >
      {OPC_ISSUE_STATUSES.map((status) => {
        const columnIssues = issues.filter((issue) => issue.status === status)
        const isDragOver = dragOverStatus === status

        return (
          <section
            key={status}
            data-opc-board-column={status}
            aria-label={OPC_STATUS_LABELS[status]}
            onDragOver={(event) => {
              event.preventDefault()
              event.dataTransfer.dropEffect = 'move'
              if (dragOverStatus !== status) {
                setDragOverStatus(status)
              }
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                setDragOverStatus((prev) => (prev === status ? null : prev))
              }
            }}
            onDrop={(event) => {
              event.preventDefault()
              setDragOverStatus(null)
              const issueId = event.dataTransfer.getData('text/plain')
              if (issueId) {
                onMoveIssueStatus(issueId, status)
              }
            }}
            className={cn(
              'flex min-h-0 min-w-[228px] max-w-[280px] flex-1 flex-col rounded-[9px] border border-mc-border bg-mc-surface-subtle transition-colors',
              isDragOver && 'border-mc-accent bg-mc-accent-soft'
            )}
          >
            <div className="flex shrink-0 items-center justify-between px-2.5 pt-[9px] pb-2">
              <div className="flex items-center gap-[7px] text-xs font-medium text-mc-fg">
                <OpcStatusIcon status={status} size={14} />
                <span>{OPC_STATUS_LABELS[status]}</span>
                <span className="font-mono text-[11px] font-normal tabular-nums text-mc-fg-muted">
                  {columnIssues.length}
                </span>
              </div>
              <Button
                type="button"
                variant="ghost-muted"
                size="icon-xs"
                aria-label={`在 ${OPC_STATUS_LABELS[status]} 列新建任务`}
                title={`在 ${OPC_STATUS_LABELS[status]} 列新建任务`}
                onClick={() => onQuickCreateInStatus(status)}
              >
                <Plus aria-hidden />
              </Button>
            </div>

            <div className="scrollbar-sleek flex min-h-0 flex-1 flex-col gap-[7px] overflow-y-auto px-[7px] pt-0.5 pb-2.5">
              {columnIssues.map((issue) => (
                <OpcTaskCard
                  key={issue.id}
                  issue={issue}
                  bot={botById.get(issue.assigneeId)}
                  projectName={projectNameById.get(issue.projectId)}
                  runtimeState={agentRuntimeStateById.get(issue.assigneeId) ?? 'idle'}
                  onSelect={onSelectIssue}
                />
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}
