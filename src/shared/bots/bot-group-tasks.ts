import * as z from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

export const BOT_GROUP_TASK_STATUSES = ['todo', 'in_progress', 'in_review', 'done'] as const
export type BotGroupTaskStatus = (typeof BOT_GROUP_TASK_STATUSES)[number]

export const BOT_GROUP_TASKS_MAX = 200
export const BOT_GROUP_TASK_CODE_MAX = 40
export const BOT_GROUP_TASK_TITLE_MAX = 200
export const BOT_GROUP_TASK_DESC_MAX = 4_000
export const BOT_GROUP_TASK_BRANCH_MAX = 200

export const BotGroupTaskStatusSchema = lazyZodSchema(() => z.enum(BOT_GROUP_TASK_STATUSES))

export const BotGroupTaskSchema = lazyZodSchema(() =>
  z.object({
    id: z.string().min(1),
    code: z.string().min(1).max(BOT_GROUP_TASK_CODE_MAX),
    title: z.string().min(1).max(BOT_GROUP_TASK_TITLE_MAX),
    description: z.string().max(BOT_GROUP_TASK_DESC_MAX).optional(),
    status: BotGroupTaskStatusSchema,
    assigneeBotId: z.string().min(1).optional(),
    repoId: z.string().min(1).optional(),
    worktreeId: z.string().min(1).optional(),
    worktreePath: z.string().min(1).optional(),
    branch: z.string().min(1).max(BOT_GROUP_TASK_BRANCH_MAX).optional(),
    createdAt: z.number(),
    updatedAt: z.number()
  })
)

export const BotGroupTasksDocumentSchema = lazyZodSchema(() =>
  z.object({
    nextSeq: z.number().int().positive().default(1),
    tasks: z.array(BotGroupTaskSchema).max(BOT_GROUP_TASKS_MAX).default([])
  })
)

export type BotGroupTask = z.infer<typeof BotGroupTaskSchema>
export type BotGroupTasksDocument = z.infer<typeof BotGroupTasksDocumentSchema>

const TASK_STATUS_PRIORITY: Record<BotGroupTaskStatus, number> = {
  in_progress: 0,
  in_review: 1,
  todo: 2,
  done: 3
}

/** Derives a short uppercase ticket prefix such as `BS` from `big_smart` or `ORCA` from `Orca`. */
export function deriveBotGroupTaskPrefix(groupName: string, repoDisplayName?: string): string {
  const extractWords = (source: string): string[] => source.match(/[A-Za-z][A-Za-z0-9]*/g) ?? []
  const repoWords = repoDisplayName ? extractWords(repoDisplayName) : []
  const words = repoWords.length > 0 ? repoWords : extractWords(groupName)
  if (words.length >= 2) {
    return words
      .map((word) => word[0] ?? '')
      .join('')
      .toUpperCase()
      .slice(0, 4)
  }
  if (words.length === 1) {
    const single = words[0]!
    return single.slice(0, single.length <= 4 ? single.length : 3).toUpperCase()
  }
  return 'TASK'
}

/** Normalizes user-supplied or auto-generated task codes into single-line ticket IDs. */
export function normalizeTaskCode(raw: string): string {
  return raw
    .replace(/\p{Cc}/gu, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, BOT_GROUP_TASK_CODE_MAX)
}

/** Suggests the next unused `<PREFIX>-<N>` code given `nextSeq` and existing tasks. */
export function suggestNextTaskCode(
  prefix: string,
  nextSeq: number,
  existing: readonly Pick<BotGroupTask, 'code'>[]
): string {
  const used = new Set(existing.map((task) => task.code.toLowerCase()))
  let seq = Math.max(1, Math.floor(nextSeq))
  while (used.has(`${prefix}-${seq}`.toLowerCase())) {
    seq += 1
  }
  return `${prefix}-${seq}`
}

/** Parses trailing numeric sequence if `code` matches `<PREFIX>-<N>`. */
export function parsePrefixedTaskSeq(code: string, prefix: string): number | null {
  const upperPrefix = prefix.toUpperCase()
  const upperCode = code.toUpperCase()
  if (!upperCode.startsWith(`${upperPrefix}-`)) {
    return null
  }
  const rest = upperCode.slice(upperPrefix.length + 1)
  if (!/^\d+$/.test(rest)) {
    return null
  }
  const parsed = Number.parseInt(rest, 10)
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null
}

/** Builds a clean git-safe branch name from a task code, e.g. `BS-1` -> `feat/bs-1`. */
export function suggestTaskBranchName(code: string): string {
  const slug = sanitizeWorktreeSeedName(code)
  return `feat/${slug}`
}

/** Builds a lowercase filesystem/git-safe slug from a task code. */
export function sanitizeWorktreeSeedName(code: string): string {
  const slug = code
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  return slug || 'task'
}

/** Extracts a ticket-like code such as `BS-101` or `QNR-4821` from a branch name. */
export function extractTaskCodeFromBranch(branch: string): string | null {
  const clean = branch.replace(/^refs\/heads\//, '')
  const match = clean.match(/(?:^|\/)([A-Za-z][A-Za-z0-9]{0,9}-\d+)(?=$|[-_/])/i)
  return match?.[1] ? match[1].toUpperCase() : null
}

/** Orders tasks by active workflow priority (`in_progress` -> `in_review` -> `todo` -> `done`). */
export function sortBotGroupTasks(tasks: readonly BotGroupTask[]): BotGroupTask[] {
  return [...tasks].sort((left, right) => {
    const rankDiff = TASK_STATUS_PRIORITY[left.status] - TASK_STATUS_PRIORITY[right.status]
    if (rankDiff !== 0) {
      return rankDiff
    }
    return right.updatedAt - left.updatedAt
  })
}

/** Returns non-done tasks currently assigned to `botId`, sorted by active workflow priority. */
export function activeTasksForBot(tasks: readonly BotGroupTask[], botId: string): BotGroupTask[] {
  return sortBotGroupTasks(
    tasks.filter((task) => task.assigneeBotId === botId && task.status !== 'done')
  )
}

/** Formats a clear `@Bot` task assignment message carrying ticket ID, branch, and worktree path. */
export function buildTaskDispatchMessage(
  task: Pick<BotGroupTask, 'code' | 'title' | 'description' | 'branch' | 'worktreePath'>,
  assigneeBotName: string
): string {
  const lines = [`@${assigneeBotName} [${task.code}] ${task.title}`]
  const details = task.description?.trim()
  if (details) {
    lines.push(details)
  }
  const locationParts = [
    task.branch ? `branch: \`${task.branch}\`` : null,
    task.worktreePath ? `worktree: \`${task.worktreePath}\`` : null
  ].filter(Boolean)
  if (locationParts.length > 0) {
    lines.push(`(${locationParts.join(' · ')})`)
  }
  return lines.join('\n')
}
