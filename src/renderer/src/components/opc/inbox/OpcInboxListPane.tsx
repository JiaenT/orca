import { formatUiShortTimeAgo } from '@/i18n/short-time-ago'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { formatInboxItemMonoTag, type OpcInboxAttentionItem } from './opc-inbox-items'

function resolveRowAgentName(item: OpcInboxAttentionItem): string {
  return item.kind === 'approval' ? item.record.requesterBotName : item.entry.botName
}

function resolveRowTitle(item: OpcInboxAttentionItem): string {
  return item.kind === 'approval' ? item.record.title : item.entry.item.title
}

function resolveRowSummary(item: OpcInboxAttentionItem): string {
  if (item.kind === 'approval') {
    return item.record.summary || item.record.title
  }
  return (
    item.entry.item.question?.gist ||
    item.entry.item.question?.text ||
    item.entry.item.description ||
    ''
  )
}

export function OpcInboxListPane({
  items,
  activeKey,
  onSelect
}: {
  items: readonly OpcInboxAttentionItem[]
  activeKey: string | null
  onSelect: (key: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()

  return (
    <div
      role="listbox"
      aria-label={t('opc.inbox.pendingListAria', 'Pending items')}
      data-opc-inbox-list=""
      className="scrollbar-sleek w-[310px] shrink-0 overflow-y-auto border-r border-mc-border"
    >
      {items.map((item) => {
        const selected = activeKey === item.key
        const monoTag = formatInboxItemMonoTag(item)
        const agentName = resolveRowAgentName(item)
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
