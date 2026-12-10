import {
  OPC_ISSUE_OWNER_ID,
  applyOpcIssueStatusTransition,
  detectOpcAgentMention,
  formatOpcIssueId,
  type OpcIssue,
  type OpcIssueActor,
  type OpcIssueAddCommentInput,
  type OpcIssueCreateInput,
  type OpcIssueDiffPreview,
  type OpcIssueUpdateInput
} from '../../shared/opc'
import { readWorktreeDiffPreview } from './opc-issue-diff-stats'
import {
  appendOpcIssue,
  appendOpcIssueComment,
  buildOpcIssueComment,
  getOpcIssue,
  mutateOpcIssue
} from './opc-issues-store'
import {
  normalizeIssueBranch,
  triggerOpcIssueAutoDispatch,
  type OpcIssueAutomationDeps,
  type OpcIssueMutationOutcome
} from './opc-issue-worktree-dispatch'

export {
  buildOpcIssueDispatchPrompt,
  ensureWorktreeForOpcIssue,
  type BoundWorktreeRef,
  type DispatchedAgentRunRef,
  type OpcIssueAutomationDeps,
  type OpcIssueMutationOutcome
} from './opc-issue-worktree-dispatch'
export {
  createRuntimeOpcIssueAutomationDeps,
  listLegacyBotGroupsForMigration
} from './opc-issue-runtime-deps'
export { reportOpcIssueAgentOutcome, settleOpcIssueSessionTurnEnded } from './opc-issue-settlement'

export async function createOpcIssueWithAutomation(
  deps: OpcIssueAutomationDeps,
  input: OpcIssueCreateInput,
  actor: OpcIssueActor
): Promise<OpcIssueMutationOutcome> {
  const now = deps.now?.() ?? Date.now()
  const assigneeType =
    input.assigneeType ??
    (input.assigneeId && input.assigneeId !== OPC_ISSUE_OWNER_ID ? 'agent' : 'human')
  const assigneeId =
    assigneeType === 'human' ? OPC_ISSUE_OWNER_ID : (input.assigneeId ?? OPC_ISSUE_OWNER_ID)
  const requestedStatus = input.status ?? 'in_progress'

  let gateCoerced = false
  let shouldAutoDispatch = false

  const created = await appendOpcIssue((seq) => {
    const base: OpcIssue = {
      id: formatOpcIssueId(seq),
      seq,
      title: input.title.trim(),
      description: input.description?.trim() ?? '',
      status: 'backlog',
      needsHuman: false,
      priority: input.priority ?? 'medium',
      assigneeType,
      assigneeId,
      projectId: input.projectId ?? '',
      ...(input.worktreeId ? { worktreeId: input.worktreeId } : {}),
      ...(input.worktreePath ? { worktreePath: input.worktreePath } : {}),
      ...(input.branch ? { branch: normalizeIssueBranch(input.branch) } : {}),
      telemetry: {},
      runs: [],
      comments: [],
      createdAt: now,
      updatedAt: now
    }
    const transition = applyOpcIssueStatusTransition(base, {
      nextStatus: requestedStatus,
      actor,
      now,
      forceDispatch: requestedStatus === 'in_progress'
    })
    gateCoerced = transition.gateCoerced
    shouldAutoDispatch = transition.shouldAutoDispatch
    return transition.issue
  }, deps.botsRoot)

  deps.notifyChanged()

  if (shouldAutoDispatch) {
    const dispatchOutcome = await triggerOpcIssueAutoDispatch(deps, created.issue.id)
    return { ...dispatchOutcome, gateCoerced: gateCoerced || dispatchOutcome.gateCoerced }
  }

  return { ...created, gateCoerced, dispatched: false }
}

function applyDirectFieldPatches(current: OpcIssue, input: OpcIssueUpdateInput): OpcIssue {
  let draft = current
  if (input.needsHuman !== undefined) {
    draft = { ...draft, needsHuman: input.needsHuman }
    if (!input.needsHuman) {
      delete draft.attentionReason
    }
  }
  if (input.attentionReason === null) {
    delete draft.attentionReason
  } else if (input.attentionReason !== undefined && input.attentionReason.trim()) {
    draft = { ...draft, attentionReason: input.attentionReason.trim() }
  }
  if (input.statusText === null) {
    const nextTelemetry = { ...draft.telemetry }
    delete nextTelemetry.statusText
    draft = { ...draft, telemetry: nextTelemetry }
  } else if (input.statusText !== undefined && input.statusText.trim()) {
    draft = {
      ...draft,
      telemetry: { ...draft.telemetry, statusText: input.statusText.trim() }
    }
  }
  if (input.diffAdd !== undefined || input.diffDel !== undefined) {
    draft = {
      ...draft,
      telemetry: {
        ...draft.telemetry,
        ...(input.diffAdd !== undefined ? { diffAdd: input.diffAdd } : {}),
        ...(input.diffDel !== undefined ? { diffDel: input.diffDel } : {})
      }
    }
  }
  return draft
}

