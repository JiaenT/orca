import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Bot } from '../../shared/bot-types'
import { botItemEventId, type BotItem } from '../../shared/bots/bot-items'
import type { BotItemBoardResult } from '../../shared/bots/bot-items-board'
import type { BotGroup } from '../../shared/bots/bot-group'
import { LOCAL_EXECUTION_HOST_ID } from '../../shared/execution-host/execution-host'
import { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { buildRegistry, isStreamingMethod, type RpcContext } from '../runtime/rpc/core'
import { BOT_ITEMS_OWNER_BOARD_METHODS } from '../runtime/rpc/methods/bots-items-owner-board'
import { runtimeBotGroups } from './bot-group-runtime'
import type { BotItemOwnerActor } from './bot-items-input'
import { botItemChangeMail } from './bot-items-mail-text'
import type { BotItemRecord } from './bot-items-schema'
import { BotItemsStore } from './bot-items-store'

const testState = vi.hoisted(() => ({ botsRoot: '' }))

vi.mock('./bot-home', async (load) => {
  const actual = await load<Record<string, unknown>>()
  return {
    ...actual,
    botsRootFolder: () => testState.botsRoot
  }
})

vi.mock('./bot-mail-chat', async (load) => {
  const actual = await load<Record<string, unknown>>()
  return {
    ...actual,
    botHomeMailSession: async (_runtime: unknown, bot: { chatSessionId?: string; id: string }) =>
      bot.chatSessionId ?? `home-${bot.id}`
  }
})

const OWNER: BotItemOwnerActor = { kind: 'owner' }

function makeBot(partial: Partial<Bot> & { id: string; name: string }): Bot {
  return {
    hostId: LOCAL_EXECUTION_HOST_ID,
    folder: partial.id,
    folderWorkspaceId: `fw-${partial.id}`,
    agent: 'claude',
    avatar: null,
    paused: false,
    notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
    members: [],
    slack: null,
    linear: null,
    github: null,
    chatSessionId: `home-${partial.id}`,
    createdAt: 1,
    updatedAt: 1,
    ...partial
  }
}

function makeGroup(overrides: Partial<BotGroup> = {}): BotGroup {
  return {
    id: 'group-opc',
    name: 'OPC War Room',
    hostId: LOCAL_EXECUTION_HOST_ID,
    revision: 1,
    folder: 'group-opc',
    folderWorkspaceId: 'folder:group-opc',
    createdAt: 1,
    projectRepoIds: ['repo-orca'],
    members: [{ botId: 'bot-a', sessionId: 'bot-group-member-a' }],
    replyMode: { kind: 'mentions' },
    ...overrides
  }
}

function toWireView(store: BotItemsStore, record: BotItemRecord): BotItem {
  const links = store.links(record.uid)
  return {
    uid: record.uid,
    number: record.number,
    owner: { botId: record.ownerBotId, name: record.ownerBotId },
    title: record.title,
    description: record.description,
    doneMeans: record.doneMeans,
    status: record.status,
    chat: { id: record.chatId, kind: record.source.kind, title: record.source.title },
    madeBy: record.madeBy ? { ...record.madeBy, name: null } : null,
    question: null,
    closeNote: record.closeNote,
    wait: null,
    links: links.map((link) =>
      link.kind === 'file' ? { kind: 'file', ref: link.ref } : { kind: 'url', ref: link.ref }
    ),
    version: record.version,
    lastEventId: botItemEventId(record.lastEventId),
    othersLastEventId: botItemEventId(record.lastEventId),
    snoozedUntil: record.snoozedUntil,
    lastActivityAt: record.lastActivityAt,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    closedAt: record.closedAt
  }
}

describe('BotItems owner add & global board aggregation', () => {
  let db: OrchestrationDb
  let store: BotItemsStore
  let tempDir: string
  let bots: Bot[]
  let sendOwedMail: ReturnType<typeof vi.fn>
  let changed: ReturnType<typeof vi.fn>
  let runtime: OrcaRuntimeService

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'orca-items-board-'))
    testState.botsRoot = tempDir
    db = new OrchestrationDb(':memory:')
    store = BotItemsStore.open(':memory:')
    bots = [
      makeBot({ id: 'bot-a', name: 'Linus', title: 'Engineer' }),
      makeBot({ id: 'bot-b', name: 'Jobs', title: 'PM', isProjectManager: true })
    ]
    sendOwedMail = vi.fn(async () => {})
    changed = vi.fn()
    const runtimeMock = {
      getOrchestrationDb: () => db,
      bots: {
        enabled: () => true,
        assertEnabled: () => {},
        list: () => bots
      },
      botItems: {
        store: () => store,
        chatRootOf: (sid: string) => sid,
        chatTitleOf: () => null,
        chatSource: (
          bot: Bot,
          chatId: string,
          _root: (id: string) => string,
          title: string | null
        ) =>
          chatId === bot.chatSessionId
            ? { kind: 'home' as const, title: 'Home Chat' }
            : { kind: 'chat' as const, title },
        views: async (records: readonly BotItemRecord[]) =>
          records.map((rec) => toWireView(store, rec)),
        changed,
        sendOwedMail
      },
      notifyBotGroupsChanged: () => {}
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: partial runtime mock for unit testing
    runtime = runtimeMock as unknown as OrcaRuntimeService
  })

  afterEach(() => {
    store.dispose()
    db.close()
    rmSync(tempDir, { recursive: true, force: true })
  })

  it('ownerAdd omits owed mail when wake is false and queues descriptive mail when wake is true', () => {
    store.ownerAdd(
      {
        ownerBotId: 'bot-a',
        chatId: 'home-bot-a',
        source: { kind: 'home', title: 'Home Chat' },
        title: 'Quiet backlog task',
        status: 'planned',
        links: []
      },
      OWNER,
      false,
      100
    )
    expect(store.owedMail(0).mails).toHaveLength(0)

    store.ownerAdd(
      {
        ownerBotId: 'bot-b',
        chatId: 'home-bot-b',
        source: { kind: 'home', title: 'Home Chat' },
        title: 'Urgent rollout task',
        status: 'working',
        links: []
      },
      OWNER,
      true,
      200
    )
    const { mails } = store.owedMail(0)
    expect(mails).toHaveLength(1)
    const mailText = botItemChangeMail(mails[0]!.changes)
    expect(mailText?.body).toContain('added it (In progress)')
    expect(mailText?.body).toContain('This new item was assigned to you by your owner.')
  })

  it('rejects agent CLI callers while letting desktop owner create items and read unified board', async () => {
    const groups = runtimeBotGroups(runtime)
    groups.store.put(makeGroup())

    const registry = buildRegistry(BOT_ITEMS_OWNER_BOARD_METHODS)
    const addMethod = registry.get('bots.items.owner.add')
    const boardMethod = registry.get('bots.items.owner.board')
    if (
      !addMethod ||
      !boardMethod ||
      isStreamingMethod(addMethod) ||
      isStreamingMethod(boardMethod)
    ) {
      throw new Error('Missing expected board RPC methods')
    }

    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: partial RPC context mock for unit testing
    const cliContext = { runtime, caller: { kind: 'local-cli' } } as unknown as RpcContext

    await expect(boardMethod.handler({}, cliContext)).rejects.toThrow(
      'Only the human owner can read the global tasks board.'
    )

    await expect(
      addMethod.handler({ botId: 'bot-a', title: 'Disallowed' }, cliContext)
    ).rejects.toThrow('Only the human owner can create tasks on the global board.')

    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: partial RPC context mock for unit testing
    const desktopContext = { runtime, caller: { kind: 'desktop' } } as unknown as RpcContext

    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: typed RPC result in unit test
    const createdGroupItem = (await addMethod.handler(
      {
        botId: 'bot-a',
        title: 'Build native board',
        status: 'working',
        wake: true,
        groupId: 'group-opc'
      },
      desktopContext
    )) as { item: BotItem }
    expect(createdGroupItem.item.title).toBe('Build native board')
    expect(createdGroupItem.item.chat.id).toBe('bot-group-member-a')
    expect(sendOwedMail).toHaveBeenCalledTimes(1)

    await addMethod.handler(
      {
        botId: 'bot-b',
        title: 'Draft release checklist',
        status: 'planned',
        wake: false
      },
      desktopContext
    )

    store.add(
      {
        ownerBotId: 'bot-a',
        chatId: 'home-bot-a',
        source: { kind: 'home', title: 'Home Chat' },
        title: 'Completed hotfix',
        status: 'working',
        links: [{ kind: 'file', ref: '/repos/orca/src/main.ts' }]
      },
      { kind: 'bot', botId: 'bot-a', chatId: 'home-bot-a' },
      500
    )

    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: typed RPC result in unit test
    const board = (await boardMethod.handler({}, desktopContext)) as BotItemBoardResult
    expect(board.entries).toHaveLength(3)

    const groupEntry = board.entries.find((entry) => entry.item.title === 'Build native board')
    expect(groupEntry?.groupId).toBe('group-opc')
    expect(groupEntry?.groupRepoIds).toEqual(['repo-orca'])
    expect(groupEntry?.botName).toBe('Linus')

    const fileEntry = board.entries.find((entry) => entry.item.title === 'Completed hotfix')
    expect(fileEntry?.worktreePath).toBe('/repos/orca/src/main.ts')
  })
})
