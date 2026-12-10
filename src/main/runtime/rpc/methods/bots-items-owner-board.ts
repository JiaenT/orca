import type { BotItem } from '../../../../shared/bots/bot-items'
import type { BotItemBoardEntry, BotItemBoardResult } from '../../../../shared/bots/bot-items-board'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import {
  BotItemsOwnerAdd,
  BotItemsOwnerBoard
} from '../../../../shared/rpc-contract/bots-items-params'
import { runtimeBotGroups } from '../../../bots/bot-group-runtime'
import { botHomeMailSession } from '../../../bots/bot-mail-chat'
import { readAgentSessionRecordStore } from '../../orchestration/addressing/session-lineage/structured-session-lineage'
import type { OrchestrationDb } from '../../orchestration/db/orchestration-db'
import { defineMethod, InvalidArgumentError, notShared } from '../core'
import { ownerOnly } from './bots-caller-gates'
import { ownerActor } from './bots-items-owner-person'
import { allOpenItems, ownerViews } from './bots-items-owner-reads'
import { botItemsForClient } from './bots-items-waiting-compat'

type GroupMeta = {
  groupId: string
  groupName: string
  groupRepoIds: readonly string[]
}

const DEFAULT_BOARD_CLOSED_LIMIT = 30

function extractWorktreeMeta(
  item: BotItem,
  orchestrationDb: OrchestrationDb | null | undefined,
  sessionRecords: ReturnType<typeof readAgentSessionRecordStore>
): { worktreeId: string | null; worktreePath: string | null } {
  let worktreeId: string | null = null
  let worktreePath: string | null = null
  let filePathFallback: string | null = null

  for (const link of item.links) {
    if ((link.kind === 'pr' || link.kind === 'dispatch') && link.pr?.shown && link.pr.worktreeId) {
      worktreeId ??= link.pr.worktreeId
    }
    if (link.kind === 'dispatch') {
      const sid = orchestrationDb?.getDispatchContextById(
        link.latest ?? link.ref
      )?.assignee_orca_session_id
      const record = sid ? sessionRecords?.getRecord(sid) : undefined
      if (record) {
        if (record.location.workspaceKind === 'git-worktree' && record.location.workspaceId) {
          worktreeId ??= record.location.workspaceId
        }
        if (record.launchDirectory) {
          worktreePath ??= record.launchDirectory
        }
      }
    } else if (link.kind === 'file' && !filePathFallback) {
      if (link.ref.startsWith('/') || /^[A-Za-z]:[\\/]/.test(link.ref)) {
        filePathFallback = link.ref
      }
    }
  }

  return { worktreeId, worktreePath: worktreePath ?? filePathFallback }
}

const BOARD = defineMethod({
  name: 'bots.items.owner.board',
  ...notShared('workspace'),
  params: BotItemsOwnerBoard,
  handler: async (params, context): Promise<BotItemBoardResult> => {
    ownerOnly(context, 'Only the human owner can read the global tasks board.')
    if (!context.runtime.bots.enabled()) {
      return { entries: [] }
    }
    const store = context.runtime.botItems.store()
    const { botItems } = context.runtime
    const localBots = context.runtime.bots
      .list()
      .filter((bot) => bot.hostId === LOCAL_EXECUTION_HOST_ID)

    const groupByChatId = new Map<string, GroupMeta>()
    for (const group of runtimeBotGroups(context.runtime).store.list()) {
      const meta: GroupMeta = {
        groupId: group.id,
        groupName: group.name,
        groupRepoIds: group.projectRepoIds ?? []
      }
      for (const member of group.members) {
        const rootChatId = botItems.chatRootOf(member.sessionId)
        if (!groupByChatId.has(rootChatId)) {
          groupByChatId.set(rootChatId, meta)
        }
      }
    }

    const orchestrationDb = context.runtime.getOrchestrationDb()
    const sessionRecords = readAgentSessionRecordStore()
    const closedLimit = params.closedLimit ?? DEFAULT_BOARD_CLOSED_LIMIT

    const perBotEntries = await Promise.all(
      localBots.map(async (bot) => {
        const [open, closed] = await Promise.all([
          allOpenItems(store, bot.id, {}),
          store.list({
            botId: bot.id,
            statuses: ['done', 'canceled'],
            limit: closedLimit
          })
        ])
        const closedUids = new Set(closed.items.map((item) => item.uid))
        const stillOpen = open.filter((item) => !closedUids.has(item.uid))
        const views = botItemsForClient(
          await ownerViews(context, bot.id, [...stillOpen, ...closed.items], true),
          context
        )
        return views.map((item): BotItemBoardEntry => {
          const { worktreeId, worktreePath } = extractWorktreeMeta(
            item,
            orchestrationDb,
            sessionRecords
          )
          const groupMeta = groupByChatId.get(item.chat.id)
          return {
            botId: bot.id,
            botName: bot.name,
            ...(bot.title ? { botTitle: bot.title } : {}),
            ...(bot.isProjectManager ? { botIsProjectManager: true } : {}),
            botAgent: bot.agent,
            botAvatar: bot.avatar,
            hostId: bot.hostId,
            item,
            worktreeId,
            worktreePath,
            groupId: groupMeta?.groupId ?? null,
            groupName: groupMeta?.groupName ?? null,
            groupRepoIds: groupMeta?.groupRepoIds ?? []
          }
        })
      })
    )

    const entries = perBotEntries
      .flat()
      .sort(
        (a, b) => b.item.lastActivityAt - a.item.lastActivityAt || b.item.number - a.item.number
      )

    return { entries }
  }
})

