import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAppStore } from '@/store'
import { useBotsEnabled } from '@/lib/bot-catalog'
import { callBotRpc, ownBotHost } from '@/lib/bot-hosts'
import { onBotsChanged } from '@/lib/bots-changed-window-event'
import { useWorktreeGitStatusObservation } from '@/components/right-sidebar/source-control/sync/use-worktree-git-status-observation'
import type { SourceControlScope } from '@/components/right-sidebar/source-control/panel/worktree-scope'
import type { BotWorktreeWorkbenchSnapshot } from '../../../../../shared/bots/bot-worktree-workbench'
import {
  getRepoExecutionHostId,
  LOCAL_EXECUTION_HOST_ID
} from '../../../../../shared/execution-host/execution-host'
import type { Repo } from '../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../shared/worktree/types'

const EMPTY_GIT_ENTRIES: readonly { path: string }[] = []

function emptySnapshotFor(worktree: Worktree | null): BotWorktreeWorkbenchSnapshot {
  return {
    worktreeId: worktree?.id ?? '',
    worktreePath: worktree?.path ?? '',
    branch: worktree?.branch ? worktree.branch.replace(/^refs\/heads\//, '') : null,
    linkedTasks: [],
    candidateGroups: [],
    groupMessages: [],
    sessions: [],
    approvals: [],
    delegations: []
  }
}

/** Auto-closes a lingering `vault` (native Session History) right sidebar when landing on a Git Worktree. */
function useOpcWorktreeQuietRightSidebar(worktreeId: string | null): void {
  const quietAppliedForRef = useRef<string | null>(null)
  useEffect(() => {
    if (!worktreeId) {
      quietAppliedForRef.current = null
      return
    }
    if (quietAppliedForRef.current === worktreeId) {
      return
    }
    quietAppliedForRef.current = worktreeId
    const state = useAppStore.getState()
    const activeTab = state.rightSidebarEffectiveTab ?? state.rightSidebarTab
    if (state.rightSidebarOpen && activeTab === 'vault') {
      state.setRightSidebarOpen(false)
    }
  }, [worktreeId])
}

/** Loads scoped tasks, bot conversations, sessions, approvals, and git change counts for a Git Worktree. */
export function useOpcWorktreeWorkbench(worktree: Worktree | null, repo: Repo | null) {
  const botsEnabled = useBotsEnabled()
  const worktreeId = worktree?.id ?? null
  const worktreePath = worktree?.path ?? null
  const repoId = repo?.id ?? worktree?.repoId ?? null
  const branch = worktree?.branch ?? null

  useOpcWorktreeQuietRightSidebar(worktreeId)

  const executionHostId = repo ? getRepoExecutionHostId(repo) : LOCAL_EXECUTION_HOST_ID
  const sourceControlOwner = useMemo<SourceControlScope | null>(
    () =>
      worktree && repo
        ? {
            worktreeId: worktree.id,
            repoId: repo.id,
            executionHostId,
            worktree,
            repo,
            attachedAt: 0,
            placementWorkspaceId: worktree.id
          }
        : null,
    [executionHostId, repo, worktree]
  )
  const refreshGitStatus = useWorktreeGitStatusObservation(sourceControlOwner, {
    enabled: Boolean(sourceControlOwner)
  })

  const uncommittedEntries = useAppStore((s) =>
    worktreeId ? (s.gitStatusByWorktree[worktreeId] ?? EMPTY_GIT_ENTRIES) : EMPTY_GIT_ENTRIES
  )
  const branchEntries = useAppStore((s) =>
    worktreeId ? (s.gitBranchChangesByWorktree[worktreeId] ?? EMPTY_GIT_ENTRIES) : EMPTY_GIT_ENTRIES
  )
  const branchCompareStatus = useAppStore((s) =>
    worktreeId ? s.gitBranchCompareSummaryByWorktree[worktreeId]?.status : undefined
  )
  const changedFileCount = useMemo(() => {
    if (branchCompareStatus !== 'ready') {
      return uncommittedEntries.length
    }
    const paths = new Set<string>()
    for (const entry of uncommittedEntries) {
      paths.add(entry.path)
    }
    for (const entry of branchEntries) {
      paths.add(entry.path)
    }
    return paths.size
  }, [branchCompareStatus, branchEntries, uncommittedEntries])

  const [snapshotState, setSnapshotState] = useState<{
    worktreeId: string
    data: BotWorktreeWorkbenchSnapshot
  } | null>(null)
  const [loading, setLoading] = useState(false)
  const requestSeqRef = useRef(0)

  const refresh = useCallback(async () => {
    if (!botsEnabled || !worktreeId || !worktreePath) {
      return
    }
    const seq = ++requestSeqRef.current
    setLoading(true)
    try {
      const next = await callBotRpc<BotWorktreeWorkbenchSnapshot>(
        ownBotHost(),
        'bots.worktree.workbench',
        {
          worktreeId,
          worktreePath,
          ...(repoId ? { repoId } : {}),
          ...(branch ? { branch } : {})
        }
      )
      if (seq === requestSeqRef.current) {
        setSnapshotState({ worktreeId, data: next })
      }
    } catch {
      // Offline or mock test environment: keep graceful empty workbench state.
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false)
      }
    }
  }, [botsEnabled, branch, repoId, worktreeId, worktreePath])

  useEffect(() => {
    if (!botsEnabled || !worktreeId || !worktreePath) {
      return
    }
    void refresh()
    const stopListening = onBotsChanged(
      () => {
        void refresh()
      },
      LOCAL_EXECUTION_HOST_ID,
      { kinds: ['groups', 'approvals', 'bot', 'items'] }
    )
    return () => {
      stopListening()
    }
  }, [botsEnabled, refresh, worktreeId, worktreePath])

  const snapshot = useMemo(() => {
    if (worktreeId && snapshotState?.worktreeId === worktreeId) {
      return snapshotState.data
    }
    return emptySnapshotFor(worktree)
  }, [snapshotState, worktree, worktreeId])

  return {
    snapshot,
    loading,
    refresh,
    changedFileCount,
    refreshGitStatus
  }
}
