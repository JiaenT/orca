import {
  Bot as BotIcon,
  ExternalLink,
  FileText,
  GitBranch,
  GitPullRequest,
  Link2,
  MessageSquare,
  Timer
} from 'lucide-react'
import { toast } from 'sonner'
import { openBotSession } from '@/components/bots/bot-session-open'
import { botItemChatTarget } from '@/components/bots/items/bot-item-chat-target'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { openBotGroup } from '@/lib/bot-group-catalog'
import { botHostTarget, botTarget } from '@/lib/bot-hosts'
import { openOrchestrationWorker } from '@/lib/open-orchestration-worker'
import { activateAndRevealWorktree } from '@/lib/workspace/activation/worktree-activation'
import { useAppStore } from '@/store'
import type { Bot } from '../../../../../shared/bot-types'
import type { BotGroup } from '../../../../../shared/bots/bot-group'
import {
  botItemLinksOnePerChain,
  botItemPrUrl,
  type BotItem
} from '../../../../../shared/bots/bot-items'
import type { BotItemBoardEntry } from '../../../../../shared/bots/bot-items-board'

function findWorktreeIdInLinks(links: BotItem['links']): string | null {
  for (const link of links) {
    if ((link.kind === 'pr' || link.kind === 'dispatch') && link.pr?.shown && link.pr.worktreeId) {
      return link.pr.worktreeId
    }
  }
  return null
}

function linkDispatchWorktreeId(
  link: Extract<BotItem['links'][number], { kind: 'dispatch' }>
): string | null {
  return link.pr?.shown ? (link.pr.worktreeId ?? null) : null
}

export function OpcBotItemDetailLinks({
  entry,
  item,
  bot,
  group
}: {
  entry: BotItemBoardEntry
  item: BotItem
  bot?: Bot
  group?: BotGroup
}): React.JSX.Element | null {
  const t = useTranslate()
  const links = botItemLinksOnePerChain(item.links)
  const chatTarget = bot ? botItemChatTarget(bot, item) : null
  const worktreeId = entry.worktreeId ?? findWorktreeIdInLinks(links)

  const handleOpenChat = (): void => {
    if (!bot || !chatTarget?.sessionId) {
      return
    }
    openBotSession(bot, chatTarget.sessionId)
    const store = useAppStore.getState()
    store.setOpcSidebarMode('messages')
    store.setActiveView('terminal')
  }

  const handleOpenGroup = (): void => {
    if (!group) {
      return
    }
    const store = useAppStore.getState()
    store.setOpcSidebarMode('messages')
    store.setActiveView('terminal')
    void openBotGroup(group)
  }

  const handleOpenWorktree = (): void => {
    if (!worktreeId) {
      return
    }
    const store = useAppStore.getState()
    store.setOpcSidebarMode('projects')
    store.setActiveView('terminal')
    activateAndRevealWorktree(worktreeId)
  }

  if (!chatTarget?.sessionId && !group && !worktreeId && links.length === 0) {
    return null
  }

  return (
    <div className="flex flex-wrap gap-1.5" data-opc-detail-links="">
      {chatTarget?.sessionId ? (
        <Button
          type="button"
          variant="outline"
          size="xs"
          data-opc-detail-open-chat=""
          onClick={handleOpenChat}
        >
          <MessageSquare className="size-3" aria-hidden />
          <span>{t('opc.tasks.openSourceChat', 'Open chat')}</span>
        </Button>
      ) : null}

      {group ? (
        <Button type="button" variant="outline" size="xs" onClick={handleOpenGroup}>
          <ExternalLink className="size-3" aria-hidden />
          <span>{group.name}</span>
        </Button>
      ) : null}

      {worktreeId ? (
        <Button
          type="button"
          variant="outline"
          size="xs"
          data-opc-detail-open-worktree=""
          onClick={handleOpenWorktree}
        >
          <GitBranch className="size-3" aria-hidden />
          <span>{t('opc.tasks.openWorktree', 'Open worktree')}</span>
        </Button>
      ) : null}

      {links.map((link) => {
        if (link.kind === 'pr') {
          const url = link.pr?.shown ? link.pr.url : botItemPrUrl(link.ref)
          return (
            <Button
              key={`pr:${link.ref}`}
              type="button"
              variant="outline"
              size="xs"
              disabled={!url}
              onClick={(event) => {
                if (url) {
                  openAppHttpLink(url, { event })
                }
              }}
            >
              <GitPullRequest className="size-3" aria-hidden />
              <span>{link.ref}</span>
            </Button>
          )
        }
        if (link.kind === 'url') {
          return (
            <Button
              key={`url:${link.ref}`}
              type="button"
              variant="outline"
              size="xs"
              onClick={(event) => openAppHttpLink(link.ref, { event })}
            >
              <Link2 className="size-3" aria-hidden />
              <span className="max-w-[180px] truncate">{link.issue?.title ?? link.ref}</span>
            </Button>
          )
        }
        if (link.kind === 'dispatch') {
          const target = bot ? botTarget(bot) : botHostTarget(entry.hostId)
          return (
            <Button
              key={`dispatch:${link.ref}`}
              type="button"
              variant="outline"
              size="xs"
              onClick={() =>
                openOrchestrationWorker(
                  {
                    dispatchId: link.latest ?? link.ref,
                    title: link.title ?? t('opc.tasks.workerFallback', 'Worker'),
                    worktreeId: linkDispatchWorktreeId(link),
                    chatSessionId: null,
                    host: 'local'
                  },
                  target
                )
              }
            >
              <BotIcon className="size-3" aria-hidden />
              <span className="max-w-[160px] truncate">
                {link.title ?? t('opc.tasks.workerFallback', 'Worker')}
              </span>
            </Button>
          )
        }
        if (link.kind === 'file') {
          const base = link.ref.split(/[\\/]/).findLast(Boolean) ?? link.ref
          return (
            <Button
              key={`file:${link.ref}`}
              type="button"
              variant="outline"
              size="xs"
              title={link.ref}
              onClick={() => {
                void navigator.clipboard.writeText(link.ref)
                toast.success(t('opc.tasks.pathCopied', 'Path copied'))
              }}
            >
              <FileText className="size-3" aria-hidden />
              <span className="max-w-[160px] truncate font-mono">{base}</span>
            </Button>
          )
        }
        return (
          <Button key={`auto:${link.ref}`} type="button" variant="outline" size="xs" disabled>
            <Timer className="size-3" aria-hidden />
            <span className="max-w-[160px] truncate">{link.name ?? link.ref}</span>
          </Button>
        )
      })}
    </div>
  )
}
