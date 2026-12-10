import {
  DEFAULT_REVIEW_ATTENTION_REASON,
  applyOpcIssueStatusTransition,
  clipOpcIssueText,
  stripUndefinedIssueOptionals
} from './opc-issue-state-machine'
import {
  OPC_ISSUE_ATTENTION_MAX,
  OPC_ISSUE_RUNS_MAX,
  type OpcIssue,
  type OpcIssueRun,
  type OpcIssueRunStep
} from './opc-issue-types'

function updateTargetRun(
  runs: readonly OpcIssueRun[],
  runId: string | undefined,
  updater: (run: OpcIssueRun) => OpcIssueRun
): OpcIssueRun[] {
  if (runs.length === 0) {
    return []
  }
  const index = runId
    ? runs.findIndex((run) => run.id === runId)
    : runs.findIndex((run) => run.status === 'running')
  if (index === -1) {
    return [...runs]
  }
  return runs.map((run, idx) => (idx === index ? updater(run) : run))
}

function appendRunStep(
  steps: readonly OpcIssueRunStep[],
  step: OpcIssueRunStep
): OpcIssueRunStep[] {
  return [...steps, step].slice(-40)
}

/** Trigger B: bound Agent run completed -> auto `in_review` + `needsHuman: true` (never `done`). */
export function applyOpcIssueRunCompleted(
  current: OpcIssue,
  input: {
    runId?: string
    summary?: string
    diffAdd?: number
    diffDel?: number
    now?: number
  } = {}
): OpcIssue {
  const now = input.now ?? Date.now()
  const summary = clipOpcIssueText(input.summary, 2_000)
  const attentionReason =
    clipOpcIssueText(summary, OPC_ISSUE_ATTENTION_MAX) ?? DEFAULT_REVIEW_ATTENTION_REASON

  const updatedRuns = updateTargetRun(current.runs, input.runId, (run) => ({
    ...run,
    status: 'completed',
    endedAt: now,
    ...(summary ? { summary } : {}),
    ...(input.diffAdd !== undefined ? { diffAdd: Math.max(0, Math.floor(input.diffAdd)) } : {}),
    ...(input.diffDel !== undefined ? { diffDel: Math.max(0, Math.floor(input.diffDel)) } : {}),
    steps: appendRunStep(run.steps, {
      kind: 'ok',
      text: summary ? `执行完成：${summary.slice(0, 140)}` : 'Agent 执行完成，已提交人工验收',
      at: now
    })
  }))

  return applyOpcIssueStatusTransition(
    { ...current, runs: updatedRuns },
    {
      nextStatus: 'in_review',
      actor: 'agent',
      attentionReason,
      statusText: attentionReason,
      ...(input.diffAdd !== undefined ? { diffAdd: input.diffAdd } : {}),
      ...(input.diffDel !== undefined ? { diffDel: input.diffDel } : {}),
      now
    }
  ).issue
}

/** Trigger C: bound Agent blocked / needs decision / failed -> keep current column + set `needsHuman: true`. */
export function applyOpcIssueRunBlocked(
  current: OpcIssue,
  input: {
    runId?: string
    reason: string
    kind?: 'blocked' | 'failed'
    diffAdd?: number
    diffDel?: number
    now?: number
  }
): OpcIssue {
  const now = input.now ?? Date.now()
  const kind = input.kind ?? 'blocked'
  const reason =
    clipOpcIssueText(input.reason, OPC_ISSUE_ATTENTION_MAX) ??
    (kind === 'failed' ? 'Agent 执行失败，请检查详情' : 'Agent 需要你拍板后继续')

  const updatedRuns = updateTargetRun(current.runs, input.runId, (run) => ({
    ...run,
    status: kind,
    endedAt: now,
    summary: reason,
    ...(input.diffAdd !== undefined ? { diffAdd: Math.max(0, Math.floor(input.diffAdd)) } : {}),
    ...(input.diffDel !== undefined ? { diffDel: Math.max(0, Math.floor(input.diffDel)) } : {}),
    steps: appendRunStep(run.steps, {
      kind: kind === 'failed' ? 'error' : 'warn',
      text: reason,
      code: kind === 'failed' ? 'Error' : 'Needs You',
      at: now
    })
  }))

  const nextTelemetry = {
    ...current.telemetry,
    statusText: reason,
    ...(input.diffAdd !== undefined ? { diffAdd: Math.max(0, Math.floor(input.diffAdd)) } : {}),
    ...(input.diffDel !== undefined ? { diffDel: Math.max(0, Math.floor(input.diffDel)) } : {})
  }
  delete nextTelemetry.startedAt

  return stripUndefinedIssueOptionals({
    ...current,
    needsHuman: true,
    attentionReason: reason,
    activeSessionId: undefined,
    telemetry: nextTelemetry,
    runs: updatedRuns,
    updatedAt: now
  })
}

/** Appends a newly started Agent run to an issue and updates live running telemetry. */
export function applyOpcIssueRunStarted(
  current: OpcIssue,
  input: {
    runId: string
    agentId: string
    agentName?: string
    sessionId?: string
    worktreeId?: string
    worktreePath?: string
    branch?: string
    reusedWorktree?: boolean
    followUpSummary?: string
    now?: number
  }
): OpcIssue {
  const now = input.now ?? Date.now()
  const steps: OpcIssueRunStep[] = []
  if (input.branch) {
    steps.push({
      kind: 'ok',
      text: input.reusedWorktree ? '复用已绑定隔离 Worktree' : '已创建隔离 Worktree',
      code: input.branch,
      at: now
    })
  }
  const followUpText = clipOpcIssueText(input.followUpSummary, 160)
  steps.push({
    kind: 'run',
    text: followUpText
      ? input.agentName
        ? `向 ${input.agentName} 续发指令：${followUpText}`
        : `向 Agent 续发指令：${followUpText}`
      : input.agentName
        ? `已唤醒 ${input.agentName} 开始执行`
        : '已唤醒 Agent 开始执行',
    ...(input.sessionId ? { code: input.sessionId.slice(0, 12) } : {}),
    at: now
  })

  const run: OpcIssueRun = {
    id: input.runId,
    agentId: input.agentId,
    ...(input.sessionId ? { sessionId: input.sessionId } : {}),
    ...(input.worktreeId ? { worktreeId: input.worktreeId } : {}),
    ...(input.branch ? { branch: input.branch } : {}),
    status: 'running',
    startedAt: now,
    ...(followUpText ? { summary: `续发指令：${followUpText}` } : {}),
    steps
  }

  const statusText = followUpText
    ? input.agentName
      ? `已向 ${input.agentName} 续发指令，继续执行中…`
      : '已续发追问指令，继续执行中…'
    : input.agentName
      ? `已唤醒 ${input.agentName} · 正在 Worktree 中执行…`
      : 'Agent 正在 Worktree 中执行…'

  return stripUndefinedIssueOptionals({
    ...current,
    status: 'in_progress',
    needsHuman: false,
    attentionReason: undefined,
    ...(input.worktreeId ? { worktreeId: input.worktreeId } : {}),
    ...(input.worktreePath ? { worktreePath: input.worktreePath } : {}),
    ...(input.branch ? { branch: input.branch } : {}),
    ...(input.sessionId ? { activeSessionId: input.sessionId } : {}),
    telemetry: {
      ...current.telemetry,
      statusText,
      startedAt: now
    },
    runs: [run, ...current.runs].slice(0, OPC_ISSUE_RUNS_MAX),
    updatedAt: now
  })
}
