import { Check, FileDiff, GitBranch } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { OpcIssue } from '../../../../../../shared/opc'

export function OpcIssueDiffGateBar({
  issue,
  busy = false,
  onApproveToDone
}: {
  issue: OpcIssue
  busy?: boolean
  onApproveToDone: () => void
}): React.JSX.Element {
  const diffAdd = issue.telemetry.diffAdd ?? 0
  const diffDel = issue.telemetry.diffDel ?? 0
  const hasDiff = diffAdd > 0 || diffDel > 0

  return (
    <div
      data-opc-diff-gate-bar=""
      className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-mc-border bg-mc-surface-subtle px-4 py-2"
    >
      <div className="flex min-w-0 items-center gap-2">
        <FileDiff className="size-3.5 shrink-0 text-mc-fg-secondary" aria-hidden />
        <span className="text-[12.5px] font-medium text-mc-fg">Worktree 代码变更审阅</span>
        {issue.branch ? (
          <Badge variant="mcMonoChip">
            <GitBranch className="size-2.5 shrink-0" aria-hidden />
            <span className="truncate">{issue.branch}</span>
          </Badge>
        ) : null}
        {hasDiff ? (
          <span className="font-mono text-[11px] whitespace-nowrap tabular-nums">
            <span className="text-mc-green">+{diffAdd}</span>
            <span className="ml-1 text-mc-red">-{diffDel}</span>
          </span>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {issue.status !== 'done' ? (
          <Button
            type="button"
            variant="mc-accent"
            size="xs"
            disabled={busy}
            data-opc-diff-approve=""
            onClick={onApproveToDone}
          >
            <Check className="size-3" aria-hidden />
            <span>✓ 审阅通过并移入 Done</span>
          </Button>
        ) : (
          <Badge variant="mcGreen" data-opc-diff-done-indicator="">
            <span>✓ 已合并完成</span>
          </Badge>
        )}
      </div>
    </div>
  )
}
