import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Bot } from '../../shared/bot-types'
import type { BotGroup } from '../../shared/bots/bot-group'
import { LOCAL_EXECUTION_HOST_ID } from '../../shared/execution-host/execution-host'
import { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { buildRegistry, isStreamingMethod, type RpcContext } from '../runtime/rpc/core'
import { BOT_WORKTREE_WORKBENCH_METHODS } from '../runtime/rpc/methods/bots-worktree-workbench'
import { createBotApproval } from './bot-approvals-store'
import { runtimeBotGroups } from './bot-group-runtime'
import { BotItemsStore } from './bot-items-store'
import { buildBotWorktreeWorkbench } from './bot-worktree-workbench'

const testState = vi.hoisted(() => ({ botsRoot: '' }))

vi.mock('./bot-home', async (load) => {
  const actual = await load<Record<string, unknown>>()
  return {
    ...actual,
    botsRootFolder: () => testState.botsRoot
  }
})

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
    id: 'group-bs',
    name: 'bigsmart 项目群',
    hostId: 'local',
    revision: 1,
    folder: 'group-bs',
    folderWorkspaceId: 'folder:group-bs',
    createdAt: 1,
    projectRepoIds: ['repo-bs'],
    members: [
      { botId: 'bot-313', sessionId: 'bot-group-member-313' },
      { botId: 'bot-neon', sessionId: 'bot-group-member-neon' }
    ],
    replyMode: { kind: 'mentions' },
    ...overrides
  }
}

