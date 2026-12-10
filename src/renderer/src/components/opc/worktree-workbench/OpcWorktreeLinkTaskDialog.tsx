import { useId, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { botErrorMessage } from '@/components/bots/bot-presentation'
import { OpcStatusIcon } from '@/components/opc/OpcStatusIcon'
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
import { createOwnerBotItem } from '@/lib/opc-bot-items-store'
import { BOT_PMO_TASK_DESC_MAX, BOT_PMO_TASK_TITLE_MAX } from '../../../../../shared/bots/bot-group'
import { formatBotItemNumber } from '../../../../../shared/bots/bot-items'
import type { BotWorktreeCandidateGroup } from '../../../../../shared/bots/bot-worktree-workbench'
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
  const wakeCheckboxId = useId()
  const allBots = useBots()

  const displayBranch = worktree.branch.replace(/^refs\/heads\//, '') || worktree.displayName
  const [groupId, setGroupId] = useState(() => candidateGroups[0]?.id ?? '')

  const selectedCandidate = candidateGroups.find((entry) => entry.id === groupId) ?? null
  const memberBots = useMemo(() => {
    if (!selectedCandidate) {
      return []
    }
    const memberIds = new Set(selectedCandidate.members.map((member) => member.id))
    return allBots.filter((bot) => memberIds.has(bot.id))
  }, [allBots, selectedCandidate])

  const [assigneeBotId, setAssigneeBotId] = useState(() => memberBots[0]?.id ?? '')
  const [title, setTitle] = useState(() => worktree.displayName || displayBranch)
  const [description, setDescription] = useState('')
  const [status, setStatus] = useState<'planned' | 'working'>('working')
  const [wake, setWake] = useState(true)
  const [saving, setSaving] = useState(false)

  const effectiveAssigneeBotId = memberBots.some((bot) => bot.id === assigneeBotId)
    ? assigneeBotId
    : (memberBots[0]?.id ?? '')

  const handleSave = async (): Promise<void> => {
    const trimmedTitle = title.trim()
    if (!groupId || !effectiveAssigneeBotId || !trimmedTitle || saving) {
      return
    }
    setSaving(true)
    try {
      const created = await createOwnerBotItem({
        botId: effectiveAssigneeBotId,
        groupId,
        title: trimmedTitle,
        ...(description.trim() ? { description: description.trim() } : {}),
        status,
        wake,
        worktreePath: worktree.path,
        branch: displayBranch
      })
      toast.success(
        t('opc.worktree.linkTaskSuccess', 'Linked task {{code}}', {
          code: formatBotItemNumber(created.number)
        })
      )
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

        <div className="grid gap-1.5">
          <Label variant="settings">{t('opc.worktree.linkTaskTitleLabel', 'Title')}</Label>
          <Input
            value={title}
            disabled={saving}
            maxLength={BOT_PMO_TASK_TITLE_MAX}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={t('opc.tasks.titlePlaceholder', 'Describe the deliverable…')}
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="grid gap-1.5">
            <Label variant="settings">{t('opc.tasks.fieldStatus', 'Initial status')}</Label>
            <Select
              value={status}
              disabled={saving}
              onValueChange={(next) => {
                const nextStatus = next === 'planned' ? 'planned' : 'working'
                setStatus(nextStatus)
                setWake(nextStatus === 'working')
              }}
            >
              <SelectTrigger size="sm" density="compact">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectItem value="planned">
                  <span className="inline-flex items-center gap-1.5">
                    <OpcStatusIcon status="planned" size={14} />
                    <span>{t('opc.tasks.colPlanned', 'Planned')}</span>
                  </span>
                </SelectItem>
                <SelectItem value="working">
                  <span className="inline-flex items-center gap-1.5">
                    <OpcStatusIcon status="working" size={14} />
                    <span>{t('opc.tasks.colWorking', 'In progress')}</span>
                  </span>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label variant="settings">{t('opc.worktree.linkTaskAgent', 'Responsible Agent')}</Label>
            <Select
              value={effectiveAssigneeBotId}
              disabled={saving || memberBots.length === 0}
              onValueChange={setAssigneeBotId}
            >
              <SelectTrigger size="sm" density="compact">
                <SelectValue placeholder={t('opc.tasks.selectAgent', 'Select Agent')} />
              </SelectTrigger>
              <SelectContent position="popper">
                {memberBots.map((bot) => (
                  <SelectItem key={bot.id} value={bot.id}>
                    {bot.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {memberBots.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            {t(
              'opc.worktree.linkTaskNoMembers',
              'Add at least one Agent to this project room first.'
            )}
          </p>
        ) : null}

        <div className="grid gap-1.5">
          <Label variant="settings">{t('opc.worktree.linkTaskDescLabel', 'Description')}</Label>
          <Textarea
            value={description}
            disabled={saving}
            maxLength={BOT_PMO_TASK_DESC_MAX}
            onChange={(event) => setDescription(event.target.value)}
            rows={2}
            placeholder={t(
              'opc.tasks.descriptionPlaceholder',
              'Optional acceptance criteria, context, or branch hints…'
            )}
          />
        </div>

        {effectiveAssigneeBotId ? (
          <div className="flex items-center gap-2 pt-1">
            <Checkbox
              id={wakeCheckboxId}
              checked={wake}
              disabled={saving}
              onCheckedChange={(checked) => setWake(checked === true)}
            />
            <Label htmlFor={wakeCheckboxId} variant="settings" className="cursor-pointer">
              {t('opc.tasks.wakeAgentLabel', 'Wake Agent immediately to pick this up')}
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
          disabled={saving || !groupId || !effectiveAssigneeBotId || title.trim().length === 0}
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
