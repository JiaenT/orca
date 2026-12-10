import {
  botGroupSessionIds,
  normalizePmoTaskStatus,
  type BotGroup,
  type BotPmoTaskStatusInput
} from '../../shared/bots/bot-group'
import { isOpenBotItemStatus, type BotItem } from '../../shared/bots/bot-items'
import { LOCAL_EXECUTION_HOST_ID } from '../../shared/execution-host/execution-host'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { InvalidArgumentError } from '../runtime/rpc/core'
import type { BotItemsRemote } from './bot-items-ops'
import type { BotItemMadeBy, BotItemRecord } from './bot-items-schema'
import { botHomeMailSession } from './bot-mail-chat'

/** Parses `#12`, `12`, or an item UID string. */
export function parseBotItemSelector(
  raw: string
): { kind: 'number'; number: number } | { kind: 'uid'; uid: string } {
  const trimmed = raw.trim()
  const match = /^#?([1-9]\d*)$/.exec(trimmed)
  if (match) {
    return { kind: 'number', number: Number(match[1]) }
  }
  return { kind: 'uid', uid: trimmed }
}

/** Resolves a native BotItem by short number (`#1` / `1`) or UID. */
export async function resolveNativeBotItem(
  store: BotItemsRemote,
  rawSelector: string
): Promise<BotItemRecord> {
  const selector = parseBotItemSelector(rawSelector)
  const record =
    selector.kind === 'number'
      ? await Promise.resolve(store.byNumber(selector.number))
      : await Promise.resolve(store.get(selector.uid))
  if (!record) {
    throw new InvalidArgumentError('bot_item_not_found')
  }
  return record
}

/** Combines an optional item description with an optional branch note without duplicating it. */
export function buildNativeItemDescription(
  description: string | null | undefined,
  branch: string | null | undefined
): string | undefined {
  const cleanDesc = description?.trim() ?? ''
  const cleanBranch = branch?.trim() ?? ''
  if (!cleanBranch) {
    return cleanDesc || undefined
  }
  const branchLine = `Branch: ${cleanBranch}`
  if (cleanDesc.includes(cleanBranch)) {
    return cleanDesc
  }
  return cleanDesc ? `${cleanDesc}\n\n${branchLine}` : branchLine
}

async function resolveBotGroupChatTarget(
  runtime: OrcaRuntimeService,
  group: BotGroup,
  botId: string
) {
  const bot = runtime.bots
    .list()
    .find((entry) => entry.id === botId && entry.hostId === LOCAL_EXECUTION_HOST_ID)
  if (!bot) {
    throw new InvalidArgumentError('bot_not_found')
  }
  const member = group.members.find((entry) => entry.botId === bot.id)
  const sessionId = member?.sessionId ?? (await botHomeMailSession(runtime, bot))
  const chatId = runtime.botItems.chatRootOf(sessionId)
  const chatTitle = runtime.botItems.chatTitleOf(chatId) ?? group.name
  const source = runtime.botItems.chatSource(
    bot,
    chatId,
    (id) => runtime.botItems.chatRootOf(id),
    chatTitle
  )
  return { bot, chatId, source }
}

/** Creates a native BotItem scoped to a project group as owner on behalf of PMO/Inbox approval. */
export async function createNativeGroupBotItem(
  runtime: OrcaRuntimeService,
  group: BotGroup,
  input: {
    title: string
    description?: string
    status?: BotPmoTaskStatusInput
    assigneeBotId?: string | null
    branch?: string | null
    worktreePath?: string | null
  },
  options?: { madeBy?: BotItemMadeBy }
): Promise<{ record: BotItemRecord; item: BotItem }> {
  const localBots = runtime.bots.list().filter((entry) => entry.hostId === LOCAL_EXECUTION_HOST_ID)
  const targetBotId =
    input.assigneeBotId ??
    group.pmoBotId ??
    group.members.find((member) => localBots.some((bot) => bot.id === member.botId))?.botId
  if (!targetBotId) {
    throw new InvalidArgumentError('bot_not_found')
  }
  const { bot, chatId, source } = await resolveBotGroupChatTarget(runtime, group, targetBotId)
  const normalizedStatus = normalizePmoTaskStatus(input.status)
  const initialStatus = normalizedStatus === 'working' ? 'working' : 'planned'
  const description = buildNativeItemDescription(input.description, input.branch)
  const cleanWorktree = input.worktreePath?.trim()
  const links = cleanWorktree ? [{ kind: 'file' as const, ref: cleanWorktree }] : []

  const store = runtime.botItems.store()
  const outcome = await Promise.resolve(
    store.ownerAdd(
      {
        ownerBotId: bot.id,
        chatId,
        source,
        ...(options?.madeBy ? { madeBy: options.madeBy } : {}),
        title: input.title.trim(),
        ...(description ? { description } : {}),
        status: initialStatus,
        links
      },
      { kind: 'owner' },
      initialStatus === 'working'
    )
  )
  const record = await Promise.resolve(store.get(outcome.uid))
  if (!record) {
    throw new InvalidArgumentError('Created item could not be reloaded.')
  }
  runtime.botItems.changed([record])
  if (initialStatus === 'working') {
    void runtime.botItems
      .sendOwedMail()
      .catch((error: unknown) => console.warn('[bots] pmo item mail failed', error))
  }
  const [item] = await runtime.botItems.views([record])
  if (!item) {
    throw new InvalidArgumentError('Created item view unavailable.')
  }
  return { record, item }
}

