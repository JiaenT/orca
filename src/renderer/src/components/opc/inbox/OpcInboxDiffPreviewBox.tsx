import { useEffect, useState } from 'react'
import { FileDiff } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { fetchOpcIssueDiffPreview } from '@/lib/opc-issues-store'
import type { OpcIssue, OpcIssueDiffPreview } from '../../../../../shared/opc'

export function OpcInboxDiffPreviewBox({
  issue,
  onFetchDiffPreview
}: {
  issue: OpcIssue
  onFetchDiffPreview?: (issueId: string) => Promise<OpcIssueDiffPreview | null>
}): React.JSX.Element {
  const [previewState, setPreviewState] = useState<{
    issueId: string
    data: OpcIssueDiffPreview | null
    loading: boolean
  }>({
    issueId: issue.id,
    data: null,
    loading: Boolean(issue.worktreeId || issue.worktreePath)
  })

  useEffect(() => {
    if (!issue.worktreeId && !issue.worktreePath && !onFetchDiffPreview) {
      setPreviewState({ issueId: issue.id, data: null, loading: false })
      return
    }
    let cancelled = false
    setPreviewState((prev) => ({
      issueId: issue.id,
      data: prev.issueId === issue.id ? prev.data : null,
      loading: true
    }))
    const loader = onFetchDiffPreview ?? ((id: string) => fetchOpcIssueDiffPreview(id, 48))
    void loader(issue.id)
      .then((data) => {
        if (!cancelled) {
          setPreviewState({ issueId: issue.id, data, loading: false })
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPreviewState({ issueId: issue.id, data: null, loading: false })
        }
      })
    return () => {
      cancelled = true
    }
  }, [issue.id, issue.updatedAt, issue.worktreeId, issue.worktreePath, onFetchDiffPreview])

  const preview = previewState.issueId === issue.id ? previewState.data : null
  const loading = previewState.issueId === issue.id && previewState.loading
  const diffAdd = preview?.diffAdd ?? issue.telemetry.diffAdd ?? 0
  const diffDel = preview?.diffDel ?? issue.telemetry.diffDel ?? 0
  const hasStats = diffAdd > 0 || diffDel > 0
  const headerFile = preview?.fileHeader || issue.branch || '未绑定 Worktree Diff'

  return (
    <div
      data-opc-inbox-diff-preview={issue.id}
      className="overflow-hidden rounded-mc-card border border-mc-border bg-mc-surface font-mono text-[11.5px]"
    >
      <div className="flex items-center justify-between gap-2 border-b border-mc-border bg-mc-surface-subtle px-3 py-1.5 font-medium text-mc-fg">
        <span className="flex min-w-0 items-center gap-1.5 truncate">
          <FileDiff className="size-3.5 shrink-0 text-mc-fg-muted" aria-hidden />
          <span className="truncate">{headerFile}</span>
        </span>
        {hasStats ? (
          <span className="shrink-0 whitespace-nowrap tabular-nums">
            <span className="text-mc-green">+{diffAdd}</span>
            <span className="ml-1.5 text-mc-red">-{diffDel}</span>
          </span>
        ) : null}
      </div>

      {loading && !preview ? (
        <div className="px-3 py-4 text-xs text-mc-fg-muted">正在加载 Worktree 关键 Diff 预览…</div>
      ) : preview && preview.hasChanges && preview.lines.length > 0 ? (
        <div className="overflow-x-auto py-1">
          {preview.lines.map((line, idx) => (
            <div
              key={`${issue.id}:diff:${idx}`}
              data-opc-diff-line-kind={line.kind}
              className={cn(
                'px-3 py-0.5 leading-[1.55] whitespace-pre',
                line.kind === 'add' && 'bg-mc-green-soft text-mc-green',
                line.kind === 'del' && 'bg-mc-red-soft text-mc-red',
                line.kind === 'meta' && 'bg-mc-surface-subtle text-mc-fg-muted',
                line.kind === 'ctx' && 'text-mc-fg-secondary'
              )}
            >
              {line.text}
            </div>
          ))}
          {preview.truncated ? (
            <div className="border-t border-mc-border bg-mc-surface-subtle px-3 py-1.5 text-[11px] text-mc-fg-muted">
              已截断显示前 {preview.lines.length} 行，点击右上角「进入 Worktree 审 Diff
              →」查看完整变更
            </div>
          ) : null}
        </div>
      ) : (
        <div data-opc-inbox-diff-empty="" className="px-3 py-4 font-sans text-xs text-mc-fg-muted">
          {issue.worktreeId || issue.branch
            ? '当前 Worktree 暂无未提交或分支差异代码，可点击右上角进入 Worktree 工作台查看完整记录。'
            : '该任务尚未绑定隔离 Worktree，暂无可预览的代码变更。'}
        </div>
      )}
    </div>
  )
}
