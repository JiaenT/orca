import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Bot } from '../../shared/bot-types'
import type { Repo } from '../../shared/repository/repo-types'
import type { Worktree } from '../../shared/worktree/types'
import { LOCAL_EXECUTION_HOST_ID } from '../../shared/execution-host/execution-host'
import {
  addOpcIssueCommentWithContinuation,
  createOpcIssueWithAutomation,
  getOpcIssueDiffPreview,
  reportOpcIssueAgentOutcome,
  settleOpcIssueSessionTurnEnded,
  updateOpcIssueWithAutomation,
  type OpcIssueAutomationDeps
} from './opc-issue-automation'
import { parseUnifiedDiffPreview } from './opc-issue-diff-stats'
import { countNeedsHumanOpcIssues, listOpcIssues } from './opc-issues-store'
import { resolveOpcIssueActor } from '../runtime/rpc/methods/opc-issues'

function makeBot(id: string, name: string): Bot {
  return {
    id,
    name,
    folder: id,
    folderWorkspaceId: `folder-${id}`,
    agent: 'claude',
    avatar: null,
    avatarColor: null,
    avatarOutfit: null,
    hostId: LOCAL_EXECUTION_HOST_ID,
    createdAt: 1_000,
    updatedAt: 1_000
  } as unknown as Bot
}

function makeGitRepo(id: string, displayName: string): Repo {
  return {
    id,
    displayName,
    path: `/tmp/${displayName}`,
    kind: 'git',
    hostId: LOCAL_EXECUTION_HOST_ID
  } as unknown as Repo
}

function makeWorktree(id: string, repoId: string, branch: string): Worktree {
  return {
    id,
    repoId,
    path: `/tmp/worktrees/${id}`,
    branch: `refs/heads/${branch}`,
    head: 'abc1234',
    displayName: branch,
    isArchived: false,
    hostId: LOCAL_EXECUTION_HOST_ID
  } as unknown as Worktree
}

