import { useRef, useState } from 'react'
import { Brain, FileText, FolderOpen, History, Plus, ShieldCheck, Smile, X } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { BOT_MEMORY_ARCHIVE } from '../../../../../shared/bots/bot-memory-archive'
import { normalizeBotMemoryTopicFilename } from '../../../../../shared/bots/bot-agents-instructions'
import { createBotHomeTopicFile, type BotHome } from '../../settings/bots/bot-home-files'
import { useBotMemoryTopics } from '../../settings/bots/use-bot-memory-topics'
import { botErrorMessage } from '../bot-presentation'
import { botIdentityFileKey, type BotIdentityFileSelection } from './identity-workbench-types'

function FileRow({
  active,
  icon,
  label,
  mono = false,
  badge,
  onSelect
}: {
  active: boolean
  icon: React.ReactNode
  label: string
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
      {badge}
    </button>
  )
}

export function BotIdentityFileTree({
  home,
  selected,
  memoryCount,
  onSelect
}: {
  home: BotHome
  selected: BotIdentityFileSelection
  memoryCount: number | null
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

  return (
    <aside
      aria-label={t('bots.identity.files', 'Files')}
      className="flex flex-col gap-2 rounded-[10px] border border-border/70 bg-foreground/[0.025] p-2.5"
    >
      <div className="flex items-center justify-between px-1.5 py-0.5">
        <span className="text-xs font-semibold text-foreground">
          {t('bots.identity.files', 'Files')}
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
            <Button type="button" variant="ghost" size="xs" disabled={busy} onClick={cancelCreator}>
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

      <div className="flex flex-col gap-0.5">
        <FileRow
          active={selectedKey === 'agents'}
          icon={<ShieldCheck />}
          label={t('bots.identity.systemFileLabel', 'System')}
          onSelect={() => onSelect({ kind: 'agents' })}
        />
        <FileRow
          active={selectedKey === 'soul'}
          icon={<Smile />}
          label={t('bots.identity.soulFileLabel', 'Soul')}
          onSelect={() => onSelect({ kind: 'soul' })}
        />
        <FileRow
          active={selectedKey === 'memory'}
          icon={<Brain />}
          label={t('bots.identity.memoryFileLabel', 'Memory')}
          badge={
            memoryCount !== null ? (
              <Badge variant="referenceLabel">
                <span className="tabular-nums">{memoryCount}</span>
              </Badge>
            ) : undefined
          }
          onSelect={() => onSelect({ kind: 'memory' })}
        />
      </div>

      <div className="my-0.5 border-t border-border/60" />

      <div className="flex flex-col gap-0.5">
        <div className="flex items-center gap-1.5 px-2 py-0.5 text-2xs font-medium text-muted-foreground">
          <FolderOpen className="size-3" />
          <span>{t('bots.identity.topicFilesFolder', 'Topic files')}</span>
        </div>
        {listing === null ? (
          <p className="px-2 py-1 text-2xs text-muted-foreground">
            {t('bots.identity.loadingTopics', 'Loading…')}
          </p>
        ) : listing.topics.length === 0 && !listing.archive ? (
          <p className="px-2 py-1 text-2xs text-muted-foreground">
            {t('bots.identity.noTopics', 'No topic files yet.')}
          </p>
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
                  <Badge variant="referenceLabel">{t('bots.identity.archiveTag', 'Archive')}</Badge>
                }
                onSelect={() => onSelect({ kind: 'topic', fileName: BOT_MEMORY_ARCHIVE })}
              />
            ) : null}
          </>
        )}
      </div>
    </aside>
  )
}
