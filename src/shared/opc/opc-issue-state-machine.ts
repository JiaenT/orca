import {
  OPC_ISSUE_ATTENTION_MAX,
  OPC_ISSUE_ID_PREFIX,
  OPC_ISSUE_OWNER_ID,
  type OpcIssue,
  type OpcIssueActor,
  type OpcIssueRun,
  type OpcIssueStatus
} from './opc-issue-types'

export const HUMAN_GATE_COERCION_REASON =
  'Agent 已提交完成，等待人类验收（仅人类可将任务移入 Done）'
export const DEFAULT_REVIEW_ATTENTION_REASON = '已完成执行 · 等待人工验收'

export type OpcIssueTransitionInput = {
  nextStatus: OpcIssueStatus
  actor: OpcIssueActor
  attentionReason?: string
  statusText?: string
  diffAdd?: number
  diffDel?: number
  now?: number
  /** Force auto-dispatch even if already in `in_progress` (e.g., on create or rework). */
  forceDispatch?: boolean
}

export type OpcIssueTransitionResult = {
  issue: OpcIssue
  /** True when a non-human actor attempted to set `done` and was coerced to `in_review`. */
  gateCoerced: boolean
  /** True when the issue entered `in_progress` with an Agent assignee and should dispatch. */
  shouldAutoDispatch: boolean
}

export function clipOpcIssueText(value: string | undefined, max: number): string | undefined {
  const trimmed = value?.trim()
  if (!trimmed) {
    return undefined
  }
  return trimmed.slice(0, max)
}

/** Formats a canonical monotonic OPC issue ID such as `OPC-1`, `OPC-42`. */
export function formatOpcIssueId(seq: number): string {
  const safeSeq = Math.max(1, Math.floor(seq))
  return `${OPC_ISSUE_ID_PREFIX}-${safeSeq}`
}

/** Builds a clean git-safe 1:1 worktree branch name: `wt/opc-<n>-<slug>`. */
export function buildOpcIssueBranchName(issueId: string, title: string): string {
  const idSlug = issueId
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  const titleSlug = title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28)
    .replace(/-+$/g, '')
  const base = idSlug || 'opc-task'
  return titleSlug ? `wt/${base}-${titleSlug}` : `wt/${base}`
}

