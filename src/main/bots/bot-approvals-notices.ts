import { randomUUID } from 'node:crypto'
import type { Bot } from '../../shared/bot-types'
import {
  BOT_APPROVAL_SUMMARY_MAX,
  type BotApprovalRecord
} from '../../shared/bots/bot-inbox-approvals'
import { runKeyedSerializedOperation } from '../../shared/concurrency/keyed-serialized-operations'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { generateId } from '../runtime/orchestration/db/generated-id'
import { runtimeBotGroups } from './bot-group-runtime'
import { botHomeMailSession } from './bot-mail-chat'

/** Clips persisted approval summary and error text cleanly within the Inbox limit. */
export function clipApprovalSummary(text: string): string {
  return text.length > BOT_APPROVAL_SUMMARY_MAX
    ? `${text.slice(0, BOT_APPROVAL_SUMMARY_MAX - 1)}…`
    : text
}

/** Resolves an Agent's Home Chat session ID without initializing hosts in bare unit-test mocks. */
export async function resolveApprovalHomeSession(
  runtime: OrcaRuntimeService,
  bot: Bot
): Promise<string | null> {
  if (typeof runtime.ensureStructuredAgentSessionHost === 'function') {
    return botHomeMailSession(runtime, bot)
  }
  return bot.chatSessionId
}

/** Appends a non-waking approval resolution notice to the originating group chat transcript. */
export async function appendGroupApprovalNotice(
  runtime: OrcaRuntimeService,
  groupId: string,
  record: BotApprovalRecord,
  decision: 'approved' | 'rejected',
  text: string
): Promise<void> {
  try {
    const groups = runtimeBotGroups(runtime)
    await runKeyedSerializedOperation(groups.queues, groupId, async () => {
      groups.store.get(groupId)
      const stored = groups.store.append({
        id: `approval:${record.id}:${decision}:${randomUUID().slice(0, 8)}`,
        groupId,
        author: { kind: 'bot', id: record.requesterBotId, name: record.requesterBotName },
        text,
        createdAt: Date.now(),
        turns: [],
        approvalNotice: { approvalId: record.id, decision, text }
      })
      groups.store.setLatest(
        groupId,
        { authorName: record.requesterBotName, text, at: stored.createdAt },
        { post: stored.sequence }
      )
      groups.changed(groupId)
    })
  } catch {
    // Group may have been deleted before approval was resolved; ignore cleanly.
  }
}

/** Sends a best-effort Home Chat status notice back to the requesting bot when an approval settles. */
export async function notifyBotOfApprovalOutcome(
  runtime: OrcaRuntimeService,
  botId: string,
  subject: string,
  body: string
): Promise<void> {
  try {
    const bot = runtime.bots.list().find((entry) => entry.id === botId)
    if (!bot || bot.paused) {
      return
    }
    const sessionId = await resolveApprovalHomeSession(runtime, bot)
    if (!sessionId) {
      return
    }
    const to = `orca_session_id:${sessionId}`
    const db = runtime.getOrchestrationDb()
    db.insertMessage({
      id: generateId('msg'),
      from: 'owner',
      to,
      subject,
      body,
      type: 'status'
    })
    runtime.notifyMessageArrived(to, 'status')
  } catch {
    // Best-effort wakeup notice should never fail approval settlement.
  }
}
