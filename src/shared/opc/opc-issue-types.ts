import * as z from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

/** Canonical 5-column status flow (never add a 6th column for blocked/needs-human). */
export const OPC_ISSUE_STATUSES = ['backlog', 'todo', 'in_progress', 'in_review', 'done'] as const

export type OpcIssueStatus = (typeof OPC_ISSUE_STATUSES)[number]

/** High-density List view grouping order per PRD §3.3. */
export const OPC_ISSUE_LIST_STATUS_ORDER = [
  'in_review',
  'in_progress',
  'todo',
  'backlog',
  'done'
] as const satisfies readonly OpcIssueStatus[]

export const OPC_ISSUE_PRIORITIES = ['high', 'medium', 'low'] as const
export type OpcIssuePriority = (typeof OPC_ISSUE_PRIORITIES)[number]

export const OPC_ISSUE_ASSIGNEE_TYPES = ['agent', 'human'] as const
export type OpcIssueAssigneeType = (typeof OPC_ISSUE_ASSIGNEE_TYPES)[number]

export const OPC_ISSUE_ACTORS = ['human', 'agent', 'system'] as const
export type OpcIssueActor = (typeof OPC_ISSUE_ACTORS)[number]

export const OPC_ISSUE_RUN_STATUSES = ['running', 'completed', 'blocked', 'failed'] as const
export type OpcIssueRunStatus = (typeof OPC_ISSUE_RUN_STATUSES)[number]

export const OPC_ISSUE_RUN_STEP_KINDS = ['ok', 'run', 'warn', 'error'] as const
export type OpcIssueRunStepKind = (typeof OPC_ISSUE_RUN_STEP_KINDS)[number]

export const OPC_ISSUES_MAX = 500
export const OPC_ISSUE_ID_PREFIX = 'OPC'
export const OPC_ISSUE_OWNER_ID = 'owner'
export const OPC_ISSUE_TITLE_MAX = 200
export const OPC_ISSUE_DESC_MAX = 8_000
export const OPC_ISSUE_ATTENTION_MAX = 400
export const OPC_ISSUE_BRANCH_MAX = 200
export const OPC_ISSUE_COMMENT_MAX = 4_000
export const OPC_ISSUE_RUNS_MAX = 40
export const OPC_ISSUE_COMMENTS_MAX = 120

export const OpcIssueStatusSchema = lazyZodSchema(() => z.enum(OPC_ISSUE_STATUSES))
export const OpcIssuePrioritySchema = lazyZodSchema(() => z.enum(OPC_ISSUE_PRIORITIES))
export const OpcIssueAssigneeTypeSchema = lazyZodSchema(() => z.enum(OPC_ISSUE_ASSIGNEE_TYPES))
export const OpcIssueActorSchema = lazyZodSchema(() => z.enum(OPC_ISSUE_ACTORS))
export const OpcIssueRunStatusSchema = lazyZodSchema(() => z.enum(OPC_ISSUE_RUN_STATUSES))
export const OpcIssueRunStepKindSchema = lazyZodSchema(() => z.enum(OPC_ISSUE_RUN_STEP_KINDS))

export const OpcIssueTelemetrySchema = lazyZodSchema(() =>
  z.object({
    statusText: z.string().max(400).optional(),
    diffAdd: z.number().int().nonnegative().optional(),
    diffDel: z.number().int().nonnegative().optional(),
    startedAt: z.number().optional()
  })
)

export const OpcIssueRunStepSchema = lazyZodSchema(() =>
  z.object({
    kind: OpcIssueRunStepKindSchema,
    text: z.string().min(1).max(400),
    code: z.string().max(200).optional(),
    at: z.number()
  })
)

export const OpcIssueRunSchema = lazyZodSchema(() =>
  z.object({
    id: z.string().min(1),
    agentId: z.string().min(1),
    sessionId: z.string().min(1).optional(),
    worktreeId: z.string().min(1).optional(),
    branch: z.string().min(1).max(OPC_ISSUE_BRANCH_MAX).optional(),
    status: OpcIssueRunStatusSchema,
    startedAt: z.number(),
    endedAt: z.number().optional(),
    summary: z.string().max(2_000).optional(),
    diffAdd: z.number().int().nonnegative().optional(),
    diffDel: z.number().int().nonnegative().optional(),
    steps: z.array(OpcIssueRunStepSchema).max(40).default([])
  })
)

export const OpcIssueCommentSchema = lazyZodSchema(() =>
  z.object({
    id: z.string().min(1),
    authorType: OpcIssueAssigneeTypeSchema,
    authorId: z.string().min(1),
    authorName: z.string().max(120).optional(),
    body: z.string().min(1).max(OPC_ISSUE_COMMENT_MAX),
    createdAt: z.number()
  })
)

export const OpcIssueSchema = lazyZodSchema(() =>
  z.object({
    id: z.string().min(1).max(40),
    seq: z.number().int().positive(),
    title: z.string().min(1).max(OPC_ISSUE_TITLE_MAX),
    description: z.string().max(OPC_ISSUE_DESC_MAX).default(''),
    status: OpcIssueStatusSchema,
    needsHuman: z.boolean().default(false),
    attentionReason: z.string().max(OPC_ISSUE_ATTENTION_MAX).optional(),
    priority: OpcIssuePrioritySchema.default('medium'),
    assigneeType: OpcIssueAssigneeTypeSchema.default('human'),
    assigneeId: z.string().min(1).default(OPC_ISSUE_OWNER_ID),
    projectId: z.string().default(''),
    worktreeId: z.string().min(1).optional(),
    worktreePath: z.string().min(1).optional(),
    branch: z.string().min(1).max(OPC_ISSUE_BRANCH_MAX).optional(),
    activeSessionId: z.string().min(1).optional(),
    telemetry: OpcIssueTelemetrySchema.default({}),
    runs: z.array(OpcIssueRunSchema).max(OPC_ISSUE_RUNS_MAX).default([]),
    comments: z.array(OpcIssueCommentSchema).max(OPC_ISSUE_COMMENTS_MAX).default([]),
    sourceGroupId: z.string().min(1).optional(),
    sourceTaskId: z.string().min(1).optional(),
    createdAt: z.number(),
    updatedAt: z.number()
  })
)

export const OpcIssuesDocumentSchema = lazyZodSchema(() =>
  z.object({
    version: z.literal(1).default(1),
    nextSeq: z.number().int().positive().default(1),
    migratedGroupTasks: z.boolean().optional(),
    issues: z.array(OpcIssueSchema).max(OPC_ISSUES_MAX).default([])
  })
)

export type OpcIssueTelemetry = z.infer<typeof OpcIssueTelemetrySchema>
export type OpcIssueRunStep = z.infer<typeof OpcIssueRunStepSchema>
export type OpcIssueRun = z.infer<typeof OpcIssueRunSchema>
export type OpcIssueComment = z.infer<typeof OpcIssueCommentSchema>
export type OpcIssue = z.infer<typeof OpcIssueSchema>
export type OpcIssuesDocument = z.infer<typeof OpcIssuesDocumentSchema>

export type OpcIssueDiffPreviewLineKind = 'add' | 'del' | 'ctx' | 'meta'

export type OpcIssueDiffPreviewLine = {
  kind: OpcIssueDiffPreviewLineKind
  text: string
}

export type OpcIssueDiffPreview = {
  fileHeader: string
  diffAdd: number
  diffDel: number
  lines: OpcIssueDiffPreviewLine[]
  truncated: boolean
  hasChanges: boolean
  branch?: string
}
