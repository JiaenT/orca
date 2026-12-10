import { parseNumstat } from '../../shared/git/status/git-uncommitted-line-stats'
import type { OpcIssueDiffPreview, OpcIssueDiffPreviewLine } from '../../shared/opc'
import { gitOptionalLocksDisabledEnv } from '../git/command-runner/git-environment/git-process-env'
import { gitExecFileAsync } from '../git/command-runner/git-exec-file'
import { gitReadOptionsForWorktree } from '../git/command-runner/git-runtime-options'

const DIFF_STATS_TIMEOUT_MS = 5_000
const DEFAULT_PREVIEW_MAX_LINES = 48

export type WorktreeDiffStats = {
  diffAdd: number
  diffDel: number
}

/** Parses unified `git diff` stdout into a compact Inbox preview capped to `maxLines`. */
export function parseUnifiedDiffPreview(
  rawDiff: string,
  options: { maxLines?: number; branch?: string; diffAdd?: number; diffDel?: number } = {}
): OpcIssueDiffPreview {
  const maxLines = Math.max(10, Math.min(200, options.maxLines ?? DEFAULT_PREVIEW_MAX_LINES))
  const normalized = rawDiff.replace(/\r\n/g, '\n')
  if (!normalized.trim()) {
    return {
      fileHeader: '',
      diffAdd: options.diffAdd ?? 0,
      diffDel: options.diffDel ?? 0,
      lines: [],
      truncated: false,
      hasChanges: false,
      ...(options.branch ? { branch: options.branch } : {})
    }
  }

  const rawLines = normalized.split('\n')
  const files: string[] = []
  const previewLines: OpcIssueDiffPreviewLine[] = []
  let parsedAdd = 0
  let parsedDel = 0
  let truncated = false

  for (const line of rawLines) {
    if (line.startsWith('diff --git ')) {
      const match = /^diff --git a\/(.+?) b\/(.+)$/.exec(line)
      const filePath = match?.[2] ?? line.replace(/^diff --git /, '')
      files.push(filePath)
      if (files.length > 1) {
        if (previewLines.length < maxLines) {
          previewLines.push({ kind: 'meta', text: `--- ${filePath}` })
        } else {
          truncated = true
        }
      }
      continue
    }
    if (
      line.startsWith('index ') ||
      line.startsWith('--- ') ||
      line.startsWith('+++ ') ||
      line.startsWith('new file mode ') ||
      line.startsWith('deleted file mode ') ||
      line.startsWith('similarity index ') ||
      line.startsWith('rename from ') ||
      line.startsWith('rename to ')
    ) {
      continue
    }

    if (line.startsWith('@@')) {
      if (previewLines.length < maxLines) {
        previewLines.push({ kind: 'meta', text: line })
      } else {
        truncated = true
      }
      continue
    }

    if (line.startsWith('+')) {
      parsedAdd += 1
      if (previewLines.length < maxLines) {
        previewLines.push({ kind: 'add', text: line })
      } else {
        truncated = true
      }
      continue
    }

    if (line.startsWith('-')) {
      parsedDel += 1
      if (previewLines.length < maxLines) {
        previewLines.push({ kind: 'del', text: line })
      } else {
        truncated = true
      }
      continue
    }

    if (line.startsWith(' ') || line.startsWith('\\')) {
      if (previewLines.length < maxLines) {
        previewLines.push({ kind: 'ctx', text: line })
      } else {
        truncated = true
      }
    }
  }

  const primaryFile = files[0] ?? 'worktree.diff'
  const fileHeader = files.length > 1 ? `${primaryFile} (+${files.length - 1} 个文件)` : primaryFile

  return {
    fileHeader,
    diffAdd: options.diffAdd ?? parsedAdd,
    diffDel: options.diffDel ?? parsedDel,
    lines: previewLines,
    truncated,
    hasChanges: previewLines.length > 0 || files.length > 0,
    ...(options.branch ? { branch: options.branch } : {})
  }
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

async function runDiffSnippet(worktreePath: string, rangeArgs: string[]): Promise<string> {
  try {
    const { stdout } = await gitExecFileAsync(
      [
        '-c',
        'core.quotePath=false',
        '-c',
        'diff.autoRefreshIndex=false',
        'diff',
        '--no-color',
        '-U3',
        ...rangeArgs,
        '--'
      ],
      {
        ...gitReadOptionsForWorktree(worktreePath),
        env: gitOptionalLocksDisabledEnv(),
        timeout: DIFF_STATS_TIMEOUT_MS,
        maxBuffer: 1024 * 1024
      }
    )
    return stdout
  } catch {
    return ''
  }
}

/** Reads a lightweight unified diff preview from a bound worktree (uncommitted first, branch diff fallback). */
export async function readWorktreeDiffPreview(
  worktreePath: string,
  options: { maxLines?: number; branch?: string } = {}
): Promise<OpcIssueDiffPreview> {
  if (!worktreePath.trim()) {
    return parseUnifiedDiffPreview('', options)
  }

  const uncommitted = await runDiffSnippet(worktreePath, ['HEAD'])
  if (uncommitted.trim()) {
    const stats = await readWorktreeDiffStats(worktreePath)
    return parseUnifiedDiffPreview(uncommitted, {
      ...options,
      ...(stats.diffAdd > 0 || stats.diffDel > 0 ? stats : {})
    })
  }

  for (const baseRef of ['main...HEAD', 'master...HEAD', 'origin/main...HEAD']) {
    const branchDiff = await runDiffSnippet(worktreePath, [baseRef])
    if (branchDiff.trim()) {
      return parseUnifiedDiffPreview(branchDiff, options)
    }
  }

  return parseUnifiedDiffPreview('', options)
}
