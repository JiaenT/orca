import { useState } from 'react'
import { AtSign, ChevronRight, FileText } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { Bot } from '../../../../../shared/bot-types'
import type { BotGroup } from '../../../../../shared/bots/bot-group'
import { BotAvatar, CarriedBotAvatar } from '../BotAvatar'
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
    <section className="flex flex-col gap-0.5">
      <Collapsible open={open} onOpenChange={setOpen}>
        <div className="flex h-7 min-w-0 items-center justify-between gap-1 px-1">
          <CollapsibleTrigger asChild>
            <Button
              type="button"
              variant="ghost-muted"
              size="xs-compact"
              className="min-w-0 justify-start"
            >
              <ChevronRight
                className={cn('size-3 shrink-0 transition-transform', open && 'rotate-90')}
                aria-hidden
              />
              <span className="font-semibold">
                {t('bots.groups.projectRoom.membersHeading', 'Members')}
              </span>
              <span className="tabular-nums opacity-75">{totalCount}</span>
            </Button>
          </CollapsibleTrigger>
          <Button type="button" variant="ghost-muted" size="xs-compact" onClick={onOpenSettings}>
            {t('bots.groups.projectRoom.manage', 'Manage')}
          </Button>
        </div>

        <CollapsibleContent>
          <div className="flex flex-col">
            {memberBots.map((bot) => {
              const isPmo = group.pmoBotId === bot.id
              const roleTitle = bot.title?.trim() || null
              const openCount = openCounts?.get(bot.id) ?? 0
              const agentName = bot.agent ? botAgentLabel(bot.agent) : null
              const activeText =
                openCount > 0
                  ? t('bots.groups.projectRoom.memberActiveTasks', '{{count}} active', {
                      count: openCount
                    })
                  : null
              const metaParts: string[] = []
              if (roleTitle) {
                metaParts.push(roleTitle)
              }
              if (activeText) {
                metaParts.push(activeText)
              }
              const secondaryMeta = metaParts.join(' · ')
              const mentionTitle = t('bots.groups.projectRoom.mentionBot', 'Mention @{{name}}', {
                name: bot.name
              })
              const identityTitle = t('bots.groups.projectRoom.openIdentity', 'Open Identity')
              const pmoLabel = t('bots.org.badgePmo', 'PMO')
              const hasTooltip = Boolean(agentName || roleTitle || isPmo || activeText)

              const identityRow = (
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <BotAvatar bot={bot} className="size-5 shrink-0 rounded-full" />
                  <span className="max-w-[55%] shrink-0 truncate text-xs font-medium text-foreground">
                    {bot.name}
                  </span>
                  {isPmo ? <Badge variant="referenceLabel">{pmoLabel}</Badge> : null}
                  {secondaryMeta ? (
                    <span className="min-w-0 truncate text-[11px] text-muted-foreground/75">
                      {secondaryMeta}
                    </span>
                  ) : null}
                </div>
              )

              const tooltipHeader = [bot.name, isPmo ? pmoLabel : null, roleTitle]
                .filter(Boolean)
                .join(' · ')

              return (
                <div
                  key={bot.id}
                  className="group relative flex h-8 min-w-0 items-center gap-2 rounded-sm px-2 hover:bg-accent focus-within:bg-accent"
                >
                  {hasTooltip ? (
                    <Tooltip>
                      <TooltipTrigger asChild>{identityRow}</TooltipTrigger>
                      <TooltipContent side="left">
                        <div className="flex flex-col gap-0.5">
                          <span className="font-medium">{tooltipHeader}</span>
                          {agentName || activeText ? (
                            <span className="font-mono text-[11px] opacity-80">
                              {[agentName, activeText].filter(Boolean).join(' · ')}
                            </span>
                          ) : null}
                        </div>
                      </TooltipContent>
                    </Tooltip>
                  ) : (
                    identityRow
                  )}

                  <div className="pointer-events-none absolute top-1/2 right-1.5 flex -translate-y-1/2 items-center gap-0.5 bg-[linear-gradient(to_right,transparent,var(--accent)_14px)] pl-3.5 opacity-0 transition-opacity group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100">
                    <Button
                      type="button"
                      variant="ghost-on-accent"
                      size="icon-xs"
                      title={mentionTitle}
                      aria-label={mentionTitle}
                      onClick={() => onMentionBot(bot.id)}
                    >
                      <AtSign aria-hidden />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost-on-accent"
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

            {(group.remoteMembers ?? []).map((remote) => {
              const remoteAgent = remote.agent ? botAgentLabel(remote.agent) : null
              const remoteIdentityRow = (
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <CarriedBotAvatar
                    name={remote.name}
                    avatar={remote.avatar}
                    className="size-5 shrink-0 rounded-full"
                  />
                  <span className="max-w-[55%] shrink-0 truncate text-xs font-medium text-foreground">
                    {remote.name}
                  </span>
                  <span className="min-w-0 truncate text-[11px] text-muted-foreground/75">
                    {remote.computer}
                  </span>
                </div>
              )

              return (
                <div
                  key={`${remote.environmentId}:${remote.botId}`}
                  className="flex h-8 min-w-0 items-center gap-2 rounded-sm px-2 hover:bg-accent"
                >
                  <Tooltip>
                    <TooltipTrigger asChild>{remoteIdentityRow}</TooltipTrigger>
                    <TooltipContent side="left">
                      <div className="flex flex-col gap-0.5">
                        <span className="font-medium">
                          {remote.name} · {remote.computer}
                        </span>
                        {remoteAgent ? (
                          <span className="font-mono text-[11px] opacity-80">{remoteAgent}</span>
                        ) : null}
                      </div>
                    </TooltipContent>
                  </Tooltip>
                </div>
              )
            })}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </section>
  )
}
