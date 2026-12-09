import { AtSign, FileText } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { selectWorktreesByRepo } from '@/store/workspaces/catalog/workspace-record-fields'
import type { Bot } from '../../../../../shared/bot-types'
import {
  activeTasksForBot,
  type BotGroup,
  type BotGroupTask,
  type BotGroupTaskStatus
} from '../../../../../shared/bots/bot-group'
import { BotAvatar } from '../BotAvatar'
import type { BotGroupSession } from '../BotGroupSessionReader'
import { openBotSettingsPage } from '../bot-settings-open'
import { botAgentLabel } from '../bot-presentation'
import { openWorktreeInTerminal } from './use-bot-group-tasks'

export function BotGroupMembersSection({
  group,
  memberBots,
  sessions,
  tasks,
  onMentionBot,
  onOpenSettings
}: {
  group: BotGroup
  memberBots: readonly Bot[]
  sessions: ReadonlyMap<string, BotGroupSession>
  tasks: readonly BotGroupTask[]
  onMentionBot: (botId: string) => void
  onOpenSettings: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const worktreesByRepo = useAppStore(selectWorktreesByRepo)
  const sessionByBotId = new Map(group.members.map((member) => [member.botId, member.sessionId]))
  const totalCount = memberBots.length + (group.remoteMembers?.length ?? 0)

  const repoIds = group.projectRepoIds ?? []
  const worktreeById = new Map(
    repoIds.flatMap((repoId) =>
      (worktreesByRepo[repoId] ?? []).map((worktree) => [worktree.id, worktree] as const)
    )
  )

  const taskStatusLabel = (status: BotGroupTaskStatus): string => {
    switch (status) {
      case 'in_progress':
        return t('bots.groups.tasks.statusInProgress', 'In Progress')
      case 'in_review':
        return t('bots.groups.tasks.statusInReview', 'In Review')
      case 'done':
        return t('bots.groups.tasks.statusDone', 'Done')
      case 'todo':
        return t('bots.groups.tasks.statusTodo', 'Todo')
    }
  }

  return (
    <section className="space-y-2 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <h3 className="text-xs font-medium text-foreground">
            {t('bots.groups.projectRoom.membersHeading', 'Members')}
          </h3>
          <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
            {totalCount}
          </span>
        </div>
        <Button type="button" variant="ghost-muted" size="xs" onClick={onOpenSettings}>
          {t('bots.groups.projectRoom.manage', 'Manage')}
        </Button>
      </div>
      <div className="space-y-1">
        {memberBots.map((bot) => {
          const sessionId = sessionByBotId.get(bot.id)
          const isWorking = sessionId ? Boolean(sessions.get(sessionId)?.isWorking) : false
          const statusLabel = bot.paused
            ? t('bots.groups.projectRoom.statusPaused', 'Paused')
            : isWorking
              ? t('bots.groups.projectRoom.statusWorking', 'Working')
              : t('bots.groups.projectRoom.statusIdle', 'Idle')
          const dotClass = bot.paused
            ? 'bg-status-warning'
            : isWorking
              ? 'bg-workspace-status-review'
              : 'bg-muted-foreground/45'
          const assignedTasks = activeTasksForBot(tasks, bot.id)
          const primaryTask = assignedTasks[0]
          const primaryWorktree = primaryTask?.worktreeId
            ? worktreeById.get(primaryTask.worktreeId)
            : undefined
          const mentionTitle = t('bots.groups.projectRoom.mentionBot', 'Mention @{{name}}', {
            name: bot.name
          })
          const identityTitle = t('bots.groups.projectRoom.openIdentity', 'Open Identity')

          return (
            <div
              key={bot.id}
              className="group flex items-start gap-2 rounded-md px-1.5 py-1 hover:bg-accent/55"
            >
              <BotAvatar bot={bot} className="mt-0.5 size-7 shrink-0 rounded-md" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-xs font-medium text-foreground">{bot.name}</span>
                  {group.pmoBotId === bot.id ? (
                    <Badge variant="compactWarning">{t('bots.org.badgePmo', 'PMO')}</Badge>
                  ) : null}
                  <span
                    className={`size-1.5 shrink-0 rounded-full ${dotClass}`}
                    title={statusLabel}
                  />
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <span className="truncate font-mono">{botAgentLabel(bot.agent)}</span>
                  <span>·</span>
                  <span className="shrink-0">{statusLabel}</span>
                </div>
                {primaryTask ? (
                  <div className="mt-1 flex items-center gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="xs-compact"
                      onClick={() => {
                        if (primaryWorktree) {
                          openWorktreeInTerminal(primaryWorktree.id, primaryWorktree.hostId)
                        } else {
                          onMentionBot(bot.id)
                        }
                      }}
                      title={primaryTask.title}
                    >
                      <span className="shrink-0">{taskStatusLabel(primaryTask.status)}</span>
                      <span>·</span>
                      <span className="truncate font-mono font-semibold">{primaryTask.code}</span>
                    </Button>
                    {assignedTasks.length > 1 ? (
                      <span className="font-mono text-[10px] text-muted-foreground">
                        +{assignedTasks.length - 1}
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                <Button
                  type="button"
                  variant="ghost-muted"
                  size="icon-xs"
                  title={mentionTitle}
                  aria-label={mentionTitle}
                  onClick={() => onMentionBot(bot.id)}
                >
                  <AtSign aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="ghost-muted"
                  size="icon-xs"
                  title={identityTitle}
                  aria-label={identityTitle}
                  onClick={() => openBotSettingsPage(bot.id, 'identity')}
                >
                  <FileText aria-hidden />
                </Button>
              </div>
            </div>
          )
        })}
        {(group.remoteMembers ?? []).map((remote) => (
          <div
            key={`${remote.environmentId}:${remote.botId}`}
            className="flex items-center gap-2 rounded-md px-1.5 py-1 text-xs text-muted-foreground"
          >
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium text-foreground">{remote.name}</div>
              <div className="truncate font-mono text-[11px]">{remote.computer}</div>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
