import { ArrowUpRight, CheckCircle2, GitBranch, Trash2 } from 'lucide-react'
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle
} from '@/components/ui/sheet'
import { OpcStatusIcon } from '@/components/opc/OpcStatusIcon'
import { openWorktreeInTerminal } from '@/components/bots/project-room/use-bot-group-tasks'
import type { Bot } from '../../../../../shared/bot-types'
import {
  OPC_ISSUE_OWNER_ID,
  OPC_ISSUE_PRIORITIES,
  OPC_ISSUE_STATUSES,
  type OpcIssue,
  type OpcIssuePriority,
  type OpcIssueStatus
} from '../../../../../shared/opc'
import { OpcPriorityIcon } from './OpcPriorityIcon'
import { OPC_PRIORITY_LABELS, OPC_STATUS_LABELS, isOpcIssueStatus } from './opc-task-presentation'

/**
 * Lightweight Phase 7.2 issue preview & quick property sheet.
 * Intentionally minimal: Phase 7.3 replaces this hook point with the 4-tab Worktree Detail Workbench.
 */
export function OpcTaskPreviewSheet({
  issue,
  bots,
  projectName,
  onClose,
  onChangeStatus,
  onChangeAssignee,
  onChangePriority,
  onDelete
}: {
  issue: OpcIssue | null
  bots: readonly Bot[]
  projectName?: string
  onClose: () => void
  onChangeStatus: (issueId: string, nextStatus: OpcIssueStatus) => void
  onChangeAssignee: (issueId: string, assigneeId: string) => void
  onChangePriority: (issueId: string, priority: OpcIssuePriority) => void
  onDelete: (issueId: string) => void
}): React.JSX.Element {
  return (
    <Sheet open={issue !== null} onOpenChange={(next) => (!next ? onClose() : undefined)}>
      <SheetContent side="right" className="w-[380px] sm:max-w-[400px]" data-opc-task-preview="">
        {issue ? (
          <div className="scrollbar-sleek flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-1">
            <SheetHeader>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs tabular-nums text-mc-fg-muted">{issue.id}</span>
                {issue.needsHuman ? (
                  <Badge variant="mcAmber">
                    <span>{issue.status === 'in_review' ? '待验收' : '等你拍板'}</span>
                  </Badge>
                ) : null}
              </div>
              <SheetTitle>{issue.title}</SheetTitle>
              <SheetDescription>{issue.description || '暂无详细描述。'}</SheetDescription>
            </SheetHeader>

            {issue.needsHuman && issue.attentionReason ? (
              <div className="rounded-mc-sm border border-mc-amber-border bg-mc-amber-soft px-3 py-2 text-xs text-mc-fg">
                {issue.attentionReason}
              </div>
            ) : null}

            <div className="grid gap-3">
              <div className="grid gap-1.5">
                <Label variant="settings">状态 Status</Label>
                <Select
                  value={issue.status}
                  onValueChange={(next) => {
                    if (isOpcIssueStatus(next)) {
                      onChangeStatus(issue.id, next)
                    }
                  }}
                >
                  <SelectTrigger size="sm" density="compact" aria-label="修改任务状态">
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

              <div className="grid gap-1.5">
                <Label variant="settings">执行者 Assignee</Label>
                <Select
                  value={issue.assigneeId}
                  onValueChange={(next) => onChangeAssignee(issue.id, next)}
                >
                  <SelectTrigger size="sm" density="compact" aria-label="修改执行者">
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

              <div className="grid gap-1.5">
                <Label variant="settings">优先级 Priority</Label>
                <Select
                  value={issue.priority}
                  onValueChange={(next) => {
                    const matched = OPC_ISSUE_PRIORITIES.find((p) => p === next)
                    if (matched) {
                      onChangePriority(issue.id, matched)
                    }
                  }}
                >
                  <SelectTrigger size="sm" density="compact" aria-label="修改优先级">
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

              {projectName ? (
                <div className="grid gap-1.5">
                  <Label variant="settings">所属仓库 Project</Label>
                  <div>
                    <Badge variant="mcMonoChip">{projectName}</Badge>
                  </div>
                </div>
              ) : null}

              <div className="grid gap-1.5">
                <Label variant="settings">绑定 Worktree (1:1)</Label>
                <div className="flex flex-col gap-2 rounded-mc-sm border border-mc-border bg-mc-surface-subtle p-2.5">
                  <div className="flex items-center gap-1.5 font-mono text-[11px] text-mc-fg">
                    <GitBranch className="size-3.5 shrink-0 text-mc-fg-muted" aria-hidden />
                    <span className="min-w-0 truncate">
                      {issue.branch || '未创建（进入 In Progress 自动建）'}
                    </span>
                  </div>
                  {issue.worktreeId ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() => {
                        if (issue.worktreeId) {
                          openWorktreeInTerminal(issue.worktreeId)
                          onClose()
                        }
                      }}
                      className="w-full justify-between"
                    >
                      <span>打开 Worktree 工作台</span>
                      <ArrowUpRight className="size-3.5" aria-hidden />
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="mt-auto flex items-center justify-between gap-2 border-t border-mc-border pt-3">
              <Button
                type="button"
                variant="ghost-muted-destructive"
                size="xs"
                onClick={() => {
                  onDelete(issue.id)
                  onClose()
                }}
              >
                <Trash2 className="size-3.5" aria-hidden />
                <span>删除任务</span>
              </Button>

              {issue.status !== 'done' ? (
                <Button
                  type="button"
                  variant="mc-accent"
                  size="sm"
                  onClick={() => onChangeStatus(issue.id, 'done')}
                >
                  <CheckCircle2 className="size-3.5" aria-hidden />
                  <span>通过验收并移入 Done</span>
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  )
}
