import { useId, useMemo, useState } from 'react'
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
import type { Bot } from '../../../../../shared/bot-types'
import type { BotGroup } from '../../../../../shared/bots/bot-group'
import type { BotItemsOwnerAddParams } from '../../../../../shared/rpc-contract/bots-items-params'

const HOME_CHAT_SENTINEL = '__home_chat__'

type QuickCreateProps = {
  open: boolean
  defaultStatus: 'planned' | 'working'
  defaultBotId: string
  defaultGroupId?: string
  bots: readonly Bot[]
  groups: readonly BotGroup[]
  onOpenChange: (open: boolean) => void
  onSubmit: (input: BotItemsOwnerAddParams) => Promise<boolean>
}

function OpcQuickCreateForm({
  defaultStatus,
  defaultBotId,
  defaultGroupId,
  bots,
  groups,
  onCancel,
  onSubmit
}: Omit<QuickCreateProps, 'open' | 'onOpenChange'> & {
  onCancel: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const titleId = useId()
  const descId = useId()
  const wakeId = useId()

  const [botId, setBotId] = useState(defaultBotId || (bots[0]?.id ?? ''))
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [status, setStatus] = useState<'planned' | 'working'>(defaultStatus)
  const [groupId, setGroupId] = useState<string>(defaultGroupId || HOME_CHAT_SENTINEL)
  const [wake, setWake] = useState(defaultStatus === 'working')
  const [submitting, setSubmitting] = useState(false)

  const eligibleGroups = useMemo(
    () => groups.filter((group) => group.members.some((member) => member.botId === botId)),
    [botId, groups]
  )

  const effectiveGroupId = eligibleGroups.some((group) => group.id === groupId)
    ? groupId
    : HOME_CHAT_SENTINEL

  const canSubmit = Boolean(title.trim()) && Boolean(botId) && !submitting

  const handleSubmit = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault()
    if (!canSubmit) {
      return
    }
    setSubmitting(true)
    try {
      const ok = await onSubmit({
        botId,
        title: title.trim(),
        ...(description.trim() ? { description: description.trim() } : {}),
        status,
        wake,
        ...(effectiveGroupId !== HOME_CHAT_SENTINEL ? { groupId: effectiveGroupId } : {})
      })
      if (ok) {
        onCancel()
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-3.5">
      <div className="flex flex-col gap-1.5">
        <Label variant="settings" htmlFor={titleId}>
          {t('opc.tasks.fieldTitle', 'Title')}
        </Label>
        <Input
          id={titleId}
          autoFocus
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder={t('opc.tasks.titlePlaceholder', 'Describe the deliverable…')}
          data-opc-quick-create-title=""
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label variant="settings" htmlFor={descId}>
          {t('opc.tasks.fieldDescription', 'Description')}
        </Label>
        <Textarea
          id={descId}
          rows={3}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder={t(
            'opc.tasks.descriptionPlaceholder',
            'Optional acceptance criteria, context, or branch hints…'
          )}
          data-opc-quick-create-desc=""
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <Label variant="settings">{t('opc.tasks.fieldAgent', 'Agent')}</Label>
          <Select value={botId} onValueChange={setBotId} disabled={bots.length === 0}>
            <SelectTrigger size="sm" data-opc-quick-create-bot="">
              <SelectValue placeholder={t('opc.tasks.selectAgent', 'Select Agent')} />
            </SelectTrigger>
            <SelectContent>
              {bots.map((bot) => (
                <SelectItem key={bot.id} value={bot.id}>
                  {bot.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label variant="settings">{t('opc.tasks.fieldStatus', 'Initial status')}</Label>
          <Select
            value={status}
            onValueChange={(next) => {
              const nextStatus = next === 'working' ? 'working' : 'planned'
              setStatus(nextStatus)
              setWake(nextStatus === 'working')
            }}
          >
            <SelectTrigger size="sm" data-opc-quick-create-status="">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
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
      </div>

      {eligibleGroups.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          <Label variant="settings">{t('opc.tasks.fieldGroup', 'Target room (optional)')}</Label>
          <Select value={effectiveGroupId} onValueChange={setGroupId}>
            <SelectTrigger size="sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={HOME_CHAT_SENTINEL}>
                {t('opc.tasks.homeChatOption', 'Agent Home Chat')}
              </SelectItem>
              {eligibleGroups.map((group) => (
                <SelectItem key={group.id} value={group.id}>
                  {group.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}

      <div className="flex items-center gap-2 pt-0.5">
        <Checkbox
          id={wakeId}
          checked={wake}
          onCheckedChange={(checked) => setWake(checked === true)}
          data-opc-quick-create-wake=""
        />
        <Label htmlFor={wakeId}>
          {t('opc.tasks.wakeAgentLabel', 'Wake Agent immediately to pick this up')}
        </Label>
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          {t('common.cancel', 'Cancel')}
        </Button>
        <Button type="submit" disabled={!canSubmit} data-opc-quick-create-submit="">
          {submitting
            ? t('opc.tasks.creating', 'Creating…')
            : t('opc.tasks.createSubmit', 'Create task')}
        </Button>
      </DialogFooter>
    </form>
  )
}

export function OpcQuickCreateDialog(props: QuickCreateProps): React.JSX.Element {
  const t = useTranslate()

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent data-opc-quick-create-dialog="">
        <DialogHeader>
          <DialogTitle>{t('opc.tasks.quickCreateTitle', 'New task')}</DialogTitle>
          <DialogDescription>
            {t(
              'opc.tasks.quickCreateDesc',
              'Create a native Bot task and optionally wake the Agent immediately.'
            )}
          </DialogDescription>
        </DialogHeader>

        {props.open ? (
          <OpcQuickCreateForm
            defaultStatus={props.defaultStatus}
            defaultBotId={props.defaultBotId}
            defaultGroupId={props.defaultGroupId}
            bots={props.bots}
            groups={props.groups}
            onCancel={() => props.onOpenChange(false)}
            onSubmit={props.onSubmit}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
