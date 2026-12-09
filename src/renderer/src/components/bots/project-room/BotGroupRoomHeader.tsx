import { Pause, PanelRight, Play, Settings } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { Bot } from '../../../../../shared/bot-types'
import type { BotGroup } from '../../../../../shared/bots/bot-group'
import {
  BOT_GROUP_FACE_SLOT,
  botGroupFaces
} from '../../../../../shared/bots/bot-group-face-layout'
import { BotGroupFaces } from '../BotGroupFaces'

export function BotGroupRoomHeader({
  group,
  roomName,
  memberBots,
  isProjectRoom,
  panelOpen,
  relayBusy,
  onTogglePanel,
  onToggleRelayPause,
  onOpenSettings
}: {
  group: BotGroup
  roomName: string
  memberBots: readonly Bot[]
  isProjectRoom: boolean
  panelOpen: boolean
  relayBusy: boolean
  onTogglePanel: () => void
  onToggleRelayPause: () => void
  onOpenSettings: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const repoCount = group.projectRepoIds?.length ?? 0
  const pauseLabel = group.relayPaused
    ? t('bots.groups.projectRoom.resumeRelay', 'Resume relay')
    : t('bots.groups.projectRoom.pauseRelay', 'Pause relay')
  const panelLabel = t('bots.groups.projectRoom.togglePanel', 'Project panel')
  const settingsLabel = t('bots.groups.panel.settings', 'Group settings…')

  return (
    <header className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-border/70 px-3">
      <div className="flex min-w-0 items-center gap-2">
        <BotGroupFaces
          faces={botGroupFaces(memberBots, (bot) => bot.id, 24 / BOT_GROUP_FACE_SLOT)}
          className="size-6 shrink-0"
          slot={24}
        />
        <span className="truncate text-sm font-medium text-foreground">{roomName}</span>
        {isProjectRoom ? (
          <span className="hidden shrink-0 items-center gap-1 rounded-full border border-border/70 bg-muted/50 px-2 py-0.5 text-[11px] text-muted-foreground sm:inline-flex">
            {repoCount > 0
              ? t('bots.groups.projectRoom.badgeWithCount', 'Project room · {{count}}', {
                  count: repoCount
                })
              : t('bots.groups.projectRoom.badge', 'Project room')}
          </span>
        ) : null}
        {group.relayPaused ? (
          <span className="shrink-0 rounded-full border border-status-warning-border bg-status-warning-background px-2 py-0.5 text-[11px] font-medium text-status-warning-foreground">
            {t('bots.groups.projectRoom.pausedBadge', 'Relay paused')}
          </span>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Button
          variant={group.relayPaused ? 'secondary' : 'ghost'}
          size="xs"
          disabled={relayBusy}
          title={pauseLabel}
          aria-label={pauseLabel}
          onClick={onToggleRelayPause}
        >
          {group.relayPaused ? <Play /> : <Pause />}
          <span className="hidden sm:inline">{pauseLabel}</span>
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          title={settingsLabel}
          aria-label={settingsLabel}
          onClick={onOpenSettings}
        >
          <Settings />
        </Button>
        <Button
          variant={panelOpen ? 'secondary' : 'ghost'}
          size="icon-xs"
          title={panelLabel}
          aria-label={panelLabel}
          aria-pressed={panelOpen}
          onClick={onTogglePanel}
        >
          <PanelRight />
        </Button>
      </div>
    </header>
  )
}
