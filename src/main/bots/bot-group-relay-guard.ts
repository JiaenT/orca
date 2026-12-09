import {
  botGroupRoom,
  effectiveBotGroupAutoRelayCap,
  findActiveRelayBlockedMessage,
  type BotGroup,
  type BotGroupMessage
} from '../../shared/bots/bot-group'
import { runKeyedSerializedOperation } from '../../shared/concurrency/keyed-serialized-operations'
import { deliverTurn } from './bot-group-delivery'
import { withNamingReply } from './bot-group-handoff-context'
import type { BotGroupRuntime } from './bot-group-runtime'
import { reserveGroupTurns } from './bot-group-turn-reservation'

export type RelayGuardDecision =
  | { allowed: true; rounds: number }
  | { allowed: false; reason: 'paused' | 'cap'; rounds: number; cap?: number }

function handoffWaveKey(messageId: string): string {
  return messageId.startsWith('handoff:')
    ? messageId.slice(0, messageId.lastIndexOf(':'))
    : messageId
}

/** Counts distinct mention-handoff waves under `rootRequestId` since the last resumed barrier. */
export function countActiveRelayRounds(
  messages: readonly BotGroupMessage[],
  rootRequestId: string
): number {
  let resetSeq = 0
  for (const message of messages) {
    if ((message.rootRequestId ?? message.id) === rootRequestId && message.relayBlocked?.resolved) {
      resetSeq = Math.max(resetSeq, message.sequence)
    }
  }
  const waveKeys = new Set<string>()
  for (const message of messages) {
    if (
      (message.rootRequestId ?? message.id) === rootRequestId &&
      message.mentioned === true &&
      message.sequence > resetSeq
    ) {
      waveKeys.add(handoffWaveKey(message.id))
    }
  }
  return waveKeys.size
}

/** Decides whether another bot-to-bot @mention handoff wave is permitted under `rootRequestId`. */
export function evaluateGroupRelayGuard(
  group: Pick<BotGroup, 'autoRelayCap' | 'relayPaused'>,
  messages: readonly BotGroupMessage[],
  rootRequestId: string
): RelayGuardDecision {
  const rounds = countActiveRelayRounds(messages, rootRequestId)
  if (group.relayPaused) {
    return { allowed: false, reason: 'paused', rounds }
  }
  const cap = effectiveBotGroupAutoRelayCap(group)
  if (cap !== null && rounds >= cap) {
    return { allowed: false, reason: 'cap', rounds, cap }
  }
  return { allowed: true, rounds }
}

/** Clears `relayPaused` and/or resumes an active relay-blocked wave so bots continue with a fresh cap budget. */
export async function continueBotGroupRelay(
  groups: BotGroupRuntime,
  params: { groupId: string; threadId?: string; messageId?: string }
): Promise<{ woken: number; group: BotGroup }> {
  const result = await runKeyedSerializedOperation(groups.queues, params.groupId, async () => {
    const storedGroup = groups.store.get(params.groupId)
    let nextGroup = storedGroup
    if (storedGroup.relayPaused) {
      const { relayPaused: _cleared, ...rest } = storedGroup
      nextGroup = { ...rest, revision: storedGroup.revision + 1 }
      groups.store.put(nextGroup)
    }
    const activeRoom = botGroupRoom(nextGroup, params.threadId)
    const messages = groups.store.roomMessages(params.groupId, params.threadId, 200)
    const targetBlocked = params.messageId
      ? (messages.find(
          (candidate) =>
            candidate.id === params.messageId &&
            candidate.relayBlocked !== undefined &&
            candidate.relayBlocked.resolved !== true
        ) ?? null)
      : findActiveRelayBlockedMessage(messages)

    if (!targetBlocked?.relayBlocked) {
      if (storedGroup.relayPaused) {
        groups.changed(params.groupId)
      }
      const emptyWoken: BotGroupMessage[] = []
      return { group: nextGroup, wokenLines: emptyWoken }
    }

    const blocked = targetBlocked.relayBlocked
    const rootRequestId = targetBlocked.rootRequestId ?? blocked.sourceMessageId
    const rootSequence = targetBlocked.rootSequence ?? targetBlocked.sequence
    const bots = groups.runtime.bots.list()
    const targets = blocked.targetBotIds.filter(
      (botId) =>
        activeRoom.members.some(
          (member) => member.botId === botId && (member.stoppedThroughSequence ?? 0) < rootSequence
        ) && bots.some((bot) => bot.id === botId && !bot.paused)
    )
    const sourceSpeaker = { botId: blocked.sourceBotId, botName: blocked.sourceBotName }
    const { turns, contexts } =
      targets.length > 0
        ? await reserveGroupTurns(groups, activeRoom, params.threadId, bots, targets)
        : { turns: [], contexts: new Map<string, string>() }

    for (const woken of turns) {
      const context = contexts.get(woken.operationId)
      if (context !== undefined) {
        contexts.set(
          woken.operationId,
          withNamingReply(
            context,
            sourceSpeaker,
            { full: blocked.replyExcerpt, saved: blocked.replyExcerpt },
            0
          )
        )
      }
    }

    const place = {
      groupId: params.groupId,
      ...(params.threadId ? { threadId: params.threadId } : {}),
      rootRequestId,
      rootSequence
    }
    const speaker = {
      kind: 'bot' as const,
      id: blocked.sourceBotId,
      name: blocked.sourceBotName
    }
    const wokenLines: BotGroupMessage[] = []
    groups.store.transaction(() => {
      const freshBlocked = groups.store.message(targetBlocked.id)
      if (freshBlocked?.relayBlocked) {
        groups.store.update({
          ...freshBlocked,
          relayBlocked: { ...freshBlocked.relayBlocked, resolved: true }
        })
      }
      for (const woken of turns) {
        wokenLines.push(
          groups.store.append(
            {
              ...place,
              id: `handoff:resume:${targetBlocked.id}:${woken.botId}`,
              author: speaker,
              text: `${blocked.sourceBotName} asked ${woken.botName}`,
              createdAt: Date.now(),
              requester: { id: blocked.sourceBotId, name: blocked.sourceBotName },
              mentioned: true,
              turns: [woken]
            },
            contexts
          )
        )
      }
    })
    groups.changed(params.groupId)
    return { group: groups.store.get(params.groupId), wokenLines }
  })

  for (const line of result.wokenLines) {
    for (const wokenTurn of line.turns) {
      void deliverTurn(groups, line, wokenTurn)
    }
  }
  return { woken: result.wokenLines.length, group: result.group }
}