describe('bot worktree workbench aggregation & RPC', () => {
  let db: OrchestrationDb
  let itemStore: BotItemsStore
  let tempDir: string
  let bots: Bot[]
  let runtime: OrcaRuntimeService

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'orca-wt-workbench-'))
    testState.botsRoot = tempDir
    db = new OrchestrationDb(':memory:')
    itemStore = BotItemsStore.open(':memory:')
    bots = [
      makeBot({ id: 'bot-313', name: '313', title: 'Engineer' }),
      makeBot({ id: 'bot-neon', name: 'Neon', title: 'Reviewer', agent: 'gemini' })
    ]
    const runtimeMock = {
      getOrchestrationDb: () => db,
      bots: {
        enabled: () => true,
        assertEnabled: () => {},
        list: () => bots
      },
      botItems: {
        store: () => itemStore,
        chatRootOf: (sid: string) => sid
      },
      listRepos: () => [{ id: 'repo-bs', displayName: 'big_smart', path: '/tmp/big_smart' }],
      notifyBotGroupsChanged: () => {}
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: partial runtime mock for unit testing
    runtime = runtimeMock as unknown as OrcaRuntimeService
  })

  afterEach(() => {
    itemStore.dispose()
    db.close()
    rmSync(tempDir, { recursive: true, force: true })
  })

  it('aggregates linked native BotItems, scoped sessions, messages, approvals, and excludes unrelated history', async () => {
    const groups = runtimeBotGroups(runtime)
    groups.store.put(makeGroup())
    groups.store.put(
      makeGroup({
        id: 'group-other',
        name: 'Alpha Room',
        folder: 'group-alpha',
        folderWorkspaceId: 'folder:group-alpha',
        projectRepoIds: []
      })
    )

    itemStore.ownerAdd(
      {
        ownerBotId: 'bot-313',
        chatId: 'bot-group-member-313',
        source: { kind: 'chat', title: 'bigsmart 项目群' },
        title: 'Retry timeout fix',
        description: 'Branch: feat/bs-1',
        status: 'working',
        links: [{ kind: 'file', ref: '/tmp/big_smart/.worktrees/feat-bs-1/' }]
      },
      { kind: 'owner' },
      false,
      100
    )
    itemStore.ownerAdd(
      {
        ownerBotId: 'bot-neon',
        chatId: 'bot-group-member-neon',
        source: { kind: 'chat', title: 'bigsmart 项目群' },
        title: 'Main branch docs',
        status: 'planned',
        links: []
      },
      { kind: 'owner' },
      false,
      150
    )

    groups.store.append({
      id: 'msg-match',
      groupId: 'group-bs',
      author: { kind: 'owner' },
      text: '@313 请在 #1 上补充重试测试',
      createdAt: 200,
      turns: [
        {
          operationId: 'op-1',
          botId: 'bot-313',
          botName: '313',
          avatar: null,
          agent: 'claude',
          sessionId: 'bot-group-member-313',
          reply: '已修复 #1，单元测试通过',
          outcome: 'success'
        }
      ]
    })
    groups.store.append({
      id: 'msg-unrelated',
      groupId: 'group-bs',
      author: { kind: 'owner' },
      text: '今天吃什么？',
      createdAt: 300,
      turns: []
    })

    await createBotApproval(
      {
        kind: 'decision',
        title: 'Approve #1 rollout',
        summary: 'Ready on feat/bs-1',
        requesterBotId: 'bot-313',
        requesterBotName: '313',
        groupId: 'group-bs',
        groupName: 'bigsmart 项目群',
        payload: {
          kind: 'decision',
          groupId: 'group-bs',
          question: 'Merge #1?'
        }
      },
      tempDir
    )

    db.insertMessage({
      id: 'del-match',
      from: 'bot:bot-313',
      to: 'bot:bot-neon',
      subject: 'Review feat/bs-1 changes',
      body: 'Please review',
      type: 'handoff'
    })
    db.db
      .prepare(
        "INSERT INTO bot_requests (message_id, root_key, from_bot_id, to_bot_id, purpose, depth, record, created_at) VALUES ('del-match', 'root-1', 'bot-313', 'bot-neon', 'handoff', 1, '{}', '2026-12-09T10:00:00Z')"
      )
      .run()

    const snapshot = await buildBotWorktreeWorkbench(
      runtime,
      {
        worktreeId: 'wt-bs-1',
        worktreePath: '/tmp/big_smart/.worktrees/feat-bs-1',
        repoId: 'repo-bs',
        branch: 'refs/heads/feat/bs-1'
      },
      {
        botsRoot: tempDir,
        sessionRecords: [
          {
            sessionId: 'sess-wt',
            location: {
              executionHostId: 'local',
              wslDistro: null,
              workspaceId: 'wt-bs-1',
              workspaceKind: 'git-worktree'
            },
            provider: 'claude',
            conversationName: 'BS-1 work',
            lastTurn: {
              state: 'settled',
              outcome: 'success',
              at: 500,
              prompt: 'Fix #1',
              reply: 'Done'
            },
            updatedAt: 500,
            createdAt: 400
          },
          {
            sessionId: 'bot-group-member-313',
            location: {
              executionHostId: 'local',
              wslDistro: null,
              workspaceId: 'folder:group-bs',
              workspaceKind: 'folder'
            },
            provider: 'claude',
            launchDirectory: '/tmp/big_smart/.worktrees/feat-bs-1/',
            lastTurn: { state: 'open', at: 600, prompt: 'Working in worktree' },
            updatedAt: 600,
            createdAt: 550
          },
          {
            sessionId: 'sess-global-noise',
            location: {
              executionHostId: 'local',
              wslDistro: null,
              workspaceId: 'wt-other-27d',
              workspaceKind: 'git-worktree'
            },
            provider: 'codex',
            launchDirectory: '/Users/someone/27-days-ago',
            conversationName: 'Old unrelated session',
            updatedAt: 999,
            createdAt: 100
          }
        ]
      }
    )

    expect(snapshot.branch).toBe('feat/bs-1')
    expect(snapshot.linkedTasks.map((entry) => entry.item.code)).toEqual(['#1'])
    expect(snapshot.candidateGroups.map((group) => [group.id, group.repoMatched])).toEqual([
      ['group-bs', true],
      ['group-other', false]
    ])
    expect(snapshot.sessions.map((s) => s.sessionId)).toEqual(['bot-group-member-313', 'sess-wt'])
    expect(snapshot.sessions[0]?.bot?.name).toBe('313')
    expect(snapshot.sessions[0]?.status).toBe('running')
    expect(snapshot.groupMessages.map((m) => m.id)).toEqual(['msg-match'])
    expect(snapshot.groupMessages[0]?.turnReplies).toHaveLength(1)
    expect(snapshot.approvals.map((a) => a.title)).toEqual(['Approve #1 rollout'])
    expect(snapshot.delegations.map((d) => d.messageId)).toEqual(['del-match'])
  })

  it('rejects agent CLI callers on bots.worktree.workbench while serving desktop owner', async () => {
    const registry = buildRegistry([...BOT_WORKTREE_WORKBENCH_METHODS])
    const method = registry.get('bots.worktree.workbench')
    if (!method || isStreamingMethod(method)) {
      throw new Error('Missing bots.worktree.workbench')
    }
    const parsed = method.params!.parse({
      worktreeId: 'wt-1',
      worktreePath: '/tmp/wt-1'
    })
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: partial RPC context mock for unit testing
    const cliCtx = { runtime, caller: { kind: 'local-cli' } } as unknown as RpcContext
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: partial RPC context mock for unit testing
    const desktopCtx = { runtime, caller: { kind: 'desktop' } } as unknown as RpcContext

    await expect(method.handler(parsed, cliCtx)).rejects.toThrow('Only the human owner')
    await expect(method.handler(parsed, desktopCtx)).resolves.toMatchObject({
      worktreeId: 'wt-1',
      linkedTasks: [],
      sessions: []
    })
  })
})
