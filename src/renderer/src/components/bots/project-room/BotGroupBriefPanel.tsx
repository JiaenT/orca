import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Pencil, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { lazyWithRetry as lazy } from '@/app-shell/startup/lazy-with-retry'
import { useRightSidebarGutterResize } from '@/components/right-sidebar/layout/right-sidebar-gutter-resize'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import { refreshBotGroups } from '@/lib/bot-group-list'
import { callBotRpc } from '@/lib/bot-hosts'
import { onBotsChanged } from '@/lib/bots-changed-window-event'
import { useAppStore } from '@/store'
import { selectActiveTabForWorktree } from '@/store/slices/tabs/active-tab-selection'
import { selectWorktreesByRepo } from '@/store/workspaces/catalog/workspace-record-fields'
import { botGroupRoomConcerned } from '../../../../../shared/bots/bot-change-scope'
import type { BotGroupMessage } from '../../../../../shared/bots/bot-group'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import { createNonSecureContextUuid as createBrowserUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'
import { folderWorkspaceKey } from '../../../../../shared/workspace/identity/workspace-scope'
import { botErrorText } from '../bot-presentation'
import { useBotGroupForWorkspace } from '../bot-workspace'
import { BotItemMarkdown } from '../items/BotItemMarkdown'
import { useBotGroupMembers } from '../use-bot-group-members'
import { BotGroupBoundReposSection } from './BotGroupBoundReposSection'

const LazyBotGroupMembersDialog = lazy(() =>
  import('../BotGroupMembersDialog').then((module) => ({ default: module.BotGroupMembersDialog }))
)

type BriefState = {
  groupId: string | null
  content: string
  path: string
  exists: boolean
}

const EMPTY_BRIEF: BriefState = {
  groupId: null,
  content: '',
  path: '',
  exists: false
}

function openWorktreeInCode(worktreeId: string, hostId?: ExecutionHostId): void {
  const store = useAppStore.getState()
  if (store.setActiveWorktree(worktreeId, hostId)) {
    store.setOpcSidebarMode('projects')
    store.setActiveView('terminal')
  }
}

export default function BotGroupBriefPanel(): React.JSX.Element | null {
  const t = useTranslate()
  const activeWorktreeId = useAppStore((state) => state.activeWorktreeId)
  const group = useBotGroupForWorkspace(activeWorktreeId)
  const memberBots = useBotGroupMembers(group)
  const repos = useAppStore((state) => state.repos)
  const worktreesByRepo = useAppStore(selectWorktreesByRepo)
  const scroll = useRef<HTMLDivElement | null>(null)
  const gutterResize = useRightSidebarGutterResize(scroll)

  const [briefState, setBriefState] = useState<BriefState>(EMPTY_BRIEF)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [savingBrief, setSavingBrief] = useState(false)
  const [refreshingBrief, setRefreshingBrief] = useState(false)
  const [managing, setManaging] = useState(false)

  const groupId = group?.id ?? null
  const groupHostId = group?.hostId
  const groupRevision = group?.revision

  useEffect(() => {
    setEditing(false)
    if (!groupId || !groupHostId) {
      return
    }
    let cancelled = false
    const readBrief = () => {
      void callBotRpc<{ content: string; path: string; exists: boolean }>(
        { hostId: groupHostId },
        'bots.groups.brief.read',
        { groupId }
      )
        .then((res) => {
          if (!cancelled) {
            setBriefState({
              groupId,
              content: res.content,
              path: res.path,
              exists: res.exists
            })
          }
        })
        .catch(() => {
          // Offline or mock host: keep existing state quietly.
        })
    }
    readBrief()
    const stopListening = onBotsChanged(
      (_host, scope) => {
        if (botGroupRoomConcerned(scope, groupId)) {
          readBrief()
        }
      },
      groupHostId,
      { kinds: ['groups'] }
    )
    return () => {
      cancelled = true
      stopListening()
    }
  }, [groupId, groupHostId, groupRevision])

  const brief = useMemo<BriefState>(
    () => (briefState.groupId === groupId ? briefState : EMPTY_BRIEF),
    [briefState, groupId]
  )

  const boundRepos = useMemo(
    () =>
      (group?.projectRepoIds ?? []).flatMap((repoId) => {
        const repo = repos.find((candidate) => candidate.id === repoId)
        return repo ? [repo] : []
      }),
    [group?.projectRepoIds, repos]
  )

  const activeWorktrees = useMemo(
    () =>
      boundRepos.flatMap((repo) =>
        (worktreesByRepo[repo.id] ?? [])
          .filter((worktree) => !worktree.isArchived)
          .map((worktree) => ({ repo, worktree }))
      ),
    [boundRepos, worktreesByRepo]
  )

  const pmoBot = group?.pmoBotId
    ? memberBots.find((candidate) => candidate.id === group.pmoBotId)
    : undefined

  const openRepoWorkspace = useCallback(
    (repoId: string) => {
      const candidates = (worktreesByRepo[repoId] ?? []).filter((worktree) => !worktree.isArchived)
      const preferred = candidates.find((worktree) => worktree.isMainWorktree) ?? candidates[0]
      if (!preferred) {
        setManaging(true)
        return
      }
      openWorktreeInCode(preferred.id, preferred.hostId)
    },
    [worktreesByRepo]
  )

  const handleSave = async (): Promise<void> => {
    if (!group || savingBrief) {
      return
    }
    setSavingBrief(true)
    try {
      const res = await callBotRpc<{
        brief: { content: string; path: string; exists: boolean }
      }>(group, 'bots.groups.brief.write', { groupId: group.id, content: draft })
      setBriefState({
        groupId: group.id,
        content: res.brief.content,
        path: res.brief.path,
        exists: res.brief.exists
      })
      setEditing(false)
      await refreshBotGroups()
    } catch (error) {
      toast.error(botErrorText(error))
    } finally {
      setSavingBrief(false)
    }
  }

  const handleAskPmoRefresh = async (): Promise<void> => {
    if (!group || !pmoBot || refreshingBrief) {
      return
    }
    setRefreshingBrief(true)
    try {
      const workspaceId = folderWorkspaceKey(group.folderWorkspaceId)
      const frontTab = selectActiveTabForWorktree(useAppStore.getState(), workspaceId)
      const activeThreadId =
        frontTab?.contentType === 'room' && frontTab.entityId !== group.id
          ? frontTab.entityId
          : undefined
      const prompt = `@${pmoBot.name} ${t(
        'bots.groups.projectRoom.pmoRefreshBriefPrompt',
        'Please review the recent discussion and active tasks in this room, update PROJECT.md as a concise Onepage using `orca bot pmo brief write --group {{groupId}}`, and summarize what changed.',
        { groupId: group.id }
      )}`
      await callBotRpc<{ message: BotGroupMessage }>(group, 'bots.groups.send', {
        groupId: group.id,
        ...(activeThreadId ? { threadId: activeThreadId } : {}),
        revision: group.revision,
        messageId: createBrowserUuid(),
        text: prompt
      })
      toast.success(
        t('bots.groups.projectRoom.refreshBriefSent', 'Asked @{{name}} to update PROJECT.md.', {
          name: pmoBot.name
        })
      )
      await refreshBotGroups()
    } catch (error) {
      toast.error(botErrorText(error))
    } finally {
      setRefreshingBrief(false)
    }
  }

  if (!group) {
    return null
  }

  const startEdit = (): void => {
    setDraft(brief.content)
    setEditing(true)
  }

  return (
    <div
      data-bot-group-brief-panel=""
      tabIndex={-1}
      className="scrollbar-sleek flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto pl-3.5 pr-2 py-3 outline-none"
      {...gutterResize}
    >
      <BotGroupBoundReposSection
        boundRepos={boundRepos}
        activeWorktrees={activeWorktrees}
        onOpenRepo={openRepoWorkspace}
        onOpenWorktree={openWorktreeInCode}
        onOpenSettings={() => setManaging(true)}
      />

      <section className="flex min-h-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-1.5 px-1">
          <div className="flex items-center gap-1.5">
            <h3 className="text-xs font-medium text-foreground">
              {t('bots.groups.projectRoom.briefLabel', 'Pinned brief')}
            </h3>
            <span className="font-mono text-[11px] text-muted-foreground">PROJECT.md</span>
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
                rows={16}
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
          <div className="rounded-md border border-border/60 bg-background/45 p-3">
            <BotItemMarkdown text={brief.content} />
          </div>
        ) : (
          <div className="flex flex-col items-start gap-2.5 rounded-md border border-dashed border-border/70 bg-background/35 p-3">
            <p className="text-xs leading-relaxed text-muted-foreground">
              {t(
                'bots.groups.projectRoom.briefEmptyHint',
                'Record goals, constraints, and roles here so every bot starts aligned.'
              )}
            </p>
            <Button type="button" variant="outline" size="xs" onClick={startEdit}>
              <Pencil className="size-3" aria-hidden />
              <span>
                {t('bots.groups.projectRoom.startBriefAction', 'Start writing PROJECT.md')}
              </span>
            </Button>
          </div>
        )}
      </section>

      {managing ? (
        <Suspense fallback={null}>
          <LazyBotGroupMembersDialog group={group} onClose={() => setManaging(false)} />
        </Suspense>
      ) : null}
    </div>
  )
}
