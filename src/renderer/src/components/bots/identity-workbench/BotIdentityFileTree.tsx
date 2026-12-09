import { useRef, useState } from 'react'
import {
  ArrowUpRight,
  Brain,
  FileText,
  FolderOpen,
  History,
  Plus,
  ShieldCheck,
  Smile,
  X
} from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { Bot } from '../../../../../shared/bot-types'
import { BOT_MEMORY_ARCHIVE } from '../../../../../shared/bots/bot-memory-archive'
import { normalizeBotMemoryTopicFilename } from '../../../../../shared/bots/bot-agents-instructions'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import { createBotHomeTopicFile, type BotHome } from '../../settings/bots/bot-home-files'
import { useBotMemoryTopics } from '../../settings/bots/use-bot-memory-topics'
import { botErrorMessage, botFolderDisplay } from '../bot-presentation'
import { botIdentityFileKey, type BotIdentityFileSelection } from './identity-workbench-types'

function FileRow({
  active,
  icon,
  label,
  meta,
  mono = false,
  badge,
  onSelect
}: {
  active: boolean
  icon: React.ReactNode
  label: string
  meta?: string
  mono?: boolean
  badge?: React.ReactNode
  onSelect: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'flex w-full min-w-0 items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[13px] transition-colors outline-none',
        'focus-visible:ring-2 focus-visible:ring-ring',
        active
          ? 'bg-background font-medium text-foreground shadow-xs dark:bg-foreground/[0.12] dark:shadow-none'
          : 'text-foreground/80 hover:bg-foreground/[0.045] hover:text-foreground'
      )}
    >
      <span className="flex shrink-0 items-center text-muted-foreground [&_svg]:size-3.5">
        {icon}
      </span>
      <span className={cn('min-w-0 flex-1 truncate', mono ? 'font-mono text-xs' : null)}>
        {label}
      </span>
      {meta ? (
        <span className="shrink-0 font-mono text-2xs text-muted-foreground/75">{meta}</span>
      ) : null}
      {badge}
    </button>
  )
}

