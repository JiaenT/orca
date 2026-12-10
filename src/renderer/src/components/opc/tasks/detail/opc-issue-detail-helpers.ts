import type {
  OpcIssueDetailTab,
  OpcWorktreeWorkbenchMode
} from '@/store/slices/ui/ui-slice-contract-core'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../../shared/execution-host/execution-host'
import type { OpcIssue } from '../../../../../../shared/opc'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../../shared/worktree/types'

export type KeepAliveWorkbenchEntry = {
  worktree: Worktree
  repo: Repo
  lastMode: OpcWorktreeWorkbenchMode
}

export function isDetailTab(value: string): value is OpcIssueDetailTab {
  return value === 'timeline' || value === 'chat' || value === 'diff' || value === 'terminal'
}

export function mapDetailTabToWorkbenchMode(tab: OpcIssueDetailTab): OpcWorktreeWorkbenchMode {
  switch (tab) {
    case 'diff':
      return 'diff'
    case 'terminal':
      return 'terminal'
    case 'chat':
    case 'timeline':
      return 'activity'
  }
}

export function mapWorkbenchModeToDetailTab(mode: OpcWorktreeWorkbenchMode): OpcIssueDetailTab {
  switch (mode) {
    case 'diff':
      return 'diff'
    case 'terminal':
      return 'terminal'
    case 'activity':
      return 'chat'
  }
}

function buildFallbackRepo(issue: OpcIssue): Repo {
  return {
    id: issue.projectId || 'opc-synthetic-repo',
    path: issue.worktreePath ?? '',
    displayName: issue.projectId || 'Workspace',
    badgeColor: '',
    addedAt: issue.createdAt,
    kind: 'git'
  }
}

function buildFallbackWorktree(issue: OpcIssue, repoId: string): Worktree {
  return {
    id: issue.worktreeId ?? `wt-fallback:${issue.id}`,
    repoId,
    hostId: LOCAL_EXECUTION_HOST_ID,
    path: issue.worktreePath ?? '',
    head: '',
    branch: issue.branch ?? '',
    isBare: false,
    isMainWorktree: false,
    displayName: `${issue.id} ${issue.title}`.trim(),
    comment: '',
    linkedIssue: null,
    linkedPR: null,
    linkedLinearIssue: null,
    isArchived: false,
    isUnread: false,
    isPinned: false,
    sortOrder: 0,
    lastActivityAt: issue.updatedAt
  }
}

export function resolveBoundWorktreePair(
  issue: OpcIssue | null,
  repos: readonly Repo[],
  storeWorktreesByRepo: Record<string, Worktree[]>,
  worktreesOverride?: readonly Worktree[]
): { worktree: Worktree; repo: Repo } | null {
  if (!issue?.worktreeId) {
    return null
  }
  let matchedWorktree: Worktree | undefined
  if (worktreesOverride) {
    matchedWorktree = worktreesOverride.find((entry) => entry.id === issue.worktreeId)
  } else {
    for (const list of Object.values(storeWorktreesByRepo)) {
      const hit = list.find((entry) => entry.id === issue.worktreeId)
      if (hit) {
        matchedWorktree = hit
        break
      }
    }
  }
  const repoId = matchedWorktree?.repoId || issue.projectId
  const matchedRepo = repos.find((entry) => entry.id === repoId) ?? buildFallbackRepo(issue)
  const resolvedWorktree = matchedWorktree ?? buildFallbackWorktree(issue, matchedRepo.id)
  return { worktree: resolvedWorktree, repo: matchedRepo }
}
