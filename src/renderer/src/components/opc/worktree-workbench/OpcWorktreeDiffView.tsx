import { Suspense, useEffect, useMemo } from 'react'
import { lazyWithRetry as lazy } from '@/app-shell/startup/lazy-with-retry'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { editorOpenOwner } from '@/store/slices/editor/git/editor-open-owner'
import { toBranchCompareSnapshot } from '@/store/slices/editor/git/git-status-reconciliation'
import type { OpenFile } from '@/store/slices/editor/types/open-file'
import type { Worktree } from '../../../../../shared/worktree/types'

const CombinedDiffViewer = lazy(
  () => import('@/components/editor/combined-diff/CombinedDiffViewer')
)

export function OpcWorktreeDiffView({
  worktree,
  isVisible,
  onRefreshGitStatus
}: {
  worktree: Worktree
  isVisible: boolean
  onRefreshGitStatus: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const branchSummary = useAppStore((s) => s.gitBranchCompareSummaryByWorktree[worktree.id])

  useEffect(() => {
    if (isVisible) {
      onRefreshGitStatus()
    }
  }, [isVisible, onRefreshGitStatus, worktree.id])

  const displayBranch = worktree.branch.replace(/^refs\/heads\//, '') || worktree.displayName
  const readyBranchCompare = useMemo(() => {
    if (
      branchSummary?.status === 'ready' &&
      branchSummary.baseOid &&
      branchSummary.headOid &&
      branchSummary.mergeBase
    ) {
      return toBranchCompareSnapshot(branchSummary)
    }
    return undefined
  }, [branchSummary])

  const diffFile = useMemo<OpenFile>(() => {
    const owner = editorOpenOwner(useAppStore.getState(), worktree.id)
    return {
      id: `opc-worktree-diff:${worktree.id}`,
      filePath: worktree.path,
      relativePath: displayBranch,
      worktreeId: worktree.id,
      language: 'plaintext',
      isDirty: false,
      mode: 'diff',
      diffSource: readyBranchCompare ? 'combined-all' : 'combined-uncommitted',
      ...(readyBranchCompare ? { branchCompare: readyBranchCompare } : {}),
      ...owner
    }
  }, [displayBranch, readyBranchCompare, worktree.id, worktree.path])

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-background">
      <Suspense
        fallback={
          <div className="flex flex-1 items-center justify-center text-xs text-muted-foreground">
            {t('auto.components.editor.ChangesModeView.54e0035b15', 'Loading diff...')}
          </div>
        }
      >
        <CombinedDiffViewer
          file={diffFile}
          isVisible={isVisible}
          viewStateKey={`opc-worktree-diff:${worktree.id}`}
        />
      </Suspense>
    </div>
  )
}
