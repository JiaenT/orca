import type { Bot } from '../../shared/bot-types'
import {
  applyOpcIssueRunBlocked,
  applyOpcIssueRunStarted,
  buildOpcIssueBranchName,
  buildOpcIssueWorktreeSeedName,
  type OpcIssue,
  type OpcIssueDiffPreview
} from '../../shared/opc'
import { isGitRepoKind } from '../../shared/repository/repo-kind'
import type { Repo } from '../../shared/repository/repo-types'
import type { Worktree } from '../../shared/worktree/types'
import type { WorktreeDiffStats } from './opc-issue-diff-stats'
import { getOpcIssue, mutateOpcIssue } from './opc-issues-store'

export type BoundWorktreeRef = {
  worktreeId: string
  worktreePath: string
  branch: string
  reused: boolean
}

export type DispatchedAgentRunRef = {
  runId: string
  sessionId: string
  agentName: string
}

export type OpcIssueAutomationDeps = {
  botsRoot?: string
  now?: () => number
  listRepos: () => readonly Repo[]
  listBots: () => readonly Bot[]
  findWorktreeById: (worktreeId: string) => Promise<Worktree | null>
  listRepoWorktrees: (repoId: string) => Promise<readonly Worktree[]>
  createWorktree: (args: {
    repoId: string
    name: string
    branch: string
    displayName: string
  }) => Promise<Worktree>
  dispatchAgentInWorktree: (args: {
    issue: OpcIssue
    bot: Bot
    worktree: BoundWorktreeRef
    prompt: string
    followUpInstruction?: string
    existingSessionId?: string
  }) => Promise<DispatchedAgentRunRef>
  readWorktreeDiffStats: (worktreePath: string) => Promise<WorktreeDiffStats>
  readWorktreeDiffPreview?: (
    worktreePath: string,
    options?: { maxLines?: number; branch?: string }
  ) => Promise<OpcIssueDiffPreview>
  readSessionLastReply?: (sessionId: string) => string | undefined
  notifyChanged: () => void
}

export type OpcIssueMutationOutcome = {
  issue: OpcIssue
  issues: OpcIssue[]
  nextSeq: number
  needsHumanCount: number
  gateCoerced: boolean
  dispatched: boolean
  dispatchError?: string
}

export function normalizeIssueBranch(branch: string): string {
  return branch.replace(/^refs\/heads\//, '').trim()
}

function errorText(error: unknown): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message.trim()
  }
  return String(error)
}

/** Builds the agent kickoff or follow-up prompt carrying issue title, description, worktree, and comment history. */
export function buildOpcIssueDispatchPrompt(
  issue: Pick<OpcIssue, 'id' | 'title' | 'description' | 'comments'>,
  worktree: Pick<BoundWorktreeRef, 'branch' | 'worktreePath'>,
  followUpInstruction?: string
): string {
  const sections: string[] = [
    `[OPC Task ${issue.id}] ${issue.title}`,
    `Bound Worktree: ${worktree.worktreePath} (branch: ${worktree.branch})`
  ]
  if (followUpInstruction?.trim()) {
    sections.push(`Follow-up instruction from Owner:\n${followUpInstruction.trim()}`)
  }
  if (issue.description.trim()) {
    sections.push(`Description:\n${issue.description.trim()}`)
  }
  if (issue.comments.length > 0) {
    const history = issue.comments
      .slice(-8)
      .map((entry) => `- ${entry.authorName ?? entry.authorId}: ${entry.body}`)
      .join('\n')
    sections.push(`Recent comments:\n${history}`)
  }
  sections.push(
    'Execution policy: Work strictly inside this bound Git worktree. When you finish, report a concise summary of changes; the issue will automatically enter In Review for human acceptance (do not attempt to mark it Done).'
  )
  return sections.join('\n\n')
}

