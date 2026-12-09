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
import { BOT_APPROVAL_METHODS } from '../runtime/rpc/methods/bots-approvals'
import { BOT_PMO_METHODS } from '../runtime/rpc/methods/bots-pmo'
import { resolveBotApproval } from './bot-approvals-executor'
import {
  countPendingBotApprovals,
  createBotApproval,
  listBotApprovals
} from './bot-approvals-store'
import { readBotGroupProjectBrief } from './bot-group-project-brief'
import { runtimeBotGroups } from './bot-group-runtime'
import { listGroupTasks } from './bot-group-tasks-store'
import { listRecentBotDelegations } from './bot-org-sync'

const testState = vi.hoisted(() => ({ botsRoot: '' }))

vi.mock('./bot-home', async (load) => {
  const actual = await load<Record<string, unknown>>()
  return {
    ...actual,
    botsRootFolder: () => testState.botsRoot
  }
})

vi.mock('./bot-chat-session', async (load) => {
  const actual = await load<Record<string, unknown>>()
  return {
    ...actual,
    startBotSession: async (_runtime: unknown, _bot: unknown, opts?: { sessionId?: string }) =>
      opts?.sessionId ?? 'bot-group-member-mock'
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
    id: 'group-1',
    name: 'OPC War Room',
    hostId: 'local',
    revision: 1,
    folder: 'group-opc',
    folderWorkspaceId: 'folder:group-1',
    createdAt: 1,
    members: [
      { botId: 'bot-pmo', sessionId: 'bot-group-member-pmo' },
      { botId: 'bot-dev', sessionId: 'bot-group-member-dev' }
    ],
    pmoBotId: 'bot-pmo',
    pmoApprovalMode: 'approve',
    replyMode: { kind: 'mentions' },
    ...overrides
  }
}

describe('bot approvals store, executor & PMO RPCs', () => {
  let db: OrchestrationDb
  let tempDir: string
  let bots: Bot[]
  let arrived: { to: string; type: string }[]
  let approvalsChangedCount: number
  let runtime: OrcaRuntimeService

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'orca-approvals-'))
    testState.botsRoot = tempDir
    db = new OrchestrationDb(':memory:')
    arrived = []
    approvalsChangedCount = 0
    bots = [
      makeBot({ id: 'bot-pmo', name: 'PMO', title: 'PMO', isProjectManager: true }),
      makeBot({ id: 'bot-dev', name: 'Linus', title: 'Engineer' }),
      makeBot({ id: 'bot-qa', name: 'QA', title: 'Tester' })
    ]
    const runtimeMock = {
      getOrchestrationDb: () => db,
      bots: {
        enabled: () => true,
        assertEnabled: () => {},
        list: () => bots
      },
      listRepos: () => [],
      notifyBotGroupsChanged: () => {},
      notifyBotApprovalsChanged: () => {
        approvalsChangedCount += 1
      },
      notifyMessageArrived: (to: string, type: string) => {
        arrived.push({ to, type })
      }
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: partial runtime mock for unit testing
    runtime = runtimeMock as unknown as OrcaRuntimeService
  })

  afterEach(() => {
    db.close()
    rmSync(tempDir, { recursive: true, force: true })
  })

  it('tracks approvals in _inbox/approvals.json and settles all 4 approval kinds', async () => {
    const groups = runtimeBotGroups(runtime)
    const group = makeGroup()
    groups.store.put(group)

    // 1. add_group_members -> approve adds bot-qa & posts approvalNotice
    const addReq = await createBotApproval(
      {
        kind: 'add_group_members',
        title: 'Add QA to OPC War Room',
        summary: 'Need QA coverage before release.',
        requesterBotId: 'bot-pmo',
        requesterBotName: 'PMO',
        groupId: group.id,
        groupName: group.name,
        payload: { kind: 'add_group_members', groupId: group.id, botIds: ['bot-qa'] }
      },
      tempDir
    )
    expect(await countPendingBotApprovals(tempDir)).toBe(1)

    const addDone = await resolveBotApproval(
      runtime,
      { approvalId: addReq.id, decision: 'approve' },
      tempDir
    )
    expect(addDone.status).toBe('approved')
    expect(addDone.executionSummary).toContain('QA')
    expect(groups.store.get(group.id).members.map((m) => m.botId)).toContain('bot-qa')
    expect(
      groups.store.messages(group.id, 10).some((m) => m.approvalNotice?.decision === 'approved')
    ).toBe(true)

    // Already resolved approval rejects a duplicate resolution.
    await expect(
      resolveBotApproval(runtime, { approvalId: addReq.id, decision: 'approve' }, tempDir)
    ).rejects.toThrow('bot_approval_already_resolved')

    // 2. create_group_task -> approve creates task in tasks.json
    const taskReq = await createBotApproval(
      {
        kind: 'create_group_task',
        title: 'Create task [OPC-1]: Build Inbox',
        summary: 'Assignee: Linus',
        requesterBotId: 'bot-pmo',
        requesterBotName: 'PMO',
        groupId: group.id,
        groupName: group.name,
        payload: {
          kind: 'create_group_task',
          groupId: group.id,
          code: 'OPC-1',
          title: 'Build Inbox',
          assigneeBotId: 'bot-dev',
          branch: 'feat/opc-1'
        }
      },
      tempDir
    )
    const taskDone = await resolveBotApproval(
      runtime,
      { approvalId: taskReq.id, decision: 'approve' },
      tempDir
    )
    expect(taskDone.status).toBe('approved')
    const listedTasks = await listGroupTasks(groups, group.id, tempDir)
    expect(listedTasks.tasks.some((task) => task.code === 'OPC-1')).toBe(true)

    // 3. delegate_handoff -> approve delivers handoff into OrchestrationDb
    const handoffReq = await createBotApproval(
      {
        kind: 'delegate_handoff',
        title: 'PMO -> Linus: Implement RPCs',
        summary: 'Deliver Phase 5B RPC handlers',
        requesterBotId: 'bot-pmo',
        requesterBotName: 'PMO',
        groupId: group.id,
        groupName: group.name,
        payload: {
          kind: 'delegate_handoff',
          fromBotId: 'bot-pmo',
          toBotId: 'bot-dev',
          subject: 'Implement RPCs',
          body: 'Please build bots.approvals.* and bots.pmo.*'
        }
      },
      tempDir
    )
    const handoffDone = await resolveBotApproval(
      runtime,
      { approvalId: handoffReq.id, decision: 'approve' },
      tempDir
    )
    expect(handoffDone.status).toBe('approved')
    const delegations = listRecentBotDelegations(db, bots, 10)
    expect(delegations[0]).toMatchObject({
      fromBotId: 'bot-pmo',
      toBotId: 'bot-dev',
      subject: 'Implement RPCs'
    })
    expect(
      arrived.some(
        (entry) => entry.to === 'orca_session_id:home-bot-dev' && entry.type === 'handoff'
      )
    ).toBe(true)

    // 4. decision -> reject notifies requester Home Chat & appends rejected group notice
    const decisionReq = await createBotApproval(
      {
        kind: 'decision',
        title: 'Ship v1.5 tonight?',
        summary: 'Waiting for owner go/no-go',
        requesterBotId: 'bot-pmo',
        requesterBotName: 'PMO',
        groupId: group.id,
        groupName: group.name,
        payload: {
          kind: 'decision',
          groupId: group.id,
          question: 'Should we ship tonight?',
          recommendation: 'Wait for QA pass'
        }
      },
      tempDir
    )
    const rejected = await resolveBotApproval(
      runtime,
      { approvalId: decisionReq.id, decision: 'reject', note: 'Hold until morning.' },
      tempDir
    )
    expect(rejected.status).toBe('rejected')
    expect(rejected.resolutionNote).toBe('Hold until morning.')
    expect(
      arrived.some(
        (entry) => entry.to === 'orca_session_id:home-bot-pmo' && entry.type === 'status'
      )
    ).toBe(true)

    // 5. Execution error marks status = 'failed' instead of silently succeeding
    const brokenHandoff = await createBotApproval(
      {
        kind: 'delegate_handoff',
        title: 'Delegate to missing bot',
        summary: 'Missing target',
        requesterBotId: 'bot-pmo',
        requesterBotName: 'PMO',
        payload: {
          kind: 'delegate_handoff',
          fromBotId: 'bot-pmo',
          toBotId: 'bot-missing',
          body: 'Should fail'
        }
      },
      tempDir
    )
    const failed = await resolveBotApproval(
      runtime,
      { approvalId: brokenHandoff.id, decision: 'approve' },
      tempDir
    )
    expect(failed.status).toBe('failed')
    expect(failed.errorMessage).toContain('not found')
    expect(approvalsChangedCount).toBeGreaterThanOrEqual(5)
    expect((await listBotApprovals({ status: 'all' }, tempDir)).pendingCount).toBe(0)
  })

  it('enforces PMO exclusive PROJECT.md writes, approval modes, and ownerOnly gate', async () => {
    const groups = runtimeBotGroups(runtime)
    groups.store.put(makeGroup({ pmoApprovalMode: 'approve' }))

    const registry = buildRegistry([...BOT_PMO_METHODS, ...BOT_APPROVAL_METHODS])
    const invoke = async (name: string, rawParams: unknown, ctx: RpcContext): Promise<unknown> => {
      const method = registry.get(name)
      if (!method || isStreamingMethod(method)) {
        throw new Error(`Missing RPC method ${name}`)
      }
      const parsed = method.params ? method.params.parse(rawParams) : undefined
      return await method.handler(parsed, ctx)
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: partial RPC context mock for unit testing
    const desktopCtx = { runtime, caller: { kind: 'desktop' } } as unknown as RpcContext
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: partial RPC context mock for unit testing
    const cliCtx = { runtime, caller: { kind: 'local-cli' } } as unknown as RpcContext

    // Non-PMO member is refused when writing PROJECT.md.
    await expect(
      invoke(
        'bots.pmo.brief.write',
        { callerSessionId: 'bot-group-member-dev', groupId: 'group-1', content: '# Hijack' },
        cliCtx
      )
    ).rejects.toThrow('bot_pmo_forbidden')

    // Assigned PMO writes PROJECT.md cleanly.
    const written = await invoke(
      'bots.pmo.brief.write',
      {
        callerSessionId: 'bot-group-member-pmo',
        groupId: 'group-1',
        content: '# Onepage\n- Ready'
      },
      cliCtx
    )
    expect(written).toMatchObject({ brief: { content: expect.stringContaining('# Onepage') } })
    expect(
      (await readBotGroupProjectBrief(groups.store.get('group-1'), tempDir)).content
    ).toContain('# Onepage')

    // In 'approve' mode, PMO task create queues in Inbox rather than mutating tasks directly.
    const queuedTask = await invoke(
      'bots.pmo.task.create',
      {
        callerSessionId: 'bot-group-member-pmo',
        groupId: 'group-1',
        title: 'Audit logs',
        assigneeBotId: 'bot-dev'
      },
      cliCtx
    )
    expect(queuedTask).toMatchObject({ mode: 'approve', queued: true })
    expect((await listGroupTasks(groups, 'group-1', tempDir)).tasks).toHaveLength(0)

    const pending = await listBotApprovals({ status: 'pending' }, tempDir)
    expect(pending.approvals).toHaveLength(1)
    const approvalId = pending.approvals[0]!.id

    // Agent CLI is blocked from calling bots.approvals.resolve; desktop owner succeeds.
    await expect(
      invoke('bots.approvals.resolve', { approvalId, decision: 'approve' }, cliCtx)
    ).rejects.toThrow()

    await invoke('bots.approvals.resolve', { approvalId, decision: 'approve' }, desktopCtx)
    expect((await listGroupTasks(groups, 'group-1', tempDir)).tasks).toHaveLength(1)

    // In 'auto' mode, PMO addMembers executes immediately without queuing.
    groups.store.put(makeGroup({ revision: 2, pmoApprovalMode: 'auto' }))
    const autoMembers = await invoke(
      'bots.pmo.addMembers',
      {
        callerSessionId: 'bot-group-member-pmo',
        groupId: 'group-1',
        botIds: ['bot-qa']
      },
      cliCtx
    )
    expect(autoMembers).toMatchObject({ mode: 'auto', executed: true })
    expect(groups.store.get('group-1').members.map((m) => m.botId)).toContain('bot-qa')
  })
})
