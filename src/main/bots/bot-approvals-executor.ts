import type { BotApprovalPayload, BotApprovalRecord } from '../../shared/bots/bot-inbox-approvals'
import { runKeyedSerializedOperation } from '../../shared/concurrency/keyed-serialized-operations'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { generateId } from '../runtime/orchestration/db/generated-id'
import {
  appendGroupApprovalNotice,
  clipApprovalSummary,
  notifyBotOfApprovalOutcome,
  resolveApprovalHomeSession
} from './bot-approvals-notices'
import { getBotApproval, updateBotApproval } from './bot-approvals-store'
import { runtimeBotGroups } from './bot-group-runtime'
import { createNativeGroupBotItem } from './bot-pmo-items'
import { botRequestPayload, type BotRequestRecord } from './bot-request-view'

export { appendGroupApprovalNotice, notifyBotOfApprovalOutcome } from './bot-approvals-notices'

const resolveQueues = new Map<string, Promise<void>>()

async function executeAddGroupMembers(
  runtime: OrcaRuntimeService,
  record: BotApprovalRecord,
  payload: Extract<BotApprovalPayload, { kind: 'add_group_members' }>
): Promise<string> {
  const groups = runtimeBotGroups(runtime)
  const group = groups.store.get(payload.groupId)
  const allBots = runtime.bots.list()
  const existingIds = group.members.map((member) => member.botId)
  const toAdd = payload.botIds.filter((id) => !existingIds.includes(id))
  const validToAdd = toAdd.filter((id) =>
    allBots.some((bot) => bot.id === id && bot.hostId === 'local')
  )
  if (toAdd.length > 0 && validToAdd.length === 0) {
    throw new Error('Selected agents are no longer available on this host.')
  }
  const nextBotIds = [...existingIds, ...validToAdd]
  if (validToAdd.length > 0) {
    await groups.update({
      groupId: group.id,
      revision: group.revision,
      botIds: nextBotIds
    })
  }
  const addedNames = validToAdd.map((id) => allBots.find((bot) => bot.id === id)?.name ?? id)
  const summary =
    addedNames.length > 0
      ? `Approved: added ${addedNames.join(', ')} to ${group.name}.`
      : `Approved: ${group.name} already included the requested agents.`
  await appendGroupApprovalNotice(runtime, group.id, record, 'approved', summary)
  return summary
}

async function executeCreateGroupTask(
  runtime: OrcaRuntimeService,
  record: BotApprovalRecord,
  payload: Extract<BotApprovalPayload, { kind: 'create_group_task' }>
): Promise<string> {
  const groups = runtimeBotGroups(runtime)
  const group = groups.store.get(payload.groupId)
  const requesterMember = group.members.find((member) => member.botId === record.requesterBotId)
  const requesterChatId = runtime.botItems.chatRootOf(requesterMember?.sessionId ?? group.id)
  const { item } = await createNativeGroupBotItem(
    runtime,
    group,
    {
      title: payload.title,
      description: payload.description,
      status: payload.status,
      assigneeBotId: payload.assigneeBotId,
      branch: payload.branch,
      worktreePath: payload.worktreePath
    },
    { madeBy: { botId: record.requesterBotId, chatId: requesterChatId } }
  )
  const summary = `Approved: created task #${item.number} ${item.title}.`
  await appendGroupApprovalNotice(runtime, group.id, record, 'approved', summary)
  return summary
}

async function executeDelegateHandoff(
  runtime: OrcaRuntimeService,
  record: BotApprovalRecord,
  payload: Extract<BotApprovalPayload, { kind: 'delegate_handoff' }>
): Promise<string> {
  const allBots = runtime.bots.list()
  const fromBot = allBots.find((entry) => entry.id === payload.fromBotId)
  const toBot = allBots.find((entry) => entry.id === payload.toBotId)
  if (!toBot) {
    throw new Error('Target agent was not found.')
  }
  if (toBot.paused) {
    throw new Error(`${toBot.name} is paused and cannot receive delegated work.`)
  }
  const toSessionId = await resolveApprovalHomeSession(runtime, toBot)
  if (!toSessionId) {
    throw new Error(`Could not resolve a chat session for ${toBot.name}.`)
  }
  const fromId = fromBot?.id ?? record.requesterBotId
  const fromName = fromBot?.name ?? record.requesterBotName
  const fromAddr = payload.fromChatSessionId
    ? `orca_session_id:${payload.fromChatSessionId}`
    : fromBot?.chatSessionId
      ? `orca_session_id:${fromBot.chatSessionId}`
      : `bot:${fromId}`
  const toAddr = `orca_session_id:${toSessionId}`
  const messageId = generateId('msg')
  const botReqRecord: BotRequestRecord = {
    fromBotId: fromId,
    fromBotName: fromName,
    toBotId: toBot.id,
    toBotName: toBot.name,
    purpose: 'handoff',
    depth: 1,
    askers: [{ kind: 'owner' }],
    askedBy: [{ kind: 'owner' }],
    request: payload.body,
    conversation: null
  }
  const db = runtime.getOrchestrationDb()
  db.admitBotRequest({
    rootKey: `approval:${record.id}`,
    fromBotId: fromId,
    toBotId: toBot.id,
    purpose: 'handoff',
    depth: 1,
    record: JSON.stringify(botReqRecord),
    message: {
      id: messageId,
      from: fromAddr,
      to: toAddr,
      subject: payload.subject ?? record.title,
      body: payload.body,
      type: 'handoff',
      payload: botRequestPayload(botReqRecord, messageId, fromAddr, undefined),
      orcaAuthored: 'bot-request'
    }
  })
  runtime.notifyMessageArrived(toAddr, 'handoff')

  const summary = `Approved: delegated "${payload.subject ?? record.title}" from ${fromName} to ${toBot.name}.`
  if (payload.groupId) {
    await appendGroupApprovalNotice(runtime, payload.groupId, record, 'approved', summary)
  }
  return summary
}

