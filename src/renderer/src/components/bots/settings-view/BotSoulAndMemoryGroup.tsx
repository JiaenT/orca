import { FileCode2 } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import type { Bot } from '../../../../../shared/bot-types'
import type { BotHome } from '../../settings/bots/bot-home-files'
import { useBotMemoryTopicCount } from '../../settings/bots/use-bot-memory-topics'
import { openBotSettingsPage } from '../bot-settings-open'
import { memoryValue } from '../bot-settings-row-states'
import type { BotSettingsHost, BotSettingsPage } from './bot-settings-place'
import { SettingsInsetGroup, SettingsInsetRow } from './BotSettingsRows'

export function BotSoulAndMemoryGroup({
  bot,
  home,
  host,
  open
}: {
  bot: Bot
  home: BotHome
  host: BotSettingsHost
  open: (page: BotSettingsPage) => void
}): React.JSX.Element {
  const t = useTranslate()
  const topicFiles = useBotMemoryTopicCount(home)
  const filesSummary = memoryValue(topicFiles)
  const identitySummary = filesSummary
    ? `AGENTS · SOUL · MEMORY · ${filesSummary}`
    : 'AGENTS · SOUL · MEMORY'
  return (
    <SettingsInsetGroup title={t('bots.settingsView.soulAndMemory', 'Soul and memory')}>
      <SettingsInsetRow
        icon={<FileCode2 />}
        title={t('bots.settingsView.identity', 'Identity')}
        value={identitySummary}
        page="identity"
        onOpen={() =>
          host === 'page' ? open('identity') : openBotSettingsPage(bot.id, 'identity')
        }
      />
    </SettingsInsetGroup>
  )
}
