import {
  applyOpcIssueRunBlocked,
  applyOpcIssueRunCompleted,
  applyOpcIssueStatusTransition,
  type OpcIssue,
  type OpcIssueAgentReportInput
} from '../../shared/opc'
import { findOpcIssueByActiveSessionId, getOpcIssue, mutateOpcIssue } from './opc-issues-store'
import type { OpcIssueAutomationDeps, OpcIssueMutationOutcome } from './opc-issue-worktree-dispatch'

/** Explicit Agent report endpoint (always `actor: 'agent'`, so Hard Human Gate applies). */
export async function reportOpcIssueAgentOutcome(
  deps: OpcIssueAutomationDeps,
  input: OpcIssueAgentReportInput
): Promise<OpcIssueMutationOutcome> {
  const now = deps.now?.() ?? Date.now()
  const existing = await getOpcIssue(input.issueId, deps.botsRoot)
  if (!existing) {
    throw new Error('opc_issue_not_found')
  }

  let diffAdd = input.diffAdd
  let diffDel = input.diffDel
  if (
    (input.kind === 'completed' || input.kind === 'blocked') &&
    diffAdd === undefined &&
    diffDel === undefined &&
    existing.worktreePath
  ) {
    const stats = await deps.readWorktreeDiffStats(existing.worktreePath)
    diffAdd = stats.diffAdd
    diffDel = stats.diffDel
  }

  let gateCoerced = false
  const saved = await mutateOpcIssue(
    input.issueId,
    (current) => {
      if (input.requestedStatus === 'done') {
        gateCoerced = true
      }
      if (input.kind === 'completed') {
        return applyOpcIssueRunCompleted(current, {
          runId: input.runId,
          summary: input.summary,
          diffAdd,
          diffDel,
          now
        })
      }
      if (input.kind === 'blocked' || input.kind === 'failed') {
        return applyOpcIssueRunBlocked(current, {
          runId: input.runId,
          reason: input.reason ?? input.summary ?? 'Agent 需要你的协助或确认',
          kind: input.kind,
          diffAdd,
          diffDel,
          now
        })
      }
      const withTelemetry: OpcIssue = {
        ...current,
        telemetry: {
          ...current.telemetry,
          ...(input.statusText ? { statusText: input.statusText } : {}),
          ...(diffAdd !== undefined ? { diffAdd } : {}),
          ...(diffDel !== undefined ? { diffDel } : {})
        },
        updatedAt: now
      }
      if (input.requestedStatus) {
        const res = applyOpcIssueStatusTransition(withTelemetry, {
          nextStatus: input.requestedStatus,
          actor: 'agent',
          ...(input.statusText ? { statusText: input.statusText } : {}),
          now
        })
        gateCoerced = gateCoerced || res.gateCoerced
        return res.issue
      }
      return withTelemetry
    },
    deps.botsRoot
  )

  deps.notifyChanged()
  return { ...saved, gateCoerced, dispatched: false }
}

/** Trigger B & C hook called when a structured session bound to an OPC issue ends its turn. */
export async function settleOpcIssueSessionTurnEnded(
  deps: OpcIssueAutomationDeps,
  sessionId: string,
  failedReason?: string
): Promise<OpcIssue | null> {
  const issue = await findOpcIssueByActiveSessionId(sessionId, deps.botsRoot)
  if (!issue) {
    return null
  }
  const now = deps.now?.() ?? Date.now()
  if (failedReason) {
    const res = await mutateOpcIssue(
      issue.id,
      (current) => applyOpcIssueRunBlocked(current, { reason: failedReason, kind: 'failed', now }),
      deps.botsRoot
    )
    deps.notifyChanged()
    return res.issue
  }

  const stats = issue.worktreePath
    ? await deps.readWorktreeDiffStats(issue.worktreePath)
    : { diffAdd: issue.telemetry.diffAdd ?? 0, diffDel: issue.telemetry.diffDel ?? 0 }
  const replySummary = deps.readSessionLastReply?.(sessionId)?.trim()

  const res = await mutateOpcIssue(
    issue.id,
    (current) =>
      applyOpcIssueRunCompleted(current, {
        summary: replySummary ? replySummary.slice(0, 280) : undefined,
        diffAdd: stats.diffAdd,
        diffDel: stats.diffDel,
        now
      }),
    deps.botsRoot
  )
  deps.notifyChanged()
  return res.issue
}