const ADD = defineMethod({
  name: 'bots.items.owner.add',
  ...notShared('workspace'),
  params: BotItemsOwnerAdd,
  handler: async (params, context) => {
    ownerOnly(context, 'Only the human owner can create tasks on the global board.')
    context.runtime.bots.assertEnabled()
    const actor = ownerActor(context)
    const bot = context.runtime.bots
      .list()
      .find((entry) => entry.id === params.botId && entry.hostId === LOCAL_EXECUTION_HOST_ID)
    if (!bot) {
      throw new InvalidArgumentError(`Unknown local bot: ${params.botId}`)
    }

    const { botItems } = context.runtime
    const groups = runtimeBotGroups(context.runtime).store.list()
    const targetGroup = params.groupId
      ? groups.find((entry) => entry.id === params.groupId)
      : undefined
    const groupMember = targetGroup?.members.find((member) => member.botId === bot.id)

    const sessionId = groupMember?.sessionId ?? (await botHomeMailSession(context.runtime, bot))
    const chatId = botItems.chatRootOf(sessionId)
    const chatTitle = botItems.chatTitleOf(chatId) ?? targetGroup?.name ?? null
    const source = botItems.chatSource(bot, chatId, (id) => botItems.chatRootOf(id), chatTitle)

    const status = params.status ?? 'planned'
    const wake = params.wake ?? status === 'working'
    const cleanDesc = params.description?.trim()
    const cleanBranch = params.branch?.trim()
    const description =
      cleanBranch && !(cleanDesc && cleanDesc.includes(cleanBranch))
        ? cleanDesc
          ? `${cleanDesc}\n\nBranch: ${cleanBranch}`
          : `Branch: ${cleanBranch}`
        : cleanDesc
    const cleanWorktreePath = params.worktreePath?.trim()
    const links = cleanWorktreePath ? [{ kind: 'file' as const, ref: cleanWorktreePath }] : []
    const store = botItems.store()
    const outcome = await store.ownerAdd(
      {
        ownerBotId: bot.id,
        chatId,
        source,
        title: params.title.trim(),
        ...(description ? { description } : {}),
        ...(params.doneMeans?.trim() ? { doneMeans: params.doneMeans.trim() } : {}),
        status,
        links
      },
      actor,
      wake
    )
    const record = await store.get(outcome.uid)
    if (!record) {
      throw new InvalidArgumentError('Created item could not be reloaded.')
    }
    botItems.changed([record])
    if (wake) {
      void botItems
        .sendOwedMail()
        .catch((error: unknown) => console.warn('[bots] items: mailing new item failed', error))
    }
    const [view] = botItemsForClient(await ownerViews(context, bot.id, [record], false), context)
    if (!view) {
      throw new InvalidArgumentError('Created item view unavailable.')
    }
    return { item: view }
  }
})

export const BOT_ITEMS_OWNER_BOARD_METHODS = [BOARD, ADD]
