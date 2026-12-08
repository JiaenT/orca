import { useState } from 'react'
import { Check, ExternalLink, Loader2, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useConfirmationDialog } from '@/components/dismiss/confirmation/confirmation-dialog-context'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { Bot } from '../../../../../shared/bot-types'
import { BOT_MEMORY_ARCHIVE } from '../../../../../shared/bots/bot-memory-archive'
import { openBotHomeFileTab } from '../../settings/bots/bot-home-file-open'
import { deleteBotHomeTopicFile, type BotHome } from '../../settings/bots/bot-home-files'
import { BotFileChangedNotice } from '../../settings/bots/BotFileChangedNotice'
import { BotSoulPreview } from '../../settings/bots/BotSoulPreview'
import { useBotHomeFile } from '../../settings/bots/use-bot-home-file'
import { useSaveOnClose } from '../../settings/bots/use-save-on-close'
import { botErrorMessage } from '../bot-presentation'
import { CopyContentButton } from './BotIdentityToolbarControls'

export function BotTopicFilePane({
  bot,
  home,
  fileName,
  onDeleted
}: {
  bot: Bot
  home: BotHome
  fileName: string
  onDeleted: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const confirm = useConfirmationDialog()
  const relativePath = `memory/${fileName}`
  const file = useBotHomeFile(home, relativePath)
  const [edited, setEdited] = useState<{ disk: string; text: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [mode, setMode] = useState<'read' | 'edit'>('edit')
  const isArchive = fileName === BOT_MEMORY_ARCHIVE

  const disk = file.disk ?? ''
  const draft = edited ? edited.text : disk
  const dirty = edited !== null && edited.text !== disk
  const changedOnDisk = edited !== null && edited.disk !== disk && dirty

  const save = async (next: string, baseline = disk): Promise<void> => {
    if (next === baseline) {
      setEdited(null)
      return
    }
    setSaving(true)
    const result = await file.write(next, baseline)
    setSaving(false)
    if (result === 'saved') {
      setEdited(null)
    }
  }

  useSaveOnClose(
    dirty && !changedOnDisk && file.disk !== null ? () => void save(draft, disk) : null
  )

  const handleDelete = async (): Promise<void> => {
    const ok = await confirm({
      title: t('bots.identity.deleteTopicTitle', 'Delete {{file}}?', { file: relativePath }),
      description: t(
        'bots.identity.deleteTopicDetail',
        'Removes this topic memory file from the bot home folder.'
      ),
      confirmLabel: t('common.delete', 'Delete'),
      cancelLabel: t('common.cancel', 'Cancel')
    })
    if (!ok) {
      return
    }
    try {
      await deleteBotHomeTopicFile(home, fileName)
      onDeleted()
    } catch (error) {
      toast.error(botErrorMessage(error))
    }
  }

  if (file.disk === null) {
    return (
      <div className="flex min-h-[360px] items-center justify-center gap-2 rounded-[10px] border border-border/70 text-xs text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        {t('bots.settingsView.reading', 'Reading {{file}}…', { file: relativePath })}
      </div>
    )
  }

  const openAsFileLabel = t('bots.settingsView.openAsFile', 'Open as file')
  const deleteLabel = t('bots.identity.deleteTopic', 'Delete topic file')

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2.5">
      {changedOnDisk ? (
        <BotFileChangedNotice
          fileName={relativePath}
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
                onClick={() => void save(draft, disk)}
              >
                {t('settings.bots.keepMine', 'Keep mine')}
              </Button>
            </>
          }
        />
      ) : null}

      <div className="flex min-h-[420px] flex-1 flex-col overflow-hidden rounded-[10px] border border-border bg-background">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 px-3 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <code className="truncate font-mono text-xs font-medium text-foreground">
              {relativePath}
            </code>
            <Badge variant="compactOutline">
              {isArchive
                ? t('bots.identity.archiveTag', 'Archive')
                : t('bots.identity.managedByYou', 'Managed by you')}
            </Badge>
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
          </div>

          <div className="flex items-center gap-1.5">
            <div className="inline-flex h-7 items-center rounded-md bg-foreground/[0.06] p-0.5 text-2xs">
              <button
                type="button"
                onClick={() => setMode('read')}
                className={cn(
                  'h-6 rounded-[5px] px-2 font-medium transition-colors',
                  mode === 'read'
                    ? 'bg-background text-foreground shadow-xs dark:bg-foreground/[0.14]'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {t('settings.bots.soulRead', 'Read')}
              </button>
              <button
                type="button"
                onClick={() => setMode('edit')}
                className={cn(
                  'h-6 rounded-[5px] px-2 font-medium transition-colors',
                  mode === 'edit'
                    ? 'bg-background text-foreground shadow-xs dark:bg-foreground/[0.14]'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {t('settings.bots.soulEdit', 'Edit')}
              </button>
            </div>
            {dirty ? (
              <Button
                type="button"
                size="xs"
                disabled={saving}
                onClick={() => void save(draft, disk)}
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
                  onClick={() => openBotHomeFileTab(bot, home, relativePath)}
                >
                  <ExternalLink className="size-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="top" sideOffset={4}>
                {openAsFileLabel}
              </TooltipContent>
            </Tooltip>
            {!isArchive ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost-destructive"
                    size="icon-xs"
                    aria-label={deleteLabel}
                    onClick={() => void handleDelete()}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top" sideOffset={4}>
                  {deleteLabel}
                </TooltipContent>
              </Tooltip>
            ) : null}
          </div>
        </div>

        {mode === 'read' ? (
          <div
            className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto p-4"
            onDoubleClick={() => setMode('edit')}
          >
            <BotSoulPreview content={draft} />
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 p-3.5">
            <Textarea
              variant="composite"
              value={draft}
              rows={15}
              aria-label={relativePath}
              className="min-h-64 flex-1"
              onChange={(event) =>
                setEdited((prev) => ({ disk: prev?.disk ?? disk, text: event.target.value }))
              }
              onKeyDown={(event) => {
                if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
                  event.preventDefault()
                  void save(draft, disk)
                }
              }}
              onBlur={() => {
                if (dirty && !changedOnDisk && !saving) {
                  void save(draft, disk)
                }
              }}
            />
          </div>
        )}
      </div>
    </div>
  )
}
