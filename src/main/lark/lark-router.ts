// Direct 1:1 appId -> botId router, Who-can-ask authorization, 1/hr notice cap, and card callbacks.
import { botMemberSource, type Bot } from '../../shared/bot-types'
import type { LarkAppCredential } from './lark-credential-store'
import { asLarkString } from './lark-http-transport'
import { extractLarkMessageText } from './lark-message-text'
import type { LarkStateStore } from './lark-state-store'
import type {
  LarkCardActionEvent,
  LarkCardActionResponse,
  LarkInboundMessageEvent
} from './lark-ws-events'

export { larkConversationExternalId, parseLarkConversationExternalId } from './lark-message-text'

const UNAUTHORIZED_NOTICE_TTL_MS = 60 * 60 * 1_000
const MAX_TEAMMATE_CONTEXT_LINES = 20

export type LarkBufferedLine = { userId: string; name?: string; text: string }

export type LarkRoutedMessage = {
  app: LarkAppCredential
  bot: Bot
  event: LarkInboundMessageEvent
  text: string
  role: 'owner' | 'member'
  senderName?: string
  isGroup: boolean
  existingThreadId?: string
  existingRootMessageId?: string
  teammateContext: LarkBufferedLine[]
}

export type LarkPendingPrompt = {
  appId: string
  externalId: string
  promptId: string
  kind: 'approval' | 'question'
  title: string
  openMessageId: string
  ownerOnly: boolean
}

export type LarkRouterDeps = {
  stateStore: LarkStateStore
  getApp: (appId: string) => LarkAppCredential | null
  getBot: (botId: string) => Bot | null
  onAuthorizedMessage: (routed: LarkRoutedMessage) => Promise<void>
  sendUnauthorizedNotice: (
    app: LarkAppCredential,
    event: LarkInboundMessageEvent,
    text: string
  ) => Promise<void>
  onOwnerPaired?: (app: LarkAppCredential, ownerOpenId: string, chatId: string) => Promise<void>
  onPromptAnswer?: (
    prompt: LarkPendingPrompt,
    optionId: string,
    actorOpenId: string
  ) => Promise<boolean>
  onStopRequested?: (appId: string, externalId: string) => Promise<boolean>
  now?: () => number
}

function deletePrefixedKeys(map: Map<string, unknown>, prefix: string): void {
  for (const key of map.keys()) {
    if (key.startsWith(prefix)) {
      map.delete(key)
    }
  }
}

export class LarkRouter {
  private readonly deps: LarkRouterDeps
  private readonly now: () => number
  private readonly noticeCooldown = new Map<string, number>()
  private readonly teammateContext = new Map<string, LarkBufferedLine[]>()
  private readonly pairingCodes = new Map<string, { code: string; expiresAt: number }>()
  private readonly pendingPrompts = new Map<string, LarkPendingPrompt>()

  constructor(deps: LarkRouterDeps) {
    this.deps = deps
    this.now = deps.now ?? Date.now
  }

  setPairingCode(appId: string, code: string, ttlMs = 10 * 60 * 1_000): void {
    this.pairingCodes.set(appId, { code: code.trim(), expiresAt: this.now() + ttlMs })
  }

  clearPairingCode(appId: string): void {
    this.pairingCodes.delete(appId)
  }

  registerPendingPrompt(prompt: LarkPendingPrompt): void {
    this.pendingPrompts.set(`${prompt.appId}:${prompt.openMessageId}`, prompt)
  }

  clearAppMemory(appId: string): void {
    const prefix = `${appId}:`
    this.pairingCodes.delete(appId)
    deletePrefixedKeys(this.noticeCooldown, prefix)
    deletePrefixedKeys(this.teammateContext, prefix)
    deletePrefixedKeys(this.pendingPrompts, prefix)
  }

