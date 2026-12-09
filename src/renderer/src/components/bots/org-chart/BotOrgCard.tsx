import { FileText, MessageSquare, SlidersHorizontal, Star } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { openBotHomeTab, updateBot } from '@/lib/bot-catalog'
import { cn } from '@/lib/class-names'
import { toast } from 'sonner'
import StatusIndicator from '@/components/sidebar/workspace-card/surface/StatusIndicator'
import { useBotHomeStatus } from '../use-bot-home-status'
import { BotAvatar } from '../BotAvatar'
import { botAgentLabel, botErrorMessage } from '../bot-presentation'
import { openBotSettingsPage } from '../bot-settings-open'
import { BotOrgEditPopover } from './BotOrgEditPopover'
import type { Bot } from '../../../../../shared/bot-types'
import type { FolderWorkspace } from '../../../../../shared/folder-workspaces/folder-workspace-types'
import { folderWorkspaceKey } from '../../../../../shared/workspace/identity/workspace-scope'
import { foldBotStatus } from '../../../../../shared/bots/bot-row-status'
import { effectiveBotDelegationPolicy } from '../../../../../shared/bots/bot-org'

function useOrgCardStatus(
  bot: Bot,
  home: FolderWorkspace | undefined
): {
  status: ReturnType<typeof foldBotStatus>
  label: string
} {
  const t = useTranslate()
  const homeWorkspaceId = home ? folderWorkspaceKey(home.id) : ''
  const homeStatus = useBotHomeStatus(bot, homeWorkspaceId)
  const folded = foldBotStatus(homeStatus, bot.paused)
  const label = bot.paused
    ? t('bots.row.paused', 'Paused')
    : folded === 'working'
      ? t('bots.org.statusWorking', 'Working')
      : folded === 'permission'
        ? t('bots.org.statusNeedsYou', 'Needs you')
        : t('bots.row.idle', 'Idle')
  return { status: folded, label }
}

export function BotOrgCard({
  bot,
  allBots,
  home
}: {
  bot: Bot
  allBots: readonly Bot[]
  home: FolderWorkspace | undefined
}): React.JSX.Element {
  const t = useTranslate()
  const { status, label: statusLabel } = useOrgCardStatus(bot, home)
  const engineLine = [botAgentLabel(bot.agent), bot.launch?.model].filter(Boolean).join(' · ')
  const policy = effectiveBotDelegationPolicy(bot)

  const handleToggleLead = (): void => {
    void updateBot(bot, { isLead: !bot.isLead }).catch((error: unknown) => {
      toast.error(botErrorMessage(error))
    })
  }

  return (
    <div
      data-org-bot-card={bot.id}
      className={cn(
        'group relative flex w-[236px] shrink-0 flex-col rounded-xl border bg-card transition-colors',
        bot.isLead ? 'border-theme-accent/60' : 'border-border hover:border-foreground/25'
      )}
    >
      <div className="flex items-start justify-between gap-2 px-4 pt-3.5">
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-semibold leading-tight text-foreground">
            {bot.name}
          </div>
          {bot.title ? (
            <div className="mt-0.5 truncate text-xs text-muted-foreground">{bot.title}</div>
          ) : null}
          <div className="mt-1.5 flex items-center gap-1.5 text-[11px] leading-4 text-muted-foreground">
            <StatusIndicator status={status} showTooltip={false} aria-hidden />
            <span className="truncate">{statusLabel}</span>
            {policy === 'ask_before_delegate' ? (
              <span className="ml-auto shrink-0 rounded border border-status-warning-border bg-status-warning-background px-1 text-[10px] text-status-warning-foreground">
                {t('bots.org.badgeConfirm', 'Confirm')}
              </span>
            ) : policy === 'disabled' ? (
              <span className="ml-auto shrink-0 rounded border border-border bg-muted px-1 text-[10px] text-muted-foreground">
                {t('bots.org.badgeNoDelegate', 'No delegate')}
              </span>
            ) : null}
          </div>
        </div>
        <button
          type="button"
          onClick={handleToggleLead}
          title={
            bot.isLead
              ? t('bots.org.unstarLead', 'Remove team lead star')
              : t('bots.org.starLead', 'Mark as team lead')
          }
          aria-label={
            bot.isLead
              ? t('bots.org.unstarLead', 'Remove team lead star')
              : t('bots.org.starLead', 'Mark as team lead')
          }
          aria-pressed={bot.isLead === true}
          className={cn(
            'flex size-6 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-accent',
            bot.isLead ? 'text-theme-accent' : 'text-muted-foreground/60 hover:text-foreground'
          )}
        >
          <Star className={cn('size-3.5', bot.isLead && 'fill-current')} aria-hidden />
        </button>
      </div>

      <div className="flex items-center justify-center py-5">
        <BotAvatar bot={bot} size="large" className="size-24 rounded-2xl text-2xl" />
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-border/70 px-3.5 py-2.5">
        <span className="min-w-0 truncate font-mono text-[11px] text-muted-foreground">
          {engineLine}
        </span>
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={() => void openBotHomeTab(bot)}
            title={t('bots.org.actionChat', 'Chat')}
            aria-label={t('bots.org.actionChatWith', 'Chat with {{name}}', { name: bot.name })}
            className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <MessageSquare className="size-3.5" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => openBotSettingsPage(bot.id, 'identity')}
            title={t('bots.org.actionIdentity', 'Identity')}
            aria-label={t('bots.org.actionIdentityOf', 'Open {{name}} identity', {
              name: bot.name
            })}
            className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <FileText className="size-3.5" aria-hidden />
          </button>
          <BotOrgEditPopover
            bot={bot}
            allBots={allBots}
            trigger={
              <button
                type="button"
                title={t('bots.org.actionConfigure', 'Configure reporting line')}
                aria-label={t('bots.org.actionConfigureOf', 'Configure {{name}} in org chart', {
                  name: bot.name
                })}
                className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <SlidersHorizontal className="size-3.5" aria-hidden />
              </button>
            }
          />
        </div>
      </div>
    </div>
  )
}