export function BotIdentityFileTree({
  bot,
  home,
  selected,
  onSelect
}: {
  bot: Bot
  home: BotHome
  selected: BotIdentityFileSelection
  onSelect: (next: BotIdentityFileSelection) => void
}): React.JSX.Element {
  const t = useTranslate()
  const listing = useBotMemoryTopics(home)
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [createError, setCreateError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const selectedKey = botIdentityFileKey(selected)

  const openCreator = (): void => {
    setCreating(true)
    setCreateError(null)
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  const cancelCreator = (): void => {
    setCreating(false)
    setNewName('')
    setCreateError(null)
  }

  const submitCreator = async (): Promise<void> => {
    if (busy) {
      return
    }
    const normalized = normalizeBotMemoryTopicFilename(newName)
    if (!normalized) {
      setCreateError(
        t('bots.identity.invalidTopicName', 'Use lowercase letters, numbers, "-" or "_".')
      )
      return
    }
    setBusy(true)
    setCreateError(null)
    try {
      const { fileName } = await createBotHomeTopicFile(home, normalized)
      cancelCreator()
      onSelect({ kind: 'topic', fileName })
    } catch (error) {
      const message = botErrorMessage(error)
      setCreateError(message)
      toast.error(message)
    } finally {
      setBusy(false)
    }
  }

  const folderDisplay = `${botFolderDisplay(bot.folder)}/`
  const copyFolderLabel = t('bots.settingsView.copyPath', 'Copy path')
  const openFolderLabel = t('bots.identity.openFolder', 'Open folder')

  const copyFolderPath = (): void => {
    window.api.ui.writeClipboardText(home.folderPath)
    toast.success(t('bots.settingsView.pathCopied', 'Path copied'))
  }

  return (
    <aside
      aria-label={t('bots.identity.files', 'Files')}
      className="flex flex-col overflow-hidden rounded-[10px] border border-border/70 bg-foreground/[0.025]"
    >
      <div className="flex flex-col gap-0.5 p-2.5">
        <FileRow
          active={selectedKey === 'agents'}
          icon={<ShieldCheck />}
          label={t('bots.identity.systemFileLabel', 'System')}
          meta="AGENTS.md"
          onSelect={() => onSelect({ kind: 'agents' })}
        />
        <FileRow
          active={selectedKey === 'soul'}
          icon={<Smile />}
          label={t('bots.identity.soulFileLabel', 'Soul')}
          meta="SOUL.md"
          onSelect={() => onSelect({ kind: 'soul' })}
        />
        <FileRow
          active={selectedKey === 'memory'}
          icon={<Brain />}
          label={t('bots.identity.memoryFileLabel', 'Memory')}
          meta="MEMORY.md"
          onSelect={() => onSelect({ kind: 'memory' })}
        />

        <div className="mt-0.5 ml-[18px] flex flex-col gap-1 border-l border-border/70 pl-2.5">
          <div className="flex items-center justify-between gap-1 py-0.5">
            <span className="inline-flex min-w-0 items-center gap-1.5 text-2xs font-medium text-muted-foreground">
              <FolderOpen className="size-3 shrink-0" />
              <span className="truncate font-mono">memory/</span>
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={t('bots.identity.newTopicFile', 'New memory topic file')}
              title={t('bots.identity.newTopicFile', 'New memory topic file')}
              onClick={creating ? cancelCreator : openCreator}
            >
              {creating ? <X className="size-3.5" /> : <Plus className="size-3.5" />}
            </Button>
          </div>

          {creating ? (
            <div className="flex flex-col gap-1.5 rounded-md border border-border bg-background p-2">
              <Input
                ref={inputRef}
                density="compact"
                variant="code"
                value={newName}
                disabled={busy}
                aria-label={t('bots.identity.topicNameInput', 'Memory topic filename')}
                placeholder="api-rules.md"
                onChange={(event) => {
                  setNewName(event.target.value)
                  setCreateError(null)
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    void submitCreator()
                  } else if (event.key === 'Escape') {
                    event.stopPropagation()
                    cancelCreator()
                  }
                }}
              />
              {createError ? <p className="text-2xs text-destructive">{createError}</p> : null}
              <div className="flex items-center justify-end gap-1.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  disabled={busy}
                  onClick={cancelCreator}
                >
                  {t('common.cancel', 'Cancel')}
                </Button>
                <Button
                  type="button"
                  size="xs"
                  disabled={busy || newName.trim() === ''}
                  onClick={() => void submitCreator()}
                >
                  {t('bots.identity.createTopic', 'Create')}
                </Button>
              </div>
            </div>
          ) : null}

          <div className="ml-1.5 flex flex-col gap-0.5 border-l border-border/50 pl-2">
            {listing === null ? (
              <p className="px-1 py-1 text-2xs text-muted-foreground">
                {t('bots.identity.loadingTopics', 'Loading…')}
              </p>
            ) : listing.topics.length === 0 && !listing.archive ? (
              creating ? null : (
                <div className="flex flex-col items-start gap-1.5 px-1 py-1">
                  <p className="text-2xs leading-4 text-muted-foreground">
                    {t(
                      'bots.identity.memoryTreeEmptyHint',
                      'Short facts live in MEMORY.md; longer notes go in memory/*.md'
                    )}
                  </p>
                  <Button type="button" variant="outline" size="xs" onClick={openCreator}>
                    <Plus className="size-3" />
                    {t('bots.identity.newNote', 'New note')}
                  </Button>
                </div>
              )
            ) : (
              <>
                {listing.topics.map((name) => (
                  <FileRow
                    key={name}
                    active={selectedKey === `topic:${name}`}
                    icon={<FileText />}
                    label={name}
                    mono
                    onSelect={() => onSelect({ kind: 'topic', fileName: name })}
                  />
                ))}
                {listing.archive ? (
                  <FileRow
                    active={selectedKey === `topic:${BOT_MEMORY_ARCHIVE}`}
                    icon={<History />}
                    label={BOT_MEMORY_ARCHIVE}
                    mono
                    badge={
                      <Badge variant="referenceLabel">
                        {t('bots.identity.archiveTag', 'Archive')}
                      </Badge>
                    }
                    onSelect={() => onSelect({ kind: 'topic', fileName: BOT_MEMORY_ARCHIVE })}
                  />
                ) : null}
              </>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-1.5 border-t border-border/60 px-2.5 py-2">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={copyFolderPath}
              aria-label={`${copyFolderLabel}: ${home.folderPath}`}
              className="min-w-0 flex-1 truncate rounded-sm text-left font-mono text-[11px] text-muted-foreground/80 transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              {folderDisplay}
            </button>
          </TooltipTrigger>
          <TooltipContent side="top" sideOffset={4}>
            {`${copyFolderLabel}: ${home.folderPath}`}
          </TooltipContent>
        </Tooltip>
        {bot.hostId === LOCAL_EXECUTION_HOST_ID ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="muted-field-icon"
                size="icon-xs"
                aria-label={openFolderLabel}
                onClick={() =>
                  void window.api.shell.openPath(home.folderPath, LOCAL_EXECUTION_HOST_ID)
                }
              >
                <ArrowUpRight className="size-3" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top" sideOffset={4}>
              {openFolderLabel}
            </TooltipContent>
          </Tooltip>
        ) : null}
      </div>
    </aside>
  )
}
