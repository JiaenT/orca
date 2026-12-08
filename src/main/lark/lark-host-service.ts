// Host lifecycle coordinator for Feishu/Lark: runs on Desktop and paired orca serve / orcad.
import { join } from 'node:path'
import type { Bot } from '../../shared/bot-types'
import type { ExternalConversationHost } from '../external-conversations/external-conversation-host'
import type { ExternalConversationSeam } from '../external-conversations/external-conversation-seam'
import { LarkBridge } from './lark-bridge'
import {
  defaultLarkCredentialStorePath,
  LarkCredentialStore,
  type LarkAppCredential
} from './lark-credential-store'
import { LarkRestClient, type LarkApiErrorRecord } from './lark-rest-client'
import { LarkRouter } from './lark-router'
import { LarkStateStore } from './lark-state-store'
import { larkConnectorOn, onLarkConnectorSwitched } from './lark-switch'
import {
  LarkWsManager,
  type LarkWsConnectionState,
  type LarkWsHistoryEntry
} from './lark-ws-manager'

export type LarkHostServiceDeps = {
  userDataPath: string
  getBots: () => readonly Bot[]
  seam: () => ExternalConversationSeam | null
  host: () => ExternalConversationHost
  credentialStore?: LarkCredentialStore
  stateStore?: LarkStateStore
  isEnabled?: () => boolean
  domainOverride?: string
  now?: () => number
  onOwnerPaired?: (botId: string, appId: string, ownerOpenId: string) => Promise<void>
}

export type LarkAppRuntimeState = Omit<LarkAppCredential, 'appSecret' | 'updatedAt'> & {
  wsState: LarkWsConnectionState
  wsHistory: LarkWsHistoryEntry[]
  apiErrors: LarkApiErrorRecord[]
}

export class LarkHostService {
  readonly credentialStore: LarkCredentialStore
  readonly stateStore: LarkStateStore
  readonly wsManager: LarkWsManager
  readonly router: LarkRouter
  readonly bridge: LarkBridge
  private readonly deps: LarkHostServiceDeps
  private readonly isEnabled: () => boolean
  private readonly appsCache = new Map<string, LarkAppCredential>()
  private readonly clients = new Map<string, LarkRestClient>()
  private unwatchSwitch: (() => void) | null = null
  private started = false

  constructor(deps: LarkHostServiceDeps) {
    this.deps = deps
    this.isEnabled = deps.isEnabled ?? larkConnectorOn
    this.credentialStore =
      deps.credentialStore ?? new LarkCredentialStore(defaultLarkCredentialStorePath())
    this.stateStore =
      deps.stateStore ?? new LarkStateStore(join(deps.userDataPath, 'lark-state.sqlite'))
    this.bridge = new LarkBridge({
      seam: deps.seam,
      host: deps.host,
      stateStore: this.stateStore,
      getClient: (appId) => this.clients.get(appId) ?? null,
      getRouter: () => this.router,
      now: deps.now
    })
    this.router = new LarkRouter({
      stateStore: this.stateStore,
      getApp: (appId) => this.appsCache.get(appId) ?? null,
      getBot: (botId) => this.deps.getBots().find((b) => b.id === botId) ?? null,
      onAuthorizedMessage: (routed) => this.bridge.dispatchInbound(routed),
      sendUnauthorizedNotice: async (app, event, text) => {
        await this.clients
          .get(app.appId)
          ?.replyMessage({
            messageId: event.messageId,
            msgType: 'text',
            content: JSON.stringify({ text }),
            replyInThread: false
          })
          .catch(() => undefined)
      },
      onOwnerPaired: async (app, ownerOpenId, chatId) => {
        const updated = await this.credentialStore.updateApp(app.appId, { ownerOpenId })
        if (updated) {
          this.appsCache.set(app.appId, updated)
        }
        await this.deps.onOwnerPaired?.(app.botId, app.appId, ownerOpenId)
        await this.clients
          .get(app.appId)
          ?.sendMessage({
            receiveIdType: 'chat_id',
            receiveId: chatId,
            msgType: 'text',
            content: JSON.stringify({ text: 'Owner linked. You can message me here anytime.' })
          })
          .catch(() => undefined)
      },
      onPromptAnswer: (prompt, optionId, actorOpenId) =>
        this.bridge.answerPrompt(prompt, optionId, actorOpenId),
      onStopRequested: (appId, externalId) => this.bridge.cancelConversation(appId, externalId),
      now: deps.now
    })
    this.wsManager = new LarkWsManager({
      stateStore: this.stateStore,
      isEnabled: this.isEnabled,
      now: deps.now,
      handlers: {
        onMessage: (event) => this.router.handleMessage(event),
        onCardAction: (event) => this.router.handleCardAction(event)
      }
    })
  }

