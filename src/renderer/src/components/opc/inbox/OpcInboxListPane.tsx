import { formatUiShortTimeAgo } from '@/i18n/short-time-ago'
import { useIntlLocale } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { Bot } from '../../../../../shared/bot-types'
import { resolveAssigneeDisplayName } from '../tasks/opc-task-presentation'
import {
  formatInboxItemMonoTag,
  resolveIssueInboxSummary,
  type OpcInboxAttentionItem
} from './opc-inbox-items'

function resolveRowAgentName(item: OpcInboxAttentionItem, bots: readonly Bot[]): string {
  switch (item.kind) {
    case 'issue':
      return resolveAssigneeDisplayName(item.issue, bots)
    case 'approval':
      return item.record.requesterBotName
    case 'needs_you':
      return item.entry.botName
  }
}

function resolveRowTitle(item: OpcInboxAttentionItem): string {
  switch (item.kind) {
    case 'issue':
      return item.issue.title
    case 'approval':
      return item.record.title
    case 'needs_you':
      return item.entry.item.title
  }
}

function resolveRowSummary(item: OpcInboxAttentionItem): string {
  switch (item.kind) {
    case 'issue':
      return resolveIssueInboxSummary(item.issue)
    case 'approval':
      return item.record.summary || item.record.title
    case 'needs_you':
      return (
        item.entry.item.question?.gist ||
        item.entry.item.question?.text ||
        item.entry.item.description ||
        ''
      )
  }
}

export function OpcInboxListPane({
  items,
  activeKey,
  bots,
  onSelect
}: {
  items: readonly OpcInboxAttentionItem[]
  activeKey: string | null
  bots: readonly Bot[]
  onSelect: (key: string) => void
}): React.JSX.Element {
  const intlLocale = useIntlLocale()

  return (
    <div
      role="listbox"
      aria-label="待处理事项列表"
      data-opc-inbox-list=""
      className="scrollbar-sleek w-[310px] shrink-0 overflow-y-auto border-r border-mc-border"
    >
      {items.map((item) => {
        const selected = activeKey === item.key
        const monoTag = formatInboxItemMonoTag(item)
        const agentName = resolveRowAgentName(item, bots)
        const title = resolveRowTitle(item)
        const summary = resolveRowSummary(item)

        return (
          <div
            key={item.key}
            role="option"
            tabIndex={0}
            aria-selected={selected}
            data-opc-inbox-item={item.key}
            data-opc-inbox-item-kind={item.kind}
            onClick={() => onSelect(item.key)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                onSelect(item.key)
              }
            }}
            className={cn(
              'flex cursor-pointer flex-col gap-1.5 border-b border-mc-border px-3.5 py-3 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
              selected ? 'bg-mc-surface-selected' : 'bg-transparent hover:bg-mc-surface-hover'
            )}
          >
            <div className="flex items-center justify-between gap-2 text-[11px] text-mc-fg-muted">
              <span className="min-w-0 truncate font-mono tabular-nums">
                {monoTag} · {agentName}
              </span>
              <span className="shrink-0 font-mono tabular-nums">
                {formatUiShortTimeAgo(item.updatedAt, intlLocale)}
              </span>
            </div>
            <div className="truncate text-[12.5px] font-medium text-mc-fg">{title}</div>
            {summary ? (
              <div className="line-clamp-2 text-[11.5px] leading-snug text-mc-fg-secondary">
                {summary}
              </div>
            ) : null}
          </div>
        )
      })}
    </div>
  )
}