/** Idempotently ensures a 1:1 isolated Git Worktree (`wt/opc-<n>-<slug>`) for an issue. */
export async function ensureWorktreeForOpcIssue(
  deps: Pick<
    OpcIssueAutomationDeps,
    'listRepos' | 'findWorktreeById' | 'listRepoWorktrees' | 'createWorktree'
  >,
  issue: OpcIssue
): Promise<BoundWorktreeRef> {
  if (issue.worktreeId) {
    const existing = await deps.findWorktreeById(issue.worktreeId).catch(() => null)
    if (existing && !existing.isArchived) {
      return {
        worktreeId: existing.id,
        worktreePath: existing.path,
        branch:
          normalizeIssueBranch(existing.branch) ||
          issue.branch ||
          buildOpcIssueBranchName(issue.id, issue.title),
        reused: true
      }
    }
  }

  const repo = deps.listRepos().find((entry) => entry.id === issue.projectId)
  if (!repo || !isGitRepoKind(repo)) {
    throw new Error('未关联有效的 Git 仓库，无法自动创建隔离 Worktree')
  }

  const desiredBranch = issue.branch?.trim() || buildOpcIssueBranchName(issue.id, issue.title)
  const repoWorktrees = await deps.listRepoWorktrees(repo.id).catch(() => [])
  const branchMatch = repoWorktrees.find(
    (candidate) =>
      !candidate.isArchived &&
      normalizeIssueBranch(candidate.branch).toLowerCase() === desiredBranch.toLowerCase()
  )
  if (branchMatch) {
    return {
      worktreeId: branchMatch.id,
      worktreePath: branchMatch.path,
      branch: normalizeIssueBranch(branchMatch.branch) || desiredBranch,
      reused: true
    }
  }

  const created = await deps.createWorktree({
    repoId: repo.id,
    name: buildOpcIssueWorktreeSeedName(issue.id, issue.title),
    branch: desiredBranch,
    displayName: `${issue.id} ${issue.title}`.trim()
  })
  return {
    worktreeId: created.id,
    worktreePath: created.path,
    branch: normalizeIssueBranch(created.branch) || desiredBranch,
    reused: false
  }
}

/** Trigger A: Ensure 1:1 worktree + wake assigned Agent when entering `in_progress` or receiving a follow-up. */
export async function triggerOpcIssueAutoDispatch(
  deps: OpcIssueAutomationDeps,
  issueId: string,
  options: { followUpInstruction?: string } = {}
): Promise<OpcIssueMutationOutcome> {
  const now = deps.now?.() ?? Date.now()
  const current = await getOpcIssue(issueId, deps.botsRoot)
  if (!current) {
    throw new Error('opc_issue_not_found')
  }

  const bot = deps.listBots().find((entry) => entry.id === current.assigneeId)
  if (!bot) {
    const reason = `未找到指派的 Agent (${current.assigneeId})，无法自动执行`
    const saved = await mutateOpcIssue(
      issueId,
      (entry) => applyOpcIssueRunBlocked(entry, { reason, kind: 'failed', now }),
      deps.botsRoot
    )
    deps.notifyChanged()
    return { ...saved, gateCoerced: false, dispatched: false, dispatchError: reason }
  }

  let worktree: BoundWorktreeRef
  try {
    worktree = await ensureWorktreeForOpcIssue(deps, current)
  } catch (error) {
    const reason = `自动创建 Worktree 失败：${errorText(error)}`
    const saved = await mutateOpcIssue(
      issueId,
      (entry) => applyOpcIssueRunBlocked(entry, { reason, kind: 'failed', now }),
      deps.botsRoot
    )
    deps.notifyChanged()
    return { ...saved, gateCoerced: false, dispatched: false, dispatchError: reason }
  }

  const bound = await mutateOpcIssue(
    issueId,
    (entry) => ({
      ...entry,
      worktreeId: worktree.worktreeId,
      worktreePath: worktree.worktreePath,
      branch: worktree.branch,
      updatedAt: now
    }),
    deps.botsRoot
  )

  try {
    const prompt = buildOpcIssueDispatchPrompt(bound.issue, worktree, options.followUpInstruction)
    const existingSessionId =
      bound.issue.activeSessionId ??
      bound.issue.runs.find((entry) => entry.sessionId && entry.agentId === bot.id)?.sessionId
    const run = await deps.dispatchAgentInWorktree({
      issue: bound.issue,
      bot,
      worktree,
      prompt,
      ...(options.followUpInstruction ? { followUpInstruction: options.followUpInstruction } : {}),
      ...(existingSessionId ? { existingSessionId } : {})
    })
    const saved = await mutateOpcIssue(
      issueId,
      (entry) =>
        applyOpcIssueRunStarted(entry, {
          runId: run.runId,
          agentId: bot.id,
          agentName: run.agentName,
          sessionId: run.sessionId,
          worktreeId: worktree.worktreeId,
          worktreePath: worktree.worktreePath,
          branch: worktree.branch,
          reusedWorktree: worktree.reused,
          ...(options.followUpInstruction ? { followUpSummary: options.followUpInstruction } : {}),
          now
        }),
      deps.botsRoot
    )
    deps.notifyChanged()
    return { ...saved, gateCoerced: false, dispatched: true }
  } catch (error) {
    const reason = `唤醒 ${bot.name} 失败：${errorText(error)}`
    const saved = await mutateOpcIssue(
      issueId,
      (entry) => applyOpcIssueRunBlocked(entry, { reason, kind: 'failed', now }),
      deps.botsRoot
    )
    deps.notifyChanged()
    return { ...saved, gateCoerced: false, dispatched: false, dispatchError: reason }
  }
}
