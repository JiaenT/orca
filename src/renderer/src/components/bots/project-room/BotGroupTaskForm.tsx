import { useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { Bot } from '../../../../../shared/bot-types'
import {
  BOT_GROUP_TASK_BRANCH_MAX,
  BOT_GROUP_TASK_CODE_MAX,
  BOT_GROUP_TASK_DESC_MAX,
  BOT_GROUP_TASK_STATUSES,
  BOT_GROUP_TASK_TITLE_MAX,
  extractTaskCodeFromBranch,
  suggestTaskBranchName,
  type BotGroupTask,
  type BotGroupTaskStatus
} from '../../../../../shared/bots/bot-group'
import type { Repo } from '../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../shared/worktree/types'
import type { GroupTaskCreatePayload, GroupTasksController } from './use-bot-group-tasks'

export type TaskBranchLinkMode = 'create' | 'existing' | 'none'

function initialBranchMode(
  initialTask: BotGroupTask | undefined,
  initialWorktree: Worktree | undefined,
  gitRepos: readonly Repo[]
): TaskBranchLinkMode {
  if (initialWorktree || initialTask?.worktreeId) {
    return 'existing'
  }
  return gitRepos.length > 0 ? 'create' : 'none'
}

export function BotGroupTaskForm({
  initialTask,
  initialWorktree,
  defaultCode,
  memberBots,
  gitRepos,
  availableWorktrees,
  repoNameById,
  boundTaskByWorktreeId,
  controller,
  onDone,
  onDispatched,
  onCancel
}: {
  initialTask?: BotGroupTask
  initialWorktree?: Worktree
  defaultCode: string
  memberBots: readonly Bot[]
  gitRepos: readonly Repo[]
  availableWorktrees: readonly Worktree[]
  repoNameById: ReadonlyMap<string, string>
  boundTaskByWorktreeId: ReadonlyMap<string, BotGroupTask>
  controller: GroupTasksController
  onDone: () => void
  onDispatched: (
    message: Parameters<Parameters<GroupTasksController['dispatchTask']>[2]>[0]
  ) => void
  onCancel: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const isEdit = Boolean(initialTask)
  const initialBranch = initialWorktree
    ? initialWorktree.branch.replace(/^refs\/heads\//, '')
    : (initialTask?.branch ?? '')
  const derivedCode =
    initialTask?.code ??
    (initialWorktree ? (extractTaskCodeFromBranch(initialBranch) ?? defaultCode) : defaultCode)

  const [code, setCode] = useState(derivedCode)
  const [title, setTitle] = useState(initialTask?.title ?? (initialWorktree?.displayName || ''))
  const [description, setDescription] = useState(initialTask?.description ?? '')
  const [status, setStatus] = useState<BotGroupTaskStatus>(initialTask?.status ?? 'todo')
  const [assigneeBotId, setAssigneeBotId] = useState(initialTask?.assigneeBotId ?? '')
  const [branchMode, setBranchMode] = useState<TaskBranchLinkMode>(() =>
    initialBranchMode(initialTask, initialWorktree, gitRepos)
  )
  const [selectedRepoId, setSelectedRepoId] = useState(
    initialTask?.repoId ?? initialWorktree?.repoId ?? gitRepos[0]?.id ?? ''
  )
  const [branchName, setBranchName] = useState(
    () => initialBranch || suggestTaskBranchName(derivedCode)
  )
  const [branchTouched, setBranchTouched] = useState(Boolean(initialBranch))
  const [selectedWorktreeId, setSelectedWorktreeId] = useState(
    initialWorktree?.id ?? initialTask?.worktreeId ?? ''
  )
  const [dispatchOnSave, setDispatchOnSave] = useState(!isEdit)
  const [saving, setSaving] = useState(false)

  const handleCodeChange = (nextCode: string): void => {
    setCode(nextCode)
    if (!branchTouched) {
      setBranchName(suggestTaskBranchName(nextCode || defaultCode))
    }
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (saving || !title.trim()) {
      return
    }
    setSaving(true)

    let repoId: string | null = initialTask?.repoId ?? null
    let worktreeId: string | null = initialTask?.worktreeId ?? null
    let worktreePath: string | null = initialTask?.worktreePath ?? null
    let branch: string | null = initialTask?.branch ?? null

    if (branchMode === 'none') {
      repoId = null
      worktreeId = null
      worktreePath = null
      branch = null
    } else if (branchMode === 'existing') {
      const picked = availableWorktrees.find((entry) => entry.id === selectedWorktreeId)
      if (picked) {
        repoId = picked.repoId
        worktreeId = picked.id
        worktreePath = picked.path
        branch = picked.branch.replace(/^refs\/heads\//, '') || null
      } else {
        repoId = null
        worktreeId = null
        worktreePath = null
        branch = null
      }
    } else if (branchMode === 'create' && selectedRepoId) {
      const targetBranch = branchName.trim() || suggestTaskBranchName(code || defaultCode)
      const created = await controller.createWorktreeForTask({
        repoId: selectedRepoId,
        code: code.trim() || defaultCode,
        title: title.trim(),
        branch: targetBranch
      })
      if (!created) {
        setSaving(false)
        return
      }
      repoId = created.repoId
      worktreeId = created.worktreeId
      worktreePath = created.worktreePath
      branch = created.branch
    }

    const basePayload: GroupTaskCreatePayload = {
      ...(code.trim() ? { code: code.trim() } : {}),
      title: title.trim(),
      description: description.trim() || undefined,
      status,
      assigneeBotId: assigneeBotId || null,
      repoId,
      worktreeId,
      worktreePath,
      branch
    }

    const saved = initialTask
      ? await controller.updateTask({
          taskId: initialTask.id,
          ...basePayload,
          description: description.trim() || null
        })
      : await controller.createTask(basePayload)

    if (!saved) {
      setSaving(false)
      return
    }

    if (!isEdit && dispatchOnSave && saved.assigneeBotId) {
      const bot = memberBots.find((candidate) => candidate.id === saved.assigneeBotId)
      if (bot) {
        await controller.dispatchTask(saved, bot.name, onDispatched)
      }
    }
    setSaving(false)
    onDone()
  }

  return (
    <form
      onSubmit={(event) => void handleSubmit(event)}
      className="space-y-2.5 rounded-lg border border-border bg-card p-2.5"
    >
      <div className="flex items-center gap-1.5">
        <input
          type="text"
          value={code}
          maxLength={BOT_GROUP_TASK_CODE_MAX}
          onChange={(event) => handleCodeChange(event.target.value)}
          placeholder={defaultCode}
          aria-label={t('bots.groups.tasks.fieldCode', 'Task ID')}
          className="h-7 w-24 shrink-0 rounded border border-border bg-background px-2 font-mono text-[11px] font-medium text-foreground outline-none focus:border-ring"
        />
        <select
          value={status}
          onChange={(event) => {
            const next = BOT_GROUP_TASK_STATUSES.find((item) => item === event.target.value)
            if (next) {
              setStatus(next)
            }
          }}
          aria-label={t('bots.groups.tasks.fieldStatus', 'Status')}
          className="h-7 flex-1 rounded border border-border bg-background px-2 text-[11px] text-foreground outline-none focus:border-ring"
        >
          <option value="todo">{t('bots.groups.tasks.statusTodo', 'Todo')}</option>
          <option value="in_progress">
            {t('bots.groups.tasks.statusInProgress', 'In Progress')}
          </option>
          <option value="in_review">{t('bots.groups.tasks.statusInReview', 'In Review')}</option>
          <option value="done">{t('bots.groups.tasks.statusDone', 'Done')}</option>
        </select>
      </div>

      <input
        type="text"
        required
        value={title}
        maxLength={BOT_GROUP_TASK_TITLE_MAX}
        onChange={(event) => setTitle(event.target.value)}
        placeholder={t('bots.groups.tasks.fieldTitlePlaceholder', 'Task summary…')}
        className="h-7 w-full rounded border border-border bg-background px-2 text-xs text-foreground outline-none focus:border-ring"
      />

      <textarea
        value={description}
        rows={2}
        maxLength={BOT_GROUP_TASK_DESC_MAX}
        onChange={(event) => setDescription(event.target.value)}
        placeholder={t('bots.groups.tasks.fieldDescPlaceholder', 'Acceptance criteria or notes…')}
        className="scrollbar-sleek w-full resize-none rounded border border-border bg-background px-2 py-1.5 text-[11px] text-foreground outline-none focus:border-ring"
      />

      <div className="space-y-1">
        <span className="block text-[10px] font-medium text-muted-foreground">
          {t('bots.groups.tasks.fieldAssignee', 'Assignee')}
        </span>
        <select
          value={assigneeBotId}
          onChange={(event) => setAssigneeBotId(event.target.value)}
          className="h-7 w-full rounded border border-border bg-background px-2 text-[11px] text-foreground outline-none focus:border-ring"
        >
          <option value="">{t('bots.groups.tasks.unassigned', 'Unassigned')}</option>
          {memberBots.map((bot) => (
            <option key={bot.id} value={bot.id}>
              {bot.title ? `${bot.name} (${bot.title})` : bot.name}
            </option>
          ))}
        </select>
      </div>

      {gitRepos.length > 0 || availableWorktrees.length > 0 ? (
        <div className="space-y-1.5 rounded border border-border/70 bg-muted/25 p-2">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-medium text-muted-foreground">
              {t('bots.groups.tasks.fieldBranchSection', 'Git Branch & Worktree')}
            </span>
            <div className="flex items-center gap-1 text-[10px]">
              {gitRepos.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setBranchMode('create')}
                  className={
                    branchMode === 'create'
                      ? 'rounded bg-foreground px-1.5 py-0.5 text-background'
                      : 'rounded px-1.5 py-0.5 text-muted-foreground hover:text-foreground'
                  }
                >
                  {t('bots.groups.tasks.branchModeCreate', 'New branch')}
                </button>
              ) : null}
              {availableWorktrees.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setBranchMode('existing')}
                  className={
                    branchMode === 'existing'
                      ? 'rounded bg-foreground px-1.5 py-0.5 text-background'
                      : 'rounded px-1.5 py-0.5 text-muted-foreground hover:text-foreground'
                  }
                >
                  {t('bots.groups.tasks.branchModeExisting', 'Link existing')}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setBranchMode('none')}
                className={
                  branchMode === 'none'
                    ? 'rounded bg-foreground px-1.5 py-0.5 text-background'
                    : 'rounded px-1.5 py-0.5 text-muted-foreground hover:text-foreground'
                }
              >
                {t('bots.groups.tasks.branchModeNone', 'None')}
              </button>
            </div>
          </div>

          {branchMode === 'create' ? (
            <div className="space-y-1.5">
              {gitRepos.length > 1 ? (
                <select
                  value={selectedRepoId}
                  onChange={(event) => setSelectedRepoId(event.target.value)}
                  className="h-7 w-full rounded border border-border bg-background px-2 text-[11px] text-foreground outline-none focus:border-ring"
                >
                  {gitRepos.map((repo) => (
                    <option key={repo.id} value={repo.id}>
                      {repo.displayName}
                    </option>
                  ))}
                </select>
              ) : null}
              <input
                type="text"
                value={branchName}
                maxLength={BOT_GROUP_TASK_BRANCH_MAX}
                onChange={(event) => {
                  setBranchTouched(true)
                  setBranchName(event.target.value)
                }}
                placeholder="feat/bs-1"
                className="h-7 w-full rounded border border-border bg-background px-2 font-mono text-[11px] text-foreground outline-none focus:border-ring"
              />
            </div>
          ) : null}

          {branchMode === 'existing' ? (
            <select
              value={selectedWorktreeId}
              onChange={(event) => setSelectedWorktreeId(event.target.value)}
              className="h-7 w-full rounded border border-border bg-background px-2 font-mono text-[11px] text-foreground outline-none focus:border-ring"
            >
              <option value="">{t('bots.groups.tasks.selectWorktree', 'Select worktree…')}</option>
              {availableWorktrees.map((worktree) => {
                const branchLabel =
                  worktree.branch.replace(/^refs\/heads\//, '') || worktree.head.slice(0, 7)
                const repoName = repoNameById.get(worktree.repoId)
                const linkedTask = boundTaskByWorktreeId.get(worktree.id)
                const suffix =
                  linkedTask && linkedTask.id !== initialTask?.id ? ` [${linkedTask.code}]` : ''
                return (
                  <option key={worktree.id} value={worktree.id}>
                    {repoName ? `${branchLabel} · ${repoName}` : branchLabel}
                    {suffix}
                  </option>
                )
              })}
            </select>
          ) : null}
        </div>
      ) : null}

      {!isEdit && assigneeBotId ? (
        <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-muted-foreground">
          <input
            type="checkbox"
            checked={dispatchOnSave}
            onChange={(event) => setDispatchOnSave(event.target.checked)}
            className="size-3.5 accent-foreground"
          />
          <span>{t('bots.groups.tasks.dispatchOnCreate', 'Mention assignee in chat now')}</span>
        </label>
      ) : null}

      <div className="flex items-center justify-end gap-1.5 pt-0.5">
        <button
          type="button"
          onClick={onCancel}
          className="h-7 rounded px-2 text-[11px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          {t('common.cancel', 'Cancel')}
        </button>
        <button
          type="submit"
          disabled={saving || !title.trim()}
          className="h-7 rounded bg-foreground px-2.5 text-[11px] font-medium text-background transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {saving ? t('common.saving', 'Saving…') : t('common.save', 'Save')}
        </button>
      </div>
    </form>
  )
}
