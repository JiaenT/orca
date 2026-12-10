import { useState } from 'react'
import { ArrowUpRight, ChevronRight, FolderGit2, GitBranch } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import type { Repo } from '../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../shared/worktree/types'

export type BoundWorktreeItem = {
  repo: Repo
  worktree: Worktree
}

export function BotGroupBoundReposSection({
  boundRepos,
  activeWorktrees,
  onOpenRepo,
  onOpenWorktree,
  onOpenSettings
}: {
  boundRepos: readonly Repo[]
  activeWorktrees: readonly BoundWorktreeItem[]
  onOpenRepo: (repoId: string) => void
  onOpenWorktree: (worktreeId: string, hostId?: ExecutionHostId) => void
  onOpenSettings: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [worktreesOpen, setWorktreesOpen] = useState(false)

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2 px-1">
        <h3 className="text-xs font-medium text-foreground">
          {t('bots.groups.projectRoom.boundReposHeading', 'Bound repositories')}
        </h3>
        <Button type="button" variant="ghost-muted" size="xs" onClick={onOpenSettings}>
          {t('bots.groups.projectRoom.manage', 'Manage')}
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
              onClick={() => onOpenRepo(repo.id)}
              className="w-full justify-start"
            >
              <FolderGit2 className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1 truncate text-left" title={repo.path}>
                {repo.displayName}
              </span>
              <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
            </Button>
          ))}

          {activeWorktrees.length > 0 ? (
            <Collapsible open={worktreesOpen} onOpenChange={setWorktreesOpen}>
              <CollapsibleTrigger asChild>
                <Button type="button" variant="ghost" size="xs" className="w-full justify-between">
                  <span className="inline-flex items-center gap-1.5">
                    <ChevronRight
                      className={cn(
                        'size-3.5 shrink-0 text-muted-foreground transition-transform',
                        worktreesOpen && 'rotate-90'
                      )}
                      aria-hidden
                    />
                    <span>{t('bots.groups.projectRoom.activeWorktrees', 'Active worktrees')}</span>
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                    {activeWorktrees.length}
                  </span>
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <div className="mt-1 space-y-0.5 pl-2">
                  {activeWorktrees.map(({ repo, worktree }) => {
                    const branchName =
                      worktree.branch.replace(/^refs\/heads\//, '') || worktree.displayName
                    return (
                      <Button
                        key={worktree.id}
                        type="button"
                        variant="ghost-muted"
                        size="xs"
                        onClick={() => onOpenWorktree(worktree.id, worktree.hostId)}
                        className="w-full justify-start"
                      >
                        <GitBranch className="size-3 shrink-0" aria-hidden />
                        <span className="min-w-0 flex-1 truncate text-left font-mono text-[11px]">
                          {branchName}
                        </span>
                        {boundRepos.length > 1 ? (
                          <span className="max-w-20 truncate text-[10px] text-muted-foreground">
                            {repo.displayName}
                          </span>
                        ) : null}
                        <ArrowUpRight className="size-3 shrink-0" aria-hidden />
                      </Button>
                    )
                  })}
                </div>
              </CollapsibleContent>
            </Collapsible>
          ) : null}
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
    </section>
  )
}
