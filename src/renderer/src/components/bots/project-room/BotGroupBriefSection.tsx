import { useState } from 'react'
import { ArrowUpRight, FolderGit2, Pencil, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import { callBotRpc } from '@/lib/bot-hosts'
import { refreshBotGroups } from '@/lib/bot-group-list'
import { useAppStore } from '@/store'
import { selectWorktreesByRepo } from '@/store/workspaces/catalog/workspace-record-fields'
import { createNonSecureContextUuid as createBrowserUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'
import type { Bot } from '../../../../../shared/bot-types'
import type { BotGroup, BotGroupMessage } from '../../../../../shared/bots/bot-group'
import { botErrorText } from '../bot-presentation'
import type { GroupBriefState } from './use-bot-group-project-room'

function shortRepoPath(fullPath: string): string {
  return fullPath.replace(/^\/Users\/[^/]+/, '~')
}

export function BotGroupBriefSection({
  group,
  threadId,
  memberBots,
  brief,
  savingBrief,
  onSaveBrief,
  onDispatched,
  onOpenSettings
}: {
  group: BotGroup
  threadId?: string
  memberBots: readonly Bot[]
  brief: GroupBriefState
  savingBrief: boolean
  onSaveBrief: (content: string) => Promise<boolean>
  onDispatched: (message: BotGroupMessage) => void
  onOpenSettings: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const repos = useAppStore((state) => state.repos)
  const worktreesByRepo = useAppStore(selectWorktreesByRepo)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [refreshingBrief, setRefreshingBrief] = useState(false)

  const boundRepos = (group.projectRepoIds ?? []).flatMap((repoId) => {
    const repo = repos.find((candidate) => candidate.id === repoId)
    return repo ? [repo] : []
  })

  const pmoBot = group.pmoBotId
    ? memberBots.find((candidate) => candidate.id === group.pmoBotId)
    : undefined

  const openRepoWorkspace = (repoId: string): void => {
    const candidates = (worktreesByRepo[repoId] ?? []).filter((worktree) => !worktree.isArchived)
    const preferred = candidates.find((worktree) => worktree.isMainWorktree) ?? candidates[0]
    if (!preferred) {
      onOpenSettings()
      return
    }
    const store = useAppStore.getState()
    if (store.setActiveWorktree(preferred.id, preferred.hostId)) {
      store.setActiveView('terminal')
    }
  }

  const startEdit = (): void => {
    setDraft(brief.content)
    setEditing(true)
  }

  const handleSave = async (): Promise<void> => {
    const ok = await onSaveBrief(draft)
    if (ok) {
      setEditing(false)
    }
  }

  const handleAskPmoRefresh = async (): Promise<void> => {
    if (!pmoBot || refreshingBrief) {
      return
    }
    setRefreshingBrief(true)
    try {
      const prompt = `@${pmoBot.name} ${t(
        'bots.groups.projectRoom.pmoRefreshBriefPrompt',
        'Please review the recent discussion and active tasks in this room, update PROJECT.md as a concise Onepage using `orca bot pmo brief write --group {{groupId}}`, and summarize what changed.',
        { groupId: group.id }
      )}`
      const { message } = await callBotRpc<{ message: BotGroupMessage }>(
        group,
        'bots.groups.send',
        {
          groupId: group.id,
          ...(threadId ? { threadId } : {}),
          revision: group.revision,
          messageId: createBrowserUuid(),
          text: prompt
        }
      )
      onDispatched(message)
      await refreshBotGroups()
    } catch (error) {
      toast.error(botErrorText(error))
    } finally {
      setRefreshingBrief(false)
    }
  }

  return (
    <section className="space-y-2.5 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <h3 className="text-xs font-medium text-foreground">
            {t('bots.groups.projectRoom.projectsAndBriefHeading', 'Projects & Brief')}
          </h3>
          <span className="font-mono text-[11px] text-muted-foreground">PROJECT.md</span>
        </div>
        <Button type="button" variant="ghost-muted" size="xs" onClick={onOpenSettings}>
          {t('bots.groups.projectRoom.bindAction', 'Bind')}
        </Button>
      </div>

      {boundRepos.length > 0 ? (
        <div className="space-y-1">
          {boundRepos.map((repo) => (
            <Button
              key={repo.id}
              type="button"
              variant="outline"
              size="sm"
              onClick={() => openRepoWorkspace(repo.id)}
              className="w-full justify-start"
            >
              <FolderGit2 className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1 truncate text-left" title={shortRepoPath(repo.path)}>
                {repo.displayName}
              </span>
              <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
            </Button>
          ))}
        </div>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onOpenSettings}
          className="w-full"
        >
          {t('bots.groups.projectRoom.bindRepoEmpty', '+ Bind project repository')}
        </Button>
      )}

      <div className="rounded-md border border-border/60 bg-background/45 p-2.5">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-medium text-muted-foreground">
              {t('bots.groups.projectRoom.briefLabel', 'Pinned brief')}
            </span>
            {pmoBot ? (
              <Badge variant="compactWarning">
                {t('bots.groups.projectRoom.pmoOwnerTag', 'PMO: {{name}}', { name: pmoBot.name })}
              </Badge>
            ) : null}
          </div>
          {!editing ? (
            <div className="flex items-center gap-1">
              {pmoBot ? (
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={refreshingBrief}
                  onClick={() => void handleAskPmoRefresh()}
                >
                  <Sparkles aria-hidden />
                  <span>
                    {refreshingBrief
                      ? t('bots.groups.projectRoom.refreshingBrief', 'Updating…')
                      : t('bots.groups.projectRoom.refreshBrief', 'Update brief')}
                  </span>
                </Button>
              ) : null}
              <Button type="button" variant="ghost-muted" size="xs" onClick={startEdit}>
                <Pencil aria-hidden />
                <span>{t('bots.groups.projectRoom.editBrief', 'Edit')}</span>
              </Button>
            </div>
          ) : null}
        </div>
        {editing ? (
          <div className="space-y-2">
            <div className="rounded-md border border-input bg-background/70 p-2">
              <Textarea
                variant="composite"
                rows={6}
                autoFocus
                disabled={savingBrief}
                value={draft}
                placeholder={t(
                  'bots.groups.projectRoom.briefPlaceholder',
                  'Goals, constraints, and team roles (auto-injected into room turns)…'
                )}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                    event.preventDefault()
                    void handleSave()
                  }
                }}
              />
            </div>
            <div className="flex items-center justify-end gap-1.5">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                disabled={savingBrief}
                onClick={() => setEditing(false)}
              >
                {t('bots.groups.cancel', 'Cancel')}
              </Button>
              <Button
                type="button"
                size="xs"
                disabled={savingBrief}
                onClick={() => void handleSave()}
              >
                {savingBrief ? t('bots.groups.saving', 'Saving…') : t('bots.groups.save', 'Save')}
              </Button>
            </div>
          </div>
        ) : brief.content.trim() ? (
          <p className="scrollbar-sleek max-h-40 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-foreground/90">
            {brief.content}
          </p>
        ) : (
          <p className="text-xs leading-relaxed text-muted-foreground">
            {t(
              'bots.groups.projectRoom.briefEmptyHint',
              'Record goals, constraints, and roles here so every bot starts aligned.'
            )}
          </p>
        )}
      </div>
    </section>
  )
}
