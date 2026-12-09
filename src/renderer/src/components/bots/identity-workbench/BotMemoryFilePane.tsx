import { useState } from 'react'
import { Check, ExternalLink, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { replaceBotMemory } from '@/lib/bot-catalog'
import type { Bot } from '../../../../../shared/bot-types'
import {
  BOT_MEMORY_INDEX_LINE_CAP,
  countBotMemoryLines,
  parseBotMemoryFacts
} from '../../../../../shared/bot-memory-lines'
import { openBotHomeFileTab } from '../../settings/bots/bot-home-file-open'
import type { BotHome } from '../../settings/bots/bot-home-files'
import { BotFileChangedNotice } from '../../settings/bots/BotFileChangedNotice'
import { BotMemoryHistory } from '../../settings/bots/BotMemoryHistory'
import { BotMemoryList } from '../../settings/bots/BotMemoryList'
import { useBotMemoryActions } from '../../settings/bots/BotMemoryPanel'
import { useBotHomeFile } from '../../settings/bots/use-bot-home-file'
import { useSaveOnClose } from '../../settings/bots/use-save-on-close'
import { botErrorMessage } from '../bot-presentation'
import { CopyContentButton } from './BotIdentityToolbarControls'

type MemoryViewMode = 'facts' | 'history' | 'source'

export function BotMemoryFilePane({
  bot,
  home,
  defaultTab = 'facts'
}: {
  bot: Bot
  home: BotHome
  defaultTab?: 'facts' | 'history'
}): React.JSX.Element {
  const t = useTranslate()
  const file = useBotHomeFile(home, 'MEMORY.md')
  const { edits, load, undo } = useBotMemoryActions(bot)
  const [mode, setMode] = useState<MemoryViewMode>(defaultTab === 'history' ? 'history' : 'facts')
  const [edited, setEdited] = useState<{ disk: string; text: string } | null>(null)
  const [saving, setSaving] = useState(false)

  const disk = file.disk ?? ''
  const draft = edited ? edited.text : disk
  const dirty = edited !== null && edited.text !== disk
  const changedOnDisk = edited !== null && edited.disk !== disk && dirty

  const commitRaw = async (nextText: string, expected = disk): Promise<void> => {
    setSaving(true)
    try {
      await replaceBotMemory(bot, nextText, expected)
      setEdited(null)
      await file.refresh()
    } catch (error) {
      toast.error(botErrorMessage(error))
      await file.refresh()
    } finally {
      setSaving(false)
    }
  }

  useSaveOnClose(
    mode === 'source' && dirty && !changedOnDisk && file.disk !== null
      ? () => void commitRaw(draft, disk)
      : null
  )

  if (file.disk === null) {
    return (
      <div className="flex min-h-[420px] items-center justify-center gap-2 rounded-[10px] border border-border/70 text-xs text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        {t('bots.settingsView.reading', 'Reading {{file}}…', { file: 'MEMORY.md' })}
      </div>
    )
  }

  const factCount = parseBotMemoryFacts(disk).length
  const lineCount = countBotMemoryLines(disk)
  const openAsFileLabel = t('bots.settingsView.openAsFile', 'Open as file')
  const modes: { id: MemoryViewMode; label: string }[] = [
    { id: 'facts', label: t('bots.identity.memoryFactsView', 'Facts') },
    { id: 'history', label: t('bots.identity.memoryHistoryView', 'History') },
    { id: 'source', label: t('bots.identity.memorySourceView', 'Markdown') }
  ]

  return (
    <div className="flex min-h-[420px] flex-1 flex-col overflow-hidden rounded-[10px] border border-border bg-background">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="text-xs font-semibold text-foreground" title="MEMORY.md">
            {t('bots.identity.memoryFileLabel', 'Memory')}
          </span>
          <span className="font-mono text-2xs text-muted-foreground/75">MEMORY.md</span>
          {mode === 'source' ? (
            <>
              <span className="text-2xs text-muted-foreground tabular-nums">
                {t('settings.bots.memoryLines', '{{count}} / {{cap}} lines', {
                  count: lineCount,
                  cap: BOT_MEMORY_INDEX_LINE_CAP
                })}
              </span>
              <span className="inline-flex items-center gap-1 text-2xs text-muted-foreground">
                {saving ? (
                  <>
                    <Loader2 className="size-3 animate-spin" />
                    {t('settings.bots.saving', 'Saving…')}
                  </>
                ) : dirty ? (
                  t('settings.bots.unsaved', 'Unsaved')
                ) : (
                  <>
                    <Check className="size-3" />
                    {t('settings.bots.saved', 'Saved')}
                  </>
                )}
              </span>
            </>
          ) : (
            <span className="text-2xs text-muted-foreground tabular-nums">
              {t('bots.identity.memoryFactCount', '{{count}} facts', {
                count: factCount,
                defaultValue_one: '{{count}} fact'
              })}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <div className="inline-flex h-7 items-center rounded-md bg-foreground/[0.06] p-0.5 text-2xs">
            {modes.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMode(tab.id)}
                className={cn(
                  'h-6 rounded-[5px] px-2 font-medium transition-colors',
                  mode === tab.id
                    ? 'bg-background text-foreground shadow-xs dark:bg-foreground/[0.14]'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
          {mode === 'source' && dirty ? (
            <Button
              type="button"
              size="xs"
              disabled={saving}
              onClick={() => void commitRaw(draft, disk)}
            >
              {t('common.save', 'Save')}
            </Button>
          ) : null}
          <CopyContentButton text={draft} label={t('bots.identity.copyContent', 'Copy')} />
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="muted-field-icon"
                size="icon-xs"
                aria-label={openAsFileLabel}
                onClick={() => openBotHomeFileTab(bot, home, 'MEMORY.md')}
              >
                <ExternalLink className="size-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top" sideOffset={4}>
              {openAsFileLabel}
            </TooltipContent>
          </Tooltip>
        </div>
      </div>

      {mode === 'facts' ? (
        <div className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto p-3.5">
          <BotMemoryList file={{ ...file, disk }} edits={edits} hideFileHeader />
        </div>
      ) : null}

      {mode === 'history' ? (
        <div className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto p-3.5">
          <BotMemoryHistory load={load} undo={undo} version={disk} onChanged={file.refresh} />
        </div>
      ) : null}

      {mode === 'source' ? (
        <div className="flex min-h-0 flex-1 flex-col">
          {changedOnDisk ? (
            <div className="p-3 pb-0">
              <BotFileChangedNotice
                fileName="MEMORY.md"
                actions={
                  <>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      disabled={saving}
                      onClick={() => setEdited(null)}
                    >
                      {t('settings.bots.useTheirs', 'Use theirs')}
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      disabled={saving}
                      onClick={() => void commitRaw(draft, disk)}
                    >
                      {t('settings.bots.keepMine', 'Keep mine')}
                    </Button>
                  </>
                }
              />
            </div>
          ) : null}
          <div className="border-b border-border/50 bg-foreground/[0.02] px-3 py-1.5 text-2xs text-muted-foreground">
            {t(
              'bots.identity.memorySourceHint',
              'Saves through Orca memory record so deleted lines stay forgotten.'
            )}
          </div>
          <div className="flex min-h-0 flex-1 p-3.5">
            <Textarea
              variant="composite"
              value={draft}
              rows={15}
              aria-label="MEMORY.md"
              className="min-h-64 flex-1"
              onChange={(event) =>
                setEdited((prev) => ({ disk: prev?.disk ?? disk, text: event.target.value }))
              }
              onKeyDown={(event) => {
                if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
                  event.preventDefault()
                  void commitRaw(draft, disk)
                }
              }}
            />
          </div>
        </div>
      ) : null}
    </div>
  )
}
