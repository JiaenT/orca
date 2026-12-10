import { ArrowRight, Check, RotateCcw } from 'lucide-react'
import { OpcAssigneeAvatar } from '@/components/opc/tasks/OpcPriorityIcon'
import {
  resolveAssigneeDisplayName,
  type OpcAgentRuntimeState
} from '@/components/opc/tasks/opc-task-presentation'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { Bot } from '../../../../../shared/bot-types'
import type { OpcIssue, OpcIssueDiffPreview } from '../../../../../shared/opc'
import { OpcInboxDiffPreviewBox } from './OpcInboxDiffPreviewBox'
import { resolveIssueInboxSummary } from './opc-inbox-items'

export function OpcInboxIssueDetailPane({
  issue,
  bots,
  projectName,
  runtimeState,
  busyAction,
  onOpenWorktreeDiff,
  onApproveToDone,
  onReturnToInProgress,
  onFetchDiffPreview
}: {
  issue: OpcIssue
  bots: readonly Bot[]
  projectName?: string
  runtimeState: OpcAgentRuntimeState
  busyAction: 'approve' | 'rework' | null
  onOpenWorktreeDiff: (issue: OpcIssue) => void
  onApproveToDone: (issue: OpcIssue) => void
  onReturnToInProgress: (issue: OpcIssue) => void
  onFetchDiffPreview?: (issueId: string) => Promise<OpcIssueDiffPreview | null>
}): React.JSX.Element {
  const assigneeBot =
    issue.assigneeType === 'agent' ? bots.find((bot) => bot.id === issue.assigneeId) : undefined
  const assigneeName = resolveAssigneeDisplayName(issue, bots)
  const summaryText = resolveIssueInboxSummary(issue)
  const diffAdd = issue.telemetry.diffAdd ?? 0
  const diffDel = issue.telemetry.diffDel ?? 0
  const isReview = issue.status === 'in_review'

  return (
    <div data-opc-inbox-issue-detail={issue.id} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="font-mono text-xs tabular-nums text-mc-fg-muted">{issue.id}</span>
          <Badge variant="mcAmber" data-opc-inbox-signal="">
            <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-mc-amber" />
            <span>{isReview ? '待验收' : '需要你介入'}</span>
          </Badge>
          {projectName ? (
            <Badge variant="mcMonoChip">
              <span className="truncate">{projectName}</span>
            </Badge>
          ) : null}
        </div>

        <Button
          type="button"
          variant="outline"
          size="xs"
          data-opc-inbox-open-diff=""
          onClick={() => onOpenWorktreeDiff(issue)}
        >
          <span>进入 Worktree 审 Diff →</span>
          <ArrowRight className="size-3" aria-hidden />
        </Button>
      </div>

      <h2 className="text-[17px] font-semibold leading-[1.35] text-mc-fg">{issue.title}</h2>

      <section
        data-opc-inbox-decision-card={issue.id}
        className="flex flex-col gap-3 rounded-[9px] border border-mc-border-strong bg-mc-surface px-4 py-3.5 shadow-mc-card"
      >
        <div className="flex items-center gap-2.5">
          <OpcAssigneeAvatar
            assigneeId={issue.assigneeId}
            assigneeType={issue.assigneeType}
            bot={assigneeBot}
            runtimeState={runtimeState}
            showDot
          />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[12.5px] font-semibold text-mc-fg">
              {assigneeName} {isReview ? '发来进展汇报' : '请求你的决策'}
            </div>
            <div className="truncate font-mono text-[11px] tabular-nums text-mc-fg-muted">
              Worktree: {issue.branch || '未绑定'} · Diff +{diffAdd} -{diffDel}
            </div>
          </div>
        </div>

        <p className="whitespace-pre-wrap text-[13px] leading-[1.6] text-mc-fg-secondary">
          {summaryText}
        </p>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button
            type="button"
            variant="mc-accent"
            size="sm"
            disabled={busyAction !== null}
            data-opc-inbox-approve=""
            onClick={() => onApproveToDone(issue)}
          >
            <Check className="size-3.5" aria-hidden />
            <span>{busyAction === 'approve' ? '正在移入 Done…' : '✓ 通过并移入 Done'}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busyAction !== null}
            data-opc-inbox-rework=""
            onClick={() => onReturnToInProgress(issue)}
          >
            <RotateCcw className="size-3.5" aria-hidden />
            <span>{busyAction === 'rework' ? '正在唤醒 Agent…' : '↩ 退回 In Progress 继续改'}</span>
          </Button>
        </div>
      </section>

      <OpcInboxDiffPreviewBox issue={issue} onFetchDiffPreview={onFetchDiffPreview} />
    </div>
  )
}
