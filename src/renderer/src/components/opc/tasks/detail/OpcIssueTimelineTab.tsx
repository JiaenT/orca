import { useState } from 'react'
import { ChevronDown, ChevronRight, MessageSquare } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { formatUiShortTimeAgo } from '@/i18n/short-time-ago'
import { useIntlLocale } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { Bot } from '../../../../../../shared/bot-types'
import {
  OPC_ISSUE_OWNER_ID,
  type OpcIssue,
  type OpcIssueRun,
  type OpcIssueRunStepKind
} from '../../../../../../shared/opc'
import { OpcAssigneeAvatar } from '../OpcPriorityIcon'
import type { OpcAgentRuntimeState } from '../opc-task-presentation'

function runStatusLabel(status: OpcIssueRun['status']): string {
  switch (status) {
    case 'running':
      return '执行中'
    case 'completed':
      return '已完成'
    case 'blocked':
      return '待介入'
    case 'failed':
      return '失败'
  }
}

function runStatusBadgeVariant(
  status: OpcIssueRun['status']
): 'mcRunning' | 'mcGreen' | 'mcAmber' | 'destructive' {
  switch (status) {
    case 'running':
      return 'mcRunning'
    case 'completed':
      return 'mcGreen'
    case 'blocked':
      return 'mcAmber'
    case 'failed':
      return 'destructive'
  }
}

function stepGlyph(kind: OpcIssueRunStepKind): { symbol: string; className: string } {
  switch (kind) {
    case 'ok':
      return { symbol: '✓', className: 'text-mc-green' }
    case 'warn':
      return { symbol: '!', className: 'text-mc-amber' }
    case 'error':
      return { symbol: '✕', className: 'text-mc-red' }
    case 'run':
      return { symbol: '●', className: 'text-mc-accent' }
  }
}

function CollapsibleRunCard({
  run,
  bot,
  runtimeState,
  defaultOpen,
  intlLocale,
  onJumpToChat
}: {
  run: OpcIssueRun
  bot?: Bot
  runtimeState: OpcAgentRuntimeState
  defaultOpen: boolean
  intlLocale: string
  onJumpToChat: () => void
}): React.JSX.Element {
  const [open, setOpen] = useState(defaultOpen)
  const agentName = bot?.name ?? run.agentId
  const hasDiff = (run.diffAdd ?? 0) > 0 || (run.diffDel ?? 0) > 0

  return (
    <div
      data-opc-run-card={run.id}
      className="overflow-hidden rounded-mc-card border border-mc-border bg-mc-surface"
    >
      <Collapsible open={open} onOpenChange={setOpen}>
        <div className="flex items-center justify-between gap-2 border-b border-mc-border bg-mc-surface-subtle px-2.5 py-1.5">
          <CollapsibleTrigger
            variant="summary"
            data-opc-run-trigger={run.id}
            className="min-w-0 flex-1"
          >
            <span className="flex min-w-0 items-center gap-2 text-xs text-mc-fg">
              {open ? (
                <ChevronDown className="size-3.5 shrink-0 text-mc-fg-muted" aria-hidden />
              ) : (
                <ChevronRight className="size-3.5 shrink-0 text-mc-fg-muted" aria-hidden />
              )}
              <OpcAssigneeAvatar
                assigneeId={run.agentId}
                assigneeType="agent"
                bot={bot}
                runtimeState={runtimeState}
                showDot
              />
              <span className="truncate font-semibold text-mc-fg">{agentName}</span>
              <Badge variant={runStatusBadgeVariant(run.status)}>
                {runStatusLabel(run.status)}
              </Badge>
              <span className="font-mono text-[11px] tabular-nums text-mc-fg-muted">
                {formatUiShortTimeAgo(run.startedAt, intlLocale)}
              </span>
              {hasDiff ? (
                <span className="font-mono text-[10.5px] whitespace-nowrap tabular-nums">
                  <span className="text-mc-green">+{run.diffAdd ?? 0}</span>
                  <span className="ml-1 text-mc-red">-{run.diffDel ?? 0}</span>
                </span>
              ) : null}
            </span>
          </CollapsibleTrigger>

          <Button
            type="button"
            variant="outline"
            size="xs"
            data-opc-run-jump-chat={run.id}
            onClick={onJumpToChat}
          >
            <MessageSquare className="size-3" aria-hidden />
            <span>查看完整对话</span>
          </Button>
        </div>

        <CollapsibleContent animation="fade">
          <div className="flex flex-col gap-2 px-3 py-2.5 text-xs text-mc-fg-secondary">
            {run.summary ? (
              <p className="leading-relaxed whitespace-pre-wrap text-mc-fg">{run.summary}</p>
            ) : null}
            {run.steps.length > 0 ? (
              <div className="flex flex-col gap-1.5">
                {run.steps.map((step, index) => {
                  const glyph = stepGlyph(step.kind)
                  return (
                    <div key={`${run.id}:step:${index}`} className="flex items-center gap-2">
                      <span
                        aria-hidden
                        className={cn(
                          'w-3 shrink-0 text-center font-mono text-[11px]',
                          glyph.className
                        )}
                      >
                        {glyph.symbol}
                      </span>
                      <span className="min-w-0 flex-1 text-mc-fg-secondary">{step.text}</span>
                      {step.code ? (
                        <span className="shrink-0 rounded-[4px] border border-mc-border bg-mc-surface-subtle px-1.5 py-0.5 font-mono text-[11px] text-mc-fg">
                          {step.code}
                        </span>
                      ) : null}
                    </div>
                  )
                })}
              </div>
            ) : (
              <span className="text-mc-fg-muted">暂无详细步骤记录。</span>
            )}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </div>
  )
}

