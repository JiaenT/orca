import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, onTestFinished } from 'vitest'
import type { Bot } from '../../shared/bot-types'
import type { BotGroup, BotGroupMessage } from '../../shared/bots/bot-group'
import type { Repo } from '../../shared/repository/repo-types'
import {
  buildBotGroupProjectContext,
  type BotGroupProjectContextHost
} from './bot-group-project-context'
import { readBotGroupProjectBrief, writeBotGroupProjectBrief } from './bot-group-project-brief'
import { BotItemsStore } from './bot-items-store'
import { botGroupTurnBody } from './bot-group-turn-body'
import { ownerChatLines } from './bot-memory-tidy-up'
import type {
  AgentJournalItemBody,
  AgentJournalRenderItem
} from '../../shared/agent-session/journal/agent-session-journal-types'

function tempBotsRoot(): string {
  const dir = mkdtempSync(join(tmpdir(), 'orca-project-room-ctx-'))
  onTestFinished(() => {
    rmSync(dir, { recursive: true, force: true })
  })
  return dir
}

function makeGroup(overrides: Partial<BotGroup> = {}): BotGroup {
  return {
    id: 'group-1',
    name: 'Project Crew',
    hostId: 'local',
    revision: 1,
    folder: 'group-project-crew',
    folderWorkspaceId: 'folder:group-1',
    createdAt: 1,
    members: [
      { botId: 'bot-a', sessionId: 'bot-group-member-a' },
      { botId: 'bot-b', sessionId: 'bot-group-member-b' }
    ],
    replyMode: { kind: 'mentions' },
    ...overrides
  }
}

function makeBot(id: string, name: string, agent: Bot['agent'], paused = false): Bot {
  return {
    id,
    name,
    hostId: 'local',
    folder: name.toLowerCase(),
    folderWorkspaceId: `w-${id}`,
    agent,
    avatar: null,
    paused,
    permissionMode: 'ask',
    notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
    members: [],
    slack: null,
    chatSessionId: null,
    linear: null,
    github: null,
    createdAt: 1,
    updatedAt: 1
  }
}

function makeRepo(id: string, displayName: string, path: string): Repo {
  return {
    id,
    displayName,
    path,
    badgeColor: '#3b82f6',
    addedAt: 1,
    kind: 'git'
  }
}

