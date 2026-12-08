import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setSecretStore } from '../../shared/secure-storage/secret-store'
import type { Bot } from '../../shared/bot-types'
import { makeTestBot } from '../bots/bot.test-fixture'
import type {
  ConversationEvent,
  ConversationWatchListener
} from '../external-conversations/external-conversation-events'
import type { ExternalConversationSeam } from '../external-conversations/external-conversation-seam'
import { FakeLarkServer } from './__tests__/fake-lark-server'
import { LarkCredentialStore } from './lark-credential-store'
import { LarkHostService } from './lark-host-service'
import { LarkStateStore } from './lark-state-store'

const APP_SCOUT = 'cli_a1b2c3d4e5f60001'
const APP_PIP = 'cli_a1b2c3d4e5f60002'
const SECRET_STORE_SLOT = Symbol.for('orca.host.secretStore')

type RecordedStart = {
  externalId: string
  botId: string
  prompt: string
  role?: string
  noAccessCount: number
}

function makeFakeSeam() {
  const listeners = new Set<ConversationWatchListener>()
  const linked = new Set<string>()
  const starts: RecordedStart[] = []
  const sends: { externalId: string; text: string; noAccessCount: number }[] = []
  const answers: { externalId: string; promptId: string; answer: unknown }[] = []
  const cancels: { externalId: string }[] = []

  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test double implements only the seam methods LarkBridge calls.
  const seam = {
    watch: (_host: unknown, listener: ConversationWatchListener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    linkedChat: (key: { externalId: string }) =>
      linked.has(key.externalId) ? { sessionId: `sess_${key.externalId}` } : null,
    start: async (
      _host: unknown,
      key: { externalId: string },
      _deliveryId: string,
      input: {
        target: { botId: string }
        prompt: string
        asker?: { role: string; context: { kind: string }[] }
      }
    ) => {
      linked.add(key.externalId)
      starts.push({
        externalId: key.externalId,
        botId: input.target.botId,
        prompt: input.prompt,
        role: input.asker?.role,
        noAccessCount: input.asker?.context.filter((c) => c.kind === 'no_access').length ?? 0
      })
      return { conversation: key, initial: { outcome: 'accepted' as const } }
    },
    send: async (
      _host: unknown,
      key: { externalId: string },
      _deliveryId: string,
      msg: { text: string; asker?: { context: { kind: string }[] } }
    ) => {
      sends.push({
        externalId: key.externalId,
        text: msg.text,
        noAccessCount: msg.asker?.context.filter((c) => c.kind === 'no_access').length ?? 0
      })
      return { outcome: 'accepted' as const }
    },
    answer: async (
      _host: unknown,
      key: { externalId: string },
      promptId: string,
      answer: unknown
    ) => {
      answers.push({ externalId: key.externalId, promptId, answer })
      return { outcome: 'accepted' as const }
    },
    cancel: async (_host: unknown, key: { externalId: string }) => {
      cancels.push({ externalId: key.externalId })
      return { outcome: 'accepted' as const }
    }
  } as unknown as ExternalConversationSeam

  const emit = (event: ConversationEvent) => {
    for (const listener of listeners) {
      listener(event)
    }
  }

  return { seam, starts, sends, answers, cancels, emit }
}

describe('LarkHostService + LarkRouter + LarkBridge', () => {
  const dirs: string[] = []
  const servers: FakeLarkServer[] = []
  const services: LarkHostService[] = []
  let previousSecretStore: PropertyDescriptor | undefined

  beforeEach(() => {
    previousSecretStore = Object.getOwnPropertyDescriptor(globalThis, SECRET_STORE_SLOT)
    setSecretStore({
      isEncryptionAvailable: () => false,
      describeProtectionGap: () => null,
      encryptString: () => {
        throw new Error('unused')
      },
      decryptString: () => {
        throw new Error('unused')
      }
    })
  })

  afterEach(async () => {
    Object.defineProperty(
      globalThis,
      SECRET_STORE_SLOT,
      previousSecretStore ?? { value: undefined, writable: true, configurable: true }
    )
    for (const service of services.splice(0)) {
      service.stop()
    }
    for (const server of servers.splice(0)) {
      await server.close()
    }
    for (const dir of dirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  async function createHarness(options: { replyInThreadUnsupported?: boolean } = {}) {
    const dir = mkdtempSync(join(tmpdir(), 'lark-bridge-test-'))
    dirs.push(dir)

    const server = new FakeLarkServer()
    server.registerApp({
      appId: APP_SCOUT,
      appSecret: 'sec_scout_1',
      botOpenId: 'ou_bot_scout',
      botName: 'Scout',
      replyInThreadUnsupported: options.replyInThreadUnsupported
    })
    server.registerApp({
      appId: APP_PIP,
      appSecret: 'sec_pip_2',
      botOpenId: 'ou_bot_pip',
      botName: 'Pip'
    })
    await server.start()
    servers.push(server)

    const bots: Bot[] = [
      makeTestBot({
        id: 'bot-scout',
        name: 'Scout',
        members: [{ id: 'ou_member_sam', name: 'Sam', source: 'lark', workspaceId: APP_SCOUT }]
      }),
      makeTestBot({ id: 'bot-pip', name: 'Pip', members: [] })
    ]

    const credStore = new LarkCredentialStore(join(dir, 'apps.enc'))
    const stateStore = new LarkStateStore(':memory:')
    const fake = makeFakeSeam()
    let nowMs = 1_700_000_000_000

    await credStore.saveApp({
      appId: APP_SCOUT,
      appSecret: 'sec_scout_1',
      region: 'lark',
      botId: 'bot-scout',
      ownerOpenId: 'ou_owner_ada',
      botOpenId: 'ou_bot_scout',
      botName: 'Scout'
    })
    await credStore.saveApp({
      appId: APP_PIP,
      appSecret: 'sec_pip_2',
      region: 'feishu',
      botId: 'bot-pip',
      ownerOpenId: 'ou_owner_ada',
      botOpenId: 'ou_bot_pip',
      botName: 'Pip'
    })

    const service = new LarkHostService({
      userDataPath: dir,
      getBots: () => bots,
      seam: () => fake.seam,
      host: () => ({}),
      credentialStore: credStore,
      stateStore,
      isEnabled: () => true,
      domainOverride: server.baseUrl,
      now: () => nowMs
    })
    services.push(service)

    await service.start()
    await server.waitForClient(APP_SCOUT)
    await server.waitForClient(APP_PIP)

    return {
      server,
      service,
      credStore,
      stateStore,
      fake,
      advanceMs: (delta: number) => {
        nowMs += delta
      }
    }
  }

  it('routes 1:1 per appId, enforces Who can ask with 1/hr unauthorized cap, and ignores unmentioned top-level group chatter', async () => {
    const { server, stateStore, fake } = await createHarness()

    // 1) Owner DMs Scout and Pip -> each routes strictly to its own bot.
    await server.pushEvent(APP_SCOUT, 'im.message.receive_v1', {
      sender: { sender_id: { open_id: 'ou_owner_ada' }, sender_type: 'user' },
      message: {
        message_id: 'om_dm_scout',
        chat_id: 'oc_dm_ada',
        chat_type: 'p2p',
        message_type: 'text',
        content: JSON.stringify({ text: 'status report' })
      }
    })
    await server.pushEvent(APP_PIP, 'im.message.receive_v1', {
      sender: { sender_id: { open_id: 'ou_owner_ada' }, sender_type: 'user' },
      message: {
        message_id: 'om_dm_pip',
        chat_id: 'oc_dm_ada_pip',
        chat_type: 'p2p',
        message_type: 'text',
        content: JSON.stringify({ text: 'triage bugs' })
      }
    })

    await vi.waitFor(() => expect(fake.starts).toHaveLength(2))
    expect(fake.starts[0]).toMatchObject({
      botId: 'bot-scout',
      prompt: 'status report',
      role: 'owner'
    })
    expect(fake.starts[1]).toMatchObject({ botId: 'bot-pip', prompt: 'triage bugs', role: 'owner' })

    // 2) Unauthorized user @mentions Scout twice in a group -> 1 plain notice, zero threads created.
    for (const msgId of ['om_unauth_1', 'om_unauth_2']) {
      await server.pushEvent(APP_SCOUT, 'im.message.receive_v1', {
        sender: { sender_id: { open_id: 'ou_stranger' }, sender_type: 'user' },
        message: {
          message_id: msgId,
          chat_id: 'oc_group_1',
          chat_type: 'group',
          message_type: 'text',
          content: JSON.stringify({ text: '@_user_1 help me' }),
          mentions: [{ key: '@_user_1', id: { open_id: 'ou_bot_scout' }, name: 'Scout' }]
        }
      })
    }

    await vi.waitFor(() =>
      expect(server.ops.filter((op) => op.kind === 'reply' && op.msgType === 'text')).toHaveLength(
        1
      )
    )
    const notice = server.ops.find((op) => op.kind === 'reply' && op.msgType === 'text')
    expect(notice?.replyInThread).toBe(false)
    expect(notice?.content).toContain('Only the owner or invited people can ask Scout.')
    expect(fake.starts).toHaveLength(2)

    // 3) Unmentioned top-level group message -> silently ignored.
    const chatterAck = await server.pushEvent(APP_SCOUT, 'im.message.receive_v1', {
      sender: { sender_id: { open_id: 'ou_owner_ada' }, sender_type: 'user' },
      message: {
        message_id: 'om_group_chatter',
        chat_id: 'oc_group_1',
        chat_type: 'group',
        message_type: 'text',
        content: JSON.stringify({ text: 'lunch at noon?' })
      }
    })
    expect(chatterAck.ackCode).toBe(200)
    await vi.waitFor(() =>
      expect(stateStore.listSeenPeople(APP_SCOUT).some((p) => p.openId === 'ou_owner_ada')).toBe(
        true
      )
    )
    expect(fake.starts).toHaveLength(2)
  })

  it('opens native group thread on @mention, routes unmentioned thread follow-ups with buffered teammate context, and enforces card button audience', async () => {
    const { server, fake } = await createHarness()

    // Invited member Sam @mentions Scout in group -> eyes reaction + native thread + status card.
    await server.pushEvent(APP_SCOUT, 'im.message.receive_v1', {
      sender: { sender_id: { open_id: 'ou_member_sam' }, sender_type: 'user' },
      message: {
        message_id: 'om_grp_root',
        chat_id: 'oc_eng',
        chat_type: 'group',
        message_type: 'text',
        content: JSON.stringify({ text: '@_user_1 summarize README' }),
        mentions: [{ key: '@_user_1', id: { open_id: 'ou_bot_scout' }, name: 'Scout' }]
      }
    })

    await vi.waitFor(() => expect(fake.starts).toHaveLength(1))
    const externalId = fake.starts[0]!.externalId
    expect(fake.starts[0]).toMatchObject({
      botId: 'bot-scout',
      prompt: 'summarize README',
      role: 'member'
    })
    expect(server.reactions).toContainEqual({ messageId: 'om_grp_root', emojiType: 'EYES' })
    const statusReply = server.ops.find(
      (op) => op.kind === 'reply' && op.targetId === 'om_grp_root' && op.replyInThread
    )
    expect(statusReply).toBeDefined()

    // Approval prompt emitted -> non-owner click rejected with warning toast; owner click settles & patches card.
    fake.emit({
      kind: 'prompt',
      conversation: { source: 'lark', externalId },
      worktreeId: 'folder:scout',
      paneKey: 'pane:1',
      prompt: {
        promptId: 'prompt_approve_1',
        kind: 'approval',
        tool: 'Bash',
        summary: '`pnpm test`',
        options: [
          { id: 'allow', label: 'Allow' },
          { id: 'deny', label: 'Deny' }
        ],
        raisedBy: 'conversation'
      }
    })
    await vi.waitFor(() =>
      expect(
        server.ops.some((op) => op.kind === 'reply' && op.content?.includes('Approve Bash'))
      ).toBe(true)
    )
    const promptMsg = server.ops.find(
      (op) => op.kind === 'reply' && op.content?.includes('Approve Bash')
    )!

    const memberClick = await server.pushEvent(APP_SCOUT, 'card.action.trigger', {
      operator: { open_id: 'ou_member_sam' },
      action: {
        tag: 'button',
        value: { action: 'answer', promptId: 'prompt_approve_1', optionId: 'allow' }
      },
      context: { open_message_id: promptMsg.messageId, open_chat_id: 'oc_eng' }
    })
    expect(memberClick.ackData).toEqual({
      toast: { type: 'warning', content: 'Only the owner can approve this.' }
    })
    expect(fake.answers).toHaveLength(0)

    const ownerClick = await server.pushEvent(APP_SCOUT, 'card.action.trigger', {
      operator: { open_id: 'ou_owner_ada' },
      action: {
        tag: 'button',
        value: { action: 'answer', promptId: 'prompt_approve_1', optionId: 'allow' }
      },
      context: { open_message_id: promptMsg.messageId, open_chat_id: 'oc_eng' }
    })
    expect(ownerClick.ackData).toEqual({ toast: { type: 'success', content: 'Response sent.' } })
    expect(fake.answers).toEqual([{ externalId, promptId: 'prompt_approve_1', answer: 'allow' }])

    // Turn ends -> status card recalled and final answer delivered.
    fake.emit({
      kind: 'turn-ended',
      conversation: { source: 'lark', externalId },
      worktreeId: 'folder:scout',
      paneKey: 'pane:1',
      turnId: 1,
      stopReason: 'success',
      lastAssistantMessage: 'README summarized cleanly.',
      at: 1_700_000_005_000
    })
    await vi.waitFor(() =>
      expect(
        server.ops.some((op) => op.kind === 'delete' && op.messageId === statusReply?.messageId)
      ).toBe(true)
    )
    await vi.waitFor(() =>
      expect(server.ops.some((op) => op.content?.includes('README summarized cleanly.'))).toBe(true)
    )

    // Unauthorized unmentioned message inside tracked thread buffers into teammateContext;
    // next unmentioned follow-up from Sam carries it straight into the thread conversation!
    await server.pushEvent(APP_SCOUT, 'im.message.receive_v1', {
      sender: { sender_id: { open_id: 'ou_stranger' }, sender_type: 'user' },
      message: {
        message_id: 'om_thread_unauth',
        chat_id: 'oc_eng',
        chat_type: 'group',
        thread_id: 'omt_om_grp_root',
        root_id: 'om_grp_root',
        message_type: 'text',
        content: JSON.stringify({ text: 'btw check section 3' })
      }
    })
    await server.pushEvent(APP_SCOUT, 'im.message.receive_v1', {
      sender: { sender_id: { open_id: 'ou_member_sam' }, sender_type: 'user' },
      message: {
        message_id: 'om_thread_followup',
        chat_id: 'oc_eng',
        chat_type: 'group',
        thread_id: 'omt_om_grp_root',
        root_id: 'om_grp_root',
        message_type: 'text',
        content: JSON.stringify({ text: 'can you expand on section 3?' })
      }
    })
    await vi.waitFor(() => expect(fake.sends).toHaveLength(1))
    expect(fake.sends[0]).toEqual({
      externalId,
      text: 'can you expand on section 3?',
      noAccessCount: 1
    })
  })

  it('revokes WS, deletes credentials, and purges SQLite state when a bot is deleted', async () => {
    const { service, credStore, stateStore } = await createHarness()

    stateStore.upsertThread({
      appId: APP_SCOUT,
      threadId: 'omt_del',
      rootMessageId: 'om_del',
      chatId: 'oc_del',
      botId: 'bot-scout'
    })

    const removed = await service.forgetBot('bot-scout')
    expect(removed).toEqual([APP_SCOUT])
    expect(service.wsManager.getConnectionState(APP_SCOUT)).toBe('disconnected')
    expect(await credStore.getApp(APP_SCOUT)).toBeNull()
    expect(stateStore.listThreadsForApp(APP_SCOUT)).toEqual([])
    // Pip remains untouched.
    expect(await credStore.getApp(APP_PIP)).not.toBeNull()
    expect(service.wsManager.getConnectionState(APP_PIP)).toBe('connected')
  })
})
