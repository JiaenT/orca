import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/class-names'
import type { Bot } from '../../../../../shared/bot-types'
import type { OpcIssue } from '../../../../../shared/opc'
import { OpcAssigneeAvatar, OpcPriorityIcon } from './OpcPriorityIcon'
import type { OpcAgentRuntimeState } from './opc-task-presentation'

export function OpcTaskCard({
  issue,
  bot,
  projectName,
  runtimeState,
  onSelect
}: {
  issue: OpcIssue
  bot?: Bot
  projectName?: string
  runtimeState: OpcAgentRuntimeState
  onSelect: (issue: OpcIssue) => void
}): React.JSX.Element {
  const [dragging, setDragging] = useState(false)

  const diffAdd = issue.telemetry.diffAdd ?? 0
  const diffDel = issue.telemetry.diffDel ?? 0
  const hasDiff = diffAdd > 0 || diffDel > 0
  const isAgentRunning = issue.status === 'in_progress' && issue.assigneeType === 'agent'
  const showTelemetry =
    issue.status !== 'done' &&
    (isAgentRunning || hasDiff || Boolean(issue.needsHuman && issue.telemetry.statusText))

  const telemetryText =
    issue.telemetry.statusText ||
    (issue.needsHuman ? issue.attentionReason : undefined) ||
    (issue.branch ? 'Worktree 已绑定' : '准备执行…')

  const hasWorktree = Boolean(issue.worktreeId || issue.branch)

  return (
    <article
      draggable
      tabIndex={0}
      role="button"
      aria-label={`${issue.id} ${issue.title}`}
      data-opc-issue-card={issue.id}
      data-opc-needs-human={issue.needsHuman ? 'true' : 'false'}
      onClick={() => onSelect(issue)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onSelect(issue)
        }
      }}
      onDragStart={(event) => {
        event.dataTransfer.setData('text/plain', issue.id)
        event.dataTransfer.effectAllowed = 'move'
        setDragging(true)
      }}
      onDragEnd={() => setDragging(false)}
      className={cn(
        'flex cursor-pointer flex-col gap-[7px] rounded-mc-card border border-mc-border bg-mc-surface px-[11px] py-[10px] shadow-mc-card transition-colors outline-none hover:border-mc-border-strong hover:bg-mc-surface-hover focus-visible:ring-2 focus-visible:ring-ring',
        issue.needsHuman && 'border-mc-amber-border',
        dragging && 'opacity-50'
      )}
    >
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5">
          <OpcPriorityIcon priority={issue.priority} />
          <span className="font-mono text-[11px] tabular-nums text-mc-fg-muted">{issue.id}</span>
        </div>

        <div className="flex items-center gap-1">
          {issue.needsHuman ? (
            <Badge variant="mcAmber">
              <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-mc-amber" />
              <span>{issue.status === 'in_review' ? '待验收' : '等你拍板'}</span>
            </Badge>
          ) : isAgentRunning ? (
            <Badge variant="mcRunning">
              <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-mc-accent" />
              <span>执行中</span>
            </Badge>
          ) : null}
        </div>
      </div>

      <div className="line-clamp-2 text-[12.5px] font-medium leading-[1.4] text-mc-fg">
        {issue.title}
      </div>

      {showTelemetry ? (
        <div className="flex items-center justify-between gap-1.5 rounded-[5px] border border-mc-border bg-mc-surface-subtle px-[7px] py-[5px] text-[11px] text-mc-fg-secondary">
          <span className="min-w-0 truncate" title={telemetryText}>
            {telemetryText}
          </span>
          {hasDiff ? (
            <span className="shrink-0 font-mono text-[10.5px] whitespace-nowrap tabular-nums">
              <span className="text-mc-green">+{diffAdd}</span>
              <span className="ml-[3px] text-mc-red">-{diffDel}</span>
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="mt-px flex items-center justify-between gap-1.5">
        <div className="flex min-w-0 items-center gap-[5px]">
          {projectName ? (
            <Badge variant="mcMonoChip">
              <span className="truncate">{projectName}</span>
            </Badge>
          ) : null}
          {hasWorktree ? (
            <Badge variant="mcMonoChip" title={issue.branch || issue.worktreePath}>
              <span>⎇ wt</span>
            </Badge>
          ) : null}
        </div>

        <OpcAssigneeAvatar
          assigneeId={issue.assigneeId}
          assigneeType={issue.assigneeType}
          bot={bot}
          runtimeState={runtimeState}
          showDot
        />
      </div>
    </article>
  )
}
