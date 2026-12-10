import { useState } from 'react'
import { AtSign, ChevronRight, FileText } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { Bot } from '../../../../../shared/bot-types'
import type { BotGroup } from '../../../../../shared/bots/bot-group'
import { BotAvatar } from '../BotAvatar'
import { openBotSettingsPage } from '../bot-settings-open'
import { botAgentLabel } from '../bot-presentation'

export function BotGroupMembersSection({
  group,
  memberBots,
  openCounts,
  onMentionBot,
  onOpenSettings
}: {
  group: BotGroup
  memberBots: readonly Bot[]
  openCounts?: ReadonlyMap<string, number>
  onMentionBot: (botId: string) => void
  onOpenSettings: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const totalCount = memberBots.length + (group.remoteMembers?.length ?? 0)
  const [open, setOpen] = useState(() => totalCount <= 6)

  return (
    <section className="rounded-md border border-border/60 bg-background/45 px-2 py-1.5">
      <Collapsible open={open} onOpenChange={setOpen}>
        <div className="flex items-center justify-between gap-1">
          <CollapsibleTrigger asChild>
            <Button type="button" variant="ghost" size="xs" className="min-w-0 justify-start">
              <ChevronRight
                className={cn(
                  'size-3.5 shrink-0 text-muted-foreground transition-transform',
                  open && 'rotate-90'
                )}
                aria-hidden
              />
              <span className="text-xs font-medium text-foreground">
                {t('bots.groups.projectRoom.membersHeading', 'Members')}
              </span>
              <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                {totalCount}
              </span>
            </Button>
          </CollapsibleTrigger>
          <Button type="button" variant="ghost-muted" size="xs" onClick={onOpenSettings}>
            {t('bots.groups.projectRoom.manage', 'Manage')}
          </Button>
        </div>

        <CollapsibleContent>
          <div className="mt-1.5 space-y-0.5">
            {memberBots.map((bot) => {
              const mentionTitle = t('bots.groups.projectRoom.mentionBot', 'Mention @{{name}}', {
                name: bot.name
              })
              const identityTitle = t('bots.groups.projectRoom.openIdentity', 'Open Identity')
              const openCount = openCounts?.get(bot.id) ?? 0

              return (
                <div
                  key={bot.id}
                  className="group flex items-center gap-2 rounded-md px-1.5 py-1 hover:bg-accent/55"
                >
                  <BotAvatar bot={bot} className="size-6 shrink-0 rounded-md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-medium text-foreground">
                        {bot.name}
                      </span>
                      {group.pmoBotId === bot.id ? (
                        <Badge variant="compactWarning">{t('bots.org.badgePmo', 'PMO')}</Badge>
                      ) : null}
                      {openCount > 0 ? (
                        <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
                          {openCount}
                        </span>
                      ) : null}
                    </div>
                    {bot.agent ? (
                      <div className="truncate font-mono text-[11px] text-muted-foreground">
                        {botAgentLabel(bot.agent)}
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
        </CollapsibleContent>
      </Collapsible>
    </section>
  )
}
