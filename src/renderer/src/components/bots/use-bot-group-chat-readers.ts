import { useMemo, useState } from 'react'
import {
  botGroupOwnerMessageBlocks,
  type BotGroup,
  type BotGroupMessage,
  type BotGroupTurn as Turn
} from '../../../../shared/bots/bot-group'
import type { Bot } from '../../../../shared/bot-types'
import type { NativeChatMessage } from '../../../../shared/native-chat/native-chat-types'
import { BotGroupTranscriptRows, useBotGroupTranscriptRows } from './bot-group-transcript-rows'

/** Computes group reader sessions, local member bots, and owner row projections for `BotGroupChat`. */
export function useBotGroupChatReaders(
  group: BotGroup | undefined,
  bots: readonly Bot[],
  messages: readonly BotGroupMessage[]
) {
  const memberBots = useMemo(() => {
    if (!group) {
      return []
    }
    return bots.filter(
      (bot) =>
        bot.hostId === group.hostId && group.members.some((member) => member.botId === bot.id)
    )
  }, [bots, group])

  const readers = useMemo(() => {
    if (!group) {
      return []
    }
    const bySession = new Map<
      string,
      Pick<Turn, 'sessionId' | 'agent'> & { operationIds: string[] }
    >()
    for (const member of group.members) {
      const bot = bots.find(
        (candidate) => candidate.id === member.botId && candidate.hostId === group.hostId
      )
      if (bot) {
        bySession.set(member.sessionId, {
          sessionId: member.sessionId,
          agent: bot.agent,
          operationIds: []
        })
      }
    }
    for (const message of messages) {
      for (const turn of message.turns) {
        if (!turn.revoked && !turn.frozenItems && turn.error === undefined) {
          const operationIds = bySession.get(turn.sessionId)?.operationIds ?? []
          operationIds.push(turn.operationId)
          bySession.set(turn.sessionId, {
            sessionId: turn.sessionId,
            agent: turn.agent,
            operationIds
          })
        }
      }
    }
    return [...bySession.values()]
  }, [group, bots, messages])

  const [rows] = useState(() => new BotGroupTranscriptRows())
  const ownerRows = useMemo(
    () =>
      new Map(
        messages.flatMap((message): [string, NativeChatMessage][] =>
          message.author.kind === 'owner'
            ? [
                [
                  message.id,
                  {
                    id: message.id,
                    role: 'user',
                    blocks: botGroupOwnerMessageBlocks(message),
                    timestamp: message.createdAt,
                    source: 'transcript',
                    ...(message.automationRun ? { automationRun: message.automationRun } : {})
                  }
                ]
              ]
            : []
        )
      ),
    [messages]
  )
  const ownerRowList = useMemo(() => [...ownerRows.values()], [ownerRows])
  useBotGroupTranscriptRows(rows, 'room', ownerRowList)

  return { memberBots, readers, rows, ownerRows }
}
