import { ArrowRight } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatUiShortTimeAgo } from '@/i18n/short-time-ago'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { openBotHomeTab, useBots } from '@/lib/bot-catalog'
import { useAppStore } from '@/store/index'
import { formatBotItemNumber } from '../../../../shared/bots/bot-items'
import type { BotInboxNeedsYouItem } from '../../../../shared/bots/bot-group'
import { BotAvatar } from '../bots/BotAvatar'
import { revealBotHome } from '../bots/BotHoverNeedsYou'

export function OpcInboxNeedsYouCard({
  entry
}: {
  entry: BotInboxNeedsYouItem
}): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const bots = useBots()
  const { item } = entry

  const liveBot = bots.find(
    (candidate) => candidate.id === entry.botId && candidate.hostId === entry.hostId
  )
  const questionPreview = item.question?.gist || item.question?.text || item.description

  const handleOpenBot = (): void => {
    if (!liveBot) {
      return
    }
    void openBotHomeTab(liveBot).then((opened) => {
      if (opened) {
        const store = useAppStore.getState()
        store.setOpcSidebarMode('messages')
        store.setActiveView('terminal')
        revealBotHome()
      }
    })
  }

  return (
    <article
      data-inbox-needs-you-card={item.uid}
      className="flex items-start gap-3 rounded-mc-card border border-border bg-card p-3.5 shadow-mc-card"
    >
      {liveBot ? (
        <BotAvatar bot={liveBot} className="mt-0.5 size-8 shrink-0 rounded-md text-sm" />
      ) : null}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-foreground">{entry.botName}</span>
          {entry.botIsProjectManager ? (
            <Badge variant="compactWarning">{t('bots.org.badgePmo', 'PMO')}</Badge>
          ) : null}
          {entry.botTitle ? (
            <span className="text-xs text-muted-foreground">{entry.botTitle}</span>
          ) : null}
          <Badge variant="compactOutline">
            <span className="font-mono tabular-nums">{formatBotItemNumber(item.number)}</span>
          </Badge>
          <span className="ml-auto font-mono text-[11px] tabular-nums text-muted-foreground">
            {formatUiShortTimeAgo(item.lastActivityAt, intlLocale)}
          </span>
        </div>

        <h3 className="mt-1 text-sm font-medium leading-snug text-foreground">{item.title}</h3>
        {questionPreview ? (
          <p className="mt-1 line-clamp-2 whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">
            {questionPreview}
          </p>
        ) : null}
      </div>

      <Button
        type="button"
        variant="outline"
        size="xs"
        disabled={!liveBot}
        onClick={handleOpenBot}
        className="shrink-0 self-center"
      >
        <span>{t('opc.inbox.replyToAgent', 'Reply')}</span>
        <ArrowRight className="size-3.5" aria-hidden />
      </Button>
    </article>
  )
}
