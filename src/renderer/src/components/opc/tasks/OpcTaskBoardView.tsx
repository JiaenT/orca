import { useState } from 'react'
import { MoreHorizontal, Plus, RefreshCw } from 'lucide-react'
import { OpcStatusIcon } from '@/components/opc/OpcStatusIcon'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { Bot } from '../../../../../shared/bot-types'
import type { BotItemBoardEntry } from '../../../../../shared/bots/bot-items-board'
import type { Repo } from '../../../../../shared/repository/repo-types'
import { OpcTaskCard } from './OpcTaskCard'
import {
  OPC_BOARD_COLUMNS,
  boardColumnOfStatus,
  columnStatusIcon,
  resolveEntryRepoId,
  sortColumnEntries,
  type OpcBoardColumnId
} from './opc-task-presentation'

function columnLabel(t: Translate, column: OpcBoardColumnId): string {
  switch (column) {
    case 'planned':
      return t('opc.tasks.colPlanned', 'Planned')
    case 'working':
      return t('opc.tasks.colWorking', 'In progress')
    case 'attention':
      return t('opc.tasks.colAttention', 'Needs attention')
    case 'done':
      return t('opc.tasks.colDone', 'Done')
  }
}

export function OpcTaskBoardView({
  entries,
  botById,
  repos,
  repoNameById,
  onSelectEntry,
  onMoveEntryToColumn,
  onQuickCreateInColumn,
  onRefresh
}: {
  entries: readonly BotItemBoardEntry[]
  botById: ReadonlyMap<string, Bot>
  repos: readonly Repo[]
  repoNameById: ReadonlyMap<string, string>
  onSelectEntry: (entry: BotItemBoardEntry) => void
  onMoveEntryToColumn: (uid: string, targetColumn: OpcBoardColumnId) => void
  onQuickCreateInColumn: (column: OpcBoardColumnId) => void
  onRefresh: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [dragOverColumn, setDragOverColumn] = useState<OpcBoardColumnId | null>(null)

  return (
    <div
      data-opc-task-view="board"
      className="scrollbar-sleek flex min-h-0 flex-1 gap-4 overflow-x-auto overflow-y-hidden px-5 py-4"
    >
      {OPC_BOARD_COLUMNS.map((column) => {
        const label = columnLabel(t, column)
        const columnEntries = sortColumnEntries(
          column,
          entries.filter((entry) => boardColumnOfStatus(entry.item.status) === column)
        )
        const isDragOver = dragOverColumn === column

        return (
          <section
            key={column}
            data-opc-board-column={column}
            aria-label={label}
            onDragOver={(event) => {
              event.preventDefault()
              event.dataTransfer.dropEffect = 'move'
              if (dragOverColumn !== column) {
                setDragOverColumn(column)
              }
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                setDragOverColumn((prev) => (prev === column ? null : prev))
              }
            }}
            onDrop={(event) => {
              event.preventDefault()
              setDragOverColumn(null)
              const uid = event.dataTransfer.getData('text/plain')
              if (uid) {
                onMoveEntryToColumn(uid, column)
              }
            }}
            className={cn(
              'flex min-h-0 w-[308px] shrink-0 flex-col rounded-xl bg-mc-surface-subtle transition-colors',
              isDragOver && 'bg-mc-surface-hover ring-2 ring-mc-border-strong'
            )}
          >
            <div className="flex shrink-0 items-center justify-between px-3.5 pt-3 pb-2.5">
              <div className="flex items-center gap-2 text-[12.5px] font-medium text-mc-fg">
                <OpcStatusIcon status={columnStatusIcon(column)} size={14} />
                <span>{label}</span>
                <span className="font-mono text-xs font-normal tabular-nums text-mc-fg-muted">
                  {columnEntries.length}
                </span>
              </div>

              <div className="flex items-center gap-0.5">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost-muted"
                      size="icon-xs"
                      aria-label={t('opc.tasks.columnActionsAria', 'Column actions for {{label}}', {
                        label
                      })}
                    >
                      <MoreHorizontal aria-hidden />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => onQuickCreateInColumn(column)}>
                      <Plus className="size-3.5" aria-hidden />
                      <span>{t('opc.tasks.newInColumn', 'New task here')}</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={onRefresh}>
                      <RefreshCw className="size-3.5" aria-hidden />
                      <span>{t('opc.tasks.refreshAria', 'Refresh tasks')}</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                {column !== 'done' ? (
                  <Button
                    type="button"
                    variant="ghost-muted"
                    size="icon-xs"
                    aria-label={t('opc.tasks.addInColumnAria', 'Create task in {{label}}', {
                      label
                    })}
                    title={t('opc.tasks.addInColumnAria', 'Create task in {{label}}', { label })}
                    onClick={() => onQuickCreateInColumn(column)}
                  >
                    <Plus aria-hidden />
                  </Button>
                ) : null}
              </div>
            </div>

            <div className="scrollbar-sleek flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2.5 pt-0.5 pb-3">
              {columnEntries.length === 0 ? (
                <div
                  data-opc-column-empty={column}
                  className="mt-8 text-center text-xs text-mc-fg-muted"
                >
                  {t('opc.tasks.noTasks', 'No tasks')}
                </div>
              ) : (
                columnEntries.map((entry) => {
                  const repoId = resolveEntryRepoId(entry, repos)
                  const repoName = repoId ? repoNameById.get(repoId) : undefined
                  return (
                    <OpcTaskCard
                      key={entry.item.uid}
                      entry={entry}
                      bot={botById.get(entry.botId)}
                      repoName={repoName}
                      onSelect={onSelectEntry}
                    />
                  )
                })
              )}
            </div>
          </section>
        )
      })}
    </div>
  )
}
