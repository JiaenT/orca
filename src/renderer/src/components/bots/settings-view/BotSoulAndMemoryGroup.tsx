import { FileCode2 } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import type { BotHome } from '../../settings/bots/bot-home-files'
import { useBotMemoryTopicCount } from '../../settings/bots/use-bot-memory-topics'
import type { BotSettingsPage } from './bot-settings-place'
import { SettingsInsetGroup, SettingsInsetRow } from './BotSettingsRows'

export function BotSoulAndMemoryGroup({
  home,
  open
}: {
  home: BotHome
  open: (page: BotSettingsPage) => void
}): React.JSX.Element {
  const t = useTranslate()
  const topicFiles = useBotMemoryTopicCount(home)
  const summaryBase = t('bots.settingsView.identityFilesSummary', 'System · Soul · Memory')
  const extraTopics =
    topicFiles !== null && topicFiles > 0
      ? t('bots.settingsView.memoryFiles', '{{count}} files', {
          count: topicFiles,
          defaultValue_one: '{{count}} file'
        })
      : null
  const identitySummary = extraTopics ? `${summaryBase} · ${extraTopics}` : summaryBase
  return (
    <SettingsInsetGroup title={t('bots.settingsView.soulAndMemory', 'Soul and memory')}>
      <SettingsInsetRow
        icon={<FileCode2 />}
        title={t('bots.settingsView.identity', 'Identity')}
        value={identitySummary}
        page="identity"
        onOpen={() => open('identity')}
      />
    </SettingsInsetGroup>
  )
}