  async handleMessage(event: LarkInboundMessageEvent): Promise<void> {
    const app = this.deps.getApp(event.appId)
    const bot = app ? this.deps.getBot(app.botId) : null
    if (!app || !bot || bot.paused) {
      return
    }
    if (
      event.senderType !== 'user' ||
      !event.senderOpenId ||
      event.senderOpenId === app.botOpenId
    ) {
      return
    }
    this.deps.stateStore.recordSeenPerson(app.appId, event.senderOpenId, '', this.now())
    const text = extractLarkMessageText(event.msgType, event.content, event.mentions, app.botOpenId)
    const role = this.resolveSenderRole(app, bot, event.senderOpenId)

    if (event.chatType === 'p2p') {
      if (await this.tryManualOwnerPairing(app, event, text)) {
        return
      }
      if (!role) {
        await this.maybeSendUnauthorizedNotice(app, bot, event)
        return
      }
      await this.deps.onAuthorizedMessage({
        app,
        bot,
        event,
        text,
        role,
        isGroup: false,
        teammateContext: []
      })
      return
    }
    if (event.chatType !== 'group') {
      return
    }
    const mentionedBot = Boolean(
      app.botOpenId && event.mentions.some((m) => m.openId === app.botOpenId)
    )
    const thread = this.deps.stateStore.findThread(app.appId, {
      threadId: event.threadId,
      rootMessageId: event.rootId
    })
    if (!thread) {
      if (!mentionedBot) {
        return
      }
      if (!role) {
        await this.maybeSendUnauthorizedNotice(app, bot, event)
        return
      }
      await this.deps.onAuthorizedMessage({
        app,
        bot,
        event,
        text,
        role,
        isGroup: true,
        teammateContext: []
      })
      return
    }
    const ctxKey = `${app.appId}:${thread.threadId}`
    if (!role) {
      if (mentionedBot) {
        await this.maybeSendUnauthorizedNotice(app, bot, event)
      } else if (text) {
        const list = this.teammateContext.get(ctxKey) ?? []
        list.push({ userId: event.senderOpenId, text })
        if (list.length > MAX_TEAMMATE_CONTEXT_LINES) {
          list.shift()
        }
        this.teammateContext.set(ctxKey, list)
      }
      return
    }
    const teammateContext = this.teammateContext.get(ctxKey) ?? []
    this.teammateContext.delete(ctxKey)
    await this.deps.onAuthorizedMessage({
      app,
      bot,
      event,
      text,
      role,
      isGroup: true,
      existingThreadId: thread.threadId,
      existingRootMessageId: thread.rootMessageId,
      teammateContext
    })
  }

  async handleCardAction(event: LarkCardActionEvent): Promise<LarkCardActionResponse> {
    const app = this.deps.getApp(event.appId)
    const bot = app ? this.deps.getBot(app.botId) : null
    if (!app || !bot) {
      return { toast: { type: 'warning', content: 'This bot is no longer connected.' } }
    }
    const action = asLarkString(event.actionValue.action)
    const role = this.resolveSenderRole(app, bot, event.operatorOpenId)
    if (action === 'stop') {
      if (!role) {
        return {
          toast: { type: 'warning', content: `Only authorized members can stop ${bot.name}.` }
        }
      }
      const externalId = asLarkString(event.actionValue.externalId)
      if (externalId) {
        await this.deps.onStopRequested?.(app.appId, externalId)
      }
      return { toast: { type: 'info', content: 'Stopping…' } }
    }
    if (action !== 'answer') {
      return { toast: { type: 'info', content: 'Action received.' } }
    }
    const prompt = this.pendingPrompts.get(`${event.appId}:${event.openMessageId}`)
    const optionId = asLarkString(event.actionValue.optionId)
    if (!prompt || !optionId) {
      return { toast: { type: 'info', content: 'This prompt has already been resolved.' } }
    }
    if (prompt.ownerOnly && role !== 'owner') {
      return { toast: { type: 'warning', content: 'Only the owner can approve this.' } }
    }
    if (!role) {
      return {
        toast: { type: 'warning', content: `Only authorized members can answer ${bot.name}.` }
      }
    }
    const settled = await this.deps.onPromptAnswer?.(prompt, optionId, event.operatorOpenId)
    if (settled) {
      this.pendingPrompts.delete(`${event.appId}:${event.openMessageId}`)
      return { toast: { type: 'success', content: 'Response sent.' } }
    }
    return { toast: { type: 'info', content: 'This prompt is no longer pending.' } }
  }

  private resolveSenderRole(
    app: LarkAppCredential,
    bot: Bot,
    openId: string
  ): 'owner' | 'member' | null {
    if (app.ownerOpenId && openId === app.ownerOpenId) {
      return 'owner'
    }
    const allowed = bot.members.some(
      (m) =>
        botMemberSource(m) === 'lark' &&
        m.id === openId &&
        (m.workspaceId === undefined || m.workspaceId === app.appId)
    )
    return allowed ? 'member' : null
  }

  private async tryManualOwnerPairing(
    app: LarkAppCredential,
    event: LarkInboundMessageEvent,
    text: string
  ): Promise<boolean> {
    const pending = this.pairingCodes.get(app.appId)
    if (!pending) {
      return false
    }
    if (this.now() > pending.expiresAt) {
      this.pairingCodes.delete(app.appId)
      return false
    }
    const match = /^pair\s+(\d{6})$/i.exec(text.trim())
    if (!match || match[1] !== pending.code) {
      return false
    }
    this.pairingCodes.delete(app.appId)
    await this.deps.onOwnerPaired?.(app, event.senderOpenId, event.chatId)
    return true
  }

  private async maybeSendUnauthorizedNotice(
    app: LarkAppCredential,
    bot: Bot,
    event: LarkInboundMessageEvent
  ): Promise<void> {
    const key = `${app.appId}:${event.chatId}:${event.senderOpenId}`
    const now = this.now()
    const lastSent = this.noticeCooldown.get(key)
    if (lastSent !== undefined && now - lastSent < UNAUTHORIZED_NOTICE_TTL_MS) {
      return
    }
    this.noticeCooldown.set(key, now)
    await this.deps.sendUnauthorizedNotice(
      app,
      event,
      `Only the owner or invited people can ask ${bot.name}.`
    )
  }
}
