// Outbound Card JSON 2.0 and file delivery helpers for LarkBridge.
import type { ConnectorPrompt } from '../../shared/connectors/connector-cloud-contract'
import { buildPromptCard, buildStatusCard, prepareAnswerDelivery } from './lark-cards'
import { larkConversationExternalId } from './lark-message-text'
import type { LarkRestClient } from './lark-rest-client'
import type { LarkPendingPrompt, LarkRoutedMessage } from './lark-router'

export type ActiveLarkTurnUi = {
  appId: string
  botName: string
  chatId: string
  replyToMessageId?: string
  isGroup: boolean
  statusMessageId?: string
  lastPatchedAt: number
  startedAt: number
}

export async function deliverLarkMessage(
  client: LarkRestClient,
  turn: ActiveLarkTurnUi,
  msgType: 'interactive' | 'file',
  content: Record<string, unknown>
): Promise<{ messageId: string } | null> {
  try {
    return turn.isGroup && turn.replyToMessageId
      ? await client.replyMessage({
          messageId: turn.replyToMessageId,
          msgType,
          content,
          replyInThread: true
        })
      : await client.sendMessage({
          receiveIdType: 'chat_id',
          receiveId: turn.chatId,
          msgType,
          content
        })
  } catch {
    return null
  }
}

export async function openLarkGroupThread(
  client: LarkRestClient,
  routed: LarkRoutedMessage
): Promise<{ threadId: string; statusMessageId?: string }> {
  const card = buildStatusCard({
    statusText: 'Thinking…',
    botName: routed.bot.name,
    canStop: true,
    stopValue: {
      action: 'stop',
      externalId: larkConversationExternalId(routed.app.appId, routed.event.messageId)
    }
  })
  try {
    const res = await client.replyMessage({
      messageId: routed.event.messageId,
      msgType: 'interactive',
      content: card,
      replyInThread: true
    })
    return {
      threadId: res.threadId ?? routed.event.messageId,
      statusMessageId: res.messageId || undefined
    }
  } catch {
    const res = await client.replyMessage({
      messageId: routed.event.messageId,
      msgType: 'interactive',
      content: card,
      replyInThread: false
    })
    return { threadId: routed.event.messageId, statusMessageId: res.messageId || undefined }
  }
}

export async function postLarkPromptCard(
  client: LarkRestClient,
  turn: ActiveLarkTurnUi,
  externalId: string,
  prompt: ConnectorPrompt
): Promise<LarkPendingPrompt | null> {
  if (prompt.kind === 'unsupported') {
    return null
  }
  const title =
    prompt.kind === 'approval' ? `Approve ${prompt.tool}` : (prompt.header ?? 'Question')
  const body = prompt.kind === 'approval' ? (prompt.summary ?? '') : prompt.question
  const card = buildPromptCard({
    promptId: prompt.promptId,
    kind: prompt.kind,
    title,
    body,
    options: prompt.options.map((opt) => ({
      id: opt.id,
      label: opt.label,
      style:
        opt.id === 'allow' || opt.id === 'approve' ? ('primary' as const) : ('default' as const)
    })),
    footerText: turn.botName
  })
  const sent = await deliverLarkMessage(client, turn, 'interactive', card)
  return sent?.messageId
    ? {
        appId: turn.appId,
        externalId,
        promptId: prompt.promptId,
        kind: prompt.kind,
        title,
        openMessageId: sent.messageId,
        ownerOnly: prompt.kind === 'approval' || prompt.raisedBy === 'orca'
      }
    : null
}

export async function finishLarkTurn(
  client: LarkRestClient,
  turn: ActiveLarkTurnUi,
  markdown: string | undefined,
  now: number
): Promise<void> {
  if (turn.statusMessageId) {
    await client.deleteMessage(turn.statusMessageId).catch(() => undefined)
    turn.statusMessageId = undefined
  }
  if (!markdown) {
    return
  }
  const tookSec = Math.max(1, Math.round((now - turn.startedAt) / 1_000))
  const delivery = prepareAnswerDelivery({
    markdown,
    footerText: `${turn.botName} · Took ${tookSec}s`
  })
  if (delivery.mode === 'card') {
    await deliverLarkMessage(client, turn, 'interactive', delivery.card)
    return
  }
  await deliverLarkMessage(client, turn, 'interactive', delivery.summaryCard)
  const uploaded = await client.uploadFile({
    fileName: delivery.fileName,
    fileType: 'stream',
    bytes: delivery.fileBytes
  })
  if (uploaded.fileKey) {
    await deliverLarkMessage(client, turn, 'file', { file_key: uploaded.fileKey })
  }
}
