import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useTranslate } from '@/i18n/use-translate'
import { updateBot } from '@/lib/bot-catalog'
import { toast } from 'sonner'
import type { Bot, BotDelegationPolicy } from '../../../../../shared/bot-types'
import {
  allowedManagerOptions,
  BOT_DELEGATION_POLICIES,
  BOT_TITLE_MAX_LENGTH,
  DEFAULT_BOT_DELEGATION_POLICY
} from '../../../../../shared/bots/bot-org'
import { botErrorMessage } from '../bot-presentation'

const TOP_LEVEL_VALUE = '__top_level__'

function isDelegationPolicy(value: string): value is BotDelegationPolicy {
  return BOT_DELEGATION_POLICIES.some((policy) => policy === value)
}

export function BotOrgEditPopover({
  bot,
  allBots,
  trigger
}: {
  bot: Bot
  allBots: readonly Bot[]
  trigger: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const titleInputId = useId()
  const reportsToId = useId()
  const policyId = useId()
  const pmoId = useId()
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState(bot.title ?? '')
  const [reportsTo, setReportsTo] = useState(bot.reportsTo ?? '')
  const [policy, setPolicy] = useState<BotDelegationPolicy>(
    bot.delegationPolicy ?? DEFAULT_BOT_DELEGATION_POLICY
  )
  const [isProjectManager, setIsProjectManager] = useState(bot.isProjectManager === true)
  const [saving, setSaving] = useState(false)

  const handleOpenChange = (nextOpen: boolean): void => {
    setOpen(nextOpen)
    if (nextOpen) {
      setTitle(bot.title ?? '')
      setReportsTo(bot.reportsTo ?? '')
      setPolicy(bot.delegationPolicy ?? DEFAULT_BOT_DELEGATION_POLICY)
      setIsProjectManager(bot.isProjectManager === true)
    }
  }

  const managerOptions = allowedManagerOptions(bot.id, allBots)

  const handleSave = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (saving) {
      return
    }
    setSaving(true)
    try {
      const nextTitle = title.trim()
      await updateBot(bot, {
        title: nextTitle ? nextTitle : null,
        reportsTo: reportsTo ? reportsTo : null,
        isProjectManager,
        delegationPolicy: policy
      })
      setOpen(false)
    } catch (error) {
      toast.error(botErrorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent align="end" tone="panel" className="w-72">
        <form onSubmit={(event) => void handleSave(event)} className="flex flex-col gap-3 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-semibold text-foreground">{bot.name}</span>
            <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
              {t('bots.org.configHeading', 'Org settings')}
            </span>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={titleInputId} variant="settings">
              {t('bots.org.fieldTitle', 'Role title')}
            </Label>
            <Input
              id={titleInputId}
              type="text"
              density="compact"
              value={title}
              maxLength={BOT_TITLE_MAX_LENGTH}
              placeholder={t('bots.org.fieldTitlePlaceholder', 'e.g. CEO, PM, Engineer')}
              onChange={(event) => setTitle(event.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={reportsToId} variant="settings">
              {t('bots.org.fieldReportsTo', 'Reports to')}
            </Label>
            <Select
              value={reportsTo || TOP_LEVEL_VALUE}
              onValueChange={(next) => setReportsTo(next === TOP_LEVEL_VALUE ? '' : next)}
            >
              <SelectTrigger id={reportsToId} size="sm" density="compact" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectItem value={TOP_LEVEL_VALUE}>
                  {t('bots.org.topLevelNone', 'Top-level (None)')}
                </SelectItem>
                {managerOptions.map((candidate) => (
                  <SelectItem key={candidate.id} value={candidate.id}>
                    {candidate.title ? `${candidate.name} (${candidate.title})` : candidate.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={policyId} variant="settings">
              {t('bots.org.fieldDelegation', 'Delegation policy')}
            </Label>
            <Select
              value={policy}
              onValueChange={(next) => {
                if (isDelegationPolicy(next)) {
                  setPolicy(next)
                }
              }}
            >
              <SelectTrigger id={policyId} size="sm" density="compact" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectItem value="direct_reports">
                  {t('bots.org.policyDirectReports', 'Direct reports only')}
                </SelectItem>
                <SelectItem value="ask_before_delegate">
                  {t('bots.org.policyAskBefore', 'Ask owner before delegating')}
                </SelectItem>
                <SelectItem value="disabled">{t('bots.org.policyDisabled', 'Disabled')}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-start gap-2 rounded-md border border-border/70 bg-muted/25 p-2">
            <Checkbox
              id={pmoId}
              checked={isProjectManager}
              onCheckedChange={(checked) => setIsProjectManager(checked === true)}
              className="mt-0.5"
            />
            <div className="min-w-0 flex-1 space-y-0.5">
              <Label htmlFor={pmoId} variant="dialog" className="cursor-pointer">
                {t('bots.org.fieldPmoRole', 'Project Manager (PMO)')}
              </Label>
              <p className="text-[11px] leading-snug text-muted-foreground">
                {t(
                  'bots.org.fieldPmoHint',
                  'Equips the built-in project-management skill and can be reused across rooms.'
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" size="xs" onClick={() => setOpen(false)}>
              {t('common.cancel', 'Cancel')}
            </Button>
            <Button type="submit" size="xs" disabled={saving}>
              {saving ? t('common.saving', 'Saving…') : t('common.save', 'Save')}
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  )
}
