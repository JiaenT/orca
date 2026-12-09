import { ArrowUpRight, GitBranch } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { selectWorktreesByRepo } from '@/store/workspaces/catalog/workspace-record-fields'
import type { BotGroup } from '../../../../../shared/bots/bot-group'

export function BotGroupWorktreesSection({ group }: { group: BotGroup }): React.JSX.Element {
  const t = useTranslate()
  const repos = useAppStore((state) => state.repos)
  const worktreesByRepo = useAppStore(selectWorktreesByRepo)
  const repoIds = group.projectRepoIds ?? []
  const repoNameById = new Map(repos.map((repo) => [repo.id, repo.displayName]))

  const worktrees = repoIds.flatMap((repoId) =>
    (worktreesByRepo[repoId] ?? []).filter((worktree) => !worktree.isArchived)
  )

  const openWorktree = (
    worktreeId: string,
    hostId?: (typeof worktrees)[number]['hostId']
  ): void => {
    const store = useAppStore.getState()
    if (store.setActiveWorktree(worktreeId, hostId)) {
      store.setActiveView('terminal')
    }
  }

  return (
    <section className="space-y-2 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <h3 className="text-xs font-medium text-foreground">
            {t('bots.groups.projectRoom.worktreesHeading', 'Linked Workspaces')}
          </h3>
          <span className="font-mono text-[11px] text-muted-foreground">Worktrees</span>
        </div>
        <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
          {worktrees.length}
        </span>
      </div>

      {repoIds.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          {t(
            'bots.groups.projectRoom.worktreesNoRepo',
            'Bind a repository to view its active worktrees.'
          )}
        </p>
      ) : worktrees.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          {t(
            'bots.groups.projectRoom.worktreesEmpty',
            'No active worktrees found for bound repos.'
          )}
        </p>
      ) : (
        <div className="space-y-1">
          {worktrees.map((worktree) => {
            const branchName =
              worktree.branch.replace(/^refs\/heads\//, '') || worktree.head.slice(0, 7)
            const repoName = repoNameById.get(worktree.repoId)
            return (
              <button
                key={worktree.id}
                type="button"
                onClick={() => openWorktree(worktree.id, worktree.hostId)}
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-accent/55"
              >
                <GitBranch className="size-3.5 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-medium text-foreground">
                    {worktree.displayName || branchName}
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <span className="truncate font-mono">{branchName}</span>
                    {repoIds.length > 1 && repoName ? (
                      <>
                        <span>·</span>
                        <span className="truncate">{repoName}</span>
                      </>
                    ) : null}
                  </div>
                </div>
                <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground" />
              </button>
            )
          })}
        </div>
      )}
    </section>
  )
}