async function executeDecision(
  runtime: OrcaRuntimeService,
  record: BotApprovalRecord,
  payload: Extract<BotApprovalPayload, { kind: 'decision' }>,
  note: string | undefined
): Promise<string> {
  const summary = note
    ? `Approved decision "${record.title}": ${note}`
    : `Approved decision "${record.title}".`
  if (payload.groupId) {
    await appendGroupApprovalNotice(runtime, payload.groupId, record, 'approved', summary)
  }
  await notifyBotOfApprovalOutcome(
    runtime,
    record.requesterBotId,
    `Owner approved: ${record.title}`,
    note
      ? `Your owner approved "${record.title}" with note: ${note}`
      : `Your owner approved "${record.title}".`
  )
  return summary
}

/** Resolves a pending Inbox approval: rejects with feedback or executes the approved action atomically. */
export async function resolveBotApproval(
  runtime: OrcaRuntimeService,
  params: { approvalId: string; decision: 'approve' | 'reject'; note?: string },
  botsRoot?: string
): Promise<BotApprovalRecord> {
  return runKeyedSerializedOperation(resolveQueues, params.approvalId, async () => {
    const current = await getBotApproval(params.approvalId, botsRoot)
    if (current.status !== 'pending') {
      throw new Error('bot_approval_already_resolved')
    }
    const cleanNote = params.note?.trim() || undefined

    if (params.decision === 'reject') {
      const updated = await updateBotApproval(
        current.id,
        (entry) => ({
          ...entry,
          status: 'rejected',
          resolvedAt: Date.now(),
          ...(cleanNote ? { resolutionNote: cleanNote } : {})
        }),
        botsRoot
      )
      const noticeText = cleanNote
        ? `Rejected "${current.title}": ${cleanNote}`
        : `Rejected "${current.title}".`
      if (current.groupId) {
        await appendGroupApprovalNotice(runtime, current.groupId, current, 'rejected', noticeText)
      }
      await notifyBotOfApprovalOutcome(
        runtime,
        current.requesterBotId,
        `Owner rejected: ${current.title}`,
        cleanNote
          ? `Your owner rejected "${current.title}" (${current.kind}). Reason: ${cleanNote}`
          : `Your owner rejected "${current.title}" (${current.kind}).`
      )
      runtime.notifyBotApprovalsChanged?.()
      return updated
    }

    try {
      let executionSummary: string
      switch (current.payload.kind) {
        case 'add_group_members':
          executionSummary = await executeAddGroupMembers(runtime, current, current.payload)
          break
        case 'create_group_task':
          executionSummary = await executeCreateGroupTask(runtime, current, current.payload)
          break
        case 'delegate_handoff':
          executionSummary = await executeDelegateHandoff(runtime, current, current.payload)
          break
        case 'decision':
          executionSummary = await executeDecision(runtime, current, current.payload, cleanNote)
          break
      }
      const updated = await updateBotApproval(
        current.id,
        (entry) => ({
          ...entry,
          status: 'approved',
          resolvedAt: Date.now(),
          ...(cleanNote ? { resolutionNote: cleanNote } : {}),
          executionSummary: clipApprovalSummary(executionSummary)
        }),
        botsRoot
      )
      runtime.notifyBotApprovalsChanged?.()
      return updated
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      const failed = await updateBotApproval(
        current.id,
        (entry) => ({
          ...entry,
          status: 'failed',
          resolvedAt: Date.now(),
          ...(cleanNote ? { resolutionNote: cleanNote } : {}),
          errorMessage: clipApprovalSummary(message)
        }),
        botsRoot
      )
      runtime.notifyBotApprovalsChanged?.()
      return failed
    }
  })
}
