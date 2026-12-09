import type { Bot } from '../../../../../shared/bot-types'
import type { BotGroup, BotGroupMessage } from '../../../../../shared/bots/bot-group'
import type { BotGroupSession } from '../BotGroupSessionReader'
import { BotGroupApprovalsSection } from './BotGroupApprovalsSection'
import { BotGroupBriefSection } from './BotGroupBriefSection'
import { BotGroupMembersSection } from './BotGroupMembersSection'
import { BotGroupTasksSection } from './BotGroupTasksSection'
import type { useBotGroupProjectRoom } from './use-bot-group-project-room'

export function BotGroupProjectPanel({
  group,
  threadId,
  memberBots,
  sessions,
  projectRoom,
  onMentionBot,
  onDispatched,
  onOpenSettings
}: {
  group: BotGroup
  threadId?: string
  memberBots: readonly Bot[]
  sessions: ReadonlyMap<string, BotGroupSession>
  projectRoom: ReturnType<typeof useBotGroupProjectRoom>
  onMentionBot: (botId: string) => void
  onDispatched: (message: BotGroupMessage) => void
  onOpenSettings: () => void
}): React.JSX.Element {
  return (
    <aside className="scrollbar-sleek flex min-h-0 w-72 shrink-0 flex-col divide-y divide-border/60 overflow-y-auto border-l border-border/70 bg-background/50 xl:w-80">
      <BotGroupApprovalsSection group={group} />
      <BotGroupMembersSection
        group={group}
        memberBots={memberBots}
        sessions={sessions}
        tasks={projectRoom.tasksController.state.tasks}
        onMentionBot={onMentionBot}
        onOpenSettings={onOpenSettings}
      />
      <BotGroupBriefSection
        group={group}
        threadId={threadId}
        memberBots={memberBots}
        brief={projectRoom.brief}
        savingBrief={projectRoom.savingBrief}
        onSaveBrief={projectRoom.saveBrief}
        onDispatched={onDispatched}
        onOpenSettings={onOpenSettings}
      />
      <BotGroupTasksSection
        group={group}
        memberBots={memberBots}
        controller={projectRoom.tasksController}
        onDispatched={onDispatched}
      />
    </aside>
  )
}
