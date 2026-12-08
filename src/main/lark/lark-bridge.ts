// Bridges LarkRouter events to ExternalConversationSeam and renders live Card JSON 2.0 responses.
import type { ConnectorAsker } from '../../shared/connectors/connector-cloud-contract'
import type {
  ConversationEvent,
  ConversationSnapshot
} from '../external-conversations/external-conversation-events'
import type { ExternalConversationHost } from '../external-conversations/external-conversation-host'
import type { ExternalConversationSeam } from '../external-conversations/external-conversation-seam'
import {
  deliverLarkMessage,
  finishLarkTurn,
  openLarkGroupThread,
  postLarkPromptCard,
  type ActiveLarkTurnUi
} from './lark-bridge-delivery'
import { buildResolvedPromptCard, buildStatusCard } from './lark-cards'
import { larkConversationExternalId, parseLarkConversationExternalId } from './lark-message-text'
import type { LarkRestClient } from './lark-rest-client'
import type { LarkPendingPrompt, LarkRoutedMessage, LarkRouter } from './lark-router'
import type { LarkStateStore } from './lark-state-store'

const DEFAULT_PATCH_THROTTLE_MS = 3_000

export type LarkBridgeDeps = {
  seam: () => ExternalConversationSeam | null
  host: () => ExternalConversationHost
  stateStore: LarkStateStore
  getClient: (appId: string) => LarkRestClient | null
  getRouter: () => LarkRouter
  now?: () => number
  patchThrottleMs?: number
}

function buildConnectorAsker(routed: LarkRoutedMessage): ConnectorAsker {
  return {
    userId: routed.event.senderOpenId,
    ...(routed.senderName ? { name: routed.senderName } : {}),
    role: routed.role,
    text: routed.text,
    place: { kind: routed.isGroup ? 'channel' : 'direct_message', id: routed.event.chatId },
    context: routed.teammateContext.map((line) => ({
      kind: 'no_access' as const,
      userId: line.userId,
      ...(line.name ? { name: line.name } : {}),
      text: line.text
    }))
  }
}

export class LarkBridge {
  private readonly deps: LarkBridgeDeps
  private readonly now: () => number
  private readonly patchThrottleMs: number
  private readonly turns = new Map<string, ActiveLarkTurnUi>()
  private unwatch: (() => void) | null = null

  constructor(deps: LarkBridgeDeps) {
    this.deps = deps
    this.now = deps.now ?? Date.now
    this.patchThrottleMs = deps.patchThrottleMs ?? DEFAULT_PATCH_THROTTLE_MS
  }

  startWatching(): void {
    const seam = this.unwatch ? null : this.deps.seam()
    if (!seam) {
      return
    }
    this.unwatch = seam.watch(this.deps.host(), (event) => {
      void this.handleSeamEvent(event).catch((err: unknown) =>
        console.warn('[lark-bridge] seam event error', err)
      )
    })
  }

  stopWatching(): void {
    this.unwatch?.()
    this.unwatch = null
    this.turns.clear()
  }

  clearApp(appId: string): void {
    const prefix = `${appId}:`
    for (const key of this.turns.keys()) {
      if (key.startsWith(prefix)) {
        this.turns.delete(key)
      }
    }
  }

