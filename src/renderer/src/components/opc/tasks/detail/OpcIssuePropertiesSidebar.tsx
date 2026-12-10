import { FileDiff, GitBranch, Terminal as TerminalIcon, Trash2 } from 'lucide-react'
import { OpcStatusIcon } from '@/components/opc/OpcStatusIcon'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import type { Bot } from '../../../../../../shared/bot-types'
import {
  OPC_ISSUE_OWNER_ID,
  OPC_ISSUE_PRIORITIES,
  OPC_ISSUE_STATUSES,
  type OpcIssue,
  type OpcIssuePriority,
  type OpcIssueStatus
} from '../../../../../../shared/opc'
import { OpcPriorityIcon } from '../OpcPriorityIcon'
import { OPC_PRIORITY_LABELS, OPC_STATUS_LABELS, isOpcIssueStatus } from '../opc-task-presentation'

export function OpcIssuePropertiesSidebar({
  issue,
  bots,
  projectName,
  onChangeStatus,
  onChangeAssignee,
  onChangePriority,
  onJumpToDiff,
  onJumpToTerminal,
  onDelete
}: {
  issue: OpcIssue
  bots: readonly Bot[]
  projectName?: string
  onChangeStatus: (issueId: string, nextStatus: OpcIssueStatus) => void
  onChangeAssignee: (issueId: string, assigneeId: string) => void
  onChangePriority: (issueId: string, priority: OpcIssuePriority) => void
  onJumpToDiff: () => void
  onJumpToTerminal: () => void
  onDelete: (issueId: string) => void
}): React.JSX.Element {
  const diffAdd = issue.telemetry.diffAdd ?? 0
  const diffDel = issue.telemetry.diffDel ?? 0
  const hasDiff = diffAdd > 0 || diffDel > 0
  const hasWorktree = Boolean(issue.worktreeId || issue.branch)
  const worktreeStateLabel = hasWorktree
    ? issue.status === 'in_progress' && issue.assigneeType === 'agent'
      ? 'Agent 执行中 · 后台保活'
      : '后台保活中'
    : '按需初始化'

  return (
    <aside
      aria-label="任务属性与 Worktree 状态"
      data-opc-detail-sidebar=""
      className="scrollbar-sleek flex w-[238px] shrink-0 flex-col gap-3.5 overflow-y-auto border-l border-mc-border bg-mc-surface-subtle px-3.5 py-4"
    >
      <div className="flex flex-col gap-1.5">
        <Label variant="settings">状态 Status</Label>
        <Select
          value={issue.status}
          onValueChange={(next) => {
            if (isOpcIssueStatus(next)) {
              onChangeStatus(issue.id, next)
            }
          }}
        >
          <SelectTrigger
            size="sm"
            density="compact"
            aria-label="修改任务状态"
            data-opc-prop-status=""
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper">
            {OPC_ISSUE_STATUSES.map((item) => (
              <SelectItem key={item} value={item}>
                <span className="inline-flex items-center gap-1.5">
                  <OpcStatusIcon status={item} size={14} />
                  <span>{OPC_STATUS_LABELS[item]}</span>
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label variant="settings">执行者 Assignee</Label>
        <Select value={issue.assigneeId} onValueChange={(next) => onChangeAssignee(issue.id, next)}>
          <SelectTrigger
            size="sm"
            density="compact"
            aria-label="修改执行者"
            data-opc-prop-assignee=""
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper">
            {bots.map((bot) => (
              <SelectItem key={bot.id} value={bot.id}>
                {bot.name}
              </SelectItem>
            ))}
            <SelectItem value={OPC_ISSUE_OWNER_ID}>我 (Owner)</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label variant="settings">优先级 Priority</Label>
        <Select
          value={issue.priority}
          onValueChange={(next) => {
            const matched = OPC_ISSUE_PRIORITIES.find((priority) => priority === next)
            if (matched) {
              onChangePriority(issue.id, matched)
            }
          }}
        >
          <SelectTrigger
            size="sm"
            density="compact"
            aria-label="修改优先级"
            data-opc-prop-priority=""
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper">
            {OPC_ISSUE_PRIORITIES.map((item) => (
              <SelectItem key={item} value={item}>
                <span className="inline-flex items-center gap-1.5">
                  <OpcPriorityIcon priority={item} />
                  <span>{OPC_PRIORITY_LABELS[item]}</span>
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label variant="settings">所属仓库 Project</Label>
        <div>
          <Badge variant="mcMonoChip" data-opc-prop-project="">
            <span className="truncate">{projectName || '未关联仓库'}</span>
          </Badge>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label variant="settings">绑定 Worktree (1:1)</Label>
        <div
          data-opc-prop-worktree-card=""
          className="flex flex-col gap-2 rounded-[7px] border border-mc-border bg-mc-surface p-2.5"
        >
          <div className="flex items-start gap-1.5 font-mono text-[11px] break-all text-mc-fg">
            <GitBranch className="mt-0.5 size-3 shrink-0 text-mc-fg-muted" aria-hidden />
            <span>{issue.branch || '未创建（进入 In Progress 自动建）'}</span>
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px] text-mc-fg-muted">
            <span>{worktreeStateLabel}</span>
            {hasDiff ? (
              <span className="shrink-0 font-mono text-[10.5px] whitespace-nowrap tabular-nums">
                <span className="text-mc-green">+{diffAdd}</span>
                <span className="ml-1 text-mc-red">-{diffDel}</span>
              </span>
            ) : null}
          </div>
          {issue.worktreeId ? (
            <div className="grid grid-cols-2 gap-1.5 pt-0.5">
              <Button
                type="button"
                variant="outline"
                size="xs"
                data-opc-sidebar-jump-diff=""
                onClick={onJumpToDiff}
              >
                <FileDiff className="size-3" aria-hidden />
                <span>Diff</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="xs"
                data-opc-sidebar-jump-terminal=""
                onClick={onJumpToTerminal}
              >
                <TerminalIcon className="size-3" aria-hidden />
                <span>终端</span>
              </Button>
            </div>
          ) : null}
        </div>
      </div>

      <div className="mt-auto border-t border-mc-border pt-3">
        <Button
          type="button"
          variant="ghost-muted-destructive"
          size="xs"
          data-opc-detail-delete=""
          onClick={() => onDelete(issue.id)}
          className="w-full justify-start"
        >
          <Trash2 className="size-3.5" aria-hidden />
          <span>删除任务</span>
        </Button>
      </div>
    </aside>
  )
}
