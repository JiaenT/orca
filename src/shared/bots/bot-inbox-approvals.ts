import * as z from 'zod'
import type { Bot, BotAgent } from '../bot-types'
import type { ExecutionHostId } from '../execution-host/execution-host'
import { lazyZodSchema } from '../schema/lazy-zod-schema'
import type { BotItem, BotItemStatus } from './bot-items'

export const BOT_PMO_TASK_CODE_MAX = 32
export const BOT_PMO_TASK_TITLE_MAX = 200
export const BOT_PMO_TASK_DESC_MAX = 4_000
export const BOT_PMO_TASK_BRANCH_MAX = 120
export const BOT_PMO_TASK_WORKTREE_PATH_MAX = 4_096

export const BOT_PMO_TASK_STATUS_INPUTS = [
  'planned',
  'working',
  'waiting',
  'needs_you',
  'done',
  'canceled',
  // Legacy aliases kept so older prompts and persisted approvals remain valid:
  'todo',
  'in_progress',
  'in_review'
] as const
export type BotPmoTaskStatusInput = (typeof BOT_PMO_TASK_STATUS_INPUTS)[number]
export const BotPmoTaskStatusInputSchema = lazyZodSchema(() => z.enum(BOT_PMO_TASK_STATUS_INPUTS))

/** Maps native BotItem statuses and legacy tasks.json aliases to canonical BotItemStatus. */
export function normalizePmoTaskStatus(raw?: BotPmoTaskStatusInput): BotItemStatus {
  if (!raw) {
    return 'planned'
  }
  switch (raw) {
    case 'working':
    case 'in_progress':
      return 'working'
    case 'waiting':
      return 'waiting'
    case 'needs_you':
    case 'in_review':
      return 'needs_you'
    case 'done':
      return 'done'
    case 'canceled':
      return 'canceled'
    case 'planned':
    case 'todo':
      return 'planned'
  }
}

export const BOT_APPROVAL_KINDS = [
  'add_group_members',
  'create_group_task',
  'delegate_handoff',
  'decision'
] as const
export type BotApprovalKind = (typeof BOT_APPROVAL_KINDS)[number]

export const BOT_APPROVAL_STATUSES = ['pending', 'approved', 'rejected', 'failed'] as const
export type BotApprovalStatus = (typeof BOT_APPROVAL_STATUSES)[number]

export const BOT_APPROVALS_MAX = 500
export const BOT_APPROVAL_TITLE_MAX = 200
export const BOT_APPROVAL_SUMMARY_MAX = 2_000
export const BOT_APPROVAL_NOTE_MAX = 1_000

export const BotApprovalKindSchema = lazyZodSchema(() => z.enum(BOT_APPROVAL_KINDS))
export const BotApprovalStatusSchema = lazyZodSchema(() => z.enum(BOT_APPROVAL_STATUSES))

export const BotApprovalPayloadSchema = lazyZodSchema(() =>
  z.discriminatedUnion('kind', [
    z.object({
      kind: z.literal('add_group_members'),
      groupId: z.string().min(1),
      botIds: z.array(z.string().min(1)).min(1).max(32),
      reason: z.string().max(BOT_APPROVAL_SUMMARY_MAX).optional()
    }),
    z.object({
      kind: z.literal('create_group_task'),
      groupId: z.string().min(1),
      code: z.string().max(BOT_PMO_TASK_CODE_MAX).optional(),
      title: z.string().trim().min(1).max(BOT_PMO_TASK_TITLE_MAX),
      description: z.string().max(BOT_PMO_TASK_DESC_MAX).optional(),
      status: BotPmoTaskStatusInputSchema.optional(),
      assigneeBotId: z.string().min(1).nullable().optional(),
      repoId: z.string().min(1).nullable().optional(),
      branch: z.string().max(BOT_PMO_TASK_BRANCH_MAX).nullable().optional(),
      worktreePath: z.string().max(BOT_PMO_TASK_WORKTREE_PATH_MAX).nullable().optional()
    }),
    z.object({
      kind: z.literal('delegate_handoff'),
      fromBotId: z.string().min(1),
      toBotId: z.string().min(1),
      subject: z.string().max(BOT_APPROVAL_TITLE_MAX).optional(),
      body: z.string().min(1).max(16_000),
      groupId: z.string().min(1).optional(),
      fromChatSessionId: z.string().min(1).optional(),
      newChat: z.boolean().optional()
    }),
    z.object({
      kind: z.literal('decision'),
      groupId: z.string().min(1).optional(),
      question: z.string().trim().min(1).max(BOT_APPROVAL_SUMMARY_MAX),
      recommendation: z.string().max(BOT_APPROVAL_SUMMARY_MAX).optional()
    })
  ])
)
export type BotApprovalPayload = z.infer<typeof BotApprovalPayloadSchema>

