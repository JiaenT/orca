import {
  BOT_APPROVAL_SUMMARY_MAX,
  BOT_APPROVAL_TITLE_MAX
} from '../../../../../../shared/bots/bot-group'
import { effectiveBotDelegationPolicy } from '../../../../../../shared/bots/bot-org'
import { createBotApproval } from '../../../../../bots/bot-approvals-store'
import { runtimeBotGroups } from '../../../../../bots/bot-group-runtime'
import { botNotFound, botRequestRefusal } from '../../../../../bots/bot-request-policy'
import { toOtherChat } from './bot-recipient'
import type { SendBotRequestArgs } from './bot-request-send-args'

/** Validates sender, recipient, and delegation rules right before queueing or delivering bot mail. */
export function checkBotRequestTarget(
  args: Pick<SendBotRequestArgs, 'runtime' | 'params' | 'receiving' | 'acting'>,
  inGroup: boolean
) {
  const { runtime, params, receiving, acting } = args
  const allBots = runtime.bots.list()
  const bot = allBots.find((entry) => entry.id === receiving.bot.id)
  const senderBot = acting.bot
    ? (allBots.find((entry) => entry.id === acting.bot?.id) ?? acting.bot)
    : null
  const refusal = bot
    ? botRequestRefusal({
        enabled: runtime.bots.enabled(),
        target: bot,
        senderBotId: acting.bot?.id ?? null,
        senderBot,
        allBots,
        toOtherChat: toOtherChat(receiving, acting.sessionId),
        type: params.type,
        fromWorker: acting.worker !== undefined,
        inGroup
      })
    : botNotFound(receiving.bot.name, allBots)
  return { bot, senderBot, refusal }
}

/** Queues handoffs blocked only by `ask_before_delegate` into the owner's Inbox instead of refusing. */
export async function maybeQueueDelegatedHandoffApproval(
  args: Pick<SendBotRequestArgs, 'runtime' | 'params' | 'receiving' | 'acting'>,
  initial: ReturnType<typeof checkBotRequestTarget>,
  inGroup: boolean
): Promise<{ queuedForApproval: true; approvalId: string; next: string } | null> {
  const { runtime, params, receiving, acting } = args
  if (
    initial.refusal?.code !== 'bot_delegation_policy' ||
    params.type !== 'handoff' ||
    !initial.bot ||
    !initial.senderBot ||
    acting.worker !== undefined ||
    effectiveBotDelegationPolicy(initial.senderBot) !== 'ask_before_delegate'
  ) {
    return null
  }
  const groupEntry =
    inGroup && acting.sessionId ? runtimeBotGroups(runtime).store.memberOf(acting.sessionId) : null
  const bodyText = params.body?.trim() || params.subject || 'Task handoff'
  const rawTitle = `${initial.senderBot.name} → ${initial.bot.name}: ${params.subject || 'Task handoff'}`
  const title =
    rawTitle.length > BOT_APPROVAL_TITLE_MAX
      ? `${rawTitle.slice(0, BOT_APPROVAL_TITLE_MAX - 1)}…`
      : rawTitle
  const summary =
    bodyText.length > BOT_APPROVAL_SUMMARY_MAX
      ? `${bodyText.slice(0, BOT_APPROVAL_SUMMARY_MAX - 1)}…`
      : bodyText
  const approval = await createBotApproval({
    kind: 'delegate_handoff',
    title,
    summary,
    requesterBotId: initial.senderBot.id,
    requesterBotName: initial.senderBot.name,
    ...(groupEntry ? { groupId: groupEntry.group.id, groupName: groupEntry.group.name } : {}),
    payload: {
      kind: 'delegate_handoff',
      fromBotId: initial.senderBot.id,
      toBotId: initial.bot.id,
      ...(params.subject ? { subject: params.subject } : {}),
      body: bodyText,
      ...(groupEntry ? { groupId: groupEntry.group.id } : {}),
      ...(acting.sessionId ? { fromChatSessionId: acting.sessionId } : {}),
      ...(receiving.newChat ? { newChat: true } : {})
    }
  })
  runtime.notifyBotApprovalsChanged?.()
  return {
    queuedForApproval: true,
    approvalId: approval.id,
    next: `Delegation from ${initial.senderBot.name} to ${initial.bot.name} was queued in the owner's Inbox for approval (id: ${approval.id}). Wait for owner approval instead of resending.`
  }
}
