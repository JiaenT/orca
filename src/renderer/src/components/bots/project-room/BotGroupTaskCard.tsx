import { useState } from 'react'
import { ArrowUpRight, AtSign, GitBranch, Pencil, Plus, Trash2 } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { Bot } from '../../../../../shared/bot-types'
import {
  BOT_GROUP_TASK_STATUSES,
  suggestTaskBranchName,
  type BotGroupMessage,
  type BotGroupTask,
  type BotGroupTaskStatus
} from '../../../../../shared/bots/bot-group'
import type { Repo } from '../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../shared/worktree/types'
import { openWorktreeInTerminal, type GroupTasksController } from './use-bot-group-tasks'

function statusClass(status: BotGroupTaskStatus): string {
  if (status === 'in_progress') {
    return 'border-workspace-status-progress/40 bg-workspace-status-progress/15 text-foreground'
  }
  if (status === 'in_review') {
    return 'border-status-warning-border bg-status-warning-background text-status-warning-foreground'
  }
  if (status === 'done') {
    return 'border-border bg-muted/60 text-muted-foreground'
  }
  return 'border-border bg-background text-foreground'
}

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
        'space-y-2 rounded-lg border border-border/75 bg-card/70 p-2.5 transition-colors',
        task.status === 'done' && 'opacity-70'
      )}
    >
      <div className="flex items-start justify-between gap-1.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="shrink-0 rounded border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none text-foreground">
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
          <button
            type="button"
            disabled={busy}
            onClick={() => onEdit(task)}
            title={t('bots.groups.tasks.edit', 'Edit task')}
            aria-label={t('bots.groups.tasks.edit', 'Edit task')}
            className="inline-flex size-5 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <Pencil className="size-3" aria-hidden />
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleDelete()}
            title={t('bots.groups.tasks.delete', 'Delete task')}
            aria-label={t('bots.groups.tasks.delete', 'Delete task')}
            className="inline-flex size-5 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <Trash2 className="size-3" aria-hidden />
          </button>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <select
          value={task.status}
          disabled={busy}
          onChange={(event) => {
            const next = BOT_GROUP_TASK_STATUSES.find((item) => item === event.target.value)
            if (next) {
              void handleStatusChange(next)
            }
          }}
          aria-label={t('bots.groups.tasks.fieldStatus', 'Status')}
          className={cn(
            'h-6 shrink-0 rounded border px-1.5 text-[10px] font-medium outline-none',
            statusClass(task.status)
          )}
        >
          <option value="todo">{t('bots.groups.tasks.statusTodo', 'Todo')}</option>
          <option value="in_progress">
            {t('bots.groups.tasks.statusInProgress', 'In Progress')}
          </option>
          <option value="in_review">{t('bots.groups.tasks.statusInReview', 'In Review')}</option>
          <option value="done">{t('bots.groups.tasks.statusDone', 'Done')}</option>
        </select>

        <select
          value={task.assigneeBotId ?? ''}
          disabled={busy}
          onChange={(event) => void handleAssigneeChange(event.target.value)}
          aria-label={t('bots.groups.tasks.fieldAssignee', 'Assignee')}
          className="h-6 min-w-0 flex-1 rounded border border-border/75 bg-background px-1.5 text-[11px] text-foreground outline-none"
        >
          <option value="">{t('bots.groups.tasks.unassigned', 'Unassigned')}</option>
          {memberBots.map((bot) => (
            <option key={bot.id} value={bot.id}>
              {bot.name}
            </option>
          ))}
        </select>

        {assigneeBot ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleDispatch()}
            title={t('bots.groups.tasks.dispatchToBot', 'Send to @{{name}}', {
              name: assigneeBot.name
            })}
            aria-label={t('bots.groups.tasks.dispatchToBot', 'Send to @{{name}}', {
              name: assigneeBot.name
            })}
            className="inline-flex h-6 shrink-0 items-center gap-0.5 rounded border border-border/75 bg-background px-1.5 text-[10px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <AtSign className="size-3" aria-hidden />
            <span>{t('bots.groups.tasks.dispatchShort', 'Ask')}</span>
          </button>
        ) : null}
      </div>

      {displayBranch || task.worktreeId ? (
        <div className="flex items-center gap-1.5 pt-0.5">
          {boundWorktree ? (
            <button
              type="button"
              onClick={() => openWorktreeInTerminal(boundWorktree.id, boundWorktree.hostId)}
              title={boundWorktree.path}
              className="flex min-w-0 flex-1 items-center gap-1.5 rounded border border-border/60 bg-muted/35 px-2 py-1 text-left transition-colors hover:bg-accent/70"
            >
              <GitBranch className="size-3 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-foreground">
                {displayBranch || boundWorktree.displayName}
              </span>
              <ArrowUpRight className="size-3 shrink-0 text-muted-foreground" aria-hidden />
            </button>
          ) : (
            <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded border border-border/50 bg-muted/20 px-2 py-1 text-[11px] text-muted-foreground">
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
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleQuickCreateBranch()}
              className="inline-flex h-6 items-center gap-1 rounded border border-border/75 bg-background px-2 text-[10px] font-medium text-foreground transition-colors hover:bg-accent"
            >
              <Plus className="size-3" aria-hidden />
              <span>{t('bots.groups.tasks.quickCreateBranch', 'New branch')}</span>
            </button>
          ) : null}
          {unlinkedWorktrees.length > 0 ? (
            <select
              value=""
              disabled={busy}
              onChange={(event) => {
                if (event.target.value) {
                  void handleBindWorktree(event.target.value)
                }
              }}
              aria-label={t('bots.groups.tasks.quickBindExisting', 'Link worktree…')}
              className="h-6 min-w-0 flex-1 rounded border border-border/75 bg-background px-1.5 font-mono text-[10px] text-muted-foreground outline-none"
            >
              <option value="">{t('bots.groups.tasks.quickBindExisting', 'Link worktree…')}</option>
              {unlinkedWorktrees.map((worktree) => {
                const branchLabel =
                  worktree.branch.replace(/^refs\/heads\//, '') || worktree.head.slice(0, 7)
                return (
                  <option key={worktree.id} value={worktree.id}>
                    {branchLabel}
                  </option>
                )
              })}
            </select>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
