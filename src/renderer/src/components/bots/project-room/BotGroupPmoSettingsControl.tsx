import { useId } from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useTranslate } from '@/i18n/use-translate'
import type { Bot } from '../../../../../shared/bot-types'
import {
  DEFAULT_BOT_GROUP_PMO_APPROVAL_MODE,
  type BotGroupPmoApprovalMode
} from '../../../../../shared/bots/bot-group'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'

export const CREATE_NEW_PMO_VALUE = '__create_pmo__'

export type BotGroupPmoDraftState = {
  choice: string | null
  approvalMode: BotGroupPmoApprovalMode
}

function isPmoApprovalMode(value: string): value is BotGroupPmoApprovalMode {
  return value === 'approve' || value === 'auto'
}

export function BotGroupPmoSettingsControl({
  allBots,
  value,
  onChange,
  disabled
}: {
  allBots: readonly Bot[]
  value: BotGroupPmoDraftState
  onChange: (next: BotGroupPmoDraftState) => void
  disabled: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const toggleId = useId()
  const selectId = useId()

  const localBots = allBots.filter((bot) => bot.hostId === LOCAL_EXECUTION_HOST_ID)
  const existingPmos = localBots.filter((bot) => bot.isProjectManager === true)
  const otherLocalBots = localBots.filter((bot) => bot.isProjectManager !== true)
  const enabled = value.choice !== null

  const defaultChoice = existingPmos[0]?.id ?? CREATE_NEW_PMO_VALUE

  const handleToggle = (checked: boolean | 'indeterminate'): void => {
    if (checked === true) {
      onChange({
        choice: value.choice ?? defaultChoice,
        approvalMode: value.approvalMode ?? DEFAULT_BOT_GROUP_PMO_APPROVAL_MODE
      })
      return
    }
    onChange({
      choice: null,
      approvalMode: DEFAULT_BOT_GROUP_PMO_APPROVAL_MODE
    })
  }

  return (
    <div className="space-y-2.5 rounded-md border border-border/70 bg-muted/20 p-2.5">
      <div className="flex items-start gap-2">
        <Checkbox
          id={toggleId}
          checked={enabled}
          disabled={disabled}
          onCheckedChange={handleToggle}
          className="mt-0.5"
        />
        <div className="min-w-0 flex-1 space-y-0.5">
          <Label htmlFor={toggleId} variant="dialog" className="cursor-pointer">
            {t(
              'bots.groups.projectRoom.pmoToggleLabel',
              'Assign a PMO to maintain this project & Onepage'
            )}
          </Label>
          <p className="text-[11px] leading-snug text-muted-foreground">
            {t(
              'bots.groups.projectRoom.pmoToggleHint',
              'Grants exclusive PROJECT.md write access and built-in project-management skills.'
            )}
          </p>
        </div>
      </div>

      {enabled ? (
        <div className="space-y-2 pl-6">
          <div className="space-y-1">
            <Label htmlFor={selectId} variant="settings">
              {t('bots.groups.projectRoom.pmoAgentLabel', 'PMO Agent')}
            </Label>
            <Select
              disabled={disabled}
              value={value.choice ?? defaultChoice}
              onValueChange={(next) => onChange({ ...value, choice: next })}
            >
              <SelectTrigger id={selectId} size="sm" density="compact" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                {existingPmos.map((bot) => (
                  <SelectItem key={bot.id} value={bot.id}>
                    {t('bots.groups.projectRoom.pmoReuseOption', '{{name}} (PMO · reuse)', {
                      name: bot.name
                    })}
                  </SelectItem>
                ))}
                <SelectItem value={CREATE_NEW_PMO_VALUE}>
                  {t('bots.groups.projectRoom.pmoCreateOption', '+ Create & add a new PMO Agent')}
                </SelectItem>
                {otherLocalBots.map((bot) => (
                  <SelectItem key={bot.id} value={bot.id}>
                    {bot.title ? `${bot.name} (${bot.title})` : bot.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label variant="settings">
              {t('bots.groups.projectRoom.pmoApprovalModeLabel', 'Staffing & task policy')}
            </Label>
            <ToggleGroup
              type="single"
              variant="segmented-card"
              size="sm"
              disabled={disabled}
              value={value.approvalMode}
              onValueChange={(next) => {
                if (isPmoApprovalMode(next)) {
                  onChange({ ...value, approvalMode: next })
                }
              }}
              className="w-full"
            >
              <ToggleGroupItem value="approve">
                {t('bots.groups.projectRoom.pmoModeApprove', 'Inbox approval (default)')}
              </ToggleGroupItem>
              <ToggleGroupItem value="auto">
                {t('bots.groups.projectRoom.pmoModeAuto', 'PMO auto-execute')}
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
        </div>
      ) : null}
    </div>
  )
}
