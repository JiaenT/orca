import type { Bot } from '../../../../../shared/bot-types'
import type { BotGroup } from '../../../../../shared/bots/bot-group'
import type { BotGroupSession } from '../BotGroupSessionReader'
import { BotGroupBriefSection } from './BotGroupBriefSection'
import { BotGroupMembersSection } from './BotGroupMembersSection'
import { BotGroupWorktreesSection } from './BotGroupWorktreesSection'
import type { GroupBriefState } from './use-bot-group-project-room'

export function BotGroupProjectPanel({
  group,
  memberBots,
  sessions,
  brief,
  savingBrief,
  onSaveBrief,
  onMentionBot,
  onOpenSettings
}: {
  group: BotGroup
  memberBots: readonly Bot[]
  sessions: ReadonlyMap<string, BotGroupSession>
  brief: GroupBriefState
  savingBrief: boolean
  onSaveBrief: (content: string) => Promise<boolean>
  onMentionBot: (botId: string) => void
  onOpenSettings: () => void
}): React.JSX.Element {
  return (
    <aside className="scrollbar-sleek flex min-h-0 w-72 shrink-0 flex-col divide-y divide-border/60 overflow-y-auto border-l border-border/70 bg-background/50 xl:w-80">
      <BotGroupMembersSection
        group={group}
        memberBots={memberBots}
        sessions={sessions}
        onMentionBot={onMentionBot}
        onOpenSettings={onOpenSettings}
      />
      <BotGroupBriefSection
        group={group}
        brief={brief}
        savingBrief={savingBrief}
        onSaveBrief={onSaveBrief}
        onOpenSettings={onOpenSettings}
      />
      <BotGroupWorktreesSection group={group} />
    </aside>
  )
}
