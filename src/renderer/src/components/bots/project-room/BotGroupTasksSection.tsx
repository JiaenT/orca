import { useState } from 'react'
import { ArrowUpRight, ChevronRight, GitBranch, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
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
  const heading = t('bots.groups.tasks.heading', 'Tasks')

  return (
    <section className="space-y-2.5 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <h3 className="text-xs font-medium text-foreground">{heading}</h3>
          {heading !== 'Tasks' ? (
            <span className="font-mono text-[11px] text-muted-foreground">Tasks</span>
          ) : null}
          <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
            {tasks.length}
          </span>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={() => setFormState(formState ? null : { kind: 'create' })}
        >
          <Plus aria-hidden />
          <span>{t('bots.groups.tasks.newButton', 'New')}</span>
        </Button>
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
          <Collapsible open={unlinkedOpen} onOpenChange={setUnlinkedOpen}>
            <CollapsibleTrigger variant="summary">
              <span className="flex items-center gap-1 text-xs">
                <ChevronRight
                  className="size-3.5 shrink-0 transition-transform group-data-[state=open]:rotate-90"
                  aria-hidden
                />
                <span>
                  {t('bots.groups.tasks.unlinkedHeading', 'Unlinked worktrees ({{count}})', {
                    count: unlinkedWorktrees.length
                  })}
                </span>
              </span>
            </CollapsibleTrigger>

            <CollapsibleContent animation="fade">
              <div className="mt-1 space-y-1">
                {unlinkedWorktrees.map((worktree) => {
                  const branchLabel =
                    worktree.branch.replace(/^refs\/heads\//, '') || worktree.head.slice(0, 7)
                  return (
                    <div
                      key={worktree.id}
                      className="flex items-center gap-1.5 rounded-md border border-border/50 bg-muted/20 p-1"
                    >
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={() => openWorktreeInTerminal(worktree.id, worktree.hostId)}
                        title={worktree.path}
                        className="min-w-0 flex-1 justify-start"
                      >
                        <GitBranch aria-hidden />
                        <span className="min-w-0 flex-1 truncate text-left font-mono">
                          {branchLabel}
                        </span>
                        <ArrowUpRight
                          className="ml-auto shrink-0 text-muted-foreground"
                          aria-hidden
                        />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => setFormState({ kind: 'create', fromWorktree: worktree })}
                      >
                        {t('bots.groups.tasks.convertWorktree', 'Create task')}
                      </Button>
                    </div>
                  )
                })}
              </div>
            </CollapsibleContent>
          </Collapsible>
        </div>
      ) : null}
    </section>
  )
}
