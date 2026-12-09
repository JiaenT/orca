import type { Bot } from '../../../../shared/bot-types'
import { botGroupRoomOfSession, runtimeBotGroups } from '../../../bots/bot-group-runtime'
import { botOfCaller } from '../../../bots/bot-of-caller'
import { sessionCallerOf } from '../../orchestration/addressing/orchestration-caller-identity'
import { InvalidArgumentError, type RpcContext } from '../core'

/** Clips approval card titles and summaries to the configured character cap. */
export function clipApprovalText(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value
}

/** Resolves the Agent invoking an approval or PMO RPC from session lineage or caller context. */
export function resolveApprovalCallingBot(
  callerSessionId: string | undefined,
  context: Pick<RpcContext, 'runtime' | 'pairedDeviceId' | 'orchestrationCaller'>
): Bot | null {
  if (context.pairedDeviceId !== undefined) {
    return null
  }
  const sessionId = sessionCallerOf(context.orchestrationCaller)?.sessionId ?? callerSessionId
  if (!sessionId) {
    return null
  }
  const groupMatch = botGroupRoomOfSession(context.runtime, sessionId)
  if (groupMatch) {
    return context.runtime.bots.list().find((entry) => entry.id === groupMatch.member.botId) ?? null
  }
  return botOfCaller(context.runtime, sessionId, context.pairedDeviceId)
}

/** Ensures the calling Agent is the assigned PMO (`pmoBotId`) for the target group. */
export function assertGroupPmoCaller(
  groupId: string,
  callerSessionId: string | undefined,
  context: Pick<RpcContext, 'runtime' | 'pairedDeviceId' | 'orchestrationCaller'>
) {
  context.runtime.bots.assertEnabled()
  const groups = runtimeBotGroups(context.runtime)
  const group = groups.store.get(groupId)
  const callerBot = resolveApprovalCallingBot(callerSessionId, context)
  if (!callerBot || group.pmoBotId !== callerBot.id) {
    throw new InvalidArgumentError('bot_pmo_forbidden')
  }
  return { groups, group, callerBot }
}

/** Looks up a group display name without throwing if the group no longer exists. */
export function groupNameOrUndefined(
  runtime: RpcContext['runtime'],
  groupId: string | undefined
): string | undefined {
  if (!groupId) {
    return undefined
  }
  try {
    return runtimeBotGroups(runtime).store.get(groupId).name
  } catch {
    return undefined
  }
}
