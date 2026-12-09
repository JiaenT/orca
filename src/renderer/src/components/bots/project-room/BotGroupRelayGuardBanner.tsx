import { Play, ShieldAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { Bot } from '../../../../../shared/bot-types'
import type { BotGroupMessage } from '../../../../../shared/bots/bot-group'

export function BotGroupRelayGuardBanner({
  message,
  bots,
  busy,
  onContinue
}: {
  message: BotGroupMessage
  bots: readonly Bot[]
  busy: boolean
  onContinue: (messageId: string) => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const blocked = message.relayBlocked
  if (!blocked || blocked.resolved) {
    return null
  }

  const targetNames = blocked.targetBotIds
    .map((id) => bots.find((bot) => bot.id === id)?.name ?? id)
    .join(', ')

  return (
    <div className="mx-auto mb-2 flex w-full max-w-3xl items-center justify-between gap-3 rounded-lg border border-status-warning-border bg-status-warning-background px-3 py-2 text-xs text-foreground">
      <div className="flex min-w-0 items-center gap-2">
        <ShieldAlert className="size-4 shrink-0 text-status-warning-foreground" />
        <span className="min-w-0 truncate">
          {blocked.reason === 'cap'
            ? t(
                'bots.groups.projectRoom.relayCapBanner',
                'Reached consecutive auto-relay cap ({{count}} rounds). Click to continue or take over.',
                { count: blocked.rounds }
              )
            : targetNames
              ? t(
                  'bots.groups.projectRoom.relayPausedBannerWithTargets',
                  'Auto-relay is paused (pending: {{names}}).',
                  { names: targetNames }
                )
              : t(
                  'bots.groups.projectRoom.relayPausedBanner',
                  'Auto-relay is paused. Click to resume or reply to take over.'
                )}
        </span>
      </div>
      <Button variant="outline" size="xs" disabled={busy} onClick={() => onContinue(message.id)}>
        <Play />
        <span>
          {blocked.reason === 'cap'
            ? t('bots.groups.projectRoom.continueRelay', 'Continue relay')
            : t('bots.groups.projectRoom.resumeAndContinue', 'Resume & continue')}
        </span>
      </Button>
    </div>
  )
}
