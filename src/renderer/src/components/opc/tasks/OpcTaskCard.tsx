import { useState } from 'react'
import { GitBranch } from 'lucide-react'
import { BotAvatar } from '@/components/bots/BotAvatar'
import { OpcStatusIcon } from '@/components/opc/OpcStatusIcon'
import { formatUiShortTimeAgo } from '@/i18n/short-time-ago'
import { useIntlLocale } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { Bot } from '../../../../../shared/bot-types'
import { formatBotItemNumber } from '../../../../../shared/bots/bot-items'
import type { BotItemBoardEntry } from '../../../../../shared/bots/bot-items-board'

export function OpcTaskCard({
  entry,
  bot,
  repoName,
  onSelect
}: {
  entry: BotItemBoardEntry
  bot?: Bot
  repoName?: string
  onSelect: (entry: BotItemBoardEntry) => void
}): React.JSX.Element {
  const intlLocale = useIntlLocale()
  const [dragging, setDragging] = useState(false)
  const { item } = entry
  const numLabel = formatBotItemNumber(item.number)
  const snippet =
    item.question?.gist || item.wait?.text || (item.status === 'canceled' ? item.closeNote : null)

  return (
    <article
      draggable
      tabIndex={0}
      role="button"
      aria-label={`${numLabel} ${item.title}`}
      data-opc-item-card={item.uid}
      data-opc-item-status={item.status}
      onClick={() => onSelect(entry)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onSelect(entry)
        }
      }}
      onDragStart={(event) => {
        event.dataTransfer.setData('text/plain', item.uid)
        event.dataTransfer.effectAllowed = 'move'
        setDragging(true)
      }}
      onDragEnd={() => setDragging(false)}
      className={cn(
        'flex cursor-pointer flex-col gap-2 rounded-[10px] border border-mc-border/75 bg-mc-surface px-3.5 py-3 shadow-mc-card transition-colors outline-none hover:border-mc-border-strong focus-visible:ring-2 focus-visible:ring-ring',
        dragging && 'opacity-50'
      )}
    >
      <div className="flex items-start gap-2">
        <span className="mt-0.5 shrink-0">
          <OpcStatusIcon status={item.status} size={14} />
        </span>
        <div className="line-clamp-2 min-w-0 flex-1 text-[13px] leading-[1.45] font-medium text-mc-fg">
          {item.title}
        </div>
      </div>

      {snippet ? <p className="truncate text-[11.5px] text-mc-fg-secondary">{snippet}</p> : null}

      <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-mc-fg-muted">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="font-mono tabular-nums">{numLabel}</span>
          {repoName ? <span className="truncate">· {repoName}</span> : null}
          {entry.worktreeId ? <GitBranch className="size-3 shrink-0" aria-hidden /> : null}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {bot ? (
            <BotAvatar bot={bot} className="size-[18px] shrink-0 rounded-[5px] text-[9.5px]" />
          ) : null}
          <span className="font-mono tabular-nums">
            {formatUiShortTimeAgo(item.lastActivityAt, intlLocale)}
          </span>
        </div>
      </div>
    </article>
  )
}
