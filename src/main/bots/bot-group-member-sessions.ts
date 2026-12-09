import { randomUUID } from 'node:crypto'
import type { Bot } from '../../shared/bot-types'
import type { BotGroup, BotGroupMember } from '../../shared/bots/bot-group'
import { startBotSession } from './bot-chat-session'
import type { BotGroupRuntime } from './bot-group-runtime'
import { closeMemberChat } from './bot-mail-chat'

/** Each room remembers the sessions that left it, so its Session History rows still open it. */
export function withFormerGroupSessions(previous: BotGroup, next: BotGroup): BotGroup {
  type Room = Pick<BotGroup, 'members' | 'formerSessionIds'>
  const remember = <T extends Room>(room: T, before: Room | undefined): T => {
    const left = (before?.members ?? [])
      .map((member) => member.sessionId)
      .filter((sessionId) => !room.members.some((member) => member.sessionId === sessionId))
    return left.length === 0
      ? room
      : { ...room, formerSessionIds: [...(room.formerSessionIds ?? []), ...left] }
  }
  return {
    ...remember(next, previous),
    ...(next.threads && {
      threads: next.threads.map((thread) =>
        remember(
          thread,
          previous.threads?.find((entry) => entry.id === thread.id)
        )
      )
    })
  }
}

/** One background native session per bot; if any fails to start, the others close. */
export async function startGroupMembers(
  groups: BotGroupRuntime,
  bots: readonly Bot[]
): Promise<BotGroupMember[]> {
  const started = await Promise.allSettled(
    bots.map(async (bot) => ({
      botId: bot.id,
      sessionId: await startBotSession(groups.runtime, bot, {
        sessionId: `bot-group-member-${randomUUID()}`,
        background: true
      })
    }))
  )
  const members = started.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []))
  const failed = started.find((result) => result.status === 'rejected')
  if (failed) {
    await closeGroupSessions(groups, members)
    throw failed.reason
  }
  return members
}

export async function closeGroupSessions(
  groups: BotGroupRuntime,
  sessions: readonly BotGroupMember[]
): Promise<void> {
  // Settled, so one session that will not close never leaves the others open.
  await Promise.allSettled(sessions.map((member) => closeMemberChat(groups.runtime, member)))
}