export function OpcIssueTimelineTab({
  issue,
  botById,
  agentRuntimeStateById,
  onJumpToChat
}: {
  issue: OpcIssue
  botById: ReadonlyMap<string, Bot>
  agentRuntimeStateById: ReadonlyMap<string, OpcAgentRuntimeState>
  onJumpToChat: () => void
}): React.JSX.Element {
  const intlLocale = useIntlLocale()

  return (
    <div
      data-opc-detail-pane="timeline"
      className="scrollbar-sleek flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-[22px] py-[18px]"
    >
      <div className="flex flex-col gap-2">
        <h2 className="text-[17px] font-semibold leading-[1.35] text-mc-fg">{issue.title}</h2>
        <p className="whitespace-pre-wrap text-[13px] leading-[1.6] text-mc-fg-secondary">
          {issue.description.trim() || '暂无任务描述。'}
        </p>
      </div>

      {issue.needsHuman && issue.attentionReason ? (
        <div
          data-opc-detail-attention=""
          className="flex items-center gap-2 rounded-mc-sm border border-mc-amber-border bg-mc-amber-soft px-3 py-2 text-xs text-mc-fg"
        >
          <span aria-hidden className="size-1.5 shrink-0 animate-pulse rounded-full bg-mc-amber" />
          <span className="font-medium text-mc-amber">
            {issue.status === 'in_review' ? '待验收' : '需要你介入'}
          </span>
          <span className="min-w-0 flex-1 text-mc-fg">{issue.attentionReason}</span>
        </div>
      ) : null}

      <section className="flex flex-col gap-2.5 border-t border-mc-border pt-3.5">
        <div className="text-[11.5px] font-semibold tracking-[0.04em] text-mc-fg-muted uppercase">
          Agent 执行记录 &amp; 时间线
        </div>

        {issue.runs.length > 0 ? (
          <div className="flex flex-col gap-2.5">
            {issue.runs.map((run, index) => (
              <CollapsibleRunCard
                key={run.id}
                run={run}
                bot={botById.get(run.agentId)}
                runtimeState={agentRuntimeStateById.get(run.agentId) ?? 'idle'}
                defaultOpen={index === 0}
                intlLocale={intlLocale}
                onJumpToChat={onJumpToChat}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-mc-card border border-dashed border-mc-border bg-mc-surface-subtle px-3.5 py-3 text-xs text-mc-fg-muted">
            暂无执行记录，将状态切为 In Progress 即可自动创建 Worktree 并唤醒 Agent。
          </div>
        )}

        {issue.comments.length > 0 ? (
          <div className="mt-1 flex flex-col gap-2" data-opc-comments-list="">
            {issue.comments.map((comment) => {
              const commentBot =
                comment.authorType === 'agent' ? botById.get(comment.authorId) : undefined
              const displayName =
                comment.authorName ??
                (comment.authorType === 'human' || comment.authorId === OPC_ISSUE_OWNER_ID
                  ? '我 (Owner)'
                  : (commentBot?.name ?? comment.authorId))

              return (
                <article
                  key={comment.id}
                  data-opc-comment-item={comment.id}
                  className="flex flex-col gap-1.5 rounded-mc-card border border-mc-border bg-mc-surface px-3 py-2.5"
                >
                  <div className="flex items-center gap-2 text-[11.5px]">
                    <OpcAssigneeAvatar
                      assigneeId={comment.authorId}
                      assigneeType={comment.authorType}
                      bot={commentBot}
                      runtimeState={agentRuntimeStateById.get(comment.authorId) ?? 'idle'}
                    />
                    <span className="font-semibold text-mc-fg">{displayName}</span>
                    <span className="font-mono text-[11px] tabular-nums text-mc-fg-muted">
                      {formatUiShortTimeAgo(comment.createdAt, intlLocale)}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap text-[12.5px] leading-[1.55] text-mc-fg-secondary">
                    {comment.body}
                  </p>
                </article>
              )
            })}
          </div>
        ) : null}
      </section>
    </div>
  )
}
