import type { BotApprovalRecord, BotInboxNeedsYouItem } from '../../../../../shared/bots/bot-group'
import { formatBotItemNumber } from '../../../../../shared/bots/bot-items'

export type OpcInboxAttentionItem =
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

/** Aggregates pending approvals and native Bot Needs-You items, newest first. */
export function buildInboxAttentionItems({
  pendingApprovals,
  needsYouItems
}: {
  pendingApprovals: readonly BotApprovalRecord[]
  needsYouItems: readonly BotInboxNeedsYouItem[]
}): OpcInboxAttentionItem[] {
  const items: OpcInboxAttentionItem[] = []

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
    case 'approval':
      return item.record.kind === 'decision' ? 'DECISION' : 'APPROVAL'
    case 'needs_you':
      return formatBotItemNumber(item.entry.item.number)
  }
}
