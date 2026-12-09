import { useEffect, useId, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { botErrorMessage } from '@/components/bots/bot-presentation'
import {
  TaskAssigneeSelect,
  TaskStatusSelect
} from '@/components/bots/project-room/BotGroupTaskSelects'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import { useBots } from '@/lib/bot-catalog'
import { refreshBotGroups, useBotGroups } from '@/lib/bot-group-list'
import { callBotRpc, ownBotHost } from '@/lib/bot-hosts'
import {
  BOT_GROUP_TASK_CODE_MAX,
  BOT_GROUP_TASK_DESC_MAX,
  BOT_GROUP_TASK_TITLE_MAX,
  buildTaskDispatchMessage,
  extractTaskCodeFromBranch,
  type BotGroupMessage,
  type BotGroupTask,
  type BotGroupTaskStatus
} from '../../../../../shared/bots/bot-group'
import type { BotWorktreeCandidateGroup } from '../../../../../shared/bots/bot-worktree-workbench'
import { createNonSecureContextUuid as createBrowserUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'
import type { Worktree } from '../../../../../shared/worktree/types'

function OpcWorktreeLinkTaskForm({
  worktree,
  candidateGroups,
  onClose,
  onLinked
}: {
  worktree: Worktree
  candidateGroups: readonly BotWorktreeCandidateGroup[]
  onClose: () => void
  onLinked: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const dispatchCheckboxId = useId()
  const allBots = useBots()
  const groups = useBotGroups()

  const displayBranch = worktree.branch.replace(/^refs\/heads\//, '') || worktree.displayName
  const extractedCode = extractTaskCodeFromBranch(displayBranch)

  const [groupId, setGroupId] = useState(() => candidateGroups[0]?.id ?? '')
  const [code, setCode] = useState(() => extractedCode ?? '')
  const [codeTouched, setCodeTouched] = useState(() => Boolean(extractedCode))
  const [title, setTitle] = useState(() => worktree.displayName || displayBranch)
  const [description, setDescription] = useState('')
  const [status, setStatus] = useState<BotGroupTaskStatus>('in_progress')
  const [assigneeBotId, setAssigneeBotId] = useState('')
  const [dispatchOnSave, setDispatchOnSave] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!groupId || codeTouched) {
      return
    }
    let cancelled = false
    void callBotRpc<{ tasks: BotGroupTask[]; nextCode: string }>(
      ownBotHost(),
      'bots.groups.tasks.list',
      { groupId }
    )
      .then((res) => {
        if (!cancelled && !codeTouched) {
          setCode(res.nextCode)
        }
      })
      .catch(() => {
        // Ignore; server assigns nextCode if left blank.
      })
    return () => {
      cancelled = true
    }
  }, [codeTouched, groupId])

  const selectedCandidate = candidateGroups.find((entry) => entry.id === groupId) ?? null
  const memberBots = useMemo(() => {
    if (!selectedCandidate) {
      return []
    }
    const memberIds = new Set(selectedCandidate.members.map((member) => member.id))
    return allBots.filter((bot) => memberIds.has(bot.id))
  }, [allBots, selectedCandidate])

  const handleSave = async (): Promise<void> => {
    const trimmedTitle = title.trim()
    if (!groupId || !trimmedTitle || saving) {
      return
    }
    setSaving(true)
    try {
      const targetGroup = groups.find((entry) => entry.id === groupId)
      const { task } = await callBotRpc<{ task: BotGroupTask }>(
        targetGroup ?? ownBotHost(),
        'bots.groups.tasks.create',
        {
          groupId,
          ...(code.trim() ? { code: code.trim() } : {}),
          title: trimmedTitle,
          ...(description.trim() ? { description: description.trim() } : {}),
          status,
          assigneeBotId: assigneeBotId || null,
          repoId: worktree.repoId,
          worktreeId: worktree.id,
          worktreePath: worktree.path,
          branch: displayBranch
        }
      )
      if (dispatchOnSave && assigneeBotId && targetGroup) {
        const assignee = memberBots.find((bot) => bot.id === assigneeBotId)
        if (assignee) {
          const text = buildTaskDispatchMessage(task, assignee.name)
          await callBotRpc<{ message: BotGroupMessage }>(targetGroup, 'bots.groups.send', {
            groupId: targetGroup.id,
            revision: targetGroup.revision,
            messageId: createBrowserUuid(),
            text
          })
        }
      }
      await refreshBotGroups()
      toast.success(t('opc.worktree.linkTaskSuccess', 'Linked task {{code}}', { code: task.code }))
      onLinked()
      onClose()
    } catch (error) {
      toast.error(botErrorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>{t('opc.worktree.linkTaskTitle', 'Link project task')}</DialogTitle>
        <DialogDescription>
          {t(
            'opc.worktree.linkTaskDescription',
            'Bind this worktree ({{branch}}) to a project room task so its progress and Bot conversations stay synced here.',
            { branch: displayBranch }
          )}
        </DialogDescription>
      </DialogHeader>

      <div className="grid gap-3 py-1">
        <div className="grid gap-1.5">
          <Label variant="settings">{t('opc.worktree.linkTaskGroup', 'Project room')}</Label>
          <Select value={groupId} onValueChange={setGroupId} disabled={saving}>
            <SelectTrigger
              size="sm"
              density="compact"
              aria-label={t('opc.worktree.linkTaskGroup', 'Project room')}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              {candidateGroups.map((entry) => (
                <SelectItem key={entry.id} value={entry.id}>
                  {entry.repoMatched
                    ? `${entry.name} · ${t('opc.worktree.repoMatchedTag', 'Repo matched')}`
                    : entry.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="grid gap-1.5">
            <Label variant="settings">{t('bots.groups.tasks.fieldCode', 'Task ID')}</Label>
            <Input
              value={code}
              disabled={saving}
              maxLength={BOT_GROUP_TASK_CODE_MAX}
              onChange={(event) => {
                setCodeTouched(true)
                setCode(event.target.value)
              }}
              placeholder="BS-1"
              variant="code"
            />
          </div>
          <div className="col-span-2 grid gap-1.5">
            <Label variant="settings">{t('opc.worktree.linkTaskTitleLabel', 'Title')}</Label>
            <Input
              value={title}
              disabled={saving}
              maxLength={BOT_GROUP_TASK_TITLE_MAX}
              onChange={(event) => setTitle(event.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="grid gap-1.5">
            <Label variant="settings">{t('bots.groups.tasks.fieldStatus', 'Status')}</Label>
            <TaskStatusSelect value={status} disabled={saving} onValueChange={setStatus} />
          </div>
          <div className="grid gap-1.5">
            <Label variant="settings">{t('bots.groups.tasks.fieldAssignee', 'Assignee')}</Label>
            <TaskAssigneeSelect
              value={assigneeBotId}
              memberBots={memberBots}
              disabled={saving}
              onValueChange={setAssigneeBotId}
            />
          </div>
        </div>

        <div className="grid gap-1.5">
          <Label variant="settings">{t('opc.worktree.linkTaskDescLabel', 'Description')}</Label>
          <Textarea
            value={description}
            disabled={saving}
            maxLength={BOT_GROUP_TASK_DESC_MAX}
            onChange={(event) => setDescription(event.target.value)}
            rows={2}
            placeholder={t(
              'bots.groups.tasks.fieldDescPlaceholder',
              'Acceptance criteria or notes…'
            )}
          />
        </div>

        {assigneeBotId ? (
          <div className="flex items-center gap-2 pt-1">
            <Checkbox
              id={dispatchCheckboxId}
              checked={dispatchOnSave}
              disabled={saving}
              onCheckedChange={(checked) => setDispatchOnSave(checked === true)}
            />
            <Label htmlFor={dispatchCheckboxId} variant="settings" className="cursor-pointer">
              {t('bots.groups.tasks.dispatchOnCreate', 'Mention assignee in chat now')}
            </Label>
          </div>
        ) : null}
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" size="sm" disabled={saving} onClick={onClose}>
          {t('common.cancel', 'Cancel')}
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={saving || !groupId || title.trim().length === 0}
          onClick={() => void handleSave()}
        >
          {saving ? t('common.saving', 'Saving…') : t('opc.worktree.linkTaskSubmit', 'Save & link')}
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}

export function OpcWorktreeLinkTaskDialog({
  open,
  onOpenChange,
  worktree,
  candidateGroups,
  onLinked
}: {
  open: boolean
  onOpenChange: (next: boolean) => void
  worktree: Worktree
  candidateGroups: readonly BotWorktreeCandidateGroup[]
  onLinked: () => void
}): React.JSX.Element {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <OpcWorktreeLinkTaskForm
          key={worktree.id}
          worktree={worktree}
          candidateGroups={candidateGroups}
          onClose={() => onOpenChange(false)}
          onLinked={onLinked}
        />
      ) : null}
    </Dialog>
  )
}
