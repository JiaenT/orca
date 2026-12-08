import { Loader2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useConfirmationDialog } from '@/components/dismiss/confirmation/confirmation-dialog-context'
import { useTranslate } from '@/i18n/use-translate'
import type { Bot } from '../../../../../shared/bot-types'
import { soulDescription } from '../../../../../shared/bot-soul'
import type { BotOpcRoleTemplate } from '../../../../../shared/bots/bot-opc-role-templates'
import { openBotHomeFileTab } from '../../settings/bots/bot-home-file-open'
import type { BotHome } from '../../settings/bots/bot-home-files'
import { BotSoulEditor } from '../../settings/bots/BotSoulEditor'
import { useBotHomeFile } from '../../settings/bots/use-bot-home-file'
import { BotRoleTemplateMenu, CopyContentButton } from './BotIdentityToolbarControls'

export function BotSoulFilePane({ bot, home }: { bot: Bot; home: BotHome }): React.JSX.Element {
  const t = useTranslate()
  const confirm = useConfirmationDialog()
  const soul = useBotHomeFile(home, 'SOUL.md')

  if (soul.readError && soul.disk === null) {
    return (
      <div
        role="alert"
        className="flex items-center gap-2 rounded-[10px] border border-border/70 p-4 text-xs text-destructive"
      >
        {soul.readError}
        <Button variant="ghost" size="xs" onClick={() => void soul.refresh()}>
          {t('settings.bots.retry', 'Retry')}
        </Button>
      </div>
    )
  }

  if (soul.disk === null) {
    return (
      <div className="flex min-h-[360px] items-center justify-center gap-2 rounded-[10px] border border-border/70 text-xs text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        {t('bots.settingsView.reading', 'Reading {{file}}…', { file: 'SOUL.md' })}
      </div>
    )
  }

  const disk = soul.disk
  const applyTemplate = async (template: BotOpcRoleTemplate): Promise<void> => {
    if (soulDescription(disk) !== null) {
      const ok = await confirm({
        title: t('bots.identity.replaceSoulConfirm', 'Replace SOUL.md with preset?'),
        description: t(
          'bots.identity.replaceSoulConfirmDetail',
          'Replaces current SOUL.md content with the {{role}} preset.',
          { role: template.label }
        ),
        confirmLabel: t('bots.identity.apply', 'Apply'),
        cancelLabel: t('common.cancel', 'Cancel')
      })
      if (!ok) {
        return
      }
    }
    await soul.write(template.soul, disk)
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2">
          <Badge variant="compactOutline">
            {t('bots.identity.managedByYou', 'Managed by you')}
          </Badge>
          <span className="text-2xs text-muted-foreground">
            {t('bots.identity.soulSubtitle', 'Defines role, tone, workflow, and guardrails')}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <BotRoleTemplateMenu onSelect={(tpl) => void applyTemplate(tpl)} />
          <CopyContentButton text={disk} label={t('bots.identity.copyContent', 'Copy')} />
        </div>
      </div>
      <BotSoulEditor
        key={disk}
        file={{ ...soul, disk }}
        label={t('settings.bots.soul', 'Soul')}
        onOpenAsFile={() => openBotHomeFileTab(bot, home, 'SOUL.md')}
      />
    </div>
  )
}
