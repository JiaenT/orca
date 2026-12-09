import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import type { Bot } from '../../../../../shared/bot-types'
import {
  BOT_GROUP_TASK_CODE_MAX,
  BOT_GROUP_TASK_DESC_MAX,
  BOT_GROUP_TASK_TITLE_MAX,
  extractTaskCodeFromBranch,
  suggestTaskBranchName,
  type BotGroupTask,
  type BotGroupTaskStatus
} from '../../../../../shared/bots/bot-group'
import type { Repo } from '../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../shared/worktree/types'
import { BotGroupTaskBranchFields, type TaskBranchLinkMode } from './BotGroupTaskBranchFields'
import { TaskAssigneeSelect, TaskStatusSelect } from './BotGroupTaskSelects'
import type { GroupTaskCreatePayload, GroupTasksController } from './use-bot-group-tasks'

export type { TaskBranchLinkMode }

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
  const dispatchCheckboxId = useId()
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
        <Input
          type="text"
          variant="code"
          density="compact"
          value={code}
          maxLength={BOT_GROUP_TASK_CODE_MAX}
          onChange={(event) => handleCodeChange(event.target.value)}
          placeholder={defaultCode}
          aria-label={t('bots.groups.tasks.fieldCode', 'Task ID')}
          className="w-24 shrink-0"
        />
        <TaskStatusSelect value={status} onValueChange={setStatus} className="flex-1" />
      </div>

      <Input
        type="text"
        required
        density="compact"
        value={title}
        maxLength={BOT_GROUP_TASK_TITLE_MAX}
        onChange={(event) => setTitle(event.target.value)}
        placeholder={t('bots.groups.tasks.fieldTitlePlaceholder', 'Task summary…')}
      />

      <Textarea
        value={description}
        rows={2}
        maxLength={BOT_GROUP_TASK_DESC_MAX}
        onChange={(event) => setDescription(event.target.value)}
        placeholder={t('bots.groups.tasks.fieldDescPlaceholder', 'Acceptance criteria or notes…')}
      />

      <div className="space-y-1">
        <Label variant="settings">{t('bots.groups.tasks.fieldAssignee', 'Assignee')}</Label>
        <TaskAssigneeSelect
          value={assigneeBotId}
          memberBots={memberBots}
          showRoleTitle
          onValueChange={setAssigneeBotId}
          className="w-full"
        />
      </div>

      {gitRepos.length > 0 || availableWorktrees.length > 0 ? (
        <BotGroupTaskBranchFields
          branchMode={branchMode}
          onBranchModeChange={setBranchMode}
          gitRepos={gitRepos}
          selectedRepoId={selectedRepoId}
          onRepoChange={setSelectedRepoId}
          branchName={branchName}
          onBranchNameChange={(next) => {
            setBranchTouched(true)
            setBranchName(next)
          }}
          availableWorktrees={availableWorktrees}
          selectedWorktreeId={selectedWorktreeId}
          onWorktreeChange={setSelectedWorktreeId}
          repoNameById={repoNameById}
          boundTaskByWorktreeId={boundTaskByWorktreeId}
          editingTaskId={initialTask?.id}
        />
      ) : null}

      {!isEdit && assigneeBotId ? (
        <div className="flex items-center gap-2">
          <Checkbox
            id={dispatchCheckboxId}
            size="sm"
            checked={dispatchOnSave}
            onCheckedChange={(checked) => setDispatchOnSave(checked === true)}
          />
          <Label htmlFor={dispatchCheckboxId} variant="settings" className="cursor-pointer">
            {t('bots.groups.tasks.dispatchOnCreate', 'Mention assignee in chat now')}
          </Label>
        </div>
      ) : null}

      <div className="flex items-center justify-end gap-1.5 pt-0.5">
        <Button type="button" variant="ghost" size="xs" onClick={onCancel}>
          {t('common.cancel', 'Cancel')}
        </Button>
        <Button type="submit" size="xs" disabled={saving || !title.trim()}>
          {saving ? t('common.saving', 'Saving…') : t('common.save', 'Save')}
        </Button>
      </div>
    </form>
  )
}
