import { FileCode2 } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import type { BotHome } from '../../settings/bots/bot-home-files'
import { useBotMemoryTopicCount } from '../../settings/bots/use-bot-memory-topics'
import { memoryValue } from '../bot-settings-row-states'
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
  const filesSummary = memoryValue(topicFiles)
  const summaryBase = t('bots.settingsView.identityFilesSummary', 'System · Soul · Memory')
  const identitySummary = filesSummary ? `${summaryBase} · ${filesSummary}` : summaryBase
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