describe('opc-issue-automation', () => {
  let botsRoot = ''

  beforeEach(async () => {
    botsRoot = await mkdtemp(join(tmpdir(), 'orca-opc-issues-'))
  })

  afterEach(async () => {
    if (botsRoot) {
      await rm(botsRoot, { recursive: true, force: true })
    }
  })

  function createHarness(options: { repos?: Repo[]; failWorktreeCreate?: boolean } = {}) {
    const bots = [makeBot('bot-claude', 'Claude Code'), makeBot('bot-codex', 'Codex')]
    const repos = options.repos ?? [makeGitRepo('repo-orca', 'orca')]
    const worktrees = new Map<string, Worktree>()
    let worktreeSeq = 0
    let sessionSeq = 0
    const notifyChanged = vi.fn()
    const createWorktree = vi.fn(
      async (args: { repoId: string; name: string; branch: string; displayName: string }) => {
        if (options.failWorktreeCreate) {
          throw new Error('git worktree add failed: branch locked')
        }
        worktreeSeq += 1
        const wt = makeWorktree(`wt-${worktreeSeq}`, args.repoId, args.branch)
        worktrees.set(wt.id, wt)
        return wt
      }
    )
    const dispatchAgentInWorktree = vi.fn<OpcIssueAutomationDeps['dispatchAgentInWorktree']>(
      async ({ bot }) => {
        sessionSeq += 1
        return {
          runId: `run-${sessionSeq}`,
          sessionId: `sess-${sessionSeq}`,
          agentName: bot.name
        }
      }
    )
    const readWorktreeDiffStats = vi.fn(async () => ({ diffAdd: 186, diffDel: 24 }))

    const deps: OpcIssueAutomationDeps = {
      botsRoot,
      now: () => 10_000,
      listRepos: () => repos,
      listBots: () => bots,
      findWorktreeById: async (id) => worktrees.get(id) ?? null,
      listRepoWorktrees: async (repoId) =>
        [...worktrees.values()].filter((wt) => wt.repoId === repoId),
      createWorktree,
      dispatchAgentInWorktree,
      readWorktreeDiffStats,
      readSessionLastReply: () => '已实现 5 列状态机与拖拽自动派单',
      notifyChanged
    }

    return {
      deps,
      createWorktree,
      dispatchAgentInWorktree,
      readWorktreeDiffStats,
      notifyChanged
    }
  }

  it('Trigger A: creates 1:1 worktree + dispatches agent on entering in_progress, and reuses existing worktree on rework', async () => {
    const harness = createHarness()

    // Create in todo -> no dispatch yet.
    const created = await createOpcIssueWithAutomation(
      harness.deps,
      {
        title: 'Build task board',
        description: 'Support 5 columns and drag-to-run',
        status: 'todo',
        priority: 'high',
        assigneeType: 'agent',
        assigneeId: 'bot-claude',
        projectId: 'repo-orca'
      },
      'human'
    )
    expect(created.issue.id).toBe('OPC-1')
    expect(created.dispatched).toBe(false)
    expect(harness.createWorktree).not.toHaveBeenCalled()

    // Move to in_progress -> creates worktree & dispatches agent carrying title + description.
    const moved = await updateOpcIssueWithAutomation(
      harness.deps,
      { issueId: 'OPC-1', status: 'in_progress' },
      'human'
    )
    expect(moved.dispatched).toBe(true)
    expect(moved.issue.worktreeId).toBe('wt-1')
    expect(moved.issue.branch).toBe('wt/opc-1-build-task-board')
    expect(moved.issue.activeSessionId).toBe('sess-1')
    expect(moved.issue.runs).toHaveLength(1)
    expect(harness.createWorktree).toHaveBeenCalledTimes(1)
    expect(harness.dispatchAgentInWorktree).toHaveBeenCalledTimes(1)
    expect(harness.dispatchAgentInWorktree.mock.calls[0]?.[0].prompt).toContain(
      'Support 5 columns and drag-to-run'
    )

    // Move to in_review then back to in_progress -> REUSES existing wt-1 instead of duplicating!
    await updateOpcIssueWithAutomation(
      harness.deps,
      { issueId: 'OPC-1', status: 'in_review', commentBody: '请补齐键盘快捷键测试' },
      'human'
    )
    const reworked = await updateOpcIssueWithAutomation(
      harness.deps,
      { issueId: 'OPC-1', status: 'in_progress' },
      'human'
    )
    expect(reworked.dispatched).toBe(true)
    expect(reworked.issue.worktreeId).toBe('wt-1')
    expect(harness.createWorktree).toHaveBeenCalledTimes(1)
    expect(harness.dispatchAgentInWorktree).toHaveBeenCalledTimes(2)
    expect(harness.dispatchAgentInWorktree.mock.calls[1]?.[0].prompt).toContain(
      '请补齐键盘快捷键测试'
    )
  })

  it('marks needsHuman + attentionReason when worktree creation fails instead of failing silently', async () => {
    const harness = createHarness({ failWorktreeCreate: true })
    const res = await createOpcIssueWithAutomation(
      harness.deps,
      {
        title: 'Broken repo create',
        status: 'in_progress',
        assigneeType: 'agent',
        assigneeId: 'bot-claude',
        projectId: 'repo-orca'
      },
      'human'
    )
    expect(res.dispatched).toBe(false)
    expect(res.issue.status).toBe('in_progress')
    expect(res.issue.needsHuman).toBe(true)
    expect(res.issue.attentionReason).toContain('branch locked')
    expect(await countNeedsHumanOpcIssues(botsRoot)).toBe(1)
  })

  it('Trigger B & Hard Human Gate: agent completion moves to in_review + needsHuman with diff stats, and agent cannot set done', async () => {
    const harness = createHarness()
    const created = await createOpcIssueWithAutomation(
      harness.deps,
      {
        title: 'SDK init destroy',
        status: 'in_progress',
        assigneeType: 'agent',
        assigneeId: 'bot-codex',
        projectId: 'repo-orca'
      },
      'human'
    )
    expect(created.issue.activeSessionId).toBe('sess-1')

    // Trigger B via session turn completion hook:
    const settled = await settleOpcIssueSessionTurnEnded(harness.deps, 'sess-1')
    expect(settled?.status).toBe('in_review')
    expect(settled?.needsHuman).toBe(true)
    expect(settled?.telemetry.diffAdd).toBe(186)
    expect(settled?.telemetry.diffDel).toBe(24)
    expect(settled?.runs[0]?.summary).toContain('5 列状态机')
    expect(await countNeedsHumanOpcIssues(botsRoot)).toBe(1)

    // Agent explicitly trying to set status: 'done' via update -> coerced to in_review!
    const agentAttempt = await updateOpcIssueWithAutomation(
      harness.deps,
      { issueId: 'OPC-1', status: 'done' },
      'agent'
    )
    expect(agentAttempt.gateCoerced).toBe(true)
    expect(agentAttempt.issue.status).toBe('in_review')
    expect(agentAttempt.issue.needsHuman).toBe(true)

    // Agent trying via report endpoint with requestedStatus: 'done' -> still in_review!
    const reportAttempt = await reportOpcIssueAgentOutcome(harness.deps, {
      issueId: 'OPC-1',
      kind: 'completed',
      requestedStatus: 'done',
      summary: 'Done on my side'
    })
    expect(reportAttempt.gateCoerced).toBe(true)
    expect(reportAttempt.issue.status).toBe('in_review')

    // Only human actor can transition to done and clear Inbox count:
    const humanApproved = await updateOpcIssueWithAutomation(
      harness.deps,
      { issueId: 'OPC-1', status: 'done' },
      'human'
    )
    expect(humanApproved.gateCoerced).toBe(false)
    expect(humanApproved.issue.status).toBe('done')
    expect(humanApproved.issue.needsHuman).toBe(false)
    expect(await countNeedsHumanOpcIssues(botsRoot)).toBe(0)
  })

  it('Trigger C: agent blocked or failed keeps current column and sets needsHuman + attentionReason', async () => {
    const harness = createHarness()
    await createOpcIssueWithAutomation(
      harness.deps,
      {
        title: 'Blocked decision',
        status: 'in_progress',
        assigneeType: 'agent',
        assigneeId: 'bot-codex',
        projectId: 'repo-orca'
      },
      'human'
    )

    const blocked = await reportOpcIssueAgentOutcome(harness.deps, {
      issueId: 'OPC-1',
      kind: 'blocked',
      reason: '需要拍板：切工单是否缓存未发送草稿？'
    })
    expect(blocked.issue.status).toBe('in_progress')
    expect(blocked.issue.needsHuman).toBe(true)
    expect(blocked.issue.attentionReason).toBe('需要拍板：切工单是否缓存未发送草稿？')

    const listed = await listOpcIssues({ needsHumanOnly: true }, botsRoot)
    expect(listed.issues).toHaveLength(1)
    expect(listed.needsHumanCount).toBe(1)
  })

  it('enforces RPC caller actor gate and migrates legacy BotGroup tasks.json cleanly', async () => {
    // Non-owner / agent callers can NEVER spoof actor: 'human'.
    expect(resolveOpcIssueActor({ caller: { kind: 'local-cli' } }, 'human')).toBe('agent')
    expect(
      resolveOpcIssueActor(
        { caller: { kind: 'paired-device', deviceId: 'dev-1', agent: 'claude' } as never },
        'human'
      )
    ).toBe('agent')
    expect(resolveOpcIssueActor({ caller: { kind: 'desktop' } }, 'human')).toBe('human')

    // Backward-compatible migration from legacy BotGroup tasks.json:
    const legacyGroupDir = join(botsRoot, 'legacy-room')
    await mkdir(legacyGroupDir, { recursive: true })
    await writeFile(
      join(legacyGroupDir, 'tasks.json'),
      JSON.stringify({
        nextSeq: 2,
        tasks: [
          {
            id: 'legacy-t1',
            code: 'ORCA-1',
            title: 'Legacy room task in review',
            description: 'Migrated cleanly',
            status: 'in_review',
            assigneeBotId: 'bot-claude',
            repoId: 'repo-orca',
            worktreeId: 'wt-legacy',
            branch: 'feat/orca-1',
            createdAt: 100,
            updatedAt: 200
          }
        ]
      }),
      'utf8'
    )

    const migrated = await listOpcIssues(
      { legacyGroups: [{ id: 'g-1', folder: 'legacy-room', projectRepoIds: ['repo-orca'] }] },
      botsRoot
    )
    expect(migrated.issues).toHaveLength(1)
    expect(migrated.issues[0]?.id).toBe('OPC-1')
    expect(migrated.issues[0]?.status).toBe('in_review')
    expect(migrated.issues[0]?.needsHuman).toBe(true)
    expect(migrated.issues[0]?.worktreeId).toBe('wt-legacy')
    expect(migrated.needsHumanCount).toBe(1)
  })

  it('persists plain comments without dispatch and forwards @Agent follow-ups to the bound worktree', async () => {
    const harness = createHarness()
    const created = await createOpcIssueWithAutomation(
      harness.deps,
      {
        title: 'Issue detail follow-up flow',
        status: 'in_progress',
        assigneeType: 'agent',
        assigneeId: 'bot-claude',
        projectId: 'repo-orca'
      },
      'human'
    )
    expect(created.dispatched).toBe(true)
    const firstSessionId = created.issue.activeSessionId

    // Settle initial run into in_review + needsHuman:
    await settleOpcIssueSessionTurnEnded(harness.deps, firstSessionId!)

    // Plain comment without @mention or dispatchToAgent stays in_review and does not dispatch:
    const plain = await addOpcIssueCommentWithContinuation(
      harness.deps,
      { issueId: 'OPC-1', body: '已记录复核备注，稍后决定' },
      'human'
    )
    expect(plain.dispatched).toBe(false)
    expect(plain.issue.status).toBe('in_review')
    expect(plain.issue.needsHuman).toBe(true)
    expect(plain.issue.comments).toHaveLength(1)
    expect(plain.issue.comments[0]?.body).toBe('已记录复核备注，稍后决定')
    expect(harness.dispatchAgentInWorktree).toHaveBeenCalledTimes(1)

    // @Agent mention comment forwards incremental directive to the reused 1:1 worktree & wakes back to in_progress:
    const followUp = await addOpcIssueCommentWithContinuation(
      harness.deps,
      { issueId: 'OPC-1', body: '@Claude Code 请把 Esc 快捷键兼容 IME 输入法' },
      'human'
    )
    expect(followUp.dispatched).toBe(true)
    expect(followUp.issue.status).toBe('in_progress')
    expect(followUp.issue.needsHuman).toBe(false)
    expect(followUp.issue.comments).toHaveLength(2)
    expect(followUp.issue.runs).toHaveLength(2)
    expect(followUp.issue.runs[0]?.status).toBe('running')
    expect(followUp.issue.runs[0]?.steps.some((step) => step.text.includes('续发指令'))).toBe(true)
    expect(harness.createWorktree).toHaveBeenCalledTimes(1)
    expect(harness.dispatchAgentInWorktree).toHaveBeenCalledTimes(2)
    expect(harness.dispatchAgentInWorktree.mock.calls[1]?.[0]?.prompt).toContain(
      '请把 Esc 快捷键兼容 IME 输入法'
    )
  })

  it('re-wakes bound agent on Inbox rework from blocked in_progress or in_review', async () => {
    const harness = createHarness()
    await createOpcIssueWithAutomation(
      harness.deps,
      {
        title: 'Rework from Inbox',
        status: 'in_progress',
        assigneeType: 'agent',
        assigneeId: 'bot-codex',
        projectId: 'repo-orca'
      },
      'human'
    )

    // Blocked while still in_progress:
    await reportOpcIssueAgentOutcome(harness.deps, {
      issueId: 'OPC-1',
      kind: 'blocked',
      reason: '等待确认接口契约'
    })

    const reworked = await updateOpcIssueWithAutomation(
      harness.deps,
      { issueId: 'OPC-1', status: 'in_progress', forceDispatch: true },
      'human'
    )
    expect(reworked.dispatched).toBe(true)
    expect(reworked.issue.status).toBe('in_progress')
    expect(reworked.issue.needsHuman).toBe(false)
    expect(reworked.issue.attentionReason).toBeUndefined()
    expect(harness.createWorktree).toHaveBeenCalledTimes(1)
    expect(harness.dispatchAgentInWorktree).toHaveBeenCalledTimes(2)
  })

  it('parses unified diff preview with truncation and gracefully handles unbound issues', async () => {
    const sampleDiff = [
      'diff --git a/src/foo.ts b/src/foo.ts',
      'index 1111111..2222222 100644',
      '--- a/src/foo.ts',
      '+++ b/src/foo.ts',
      '@@ -1,3 +1,4 @@',
      ' const a = 1',
      '-const b = 2',
      '+const b = 3',
      '+const c = 4'
    ].join('\n')

    const parsed = parseUnifiedDiffPreview(sampleDiff, { maxLines: 20, branch: 'wt/opc-1-foo' })
    expect(parsed.hasChanges).toBe(true)
    expect(parsed.fileHeader).toBe('src/foo.ts')
    expect(parsed.diffAdd).toBe(2)
    expect(parsed.diffDel).toBe(1)
    expect(parsed.lines.map((line) => line.kind)).toEqual(['meta', 'ctx', 'del', 'add', 'add'])
    expect(parsed.truncated).toBe(false)

    const harness = createHarness()
    await createOpcIssueWithAutomation(
      harness.deps,
      { title: 'Unbound backlog item', status: 'backlog', assigneeType: 'human' },
      'human'
    )
    const emptyPreview = await getOpcIssueDiffPreview(harness.deps, 'OPC-1')
    expect(emptyPreview.hasChanges).toBe(false)
    expect(emptyPreview.lines).toEqual([])
  })
})
