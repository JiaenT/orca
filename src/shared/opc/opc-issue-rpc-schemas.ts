import * as z from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'
import {
  OPC_ISSUE_ATTENTION_MAX,
  OPC_ISSUE_BRANCH_MAX,
  OPC_ISSUE_COMMENT_MAX,
  OPC_ISSUE_DESC_MAX,
  OPC_ISSUE_TITLE_MAX,
  OpcIssueActorSchema,
  OpcIssueAssigneeTypeSchema,
  OpcIssuePrioritySchema,
  OpcIssueStatusSchema
} from './opc-issue-types'

export const OpcIssuesListParams = lazyZodSchema(() =>
  z.object({
    projectId: z.string().min(1).optional(),
    assigneeId: z.string().min(1).optional(),
    needsHumanOnly: z.boolean().optional()
  })
)

export const OpcIssueCreateParams = lazyZodSchema(() =>
  z.object({
    title: z.string().trim().min(1).max(OPC_ISSUE_TITLE_MAX),
    description: z.string().max(OPC_ISSUE_DESC_MAX).optional(),
    status: OpcIssueStatusSchema.optional(),
    priority: OpcIssuePrioritySchema.optional(),
    assigneeType: OpcIssueAssigneeTypeSchema.optional(),
    assigneeId: z.string().min(1).optional(),
    projectId: z.string().optional(),
    worktreeId: z.string().min(1).optional(),
    worktreePath: z.string().min(1).optional(),
    branch: z.string().min(1).max(OPC_ISSUE_BRANCH_MAX).optional(),
    actor: OpcIssueActorSchema.optional()
  })
)

export const OpcIssueUpdateParams = lazyZodSchema(() =>
  z.object({
    issueId: z.string().min(1),
    title: z.string().trim().min(1).max(OPC_ISSUE_TITLE_MAX).optional(),
    description: z.string().max(OPC_ISSUE_DESC_MAX).optional(),
    status: OpcIssueStatusSchema.optional(),
    priority: OpcIssuePrioritySchema.optional(),
    assigneeType: OpcIssueAssigneeTypeSchema.optional(),
    assigneeId: z.string().min(1).optional(),
    projectId: z.string().optional(),
    needsHuman: z.boolean().optional(),
    attentionReason: z.string().max(OPC_ISSUE_ATTENTION_MAX).nullable().optional(),
    statusText: z.string().max(OPC_ISSUE_ATTENTION_MAX).nullable().optional(),
    diffAdd: z.number().int().nonnegative().optional(),
    diffDel: z.number().int().nonnegative().optional(),
    commentBody: z.string().trim().min(1).max(OPC_ISSUE_COMMENT_MAX).optional(),
    forceDispatch: z.boolean().optional(),
    actor: OpcIssueActorSchema.optional()
  })
)

export const OpcIssueDeleteParams = lazyZodSchema(() =>
  z.object({
    issueId: z.string().min(1)
  })
)

export const OpcIssueAgentReportParams = lazyZodSchema(() =>
  z.object({
    issueId: z.string().min(1),
    kind: z.enum(['progress', 'completed', 'blocked', 'failed']),
    statusText: z.string().max(OPC_ISSUE_ATTENTION_MAX).optional(),
    summary: z.string().max(2_000).optional(),
    reason: z.string().max(OPC_ISSUE_ATTENTION_MAX).optional(),
    requestedStatus: OpcIssueStatusSchema.optional(),
    diffAdd: z.number().int().nonnegative().optional(),
    diffDel: z.number().int().nonnegative().optional(),
    runId: z.string().min(1).optional()
  })
)

export const OpcIssueAddCommentParams = lazyZodSchema(() =>
  z.object({
    issueId: z.string().min(1),
    body: z.string().trim().min(1).max(OPC_ISSUE_COMMENT_MAX),
    dispatchToAgent: z.boolean().optional(),
    actor: OpcIssueActorSchema.optional()
  })
)

export const OpcIssueDiffPreviewParams = lazyZodSchema(() =>
  z.object({
    issueId: z.string().min(1),
    maxLines: z.number().int().min(10).max(200).optional()
  })
)

export type OpcIssuesListInput = z.infer<typeof OpcIssuesListParams>
export type OpcIssueCreateInput = z.infer<typeof OpcIssueCreateParams>
export type OpcIssueUpdateInput = z.infer<typeof OpcIssueUpdateParams>
export type OpcIssueDeleteInput = z.infer<typeof OpcIssueDeleteParams>
export type OpcIssueAgentReportInput = z.infer<typeof OpcIssueAgentReportParams>
export type OpcIssueAddCommentInput = z.infer<typeof OpcIssueAddCommentParams>
export type OpcIssueDiffPreviewInput = z.infer<typeof OpcIssueDiffPreviewParams>
