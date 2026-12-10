import { parseNumstat } from '../../shared/git/status/git-uncommitted-line-stats'
import { gitOptionalLocksDisabledEnv } from '../git/command-runner/git-environment/git-process-env'
import { gitExecFileAsync } from '../git/command-runner/git-exec-file'
import { gitReadOptionsForWorktree } from '../git/command-runner/git-runtime-options'

const DIFF_STATS_TIMEOUT_MS = 5_000

export type WorktreeDiffStats = {
  diffAdd: number
  diffDel: number
}

/** Reads uncommitted tracked line totals (`git diff --numstat HEAD`) for a bound worktree. */
export async function readWorktreeDiffStats(worktreePath: string): Promise<WorktreeDiffStats> {
  if (!worktreePath.trim()) {
    return { diffAdd: 0, diffDel: 0 }
  }
  try {
    const { stdout } = await gitExecFileAsync(
      [
        '-c',
        'core.quotePath=false',
        '-c',
        'diff.autoRefreshIndex=false',
        'diff',
        '-z',
        '--numstat',
        'HEAD',
        '--'
      ],
      {
        ...gitReadOptionsForWorktree(worktreePath),
        env: gitOptionalLocksDisabledEnv(),
        timeout: DIFF_STATS_TIMEOUT_MS
      }
    )
    const parsed = parseNumstat(stdout)
    let diffAdd = 0
    let diffDel = 0
    for (const stats of parsed.values()) {
      diffAdd += stats.added ?? 0
      diffDel += stats.removed ?? 0
    }
    return { diffAdd, diffDel }
  } catch {
    return { diffAdd: 0, diffDel: 0 }
  }
}
