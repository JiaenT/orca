import { useState } from 'react'
import { Check, ExternalLink, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { replaceBotMemory } from '@/lib/bot-catalog'
import type { Bot } from '../../../../../shared/bot-types'
import {
  BOT_MEMORY_INDEX_LINE_CAP,
  countBotMemoryLines
} from '../../../../../shared/bot-memory-lines'
import { openBotHomeFileTab } from '../../settings/bots/bot-home-file-open'
import type { BotHome } from '../../settings/bots/bot-home-files'
import { BotFileChangedNotice } from '../../settings/bots/BotFileChangedNotice'
import { BotMemoryPanel } from '../../settings/bots/BotMemoryPanel'
import { useBotHomeFile } from '../../settings/bots/use-bot-home-file'
import { useSaveOnClose } from '../../settings/bots/use-save-on-close'
import { botErrorMessage } from '../bot-presentation'
import { CopyContentButton } from './BotIdentityToolbarControls'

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
  const [mode, setMode] = useState<'facts' | 'source'>('facts')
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
      <div className="flex min-h-[360px] items-center justify-center gap-2 rounded-[10px] border border-border/70 text-xs text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        {t('bots.settingsView.reading', 'Reading {{file}}…', { file: 'MEMORY.md' })}
      </div>
    )
  }

  const lineCount = countBotMemoryLines(disk)
  const openAsFileLabel = t('bots.settingsView.openAsFile', 'Open as file')

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-border/70 bg-foreground/[0.025] px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-foreground" title="MEMORY.md">
            {t('bots.identity.memoryFileLabel', 'Memory')}
          </span>
          <Badge variant="compactOutline">
            {t('bots.identity.managedByYou', 'Managed by you')}
          </Badge>
          <span className="text-2xs text-muted-foreground tabular-nums">
            {t('settings.bots.memoryLines', '{{count}} / {{cap}} lines', {
              count: lineCount,
              cap: BOT_MEMORY_INDEX_LINE_CAP
            })}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="inline-flex h-7 items-center rounded-md bg-foreground/[0.06] p-0.5 text-2xs">
            <button
              type="button"
              onClick={() => setMode('facts')}
              className={cn(
                'h-6 rounded-[5px] px-2 font-medium transition-colors',
                mode === 'facts'
                  ? 'bg-background text-foreground shadow-xs dark:bg-foreground/[0.14]'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {t('bots.identity.memoryFactsView', 'Facts')}
            </button>
            <button
              type="button"
              onClick={() => setMode('source')}
              className={cn(
                'h-6 rounded-[5px] px-2 font-medium transition-colors',
                mode === 'source'
                  ? 'bg-background text-foreground shadow-xs dark:bg-foreground/[0.14]'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {t('bots.identity.memorySourceView', 'Markdown')}
            </button>
          </div>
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
        <BotMemoryPanel
          bot={bot}
          file={{ ...file, disk }}
          defaultTab={defaultTab}
          onOpenAsFile={() => openBotHomeFileTab(bot, home, 'MEMORY.md')}
        />
      ) : (
        <div className="flex flex-1 flex-col gap-2">
          {changedOnDisk ? (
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
          ) : null}
          <div className="flex min-h-[360px] flex-1 flex-col overflow-hidden rounded-[10px] border border-border bg-background">
            <div className="flex items-center justify-between border-b border-border/60 px-3 py-1.5 text-2xs text-muted-foreground">
              <span>
                {t(
                  'bots.identity.memorySourceHint',
                  'Saves through Orca memory record so deleted lines stay forgotten.'
                )}
              </span>
              <div className="flex items-center gap-2">
                {saving ? (
                  <span className="inline-flex items-center gap-1">
                    <Loader2 className="size-3 animate-spin" />
                    {t('settings.bots.saving', 'Saving…')}
                  </span>
                ) : dirty ? (
                  <Button type="button" size="xs" onClick={() => void commitRaw(draft, disk)}>
                    {t('common.save', 'Save')}
                  </Button>
                ) : (
                  <span className="inline-flex items-center gap-1">
                    <Check className="size-3" />
                    {t('settings.bots.saved', 'Saved')}
                  </span>
                )}
              </div>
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
        </div>
      )}
    </div>
  )
}
