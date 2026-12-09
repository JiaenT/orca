import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import type { Bot } from '../../shared/bot-types'
import {
  findActiveRelayBlockedMessage,
  type BotGroup,
  type BotGroupMessage
} from '../../shared/bots/bot-group'
import { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { assertGroupQueuedMessageAllowed } from './bot-group-delivery'
import { handOffGroupMentions } from './bot-group-mention-handoffs'
import { continueBotGroupRelay } from './bot-group-relay-guard'
import { runtimeBotGroups, type BotGroupRuntime } from './bot-group-runtime'

const deliverTurnMock = vi.hoisted(() => vi.fn(async () => undefined))

vi.mock('./bot-structured-host', async (load) => ({
  ...(await load<Record<string, unknown>>()),
  requireStructuredHost: async () => ({
    journalReads: () => ({
      operationWindow: async () => ({ snapshot: { items: [], submissions: [] } })
    })
  })
}))

vi.mock('./bot-group-delivery', async (load) => ({
  ...(await load<Record<string, unknown>>()),
  deliverTurn: deliverTurnMock
}))

function makeBot(id: string, name: string, paused = false): Bot {
  return {
    id,
    name,
    hostId: 'local',
    folder: name.toLowerCase(),
    folderWorkspaceId: `w-${id}`,
    agent: 'claude',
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

function setupRoom(groupOverrides: Partial<BotGroup> = {}): {
  groups: BotGroupRuntime
  group: BotGroup
} {
  const dir = mkdtempSync(join(tmpdir(), 'orca-relay-guard-'))
  const db = new OrchestrationDb(join(dir, 'orchestration.db'))
  onTestFinished(() => {
    db.close()
    rmSync(dir, { recursive: true, force: true })
  })

  const bots = [makeBot('bot-a', 'Architect'), makeBot('bot-b', 'Builder')]
  const runtime = {
    getOrchestrationDb: () => db,
    bots: {
      enabled: () => true,
      assertEnabled: () => {},
      list: () => bots
    },
    notifyBotGroupsChanged: () => {}
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: relay guard tests exercise group store and bot list ports only.
  const groups = runtimeBotGroups(runtime as unknown as OrcaRuntimeService)
  const group: BotGroup = {
    id: 'group-1',
    name: 'Project Crew',
    hostId: 'local',
    revision: 1,
    folder: 'project-crew',
    folderWorkspaceId: 'folder:group-1',
    createdAt: 1,
    members: [
      { botId: 'bot-a', sessionId: 'bot-group-member-a' },
      { botId: 'bot-b', sessionId: 'bot-group-member-b' }
    ],
    replyMode: { kind: 'mentions' },
    ...groupOverrides
  }
  groups.store.put(group)
  return { groups, group }
}

function appendRootPost(groups: BotGroupRuntime, id = 'root-1'): BotGroupMessage {
  return groups.store.append({
    id,
    groupId: 'group-1',
    author: { kind: 'owner' },
    text: '@Architect start work',
    createdAt: 10,
    turns: [
      {
        operationId: id === 'root-1' ? 'op-root' : `op-${id}`,
        botId: 'bot-a',
        botName: 'Architect',
        avatar: null,
        agent: 'claude',
        sessionId: 'bot-group-member-a'
      }
    ]
  })
}

describe('project room auto-relay guardrails', () => {
  beforeEach(() => {
    deliverTurnMock.mockClear()
  })

  it('enforces configured autoRelayCap, blocks round N+1, and resets budget on continueBotGroupRelay', async () => {
    const { groups, group } = setupRoom({ autoRelayCap: 2 })
    const root = appendRootPost(groups)

    // Wave 1: Architect -> @Builder (allowed)
    await handOffGroupMentions(groups, root, root.turns[0]!, {
      full: '@Builder please handle step 1',
      saved: '@Builder please handle step 1'
    })
    const wave1 = groups.store.messages(group.id).find((m) => m.id === 'handoff:op-root:bot-b')!
    expect(wave1).toBeDefined()
    expect(deliverTurnMock).toHaveBeenCalledTimes(1)

    // Wave 2: Builder -> @Architect (allowed)
    await handOffGroupMentions(groups, wave1, wave1.turns[0]!, {
      full: '@Architect review step 1',
      saved: '@Architect review step 1'
    })
    const wave2 = groups.store
      .messages(group.id)
      .find((m) => m.id === `handoff:${wave1.turns[0]!.operationId}:bot-a`)!
    expect(wave2).toBeDefined()
    expect(deliverTurnMock).toHaveBeenCalledTimes(2)

    // Wave 3: Architect -> @Builder (blocked at cap = 2)
    await handOffGroupMentions(groups, wave2, wave2.turns[0]!, {
      full: '@Builder polish edge case',
      saved: '@Builder polish edge case'
    })
    expect(deliverTurnMock).toHaveBeenCalledTimes(2)

    const blocked = findActiveRelayBlockedMessage(groups.store.messages(group.id))
    expect(blocked).not.toBeNull()
    expect(blocked?.pausedAfter).toBe(2)
    expect(blocked?.relayBlocked).toMatchObject({
      reason: 'cap',
      rounds: 2,
      cap: 2,
      sourceBotId: 'bot-a',
      targetBotIds: ['bot-b']
    })

    // Continue grants a fresh budget and wakes the blocked target cleanly.
    const resumed = await continueBotGroupRelay(groups, {
      groupId: group.id,
      messageId: blocked!.id
    })
    expect(resumed.woken).toBe(1)
    expect(deliverTurnMock).toHaveBeenCalledTimes(3)
    expect(findActiveRelayBlockedMessage(groups.store.messages(group.id))).toBeNull()

    const resumedLine = groups.store
      .messages(group.id)
      .find((m) => m.id === `handoff:resume:${blocked!.id}:bot-b`)!
    expect(resumedLine).toBeDefined()

    // One more relay under the fresh budget is allowed again.
    await handOffGroupMentions(groups, resumedLine, resumedLine.turns[0]!, {
      full: '@Architect ready again',
      saved: '@Architect ready again'
    })
    expect(deliverTurnMock).toHaveBeenCalledTimes(4)
  })

  it('defaults autoRelayCap to 4 and allows > 4 rounds when set to null (unlimited)', async () => {
    const { groups: capped } = setupRoom()
    let current = appendRootPost(capped)
    for (let round = 0; round < 4; round += 1) {
      const turn = current.turns[0]!
      const nextBot = turn.botId === 'bot-a' ? 'Builder' : 'Architect'
      await handOffGroupMentions(capped, current, turn, {
        full: `@${nextBot} round ${round + 1}`,
        saved: `@${nextBot} round ${round + 1}`
      })
      const nextId = `handoff:${turn.operationId}:${turn.botId === 'bot-a' ? 'bot-b' : 'bot-a'}`
      current = capped.store.message(nextId)!
      expect(current).toBeDefined()
    }
    expect(deliverTurnMock).toHaveBeenCalledTimes(4)

    // 5th round hits default cap = 4 (current turn is Architect, so mention Builder)
    await handOffGroupMentions(capped, current, current.turns[0]!, {
      full: '@Builder round 5',
      saved: '@Builder round 5'
    })
    expect(deliverTurnMock).toHaveBeenCalledTimes(4)
    expect(findActiveRelayBlockedMessage(capped.store.messages('group-1'))?.pausedAfter).toBe(4)

    // Unlimited (`null`) proceeds past 4 rounds cleanly
    deliverTurnMock.mockClear()
    const { groups: unlimited } = setupRoom({ autoRelayCap: null })
    let open = appendRootPost(unlimited)
    for (let round = 0; round < 6; round += 1) {
      const turn = open.turns[0]!
      const nextBot = turn.botId === 'bot-a' ? 'Builder' : 'Architect'
      await handOffGroupMentions(unlimited, open, turn, {
        full: `@${nextBot} unlimited ${round + 1}`,
        saved: `@${nextBot} unlimited ${round + 1}`
      })
      const nextId = `handoff:${turn.operationId}:${turn.botId === 'bot-a' ? 'bot-b' : 'bot-a'}`
      open = unlimited.store.message(nextId)!
      expect(open).toBeDefined()
    }
    expect(deliverTurnMock).toHaveBeenCalledTimes(6)
    expect(findActiveRelayBlockedMessage(unlimited.store.messages('group-1'))).toBeNull()
  })

  it('hard-blocks new handoffs and already-queued mention turns while relayPaused is true', async () => {
    const { groups, group } = setupRoom()
    const root = appendRootPost(groups)

    // Allow Wave 1 before pause
    await handOffGroupMentions(groups, root, root.turns[0]!, {
      full: '@Builder do first task',
      saved: '@Builder do first task'
    })
    const queuedWave = groups.store.message('handoff:op-root:bot-b')!
    const queuedTurn = queuedWave.turns[0]!

    // Pause relay on group
    groups.store.put({ ...group, revision: group.revision + 1, relayPaused: true })

    // Already-queued mention turn is blocked from admission!
    expect(() =>
      assertGroupQueuedMessageAllowed(groups, queuedTurn.sessionId, queuedTurn.operationId)
    ).toThrow()

    // New mention handoffs are blocked with reason: 'paused'
    await handOffGroupMentions(groups, queuedWave, queuedTurn, {
      full: '@Architect next step',
      saved: '@Architect next step'
    })
    expect(deliverTurnMock).toHaveBeenCalledTimes(1)
    const blocked = findActiveRelayBlockedMessage(groups.store.messages(group.id))
    expect(blocked?.relayBlocked).toMatchObject({
      reason: 'paused',
      sourceBotId: 'bot-b',
      targetBotIds: ['bot-a']
    })

    // Continuing clears relayPaused and delivers the blocked handoff
    const resumed = await continueBotGroupRelay(groups, { groupId: group.id })
    expect(resumed.group.relayPaused).toBeUndefined()
    expect(resumed.woken).toBe(1)
    expect(deliverTurnMock).toHaveBeenCalledTimes(2)
  })

  it('clears active relay-blocked banner state when the owner posts a new message', async () => {
    const { groups, group } = setupRoom({ autoRelayCap: 1 })
    const root = appendRootPost(groups)
    await handOffGroupMentions(groups, root, root.turns[0]!, {
      full: '@Builder step 1',
      saved: '@Builder step 1'
    })
    const wave1 = groups.store.message('handoff:op-root:bot-b')!
    await handOffGroupMentions(groups, wave1, wave1.turns[0]!, {
      full: '@Architect step 2',
      saved: '@Architect step 2'
    })
    expect(findActiveRelayBlockedMessage(groups.store.messages(group.id))).not.toBeNull()

    appendRootPost(groups, 'root-2')
    expect(findActiveRelayBlockedMessage(groups.store.messages(group.id))).toBeNull()
  })
})
