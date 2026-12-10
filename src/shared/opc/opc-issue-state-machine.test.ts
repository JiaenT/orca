import { describe, expect, it } from 'vitest'
import {
  OPC_ISSUE_LIST_STATUS_ORDER,
  OPC_ISSUE_OWNER_ID,
  OPC_ISSUE_STATUSES,
  applyOpcIssueRunBlocked,
  applyOpcIssueRunCompleted,
  applyOpcIssueRunStarted,
  applyOpcIssueStatusTransition,
  buildOpcIssueBranchName,
  countNeedsHumanIssues,
  detectOpcAgentMention,
  type OpcIssue
} from './index'

function makeIssue(overrides: Partial<OpcIssue> = {}): OpcIssue {
  return {
    id: 'OPC-1',
    seq: 1,
    title: 'Implement Linear board and auto dispatch',
    description: 'Bind worktree and wake agent.',
    status: 'todo',
    needsHuman: false,
    priority: 'medium',
    assigneeType: 'agent',
    assigneeId: 'bot-claude',
    projectId: 'repo-1',
    telemetry: {},
    runs: [],
    comments: [],
    createdAt: 1_000,
    updatedAt: 1_000,
    ...overrides
  }
}

describe('opc-issue-state-machine', () => {
  it('enforces exactly 5 canonical statuses and PRD list ordering with no 6th blocked column', () => {
    expect(OPC_ISSUE_STATUSES).toEqual(['backlog', 'todo', 'in_progress', 'in_review', 'done'])
    expect(OPC_ISSUE_STATUSES).toHaveLength(5)
    expect(OPC_ISSUE_LIST_STATUS_ORDER).toEqual([
      'in_review',
      'in_progress',
      'todo',
      'backlog',
      'done'
    ])
  })

  it('enforces the hard human gate: non-human actors cannot set done and are coerced to in_review + needsHuman', () => {
    const running = makeIssue({
      status: 'in_progress',
      activeSessionId: 'session-1',
      telemetry: { statusText: 'Writing code…', startedAt: 1_500 }
    })

    const agentAttempt = applyOpcIssueStatusTransition(running, {
      nextStatus: 'done',
      actor: 'agent',
      now: 2_000
    })
    expect(agentAttempt.gateCoerced).toBe(true)
    expect(agentAttempt.issue.status).toBe('in_review')
    expect(agentAttempt.issue.needsHuman).toBe(true)
    expect(agentAttempt.issue.attentionReason).toBeTruthy()
    expect(agentAttempt.issue.activeSessionId).toBeUndefined()

    const systemAttempt = applyOpcIssueStatusTransition(running, {
      nextStatus: 'done',
      actor: 'system',
      now: 2_100
    })
    expect(systemAttempt.gateCoerced).toBe(true)
    expect(systemAttempt.issue.status).toBe('in_review')
    expect(systemAttempt.issue.needsHuman).toBe(true)
  })

  it('allows only explicit human transitions to done and clears needsHuman and active telemetry', () => {
    const inReview = makeIssue({
      status: 'in_review',
      needsHuman: true,
      attentionReason: '等待人工验收',
      telemetry: { statusText: '等待人工验收', diffAdd: 120, diffDel: 14, startedAt: 1_500 },
      runs: [
        {
          id: 'run-1',
          agentId: 'bot-claude',
          status: 'running',
          startedAt: 1_500,
          steps: []
        }
      ]
    })

    const doneRes = applyOpcIssueStatusTransition(inReview, {
      nextStatus: 'done',
      actor: 'human',
      now: 3_000
    })
    expect(doneRes.gateCoerced).toBe(false)
    expect(doneRes.issue.status).toBe('done')
    expect(doneRes.issue.needsHuman).toBe(false)
    expect(doneRes.issue.attentionReason).toBeUndefined()
    expect(doneRes.issue.telemetry.statusText).toBeUndefined()
    expect(doneRes.issue.telemetry.startedAt).toBeUndefined()
    expect(doneRes.issue.telemetry.diffAdd).toBe(120)
    expect(doneRes.issue.runs[0]?.status).toBe('completed')
  })

  it('signals auto-dispatch only when entering in_progress with an agent assignee', () => {
    const agentTask = makeIssue({ status: 'todo', needsHuman: true, attentionReason: 'old' })
    const entered = applyOpcIssueStatusTransition(agentTask, {
      nextStatus: 'in_progress',
      actor: 'human',
      now: 2_500
    })
    expect(entered.shouldAutoDispatch).toBe(true)
    expect(entered.issue.status).toBe('in_progress')
    expect(entered.issue.needsHuman).toBe(false)
    expect(entered.issue.attentionReason).toBeUndefined()
    expect(entered.issue.telemetry.startedAt).toBe(2_500)

    const humanTask = makeIssue({
      status: 'todo',
      assigneeType: 'human',
      assigneeId: OPC_ISSUE_OWNER_ID
    })
    const humanEntered = applyOpcIssueStatusTransition(humanTask, {
      nextStatus: 'in_progress',
      actor: 'human',
      now: 2_600
    })
    expect(humanEntered.shouldAutoDispatch).toBe(false)
  })

  it('handles Trigger B (run completed -> in_review + needsHuman) and Trigger C (blocked keeps column)', () => {
    const started = applyOpcIssueRunStarted(makeIssue({ status: 'in_progress' }), {
      runId: 'run-1',
      agentId: 'bot-claude',
      agentName: 'Claude Code',
      sessionId: 'sess-1',
      worktreeId: 'wt-1',
      worktreePath: '/tmp/wt-1',
      branch: 'wt/opc-1-board',
      now: 2_000
    })
    expect(started.activeSessionId).toBe('sess-1')
    expect(started.runs).toHaveLength(1)

    const blocked = applyOpcIssueRunBlocked(started, {
      runId: 'run-1',
      reason: '需要确认草稿缓存策略',
      kind: 'blocked',
      now: 2_500
    })
    expect(blocked.status).toBe('in_progress')
    expect(blocked.needsHuman).toBe(true)
    expect(blocked.attentionReason).toBe('需要确认草稿缓存策略')
    expect(blocked.runs[0]?.status).toBe('blocked')

    const completed = applyOpcIssueRunCompleted(started, {
      runId: 'run-1',
      summary: '已完成看板视图与单元测试',
      diffAdd: 248,
      diffDel: 63,
      now: 3_000
    })
    expect(completed.status).toBe('in_review')
    expect(completed.needsHuman).toBe(true)
    expect(completed.telemetry.diffAdd).toBe(248)
    expect(completed.telemetry.diffDel).toBe(63)
    expect(completed.runs[0]?.status).toBe('completed')
    expect(completed.runs[0]?.summary).toBe('已完成看板视图与单元测试')
    expect(countNeedsHumanIssues([started, blocked, completed])).toBe(2)
  })

  it('builds clean git-safe 1:1 worktree branch names', () => {
    expect(buildOpcIssueBranchName('OPC-42', 'Multica Board View')).toBe(
      'wt/opc-42-multica-board-view'
    )
    expect(buildOpcIssueBranchName('OPC-7', '重构任务面板')).toBe('wt/opc-7')
  })

  it('detects @Agent and @<assigneeName> mentions while ignoring plain comments', () => {
    expect(detectOpcAgentMention('@Agent 请补充单元测试', 'Claude Code')).toBe(true)
    expect(detectOpcAgentMention('你好 @Claude Code 请把按钮间距调小一点', 'Claude Code')).toBe(
      true
    )
    expect(detectOpcAgentMention('@claude code，再跑一遍 typecheck', 'Claude Code')).toBe(true)
    expect(detectOpcAgentMention('只是普通备注，不需要唤醒', 'Claude Code')).toBe(false)
    expect(detectOpcAgentMention('email test@agent.dev should not match', 'Claude Code')).toBe(
      false
    )
  })

  it('triggers auto-dispatch when human re-wakes a blocked in_progress issue', () => {
    const blocked = makeIssue({
      status: 'in_progress',
      needsHuman: true,
      attentionReason: 'Waiting for owner decision'
    })
    const resumed = applyOpcIssueStatusTransition(blocked, {
      nextStatus: 'in_progress',
      actor: 'human',
      now: 4_000
    })
    expect(resumed.shouldAutoDispatch).toBe(true)
    expect(resumed.issue.needsHuman).toBe(false)
    expect(resumed.issue.attentionReason).toBeUndefined()
  })
})
