import type { BotGroup } from '../../shared/bots/bot-group'
import { botGroupSessionIds } from '../../shared/bots/bot-group'
import {
  BOT_ITEM_STATUSES,
  formatBotItemNumber,
  isOpenBotItemStatus
} from '../../shared/bots/bot-items'
import type {
  BotWorktreeLinkedTask,
  BotWorktreeParticipant
} from '../../shared/bots/bot-worktree-workbench'
import { LOCAL_EXECUTION_HOST_ID } from '../../shared/execution-host/execution-host'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { normalizeWorktreePath, textMatchesWorktree } from './bot-worktree-workbench-matchers'

export function pathMatchesWorktree(
  candidatePath: string,
  normalizedWorktreePath: string
): boolean {
  if (!normalizedWorktreePath) {
    return false
  }
  const normalizedCandidate = normalizeWorktreePath(candidatePath)
  if (!normalizedCandidate) {
    return false
  }
  return (
    normalizedCandidate === normalizedWorktreePath ||
    normalizedCandidate.startsWith(`${normalizedWorktreePath}/`) ||
    normalizedCandidate.startsWith(`${normalizedWorktreePath}\\`)
  )
}

/** Collects native BotItems linked to a worktree via file links, session dispatches, or branch/path references. */
export async function readWorktreeLinkedItems(
  runtime: OrcaRuntimeService,
  groups: readonly BotGroup[],
  botById: ReadonlyMap<string, BotWorktreeParticipant>,
  matchingWorktreeSessionIds: ReadonlySet<string>,
  specificBranch: string | null,
  normalizedPath: string,
  worktreeId: string
): Promise<BotWorktreeLinkedTask[]> {
  const botItems = runtime.botItems
  if (!botItems || typeof botItems.store !== 'function') {
    return []
  }
  const store = botItems.store()
  const groupByChatId = new Map<string, BotGroup>()
  for (const group of groups) {
    for (const sid of botGroupSessionIds([group, ...(group.threads ?? [])])) {
      const chatId = botItems.chatRootOf(sid)
      if (!groupByChatId.has(chatId)) {
        groupByChatId.set(chatId, group)
      }
    }
  }
  const localBots = runtime.bots.list().filter((bot) => bot.hostId === LOCAL_EXECUTION_HOST_ID)
  const lists = await Promise.all(
    localBots.map((bot) =>
      Promise.resolve(
        store.list({
          botId: bot.id,
          statuses: [...BOT_ITEM_STATUSES],
          limit: 50,
          skipCounts: true
        })
      )
    )
  )
  const orchestrationDb =
    typeof runtime.getOrchestrationDb === 'function' ? runtime.getOrchestrationDb() : null
  const linkedTasks: BotWorktreeLinkedTask[] = []

  for (const listRes of lists) {
    for (const item of listRes.items) {
      const links = await Promise.resolve(store.links(item.uid))
      const matchedFile = links.some(
        (link) => link.kind === 'file' && pathMatchesWorktree(link.ref, normalizedPath)
      )
      const matchedDispatch =
        !matchedFile &&
        links.some((link) => {
          if (link.kind !== 'dispatch') {
            return false
          }
          const assigneeSession =
            orchestrationDb?.getDispatchContextById(link.ref)?.assignee_orca_session_id ?? null
          return assigneeSession !== null && matchingWorktreeSessionIds.has(assigneeSession)
        })
      const matchedText =
        !matchedFile &&
        !matchedDispatch &&
        textMatchesWorktree(
          `${item.title}\n${item.description ?? ''}`,
          [],
          specificBranch,
          normalizedPath,
          worktreeId
        )
      if (!matchedFile && !matchedDispatch && !matchedText) {
        continue
      }
      const group = groupByChatId.get(item.chatId) ?? null
      linkedTasks.push({
        groupId: group?.id ?? null,
        groupName: group?.name ?? null,
        groupRevision: group?.revision ?? null,
        item: {
          uid: item.uid,
          number: item.number,
          code: formatBotItemNumber(item.number),
          title: item.title,
          description: item.description,
          status: item.status,
          ownerBotId: item.ownerBotId,
          updatedAt: item.updatedAt
        },
        assignee: botById.get(item.ownerBotId) ?? null
      })
    }
  }

  linkedTasks.sort((a, b) => {
    const aClosed = isOpenBotItemStatus(a.item.status) ? 0 : 1
    const bClosed = isOpenBotItemStatus(b.item.status) ? 0 : 1
    return aClosed !== bClosed ? aClosed - bClosed : b.item.updatedAt - a.item.updatedAt
  })
  return linkedTasks
}
