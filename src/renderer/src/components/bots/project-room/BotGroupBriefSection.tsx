import { useState } from 'react'
import { ArrowUpRight, FolderGit2, Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { selectWorktreesByRepo } from '@/store/workspaces/catalog/workspace-record-fields'
import type { BotGroup } from '../../../../../shared/bots/bot-group'
import type { GroupBriefState } from './use-bot-group-project-room'

function shortRepoPath(fullPath: string): string {
  return fullPath.replace(/^\/Users\/[^/]+/, '~')
}

export function BotGroupBriefSection({
  group,
  brief,
  savingBrief,
  onSaveBrief,
  onOpenSettings
}: {
  group: BotGroup
  brief: GroupBriefState
  savingBrief: boolean
  onSaveBrief: (content: string) => Promise<boolean>
  onOpenSettings: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const repos = useAppStore((state) => state.repos)
  const worktreesByRepo = useAppStore(selectWorktreesByRepo)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')

  const boundRepos = (group.projectRepoIds ?? []).flatMap((repoId) => {
    const repo = repos.find((candidate) => candidate.id === repoId)
    return repo ? [repo] : []
  })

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

  return (
    <section className="space-y-2.5 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <h3 className="text-xs font-medium text-foreground">
            {t('bots.groups.projectRoom.projectsAndBriefHeading', 'Projects & Brief')}
          </h3>
          <span className="font-mono text-[11px] text-muted-foreground">PROJECT.md</span>
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          className="text-[11px] text-muted-foreground transition-colors hover:text-foreground"
        >
          {t('bots.groups.projectRoom.bindAction', 'Bind')}
        </button>
      </div>

      {boundRepos.length > 0 ? (
        <div className="space-y-1">
          {boundRepos.map((repo) => (
            <button
              key={repo.id}
              type="button"
              onClick={() => openRepoWorkspace(repo.id)}
              className="flex w-full items-center gap-2 rounded-md border border-border/60 bg-background/50 px-2 py-1.5 text-left transition-colors hover:bg-accent/60"
            >
              <FolderGit2 className="size-3.5 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-medium text-foreground">
                  {repo.displayName}
                </div>
                <div className="truncate font-mono text-[11px] text-muted-foreground">
                  {shortRepoPath(repo.path)}
                </div>
              </div>
              <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground" />
            </button>
          ))}
        </div>
      ) : (
        <button
          type="button"
          onClick={onOpenSettings}
          className="flex w-full items-center justify-center rounded-md border border-dashed border-border/80 px-2.5 py-2 text-xs text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
        >
          {t('bots.groups.projectRoom.bindRepoEmpty', '+ Bind project repository')}
        </button>
      )}

      <div className="rounded-md border border-border/60 bg-background/45 p-2.5">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-muted-foreground">
            {t('bots.groups.projectRoom.briefLabel', 'Pinned brief')}
          </span>
          {!editing ? (
            <button
              type="button"
              onClick={startEdit}
              className="inline-flex items-center gap-1 text-[11px] text-muted-foreground transition-colors hover:text-foreground"
            >
              <Pencil className="size-3" />
              <span>{t('bots.groups.projectRoom.editBrief', 'Edit')}</span>
            </button>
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
                variant="ghost"
                size="xs"
                disabled={savingBrief}
                onClick={() => setEditing(false)}
              >
                {t('bots.groups.cancel', 'Cancel')}
              </Button>
              <Button size="xs" disabled={savingBrief} onClick={() => void handleSave()}>
                {savingBrief ? t('bots.groups.saving', 'Saving…') : t('bots.groups.save', 'Save')}
              </Button>
            </div>
          </div>
        ) : brief.content.trim() ? (
          <p className="max-h-40 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-foreground/90 scrollbar-sleek">
            {brief.content}
          </p>
        ) : (
          <button
            type="button"
            onClick={startEdit}
            className="w-full text-left text-xs leading-relaxed text-muted-foreground transition-colors hover:text-foreground"
          >
            {t(
              'bots.groups.projectRoom.briefEmptyHint',
              'Record goals, constraints, and roles here so every bot starts aligned.'
            )}
          </button>
        )}
      </div>
    </section>
  )
}
