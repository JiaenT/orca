import { useState } from 'react'
import { MessageSquare } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { openBotHomeTab } from '@/lib/bot-catalog'
import type { Bot } from '../../../../../shared/bot-types'
import { parseBotMemoryFacts } from '../../../../../shared/bot-memory-lines'
import type { BotHome } from '../../settings/bots/bot-home-files'
import { useBotHomeFile } from '../../settings/bots/use-bot-home-file'
import type { BotIdentityInitialFile } from '../settings-view/bot-settings-place'
import { BotAvatar } from '../BotAvatar'
import { botAgentLabel } from '../bot-presentation'
import { BotAgentsFilePane } from './BotAgentsFilePane'
import { BotIdentityFileTree } from './BotIdentityFileTree'
import { BotMemoryFilePane } from './BotMemoryFilePane'
import { BotSoulFilePane } from './BotSoulFilePane'
import { BotTopicFilePane } from './BotTopicFilePane'
import type { BotIdentityFileSelection } from './identity-workbench-types'

export function BotIdentityWorkbench({
  bot,
  home,
  initialFile = 'agents',
  defaultMemoryTab = 'facts'
}: {
  bot: Bot
  home: BotHome
  initialFile?: BotIdentityInitialFile
  defaultMemoryTab?: 'facts' | 'history'
}): React.JSX.Element {
  const t = useTranslate()
  const [selected, setSelected] = useState<BotIdentityFileSelection>({ kind: initialFile })
  const memoryPreview = useBotHomeFile(home, 'MEMORY.md')
  const memoryCount =
    memoryPreview.disk !== null ? parseBotMemoryFacts(memoryPreview.disk).length : null
  const model = bot.launch?.model

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-border/70 bg-foreground/[0.025] px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <BotAvatar bot={bot} size="large" className="size-11 rounded-xl text-base" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-base font-semibold text-foreground">{bot.name}</h2>
              {bot.paused ? (
                <Badge variant="compactMuted">{t('settings.bots.paused', 'Paused')}</Badge>
              ) : null}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <span>{botAgentLabel(bot.agent)}</span>
              {model ? (
                <>
                  <span aria-hidden>·</span>
                  <span className="font-mono text-2xs">{model}</span>
                </>
              ) : null}
            </div>
          </div>
        </div>

        <Button type="button" variant="outline" size="sm" onClick={() => void openBotHomeTab(bot)}>
          <MessageSquare className="size-3.5" />
          {t('bots.identity.openChat', 'Chat')}
        </Button>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 @xl/settings-view:grid-cols-[200px_minmax(0,1fr)] @2xl/settings-view:grid-cols-[240px_minmax(0,1fr)]">
        <BotIdentityFileTree
          home={home}
          selected={selected}
          memoryCount={memoryCount}
          onSelect={setSelected}
        />

        <div className="min-w-0">
          {selected.kind === 'agents' ? <BotAgentsFilePane bot={bot} home={home} /> : null}
          {selected.kind === 'soul' ? <BotSoulFilePane bot={bot} home={home} /> : null}
          {selected.kind === 'memory' ? (
            <BotMemoryFilePane bot={bot} home={home} defaultTab={defaultMemoryTab} />
          ) : null}
          {selected.kind === 'topic' ? (
            <BotTopicFilePane
              key={selected.fileName}
              bot={bot}
              home={home}
              fileName={selected.fileName}
              onDeleted={() => setSelected({ kind: 'memory' })}
            />
          ) : null}
        </div>
      </div>
    </div>
  )
}