export async function updateOpcIssueWithAutomation(
  deps: OpcIssueAutomationDeps,
  input: OpcIssueUpdateInput,
  actor: OpcIssueActor
): Promise<OpcIssueMutationOutcome> {
  const now = deps.now?.() ?? Date.now()
  let gateCoerced = false
  let shouldAutoDispatch = false

  const saved = await mutateOpcIssue(
    input.issueId,
    (current) => {
      const nextAssigneeType =
        input.assigneeType ??
        (input.assigneeId !== undefined
          ? input.assigneeId === OPC_ISSUE_OWNER_ID
            ? 'human'
            : 'agent'
          : current.assigneeType)
      const nextAssigneeId =
        input.assigneeId !== undefined
          ? input.assigneeId
          : nextAssigneeType === 'human'
            ? OPC_ISSUE_OWNER_ID
            : current.assigneeId

      let draft: OpcIssue = {
        ...current,
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.priority !== undefined ? { priority: input.priority } : {}),
        assigneeType: nextAssigneeType,
        assigneeId: nextAssigneeId,
        ...(input.projectId !== undefined ? { projectId: input.projectId } : {}),
        ...(input.commentBody
          ? {
              comments: appendOpcIssueComment(
                current.comments,
                buildOpcIssueComment({
                  authorType: actor === 'human' ? 'human' : 'agent',
                  authorId: actor === 'human' ? OPC_ISSUE_OWNER_ID : current.assigneeId,
                  authorName: actor === 'human' ? '我 (Owner)' : undefined,
                  body: input.commentBody,
                  now
                })
              )
            }
          : {}),
        updatedAt: now
      }

      if (input.status !== undefined) {
        const transition = applyOpcIssueStatusTransition(draft, {
          nextStatus: input.status,
          actor,
          ...(input.attentionReason ? { attentionReason: input.attentionReason } : {}),
          ...(input.statusText ? { statusText: input.statusText } : {}),
          ...(input.diffAdd !== undefined ? { diffAdd: input.diffAdd } : {}),
          ...(input.diffDel !== undefined ? { diffDel: input.diffDel } : {}),
          ...(input.forceDispatch ? { forceDispatch: true } : {}),
          now
        })
        draft = transition.issue
        gateCoerced = transition.gateCoerced
        shouldAutoDispatch = transition.shouldAutoDispatch
      } else {
        draft = applyDirectFieldPatches(draft, input)
      }
      return draft
    },
    deps.botsRoot
  )

  deps.notifyChanged()

  if (shouldAutoDispatch) {
    const dispatchOutcome = await triggerOpcIssueAutoDispatch(deps, saved.issue.id)
    return { ...dispatchOutcome, gateCoerced: gateCoerced || dispatchOutcome.gateCoerced }
  }

  return { ...saved, gateCoerced, dispatched: false }
}

/**
 * Persists a comment to `issue.comments[]` and, when invoking `@Agent` / `@<assigneeName>` or
 * explicitly requesting follow-up continuation, forwards the instruction to the bound 1:1 Worktree
 * Agent session and transitions the issue back to `in_progress` (`needsHuman = false`).
 */
export async function addOpcIssueCommentWithContinuation(
  deps: OpcIssueAutomationDeps,
  input: OpcIssueAddCommentInput,
  actor: OpcIssueActor
): Promise<OpcIssueMutationOutcome> {
  const now = deps.now?.() ?? Date.now()
  const existing = await getOpcIssue(input.issueId, deps.botsRoot)
  if (!existing) {
    throw new Error('opc_issue_not_found')
  }

  const assignedBot =
    existing.assigneeType === 'agent'
      ? deps.listBots().find((bot) => bot.id === existing.assigneeId)
      : undefined
  const trimmedBody = input.body.trim()
  const shouldDispatchFollowUp =
    actor === 'human' &&
    Boolean(assignedBot) &&
    (input.dispatchToAgent === true || detectOpcAgentMention(trimmedBody, assignedBot?.name))

  const saved = await mutateOpcIssue(
    input.issueId,
    (current) => {
      const nextComments = appendOpcIssueComment(
        current.comments,
        buildOpcIssueComment({
          authorType: actor === 'human' ? 'human' : 'agent',
          authorId: actor === 'human' ? OPC_ISSUE_OWNER_ID : current.assigneeId,
          authorName: actor === 'human' ? '我 (Owner)' : assignedBot?.name,
          body: trimmedBody,
          now
        })
      )
      const withComment: OpcIssue = {
        ...current,
        comments: nextComments,
        updatedAt: now
      }
      if (shouldDispatchFollowUp) {
        return applyOpcIssueStatusTransition(withComment, {
          nextStatus: 'in_progress',
          actor,
          statusText: assignedBot
            ? `已向 ${assignedBot.name} 续发指令，继续执行中…`
            : '正在向 Agent 续发指令…',
          forceDispatch: true,
          now
        }).issue
      }
      return withComment
    },
    deps.botsRoot
  )

  deps.notifyChanged()

  if (shouldDispatchFollowUp) {
    return triggerOpcIssueAutoDispatch(deps, saved.issue.id, {
      followUpInstruction: trimmedBody
    })
  }

  return { ...saved, gateCoerced: false, dispatched: false }
}

/** Reads a lightweight unified diff preview for an issue's bound 1:1 Worktree. */
export async function getOpcIssueDiffPreview(
  deps: Pick<OpcIssueAutomationDeps, 'botsRoot' | 'findWorktreeById' | 'readWorktreeDiffPreview'>,
  issueId: string,
  maxLines?: number
): Promise<OpcIssueDiffPreview> {
  const issue = await getOpcIssue(issueId, deps.botsRoot)
  if (!issue) {
    throw new Error('opc_issue_not_found')
  }
  let worktreePath = issue.worktreePath
  let branch = issue.branch
  if (!worktreePath && issue.worktreeId) {
    const wt = await deps.findWorktreeById(issue.worktreeId).catch(() => null)
    if (wt) {
      worktreePath = wt.path
      branch = branch ?? normalizeIssueBranch(wt.branch)
    }
  }
  if (!worktreePath) {
    return {
      fileHeader: '',
      diffAdd: issue.telemetry.diffAdd ?? 0,
      diffDel: issue.telemetry.diffDel ?? 0,
      lines: [],
      truncated: false,
      hasChanges: false,
      ...(branch ? { branch } : {})
    }
  }
  const reader = deps.readWorktreeDiffPreview ?? readWorktreeDiffPreview
  return reader(worktreePath, { maxLines, branch })
}