/** Updates status, fields, file links, or assignee on a group-scoped native BotItem (`#N`, `N`, or UID). */
export async function updateNativeGroupBotItem(
  runtime: OrcaRuntimeService,
  group: BotGroup,
  params: {
    taskId: string
    title?: string
    description?: string | null
    status?: BotPmoTaskStatusInput
    note?: string
    assigneeBotId?: string | null
    branch?: string | null
    worktreePath?: string | null
  }
): Promise<{ item: BotItem }> {
  const { botItems } = runtime
  const store = botItems.store()
  const initial = await resolveNativeBotItem(store, params.taskId)

  const memberBotIds = new Set(group.members.map((member) => member.botId))
  const groupChatIds = new Set(
    botGroupSessionIds([group, ...(group.threads ?? [])]).map((sid) => botItems.chatRootOf(sid))
  )
  if (!memberBotIds.has(initial.ownerBotId) && !groupChatIds.has(initial.chatId)) {
    throw new InvalidArgumentError('bot_pmo_forbidden')
  }

  const actor = { kind: 'owner' as const }
  const previousOwnerBotId = initial.ownerBotId
  const nextStatus = params.status !== undefined ? normalizePmoTaskStatus(params.status) : undefined
  let statusApplied = false
  let changed = false

  const applyStatus = async () => {
    if (!nextStatus) {
      return
    }
    const waitNote =
      nextStatus === 'waiting'
        ? params.note?.trim() || params.description?.trim() || 'Waiting on update'
        : undefined
    const reason =
      nextStatus === 'done' || nextStatus === 'canceled'
        ? params.note?.trim() || undefined
        : undefined
    const out = await Promise.resolve(
      store.ownerStatus(
        {
          uids: [initial.uid],
          to: nextStatus,
          ...(waitNote ? { note: waitNote } : {}),
          ...(reason ? { reason } : {})
        },
        actor
      )
    )
    if (out.items.some((entry) => entry.eventId !== null)) {
      changed = true
    }
    statusApplied = true
  }

  if (
    nextStatus !== undefined &&
    !isOpenBotItemStatus(initial.status) &&
    isOpenBotItemStatus(nextStatus)
  ) {
    await applyStatus()
  }

  const nextWorktree = params.worktreePath?.trim()
  const nextDescription =
    params.description !== undefined
      ? params.description === null
        ? null
        : (buildNativeItemDescription(params.description, params.branch) ?? '')
      : params.branch?.trim()
        ? buildNativeItemDescription(initial.description, params.branch)
        : undefined

  if (params.title !== undefined || nextDescription !== undefined || Boolean(nextWorktree)) {
    const editOutcome = await Promise.resolve(
      store.ownerEdit(
        initial.uid,
        {
          ...(params.title !== undefined ? { title: params.title } : {}),
          ...(nextDescription !== undefined ? { description: nextDescription } : {}),
          ...(nextWorktree ? { links: [{ kind: 'file', ref: nextWorktree }] } : {})
        },
        actor
      )
    )
    if (editOutcome.eventId !== null) {
      changed = true
    }
  }

  if (
    params.assigneeBotId !== undefined &&
    params.assigneeBotId !== null &&
    params.assigneeBotId !== initial.ownerBotId
  ) {
    const { bot, chatId, source } = await resolveBotGroupChatTarget(
      runtime,
      group,
      params.assigneeBotId
    )
    const fromBotName =
      runtime.bots.list().find((entry) => entry.id === initial.ownerBotId)?.name ?? null
    const reassignOutcome = await Promise.resolve(
      store.reassign(
        initial.uid,
        { kind: 'bot', botId: bot.id, name: bot.name, chatId, source },
        actor,
        { fromBotName }
      )
    )
    if (reassignOutcome.eventId !== null) {
      changed = true
    }
  }

  if (!statusApplied && nextStatus !== undefined) {
    await applyStatus()
  }

  const updated = await Promise.resolve(store.get(initial.uid))
  if (!updated) {
    throw new InvalidArgumentError('bot_item_not_found')
  }
  botItems.changed(
    updated.ownerBotId !== previousOwnerBotId
      ? [{ uid: updated.uid, ownerBotId: previousOwnerBotId }, updated]
      : [updated]
  )
  if (changed) {
    void botItems
      .sendOwedMail()
      .catch((error: unknown) => console.warn('[bots] pmo item mail failed', error))
  }
  const [item] = await botItems.views([updated])
  if (!item) {
    throw new InvalidArgumentError('Updated item view unavailable.')
  }
  return { item }
}