describe('project room brief & context auto-injection', () => {
  it('round-trips PROJECT.md inside the group folder', async () => {
    const botsRoot = tempBotsRoot()
    const group = makeGroup()
    const initial = await readBotGroupProjectBrief(group, botsRoot)
    expect(initial.exists).toBe(false)
    expect(initial.content).toBe('')

    const saved = await writeBotGroupProjectBrief(
      group,
      '# Sprint Goal\n- Ship Phase 2 project room',
      botsRoot
    )
    expect(saved.exists).toBe(true)

    const reread = await readBotGroupProjectBrief(group, botsRoot)
    expect(reread.exists).toBe(true)
    expect(reread.content).toBe('# Sprint Goal\n- Ship Phase 2 project room')
  })

  it('returns undefined for ordinary groups without bound repos, tasks, or PROJECT.md', async () => {
    const botsRoot = tempBotsRoot()
    const group = makeGroup()
    const host: BotGroupProjectContextHost = {
      runtime: {
        listRepos: () => [makeRepo('repo-1', 'orca', '/Users/dev/orca')],
        bots: { list: () => [makeBot('bot-a', 'Architect', 'claude')] }
      }
    }
    const context = await buildBotGroupProjectContext(host, group, botsRoot)
    expect(context).toBeUndefined()
  })

  it('builds structured project context and injects it into turn bodies', async () => {
    const botsRoot = tempBotsRoot()
    const group = makeGroup({ projectRepoIds: ['repo-1', 'repo-missing'] })
    await writeBotGroupProjectBrief(group, 'Target: complete OPC Phase 2', botsRoot)

    const host: BotGroupProjectContextHost = {
      runtime: {
        listRepos: () => [makeRepo('repo-1', 'orca', '/Users/dev/orca')],
        bots: {
          list: () => [
            makeBot('bot-a', 'Architect', 'claude', false),
            makeBot('bot-b', 'Reviewer', 'codex', true)
          ]
        }
      }
    }

    const projectContext = await buildBotGroupProjectContext(host, group, botsRoot)
    expect(projectContext).toContain('<project_room_context>')
    expect(projectContext).toContain('orca (git) — /Users/dev/orca')
    expect(projectContext).toContain('Architect (engine: claude, status: active)')
    expect(projectContext).toContain('Reviewer (engine: codex, status: paused)')
    expect(projectContext).toContain('<project_brief file="PROJECT.md">')
    expect(projectContext).toContain('Target: complete OPC Phase 2')

    const message: BotGroupMessage = {
      id: 'post-1',
      groupId: group.id,
      sequence: 1,
      author: { kind: 'owner' },
      text: 'Start the implementation',
      createdAt: 10,
      turns: []
    }
    const body = botGroupTurnBody({
      message,
      original: message,
      botName: 'Architect',
      roomName: group.name,
      context: '[]',
      projectContext
    })
    const text = body.blocks[0]?.type === 'text' ? body.blocks[0].text : ''
    expect(text).toContain('<project_room_context>')
    expect(text.indexOf('<project_room_context>')).toBeLessThan(
      text.indexOf('<quoted_room_history>')
    )
  })

  it('keeps non-owner item updates out of owner memory lines even with projectContext', () => {
    const original: BotGroupMessage = {
      id: 'post-item',
      groupId: 'group-1',
      sequence: 1,
      author: { kind: 'bot', id: 'bot-a', name: 'Architect' },
      text: 'Issue note from webhook',
      fromItems: true,
      createdAt: 10,
      turns: []
    }
    const body = botGroupTurnBody({
      message: original,
      original,
      botName: 'Reviewer',
      roomName: 'Project Crew',
      context: '[]',
      projectContext: '<project_room_context>\nBound projects:\n- orca\n</project_room_context>'
    })
    const items: AgentJournalRenderItem[] = [
      {
        itemId: 'u-1',
        revision: 1,
        sequence: 0,
        observedAt: 10,
        turnScope: { kind: 'turn', turnItemId: 'turn-1' },
        body: {
          kind: 'message',
          role: 'user',
          blocks: body.blocks.flatMap((block) => (block.type === 'text' ? [block] : [])),
          ...(body.memorySource ? { memorySource: body.memorySource } : {})
        }
      },
      {
        itemId: 'a-1',
        revision: 1,
        sequence: 1,
        observedAt: 11,
        turnScope: { kind: 'turn', turnItemId: 'turn-1' },
        body: { kind: 'message', role: 'assistant', blocks: [{ type: 'text', text: 'Done' }] }
      } satisfies {
        itemId: string
        revision: number
        sequence: number
        observedAt: number
        turnScope: { kind: 'turn'; turnItemId: string }
        body: AgentJournalItemBody
      }
    ]
    expect(ownerChatLines(items, 0)).toEqual([])
  })

  it('injects active native BotItems and linked worktrees into project context while omitting done items', async () => {
    const botsRoot = tempBotsRoot()
    const store = BotItemsStore.open(':memory:')
    onTestFinished(() => store.dispose())
    const group = makeGroup({ projectRepoIds: ['repo-1'] })
    const repo = makeRepo('repo-1', 'big_smart', '/tmp/big_smart')
    const bots = [makeBot('bot-a', 'Architect', 'claude'), makeBot('bot-b', 'Reviewer', 'codex')]
    const host: BotGroupProjectContextHost = {
      runtime: {
        listRepos: () => [repo],
        bots: { list: () => bots },
        botItems: {
          // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: BotItemsStore satisfies synchronous ContextItemsStore in unit tests
          store: () => store as never,
          chatRootOf: (sid) => sid
        }
      },
      store: { get: () => group }
    }

    store.ownerAdd(
      {
        ownerBotId: 'bot-a',
        chatId: 'bot-group-member-a',
        source: { kind: 'chat', title: group.name },
        title: 'Retry timeout',
        status: 'working',
        links: [{ kind: 'file', ref: '/tmp/wt-bs-1' }]
      },
      { kind: 'owner' },
      false,
      100
    )
    const closed = store.ownerAdd(
      {
        ownerBotId: 'bot-b',
        chatId: 'bot-group-member-b',
        source: { kind: 'chat', title: group.name },
        title: 'Archived item',
        status: 'planned',
        links: []
      },
      { kind: 'owner' },
      false,
      200
    )
    store.ownerStatus({ uids: [closed.uid], to: 'done' }, { kind: 'owner' }, 250)

    const context = await buildBotGroupProjectContext(host, group, botsRoot)
    expect(context).toContain('- Architect (engine: claude, status: active, tasks: #1)')
    expect(context).toContain('Active tasks:')
    expect(context).toContain(
      '- #1 (working) Retry timeout | owner: Architect | worktree: /tmp/wt-bs-1'
    )
    expect(context).not.toContain('Archived item')
  })

  it('includes group ID, PMO header, and PMO member role in project room context', async () => {
    const botsRoot = tempBotsRoot()
    const group = makeGroup({
      projectRepoIds: ['repo-1'],
      pmoBotId: 'bot-pmo',
      pmoApprovalMode: 'approve',
      members: [
        { botId: 'bot-pmo', sessionId: 'bot-group-member-pmo' },
        { botId: 'bot-a', sessionId: 'bot-group-member-a' }
      ]
    })
    const repo = makeRepo('repo-1', 'big_smart', '/tmp/big_smart')
    const pmoBot: Bot = { ...makeBot('bot-pmo', 'PMO', 'claude'), isProjectManager: true }
    const bots = [pmoBot, makeBot('bot-a', 'Architect', 'claude')]
    const host: BotGroupProjectContextHost = {
      runtime: {
        listRepos: () => [repo],
        bots: { list: () => bots }
      }
    }

    const context = await buildBotGroupProjectContext(host, group, botsRoot)
    expect(context).toContain('Group ID: group-1')
    expect(context).toContain('Project Manager (PMO): PMO (approvalMode: approve)')
    expect(context).toContain('- PMO (engine: claude, status: active, role: PMO)')
  })
})