export const BotApprovalRecordSchema = lazyZodSchema(() =>
  z.object({
    id: z.string().min(1),
    kind: BotApprovalKindSchema,
    status: BotApprovalStatusSchema,
    title: z.string().trim().min(1).max(BOT_APPROVAL_TITLE_MAX),
    summary: z.string().max(BOT_APPROVAL_SUMMARY_MAX),
    requesterBotId: z.string().min(1),
    requesterBotName: z.string().min(1),
    groupId: z.string().min(1).optional(),
    groupName: z.string().min(1).optional(),
    payload: BotApprovalPayloadSchema,
    createdAt: z.number(),
    resolvedAt: z.number().optional(),
    resolutionNote: z.string().max(BOT_APPROVAL_NOTE_MAX).optional(),
    executionSummary: z.string().max(BOT_APPROVAL_SUMMARY_MAX).optional(),
    errorMessage: z.string().max(BOT_APPROVAL_SUMMARY_MAX).optional()
  })
)
export type BotApprovalRecord = z.infer<typeof BotApprovalRecordSchema>

export const BotApprovalsDocumentSchema = lazyZodSchema(() =>
  z.object({
    version: z.literal(1),
    approvals: z.array(BotApprovalRecordSchema).max(BOT_APPROVALS_MAX)
  })
)
export type BotApprovalsDocument = z.infer<typeof BotApprovalsDocumentSchema>

export const BotApprovalsListParams = lazyZodSchema(() =>
  z.object({
    status: z.union([BotApprovalStatusSchema, z.literal('all')]).optional(),
    groupId: z.string().min(1).optional(),
    limit: z.number().int().min(1).max(200).optional()
  })
)

export const BotApprovalCreateParams = lazyZodSchema(() =>
  z.object({
    callerSessionId: z.string().min(1).optional(),
    title: z.string().trim().min(1).max(BOT_APPROVAL_TITLE_MAX),
    summary: z.string().max(BOT_APPROVAL_SUMMARY_MAX),
    payload: BotApprovalPayloadSchema
  })
)

export const BotApprovalResolveParams = lazyZodSchema(() =>
  z.object({
    approvalId: z.string().min(1),
    decision: z.enum(['approve', 'reject']),
    note: z.string().max(BOT_APPROVAL_NOTE_MAX).optional()
  })
)

export const BotInboxNeedsYouParams = lazyZodSchema(() =>
  z.object({
    limit: z.number().int().min(1).max(200).optional()
  })
)

export const BotPmoBriefReadParams = lazyZodSchema(() =>
  z.object({
    callerSessionId: z.string().min(1).optional(),
    groupId: z.string().min(1)
  })
)

export const BotPmoBriefWriteParams = lazyZodSchema(() =>
  z.object({
    callerSessionId: z.string().min(1).optional(),
    groupId: z.string().min(1),
    content: z.string().max(32_768)
  })
)

export const BotPmoAddMembersParams = lazyZodSchema(() =>
  z.object({
    callerSessionId: z.string().min(1).optional(),
    groupId: z.string().min(1),
    botIds: z.array(z.string().min(1)).min(1).max(32),
    reason: z.string().max(BOT_APPROVAL_SUMMARY_MAX).optional()
  })
)

export const BotPmoTaskCreateParams = lazyZodSchema(() =>
  z.object({
    callerSessionId: z.string().min(1).optional(),
    groupId: z.string().min(1),
    code: z.string().max(BOT_PMO_TASK_CODE_MAX).optional(),
    title: z.string().trim().min(1).max(BOT_PMO_TASK_TITLE_MAX),
    description: z.string().max(BOT_PMO_TASK_DESC_MAX).optional(),
    status: BotPmoTaskStatusInputSchema.optional(),
    assigneeBotId: z.string().min(1).nullable().optional(),
    repoId: z.string().min(1).nullable().optional(),
    branch: z.string().max(BOT_PMO_TASK_BRANCH_MAX).nullable().optional(),
    worktreePath: z.string().max(BOT_PMO_TASK_WORKTREE_PATH_MAX).nullable().optional()
  })
)

export const BotPmoTaskUpdateParams = lazyZodSchema(() =>
  z.object({
    callerSessionId: z.string().min(1).optional(),
    groupId: z.string().min(1),
    taskId: z.string().min(1),
    code: z.string().max(BOT_PMO_TASK_CODE_MAX).optional(),
    title: z.string().trim().min(1).max(BOT_PMO_TASK_TITLE_MAX).optional(),
    description: z.string().max(BOT_PMO_TASK_DESC_MAX).nullable().optional(),
    status: BotPmoTaskStatusInputSchema.optional(),
    note: z.string().max(BOT_APPROVAL_NOTE_MAX).optional(),
    assigneeBotId: z.string().min(1).nullable().optional(),
    repoId: z.string().min(1).nullable().optional(),
    branch: z.string().max(BOT_PMO_TASK_BRANCH_MAX).nullable().optional(),
    worktreePath: z.string().max(BOT_PMO_TASK_WORKTREE_PATH_MAX).nullable().optional()
  })
)

export type BotInboxNeedsYouItem = {
  botId: string
  botName: string
  botTitle?: string
  botIsProjectManager?: boolean
  botAgent: BotAgent
  botAvatar: Bot['avatar']
  hostId: ExecutionHostId
  item: BotItem
}