/** Builds a short worktree directory seed name from the issue ID and title. */
export function buildOpcIssueWorktreeSeedName(issueId: string, title: string): string {
  const branch = buildOpcIssueBranchName(issueId, title)
  return branch.replace(/^wt\//, '').slice(0, 48) || 'opc-task'
}

export function stripUndefinedIssueOptionals(issue: OpcIssue): OpcIssue {
  const clean: OpcIssue = {
    id: issue.id,
    seq: issue.seq,
    title: issue.title,
    description: issue.description,
    status: issue.status,
    needsHuman: issue.needsHuman,
    priority: issue.priority,
    assigneeType: issue.assigneeType,
    assigneeId: issue.assigneeId,
    projectId: issue.projectId,
    telemetry: { ...issue.telemetry },
    runs: issue.runs,
    comments: issue.comments,
    createdAt: issue.createdAt,
    updatedAt: issue.updatedAt
  }
  if (issue.attentionReason) {
    clean.attentionReason = issue.attentionReason
  }
  if (issue.worktreeId) {
    clean.worktreeId = issue.worktreeId
  }
  if (issue.worktreePath) {
    clean.worktreePath = issue.worktreePath
  }
  if (issue.branch) {
    clean.branch = issue.branch
  }
  if (issue.activeSessionId) {
    clean.activeSessionId = issue.activeSessionId
  }
  if (issue.sourceGroupId) {
    clean.sourceGroupId = issue.sourceGroupId
  }
  if (issue.sourceTaskId) {
    clean.sourceTaskId = issue.sourceTaskId
  }
  return clean
}

function settleLatestRunningRun(
  runs: readonly OpcIssueRun[],
  nextStatus: 'completed' | 'blocked' | 'failed',
  now: number
): OpcIssueRun[] {
  let settled = false
  return runs.map((run) => {
    if (!settled && run.status === 'running') {
      settled = true
      return { ...run, status: nextStatus, endedAt: now }
    }
    return run
  })
}

/**
 * Pure domain state transition enforcing the 4 OPC Phase 7.2 product red lines:
 * - Strictly 5 canonical statuses (`backlog | todo | in_progress | in_review | done`).
 * - Orthogonal `needsHuman` + `attentionReason` (never a 6th column).
 * - Hard Human Gate: non-human actors attempting `done` are ALWAYS coerced to `in_review` + `needsHuman: true`.
 * - Entering `in_progress` with an Agent assignee clears `needsHuman` and signals auto-dispatch.
 */
export function applyOpcIssueStatusTransition(
  current: OpcIssue,
  input: OpcIssueTransitionInput
): OpcIssueTransitionResult {
  const now = input.now ?? Date.now()
  let effectiveStatus: OpcIssueStatus = input.nextStatus
  let gateCoerced = false

  // HARD HUMAN GATE: only explicit `actor === 'human'` can transition an issue to `done`.
  if (effectiveStatus === 'done' && input.actor !== 'human') {
    effectiveStatus = 'in_review'
    gateCoerced = true
  }

  const enteringInProgress =
    effectiveStatus === 'in_progress' &&
    (current.status !== 'in_progress' ||
      input.forceDispatch === true ||
      (current.needsHuman && input.actor === 'human'))
  const shouldAutoDispatch =
    enteringInProgress &&
    current.assigneeType === 'agent' &&
    Boolean(current.assigneeId && current.assigneeId !== OPC_ISSUE_OWNER_ID)

  const nextTelemetry = {
    ...current.telemetry,
    ...(input.diffAdd !== undefined ? { diffAdd: Math.max(0, Math.floor(input.diffAdd)) } : {}),
    ...(input.diffDel !== undefined ? { diffDel: Math.max(0, Math.floor(input.diffDel)) } : {})
  }

  let nextNeedsHuman = current.needsHuman
  let nextAttentionReason = current.attentionReason
  let nextActiveSessionId = current.activeSessionId
  let nextRuns = current.runs

  if (effectiveStatus === 'done') {
    nextNeedsHuman = false
    nextAttentionReason = undefined
    nextActiveSessionId = undefined
    delete nextTelemetry.statusText
    delete nextTelemetry.startedAt
    nextRuns = settleLatestRunningRun(current.runs, 'completed', now)
  } else if (effectiveStatus === 'in_review') {
    nextNeedsHuman = true
    nextAttentionReason =
      clipOpcIssueText(input.attentionReason, OPC_ISSUE_ATTENTION_MAX) ??
      (gateCoerced ? HUMAN_GATE_COERCION_REASON : DEFAULT_REVIEW_ATTENTION_REASON)
    nextTelemetry.statusText =
      clipOpcIssueText(input.statusText, OPC_ISSUE_ATTENTION_MAX) ?? nextAttentionReason
    delete nextTelemetry.startedAt
    nextActiveSessionId = undefined
  } else if (effectiveStatus === 'in_progress') {
    nextNeedsHuman = false
    nextAttentionReason = undefined
    if (shouldAutoDispatch) {
      nextTelemetry.startedAt = now
      nextTelemetry.statusText =
        clipOpcIssueText(input.statusText, OPC_ISSUE_ATTENTION_MAX) ??
        '正在准备 Worktree 并唤醒 Agent…'
    } else if (input.statusText !== undefined) {
      const clipped = clipOpcIssueText(input.statusText, OPC_ISSUE_ATTENTION_MAX)
      if (clipped) {
        nextTelemetry.statusText = clipped
      } else {
        delete nextTelemetry.statusText
      }
    }
  } else {
    nextNeedsHuman = false
    nextAttentionReason = undefined
    nextActiveSessionId = undefined
    delete nextTelemetry.startedAt
    if (input.statusText !== undefined) {
      const clipped = clipOpcIssueText(input.statusText, OPC_ISSUE_ATTENTION_MAX)
      if (clipped) {
        nextTelemetry.statusText = clipped
      } else {
        delete nextTelemetry.statusText
      }
    } else {
      delete nextTelemetry.statusText
    }
  }

  return {
    issue: stripUndefinedIssueOptionals({
      ...current,
      status: effectiveStatus,
      needsHuman: nextNeedsHuman,
      attentionReason: nextAttentionReason,
      activeSessionId: nextActiveSessionId,
      telemetry: nextTelemetry,
      runs: nextRuns,
      updatedAt: now
    }),
    gateCoerced,
    shouldAutoDispatch
  }
}

/** Counts issues currently requiring human review or decision (drives Inbox badge). */
export function countNeedsHumanIssues(issues: readonly Pick<OpcIssue, 'needsHuman'>[]): number {
  let count = 0
  for (const issue of issues) {
    if (issue.needsHuman) {
      count += 1
    }
  }
  return count
}

/** Sorts issues newest-updated first within each column/group. */
export function sortOpcIssues(issues: readonly OpcIssue[]): OpcIssue[] {
  return [...issues].sort((a, b) => b.updatedAt - a.updatedAt || b.seq - a.seq)
}

/** Detects whether a comment explicitly invokes `@Agent` or `@<assigneeName>` for follow-up execution. */
export function detectOpcAgentMention(body: string, assigneeName?: string): boolean {
  const normalized = body.trim()
  if (!normalized) {
    return false
  }
  if (/(?:^|\s)@agent\b/i.test(normalized)) {
    return true
  }
  const trimmedName = assigneeName?.trim()
  if (!trimmedName) {
    return false
  }
  const escaped = trimmedName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const mentionPattern = new RegExp(`(?:^|\\s)@${escaped}(?=$|\\s|[，。,:：!?！？])`, 'i')
  return mentionPattern.test(normalized)
}
