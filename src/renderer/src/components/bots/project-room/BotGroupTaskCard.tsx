import { useState } from 'react'
import { ArrowUpRight, AtSign, GitBranch, Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { Bot } from '../../../../../shared/bot-types'
import {
  suggestTaskBranchName,
  type BotGroupMessage,
  type BotGroupTask,
  type BotGroupTaskStatus
} from '../../../../../shared/bots/bot-group'
import type { Repo } from '../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../shared/worktree/types'
import { TaskAssigneeSelect, TaskStatusSelect } from './BotGroupTaskSelects'
import { openWorktreeInTerminal, type GroupTasksController } from './use-bot-group-tasks'

export function BotGroupTaskCard({
  task,
  memberBots,
  gitRepos,
  unlinkedWorktrees,
  boundWorktree,
  controller,
  onEdit,
  onDispatched
}: {
  task: BotGroupTask
  memberBots: readonly Bot[]
  gitRepos: readonly Repo[]
  unlinkedWorktrees: readonly Worktree[]
  boundWorktree: Worktree | undefined
  controller: GroupTasksController
  onEdit: (task: BotGroupTask) => void
  onDispatched: (message: BotGroupMessage) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [busy, setBusy] = useState(false)

  const assigneeBot = task.assigneeBotId
    ? memberBots.find((bot) => bot.id === task.assigneeBotId)
    : undefined

  const displayBranch =
    (boundWorktree ? boundWorktree.branch.replace(/^refs\/heads\//, '') : task.branch) ?? null

  const handleStatusChange = async (nextStatus: BotGroupTaskStatus): Promise<void> => {
    setBusy(true)
    await controller.updateTask({ taskId: task.id, status: nextStatus })
    setBusy(false)
  }

  const handleAssigneeChange = async (nextBotId: string): Promise<void> => {
    setBusy(true)
    await controller.updateTask({
      taskId: task.id,
      assigneeBotId: nextBotId ? nextBotId : null
    })
    setBusy(false)
  }

  const handleQuickCreateBranch = async (): Promise<void> => {
    const repo =
      (task.repoId ? gitRepos.find((entry) => entry.id === task.repoId) : undefined) ?? gitRepos[0]
    if (!repo || busy) {
      return
    }
    setBusy(true)
    const created = await controller.createWorktreeForTask({
      repoId: repo.id,
      code: task.code,
      title: task.title,
      branch: task.branch || suggestTaskBranchName(task.code)
    })
    if (created) {
      await controller.updateTask({
        taskId: task.id,
        repoId: created.repoId,
        worktreeId: created.worktreeId,
        worktreePath: created.worktreePath,
        branch: created.branch
      })
    }
    setBusy(false)
  }

  const handleBindWorktree = async (worktreeId: string): Promise<void> => {
    const picked = unlinkedWorktrees.find((entry) => entry.id === worktreeId)
    if (!picked || busy) {
      return
    }
    setBusy(true)
    await controller.updateTask({
      taskId: task.id,
      repoId: picked.repoId,
      worktreeId: picked.id,
      worktreePath: picked.path,
      branch: picked.branch.replace(/^refs\/heads\//, '') || null
    })
    setBusy(false)
  }

  const handleDispatch = async (): Promise<void> => {
    if (!assigneeBot || busy) {
      return
    }
    setBusy(true)
    await controller.dispatchTask(task, assigneeBot.name, onDispatched)
    setBusy(false)
  }

  const handleDelete = async (): Promise<void> => {
    if (busy) {
      return
    }
    setBusy(true)
    await controller.deleteTask(task.id)
    setBusy(false)
  }

  return (
    <div
      data-group-task-card={task.id}
      className={cn(
        'space-y-2 rounded-mc-card border border-border bg-card p-2.5 shadow-mc-card transition-colors',
        task.status === 'done' && 'opacity-70'
      )}
    >
      <div className="flex items-start justify-between gap-1.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="shrink-0 rounded-mc-sm border border-border bg-mc-surface-subtle px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none tabular-nums text-foreground">
              {task.code}
            </span>
            <span
              className={cn(
                'min-w-0 truncate text-xs font-medium text-foreground',
                task.status === 'done' && 'line-through text-muted-foreground'
              )}
              title={task.title}
            >
              {task.title}
            </span>
          </div>
          {task.description ? (
            <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-muted-foreground">
              {task.description}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <Button
            type="button"
            variant="ghost-muted"
            size="icon-xs"
            disabled={busy}
            onClick={() => onEdit(task)}
            title={t('bots.groups.tasks.edit', 'Edit task')}
            aria-label={t('bots.groups.tasks.edit', 'Edit task')}
          >
            <Pencil aria-hidden />
          </Button>
          <Button
            type="button"
            variant="ghost-muted-destructive"
            size="icon-xs"
            disabled={busy}
            onClick={() => void handleDelete()}
            title={t('bots.groups.tasks.delete', 'Delete task')}
            aria-label={t('bots.groups.tasks.delete', 'Delete task')}
          >
            <Trash2 aria-hidden />
          </Button>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <TaskStatusSelect
          value={task.status}
          disabled={busy}
          onValueChange={(next) => void handleStatusChange(next)}
          className="w-24 shrink-0"
        />

        <TaskAssigneeSelect
          value={task.assigneeBotId ?? ''}
          memberBots={memberBots}
          disabled={busy}
          onValueChange={(next) => void handleAssigneeChange(next)}
          className="min-w-0 flex-1"
        />

        {assigneeBot ? (
          <Button
            type="button"
            variant="outline"
            size="xs"
            disabled={busy}
            onClick={() => void handleDispatch()}
            title={t('bots.groups.tasks.dispatchToBot', 'Send to @{{name}}', {
              name: assigneeBot.name
            })}
            aria-label={t('bots.groups.tasks.dispatchToBot', 'Send to @{{name}}', {
              name: assigneeBot.name
            })}
          >
            <AtSign aria-hidden />
            <span>{t('bots.groups.tasks.dispatchShort', 'Ask')}</span>
          </Button>
        ) : null}
      </div>

      {displayBranch || task.worktreeId ? (
        <div className="flex items-center gap-1.5 pt-0.5">
          {boundWorktree ? (
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => openWorktreeInTerminal(boundWorktree.id, boundWorktree.hostId)}
              title={boundWorktree.path}
              className="min-w-0 flex-1 justify-start"
            >
              <GitBranch aria-hidden />
              <span className="min-w-0 flex-1 truncate text-left font-mono">
                {displayBranch || boundWorktree.displayName}
              </span>
              <ArrowUpRight className="ml-auto shrink-0 text-muted-foreground" aria-hidden />
            </Button>
          ) : (
            <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md border border-border/50 bg-muted/20 px-2 py-1 text-xs text-muted-foreground">
              <GitBranch className="size-3 shrink-0" aria-hidden />
              <span className="min-w-0 flex-1 truncate font-mono">
                {displayBranch ?? task.worktreeId}
              </span>
            </div>
          )}
        </div>
      ) : gitRepos.length > 0 || unlinkedWorktrees.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          {gitRepos.length > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={busy}
              onClick={() => void handleQuickCreateBranch()}
            >
              <Plus aria-hidden />
              <span>{t('bots.groups.tasks.quickCreateBranch', 'New branch')}</span>
            </Button>
          ) : null}
          {unlinkedWorktrees.length > 0 ? (
            <Select
              value=""
              disabled={busy}
              onValueChange={(next) => {
                if (next) {
                  void handleBindWorktree(next)
                }
              }}
            >
              <SelectTrigger
                size="xs"
                density="compact"
                aria-label={t('bots.groups.tasks.quickBindExisting', 'Link worktree…')}
                className="min-w-0 flex-1"
              >
                <SelectValue
                  placeholder={t('bots.groups.tasks.quickBindExisting', 'Link worktree…')}
                />
              </SelectTrigger>
              <SelectContent position="popper">
                {unlinkedWorktrees.map((worktree) => {
                  const branchLabel =
                    worktree.branch.replace(/^refs\/heads\//, '') || worktree.head.slice(0, 7)
                  return (
                    <SelectItem key={worktree.id} value={worktree.id}>
                      <span className="font-mono text-xs">{branchLabel}</span>
                    </SelectItem>
                  )
                })}
              </SelectContent>
            </Select>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
