import type { BotApprovalRecord, BotInboxNeedsYouItem } from '../../../../../shared/bots/bot-group'
import { formatBotItemNumber } from '../../../../../shared/bots/bot-items'
import type { OpcIssue } from '../../../../../shared/opc'

export type OpcInboxAttentionItem =
  | {
      kind: 'issue'
      key: string
      updatedAt: number
      issue: OpcIssue
    }
  | {
      kind: 'approval'
      key: string
      updatedAt: number
      record: BotApprovalRecord
    }
  | {
      kind: 'needs_you'
      key: string
      updatedAt: number
      entry: BotInboxNeedsYouItem
    }

/** Resolves the most informative Agent report / attention summary for an Issue in Inbox. */
export function resolveIssueInboxSummary(issue: OpcIssue): string {
  if (issue.attentionReason?.trim()) {
    return issue.attentionReason.trim()
  }
  const latestRunSummary = issue.runs.find((run) => run.summary?.trim())?.summary?.trim()
  if (latestRunSummary) {
    return latestRunSummary
  }
  for (let idx = issue.comments.length - 1; idx >= 0; idx -= 1) {
    const entry = issue.comments[idx]
    if (entry?.authorType === 'agent' && entry.body.trim()) {
      return entry.body.trim()
    }
  }
  if (issue.telemetry.statusText?.trim()) {
    return issue.telemetry.statusText.trim()
  }
  return issue.description.trim() || '已完成当前阶段工作，等待你审阅并决策。'
}

/** Aggregates all pending human-attention items (Issues + Approvals + Bot Needs-You), newest first. */
export function buildInboxAttentionItems({
  issues,
  pendingApprovals,
  needsYouItems
}: {
  issues: readonly OpcIssue[]
  pendingApprovals: readonly BotApprovalRecord[]
  needsYouItems: readonly BotInboxNeedsYouItem[]
}): OpcInboxAttentionItem[] {
  const items: OpcInboxAttentionItem[] = []

  for (const issue of issues) {
    if (!issue.needsHuman) {
      continue
    }
    items.push({
      kind: 'issue',
      key: `issue:${issue.id}`,
      updatedAt: issue.updatedAt,
      issue
    })
  }

  for (const record of pendingApprovals) {
    if (record.status !== 'pending') {
      continue
    }
    items.push({
      kind: 'approval',
      key: `approval:${record.id}`,
      updatedAt: record.createdAt,
      record
    })
  }

  for (const entry of needsYouItems) {
    items.push({
      kind: 'needs_you',
      key: `needs_you:${entry.hostId}:${entry.botId}:${entry.item.uid}`,
      updatedAt: entry.item.lastActivityAt,
      entry
    })
  }

  return items.sort((a, b) => b.updatedAt - a.updatedAt || a.key.localeCompare(b.key))
}

export function formatInboxItemMonoTag(item: OpcInboxAttentionItem): string {
  switch (item.kind) {
    case 'issue':
      return item.issue.id
    case 'approval':
      return item.record.kind === 'decision' ? 'DECISION' : 'APPROVAL'
    case 'needs_you':
      return formatBotItemNumber(item.entry.item.number)
  }
}
