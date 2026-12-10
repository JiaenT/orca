import { BotAvatar } from '@/components/bots/BotAvatar'
import { OpcStatusIcon } from '@/components/opc/OpcStatusIcon'
import { formatUiShortTimeAgo } from '@/i18n/short-time-ago'
import { useIntlLocale, useTranslate, type Translate } from '@/i18n/use-translate'
import type { Bot } from '../../../../../shared/bot-types'
import { formatBotItemNumber, type BotItemStatus } from '../../../../../shared/bots/bot-items'
import type { BotItemBoardEntry } from '../../../../../shared/bots/bot-items-board'
import type { Repo } from '../../../../../shared/repository/repo-types'
import {
  OPC_BOARD_COLUMNS,
  boardColumnOfStatus,
  columnStatusIcon,
  resolveEntryRepoId,
  sortColumnEntries,
  type OpcBoardColumnId
} from './opc-task-presentation'

function listGroupLabel(t: Translate, group: OpcBoardColumnId | 'canceled'): string {
  switch (group) {
    case 'planned':
      return t('opc.tasks.colPlanned', 'Planned')
    case 'working':
      return t('opc.tasks.colWorking', 'In progress')
    case 'attention':
      return t('opc.tasks.colAttention', 'Needs attention')
    case 'done':
      return t('opc.tasks.colDone', 'Done')
    case 'canceled':
      return t('opc.tasks.statusCanceled', 'Canceled')
  }
}

export function OpcTaskListView({
  entries,
  botById,
  repos,
  repoNameById,
  includeCanceled,
  onSelectEntry
}: {
  entries: readonly BotItemBoardEntry[]
  botById: ReadonlyMap<string, Bot>
  repos: readonly Repo[]
  repoNameById: ReadonlyMap<string, string>
  includeCanceled: boolean
  onSelectEntry: (entry: BotItemBoardEntry) => void
}): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()

  const columnGroups: {
    id: OpcBoardColumnId | 'canceled'
    iconStatus: BotItemStatus
    items: BotItemBoardEntry[]
  }[] = OPC_BOARD_COLUMNS.map((column) => ({
    id: column,
    iconStatus: columnStatusIcon(column),
    items: sortColumnEntries(
      column,
      entries.filter((entry) => boardColumnOfStatus(entry.item.status) === column)
    )
  }))

  if (includeCanceled) {
    columnGroups.push({
      id: 'canceled',
      iconStatus: 'canceled',
      items: entries.filter((entry) => entry.item.status === 'canceled')
    })
  }

  const nonEmptyGroups = columnGroups.filter((group) => group.items.length > 0)

  if (nonEmptyGroups.length === 0) {
    return (
      <div
        data-opc-task-view="list"
        className="flex min-h-0 flex-1 flex-col items-center justify-center gap-1.5 px-6 text-center"
      >
        <div className="text-[13.5px] font-medium text-mc-fg">
          {t('opc.tasks.listEmptyTitle', 'No matching tasks')}
        </div>
        <p className="text-xs text-mc-fg-muted">
          {t('opc.tasks.listEmptyHint', 'Press C or click New task to assign work to an Agent.')}
        </p>
      </div>
    )
  }

  return (
    <div data-opc-task-view="list" className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto pb-4">
      {nonEmptyGroups.map((group) => (
        <section key={group.id} data-opc-list-group={group.id}>
          <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-mc-border bg-mc-surface-subtle px-5 py-2 text-xs font-medium text-mc-fg">
            <OpcStatusIcon status={group.iconStatus} size={14} />
            <span>{listGroupLabel(t, group.id)}</span>
            <span className="font-mono text-[11px] font-normal tabular-nums text-mc-fg-muted">
              {group.items.length}
            </span>
          </div>

          {group.items.map((entry) => {
            const { item } = entry
            const bot = botById.get(entry.botId)
            const repoId = resolveEntryRepoId(entry, repos)
            const repoName = repoId ? repoNameById.get(repoId) : (entry.groupName ?? undefined)
            const numLabel = formatBotItemNumber(item.number)

            return (
              <div
                key={item.uid}
                role="button"
                tabIndex={0}
                data-opc-list-row={item.uid}
                aria-label={`${numLabel} ${item.title}`}
                onClick={() => onSelectEntry(entry)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    onSelectEntry(entry)
                  }
                }}
                className="grid h-10 cursor-pointer grid-cols-[18px_52px_minmax(180px,1fr)_auto_auto_58px] items-center gap-3 border-b border-mc-border px-5 transition-colors outline-none hover:bg-mc-surface-hover focus-visible:bg-mc-surface-hover"
              >
                <OpcStatusIcon status={item.status} size={14} />
                <span className="font-mono text-[11px] tabular-nums text-mc-fg-muted">
                  {numLabel}
                </span>
                <span className="min-w-0 truncate text-[13px] text-mc-fg">{item.title}</span>
                <span className="max-w-[140px] truncate text-[11px] text-mc-fg-muted">
                  {repoName ?? ''}
                </span>
                <div className="flex items-center gap-1.5">
                  {bot ? (
                    <BotAvatar
                      bot={bot}
                      className="size-[18px] shrink-0 rounded-[5px] text-[9.5px]"
                    />
                  ) : null}
                  <span className="max-w-[96px] truncate text-xs text-mc-fg-secondary">
                    {entry.botName}
                  </span>
                </div>
                <span className="text-right font-mono text-[11px] whitespace-nowrap tabular-nums text-mc-fg-muted">
                  {formatUiShortTimeAgo(item.lastActivityAt, intlLocale)}
                </span>
              </div>
            )
          })}
        </section>
      ))}
    </div>
  )
}
