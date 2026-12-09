import { useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { updateBot } from '@/lib/bot-catalog'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { toast } from 'sonner'
import type { Bot, BotDelegationPolicy } from '../../../../../shared/bot-types'
import {
  allowedManagerOptions,
  BOT_DELEGATION_POLICIES,
  BOT_TITLE_MAX_LENGTH,
  DEFAULT_BOT_DELEGATION_POLICY
} from '../../../../../shared/bots/bot-org'
import { botErrorMessage } from '../bot-presentation'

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
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState(bot.title ?? '')
  const [reportsTo, setReportsTo] = useState(bot.reportsTo ?? '')
  const [policy, setPolicy] = useState<BotDelegationPolicy>(
    bot.delegationPolicy ?? DEFAULT_BOT_DELEGATION_POLICY
  )
  const [saving, setSaving] = useState(false)

  const handleOpenChange = (nextOpen: boolean): void => {
    setOpen(nextOpen)
    if (nextOpen) {
      setTitle(bot.title ?? '')
      setReportsTo(bot.reportsTo ?? '')
      setPolicy(bot.delegationPolicy ?? DEFAULT_BOT_DELEGATION_POLICY)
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

          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-medium text-muted-foreground">
              {t('bots.org.fieldTitle', 'Role title')}
            </span>
            <input
              type="text"
              value={title}
              maxLength={BOT_TITLE_MAX_LENGTH}
              placeholder={t('bots.org.fieldTitlePlaceholder', 'e.g. CEO, PM, Engineer')}
              onChange={(event) => setTitle(event.target.value)}
              className="h-8 rounded-md border border-border bg-background px-2.5 text-xs text-foreground outline-none focus:border-ring"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-medium text-muted-foreground">
              {t('bots.org.fieldReportsTo', 'Reports to')}
            </span>
            <select
              value={reportsTo}
              onChange={(event) => setReportsTo(event.target.value)}
              className="h-8 rounded-md border border-border bg-background px-2 text-xs text-foreground outline-none focus:border-ring"
            >
              <option value="">{t('bots.org.topLevelNone', 'Top-level (None)')}</option>
              {managerOptions.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.title ? `${candidate.name} (${candidate.title})` : candidate.name}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-medium text-muted-foreground">
              {t('bots.org.fieldDelegation', 'Delegation policy')}
            </span>
            <select
              value={policy}
              onChange={(event) => {
                if (isDelegationPolicy(event.target.value)) {
                  setPolicy(event.target.value)
                }
              }}
              className="h-8 rounded-md border border-border bg-background px-2 text-xs text-foreground outline-none focus:border-ring"
            >
              <option value="direct_reports">
                {t('bots.org.policyDirectReports', 'Direct reports only')}
              </option>
              <option value="ask_before_delegate">
                {t('bots.org.policyAskBefore', 'Ask owner before delegating')}
              </option>
              <option value="disabled">{t('bots.org.policyDisabled', 'Disabled')}</option>
            </select>
          </label>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="h-7 rounded-md px-2.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              {t('common.cancel', 'Cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-7 rounded-md bg-foreground px-3 text-xs font-medium text-background transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {saving ? t('common.saving', 'Saving…') : t('common.save', 'Save')}
            </button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  )
}
