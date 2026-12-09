import { useState } from 'react'
import { ArrowUpRight, ChevronDown, ChevronRight, GitBranch, Plus } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { selectWorktreesByRepo } from '@/store/workspaces/catalog/workspace-record-fields'
import type { Bot } from '../../../../../shared/bot-types'
import type { BotGroup, BotGroupMessage, BotGroupTask } from '../../../../../shared/bots/bot-group'
import { isGitRepoKind } from '../../../../../shared/repository/repo-kind'
import type { Worktree } from '../../../../../shared/worktree/types'
import { BotGroupTaskCard } from './BotGroupTaskCard'
import { BotGroupTaskForm } from './BotGroupTaskForm'
import { openWorktreeInTerminal, type GroupTasksController } from './use-bot-group-tasks'

type ActiveFormState =
  | { kind: 'create'; fromWorktree?: Worktree }
  | { kind: 'edit'; task: BotGroupTask }
  | null

export function BotGroupTasksSection({
  group,
  memberBots,
  controller,
  onDispatched
}: {
  group: BotGroup
  memberBots: readonly Bot[]
  controller: GroupTasksController
  onDispatched: (message: BotGroupMessage) => void
}): React.JSX.Element {
  const t = useTranslate()
  const repos = useAppStore((state) => state.repos)
  const worktreesByRepo = useAppStore(selectWorktreesByRepo)
  const [formState, setFormState] = useState<ActiveFormState>(null)
  const [unlinkedOpen, setUnlinkedOpen] = useState(false)

  const repoIds = group.projectRepoIds ?? []
  const boundRepos = repoIds.flatMap((repoId) => {
    const repo = repos.find((candidate) => candidate.id === repoId)
    return repo ? [repo] : []
  })
  const gitRepos = boundRepos.filter(isGitRepoKind)
  const repoNameById = new Map(repos.map((repo) => [repo.id, repo.displayName]))

  const availableWorktrees = repoIds.flatMap((repoId) =>
    (worktreesByRepo[repoId] ?? []).filter((worktree) => !worktree.isArchived)
  )
  const worktreeById = new Map(availableWorktrees.map((worktree) => [worktree.id, worktree]))

  const { tasks, nextCode } = controller.state
  const boundTaskByWorktreeId = new Map<string, BotGroupTask>()
  for (const task of tasks) {
    if (task.worktreeId && !boundTaskByWorktreeId.has(task.worktreeId)) {
      boundTaskByWorktreeId.set(task.worktreeId, task)
    }
  }
  const unlinkedWorktrees = availableWorktrees.filter(
    (worktree) => !boundTaskByWorktreeId.has(worktree.id)
  )

  return (
    <section className="space-y-2.5 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <h3 className="text-xs font-medium text-foreground">
            {t('bots.groups.tasks.heading', 'Tasks')}
          </h3>
          <span className="font-mono text-[11px] text-muted-foreground">Tasks</span>
          <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
            {tasks.length}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setFormState(formState ? null : { kind: 'create' })}
          className="inline-flex h-6 items-center gap-1 rounded px-1.5 text-[11px] font-medium text-foreground transition-colors hover:bg-accent"
        >
          <Plus className="size-3" aria-hidden />
          <span>{t('bots.groups.tasks.newButton', 'New')}</span>
        </button>
      </div>

      {formState ? (
        <BotGroupTaskForm
          key={
            formState.kind === 'edit'
              ? `edit:${formState.task.id}`
              : `create:${formState.fromWorktree?.id ?? 'fresh'}`
          }
          initialTask={formState.kind === 'edit' ? formState.task : undefined}
          initialWorktree={formState.kind === 'create' ? formState.fromWorktree : undefined}
          defaultCode={nextCode}
          memberBots={memberBots}
          gitRepos={gitRepos}
          availableWorktrees={availableWorktrees}
          repoNameById={repoNameById}
          boundTaskByWorktreeId={boundTaskByWorktreeId}
          controller={controller}
          onDone={() => setFormState(null)}
          onDispatched={onDispatched}
          onCancel={() => setFormState(null)}
        />
      ) : null}

      {tasks.length === 0 && !formState ? (
        <p className="rounded-lg border border-dashed border-border/80 p-2.5 text-xs leading-relaxed text-muted-foreground">
          {t(
            'bots.groups.tasks.empty',
            'No tasks yet. Create a task ID to bind a branch worktree and assign a responsible Agent.'
          )}
        </p>
      ) : (
        <div className="space-y-1.5">
          {tasks.map((task) => (
            <BotGroupTaskCard
              key={task.id}
              task={task}
              memberBots={memberBots}
              gitRepos={gitRepos}
              unlinkedWorktrees={unlinkedWorktrees}
              boundWorktree={task.worktreeId ? worktreeById.get(task.worktreeId) : undefined}
              controller={controller}
              onEdit={(target) => setFormState({ kind: 'edit', task: target })}
              onDispatched={onDispatched}
            />
          ))}
        </div>
      )}

      {unlinkedWorktrees.length > 0 ? (
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setUnlinkedOpen((open) => !open)}
            className="flex w-full items-center justify-between gap-2 rounded py-1 text-[11px] text-muted-foreground transition-colors hover:text-foreground"
          >
            <span className="flex items-center gap-1">
              {unlinkedOpen ? (
                <ChevronDown className="size-3" aria-hidden />
              ) : (
                <ChevronRight className="size-3" aria-hidden />
              )}
              <span>
                {t('bots.groups.tasks.unlinkedHeading', 'Unlinked worktrees ({{count}})', {
                  count: unlinkedWorktrees.length
                })}
              </span>
            </span>
          </button>

          {unlinkedOpen ? (
            <div className="mt-1 space-y-1">
              {unlinkedWorktrees.map((worktree) => {
                const branchLabel =
                  worktree.branch.replace(/^refs\/heads\//, '') || worktree.head.slice(0, 7)
                return (
                  <div
                    key={worktree.id}
                    className="flex items-center gap-1.5 rounded-md border border-border/50 bg-muted/20 px-2 py-1"
                  >
                    <button
                      type="button"
                      onClick={() => openWorktreeInTerminal(worktree.id, worktree.hostId)}
                      title={worktree.path}
                      className="flex min-w-0 flex-1 items-center gap-1.5 text-left hover:text-foreground"
                    >
                      <GitBranch className="size-3 shrink-0 text-muted-foreground" aria-hidden />
                      <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-foreground">
                        {branchLabel}
                      </span>
                      <ArrowUpRight className="size-3 shrink-0 text-muted-foreground" aria-hidden />
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormState({ kind: 'create', fromWorktree: worktree })}
                      className="shrink-0 rounded border border-border/75 bg-background px-1.5 py-0.5 text-[10px] font-medium text-foreground transition-colors hover:bg-accent"
                    >
                      {t('bots.groups.tasks.convertWorktree', 'Create task')}
                    </button>
                  </div>
                )
              })}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}