  async dispatchInbound(routed: LarkRoutedMessage): Promise<void> {
    const seam = this.deps.seam()
    const client = this.deps.getClient(routed.app.appId)
    if (!seam || !client) {
      return
    }
    this.startWatching()
    void client.addReaction(routed.event.messageId, 'EYES').catch(() => undefined)

    let containerId = routed.event.chatId
    let statusMessageId: string | undefined
    let replyToMessageId: string | undefined = routed.event.messageId
    if (routed.isGroup && routed.existingThreadId) {
      containerId = routed.existingThreadId
      replyToMessageId = routed.existingRootMessageId ?? routed.event.messageId
    } else if (routed.isGroup) {
      const opened = await openLarkGroupThread(client, routed)
      containerId = opened.threadId
      statusMessageId = opened.statusMessageId
      this.deps.stateStore.upsertThread({
        appId: routed.app.appId,
        threadId: opened.threadId,
        rootMessageId: routed.event.messageId,
        chatId: routed.event.chatId,
        botId: routed.bot.id,
        now: this.now()
      })
    }

    const externalId = larkConversationExternalId(routed.app.appId, containerId)
    const now = this.now()
    const turn: ActiveLarkTurnUi = {
      appId: routed.app.appId,
      botName: routed.bot.name,
      chatId: routed.event.chatId,
      replyToMessageId: routed.isGroup ? replyToMessageId : undefined,
      isGroup: routed.isGroup,
      statusMessageId,
      lastPatchedAt: now,
      startedAt: now
    }
    if (!turn.statusMessageId) {
      const card = buildStatusCard({
        statusText: 'Thinking…',
        botName: routed.bot.name,
        canStop: true,
        stopValue: { action: 'stop', externalId }
      })
      turn.statusMessageId = (
        await deliverLarkMessage(client, turn, 'interactive', card)
      )?.messageId
    }
    this.turns.set(externalId, turn)

    const asker = buildConnectorAsker(routed)
    const key = { source: 'lark' as const, externalId }
    const host = this.deps.host()
    await (seam.linkedChat(key, routed.bot.id)
      ? seam.send(host, key, routed.event.messageId, { text: routed.text, asker })
      : seam.start(host, key, routed.event.messageId, {
          agent: routed.bot.agent,
          target: { kind: routed.isGroup ? 'bot' : 'bot-chat', botId: routed.bot.id },
          prompt: routed.text,
          asker
        }))
  }

  async answerPrompt(
    prompt: LarkPendingPrompt,
    optionId: string,
    actorOpenId: string
  ): Promise<boolean> {
    const seam = this.deps.seam()
    const delivery = seam
      ? await seam.answer(
          this.deps.host(),
          { source: 'lark', externalId: prompt.externalId },
          prompt.promptId,
          optionId
        )
      : null
    if (delivery?.outcome !== 'accepted') {
      return false
    }
    const resolved = buildResolvedPromptCard({
      title: prompt.title,
      resolutionText: `Answered by ${actorOpenId}: **${optionId}**`
    })
    void this.deps
      .getClient(prompt.appId)
      ?.patchCardMessage(prompt.openMessageId, resolved)
      .catch(() => undefined)
    return true
  }

  async cancelConversation(appId: string, externalId: string): Promise<boolean> {
    const seam = this.deps.seam()
    const delivery = seam
      ? await seam.cancel(
          this.deps.host(),
          { source: 'lark', externalId },
          `stop_${appId}_${this.now()}`
        )
      : null
    return delivery?.outcome === 'accepted'
  }

  private async handleSeamEvent(event: ConversationSnapshot | ConversationEvent): Promise<void> {
    if (event.kind === 'snapshot' || event.conversation.source !== 'lark') {
      return
    }
    const { externalId } = event.conversation
    const parsed = parseLarkConversationExternalId(externalId)
    const client = parsed ? this.deps.getClient(parsed.appId) : null
    const turn = this.turns.get(externalId)
    if (!client || !turn) {
      return
    }
    if (event.kind === 'activity') {
      const now = this.now()
      const statusText = event.text ?? 'Working…'
      if (!turn.statusMessageId || now - turn.lastPatchedAt < this.patchThrottleMs) {
        return
      }
      turn.lastPatchedAt = now
      const card = buildStatusCard({
        statusText,
        botName: turn.botName,
        canStop: true,
        stopValue: { action: 'stop', externalId }
      })
      await client.patchCardMessage(turn.statusMessageId, card).catch(() => undefined)
      return
    }
    if (event.kind === 'prompt' && !event.answered) {
      const registered = await postLarkPromptCard(client, turn, externalId, event.prompt)
      if (registered) {
        this.deps.getRouter().registerPendingPrompt(registered)
      }
      return
    }
    if (event.kind === 'turn-ended') {
      await finishLarkTurn(client, turn, event.lastAssistantMessage?.trim(), this.now())
    }
  }
}