  async start(): Promise<void> {
    if (this.started) {
      return
    }
    this.started = true
    this.unwatchSwitch = onLarkConnectorSwitched((on) => {
      if (on) {
        void this.syncSavedApps().catch((error: unknown) => {
          console.warn('[lark] failed to start connections after switch turned on', error)
        })
      } else {
        this.pauseAll()
      }
    })
    if (this.isEnabled()) {
      await this.syncSavedApps()
    }
  }

  stop(): void {
    this.unwatchSwitch?.()
    this.unwatchSwitch = null
    this.started = false
    this.pauseAll()
    this.stateStore.close()
  }

  async syncSavedApps(): Promise<void> {
    if (!this.isEnabled()) {
      return
    }
    const apps = await this.credentialStore.listApps()
    const validBotIds = new Set(this.deps.getBots().map((b) => b.id))
    for (const app of apps) {
      if (validBotIds.has(app.botId)) {
        await this.connectApp(app)
      }
    }
    if (apps.length > 0) {
      this.bridge.startWatching()
    }
  }

  async connectApp(credential: LarkAppCredential): Promise<boolean> {
    if (!this.isEnabled()) {
      return false
    }
    this.appsCache.set(credential.appId, credential)
    this.clients.set(
      credential.appId,
      new LarkRestClient({
        appId: credential.appId,
        appSecret: credential.appSecret,
        region: credential.region,
        ...(this.deps.domainOverride ? { baseUrl: this.deps.domainOverride } : {})
      })
    )
    this.bridge.startWatching()
    return this.wsManager.connectApp({
      appId: credential.appId,
      appSecret: credential.appSecret,
      region: credential.region,
      domainOverride: this.deps.domainOverride
    })
  }

  async disconnectApp(appId: string, options: { deleteCredentials?: boolean } = {}): Promise<void> {
    this.wsManager.disconnectApp(appId)
    this.appsCache.delete(appId)
    this.clients.delete(appId)
    this.router.clearAppMemory(appId)
    this.bridge.clearApp(appId)
    if (options.deleteCredentials) {
      await this.credentialStore.deleteApp(appId)
      this.stateStore.purgeApp(appId)
    }
  }

  /** Bot deletion hook: closes WS, removes encrypted secrets, and purges SQLite rows. */
  async forgetBot(botId: string): Promise<string[]> {
    const removedIds = await this.credentialStore.deleteAppsForBot(botId)
    const activeIds = [...this.appsCache.values()]
      .filter((entry) => entry.botId === botId)
      .map((entry) => entry.appId)
    const allIds = [...new Set([...removedIds, ...activeIds])]
    for (const appId of allIds) {
      await this.disconnectApp(appId)
      this.stateStore.purgeApp(appId)
    }
    return allIds
  }

  getRestClient(appId: string): LarkRestClient | null {
    return this.clients.get(appId) ?? null
  }

  async listAppStates(botId?: string): Promise<LarkAppRuntimeState[]> {
    const stored = botId
      ? await this.credentialStore.getAppsForBot(botId)
      : await this.credentialStore.listApps()
    return stored.map(({ appSecret: _s, updatedAt: _u, ...meta }) => ({
      ...meta,
      wsState: this.wsManager.getConnectionState(meta.appId),
      wsHistory: this.wsManager.getConnectionHistory(meta.appId),
      apiErrors: this.clients.get(meta.appId)?.lastErrors() ?? []
    }))
  }

  private pauseAll(): void {
    this.wsManager.disconnectAll()
    this.bridge.stopWatching()
    this.appsCache.clear()
    this.clients.clear()
  }
}
