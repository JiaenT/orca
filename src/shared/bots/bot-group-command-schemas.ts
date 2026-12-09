import * as z from 'zod'
import { AGENT_SESSION_MESSAGE_IMAGE_MAX_COUNT } from '../agent-session/agent-session-attachments'
import { BotNameSchema } from './bot-record-schemas'
import {
  BotGroupPmoApprovalModeSchema,
  BotGroupRemoteBotsSchema as RemoteBots,
  BotGroupThreadName as ThreadName,
  BotGroupReplyMode
} from './bot-group-schema'
import {
  BOT_GROUP_TASK_BRANCH_MAX,
  BOT_GROUP_TASK_CODE_MAX,
  BOT_GROUP_TASK_DESC_MAX,
  BOT_GROUP_TASK_TITLE_MAX,
  BotGroupTaskStatusSchema
} from './bot-group-tasks'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

const GroupId = lazyZodSchema(() => z.object({ groupId: z.string().min(1) }))
/** A room in the group: one of its threads, or the original room when absent. */
const Room = lazyZodSchema(() => GroupId.extend({ threadId: z.string().min(1).optional() }))
const Revision = lazyZodSchema(() => GroupId.extend({ revision: z.number().int().positive() }))

export const BotGroupCreate = lazyZodSchema(() =>
  z.object({
    name: BotNameSchema,
    botIds: z.array(z.string().min(1)).min(1).max(32),
    remoteBots: RemoteBots.optional(),
    projectRepoIds: z.array(z.string().min(1)).max(24).optional(),
    autoRelayCap: z.union([z.number().int().min(1).max(64), z.null()]).optional(),
    projectBrief: z.string().max(32_768).optional(),
    pmoBotId: z.string().min(1).nullable().optional(),
    pmoApprovalMode: BotGroupPmoApprovalModeSchema.nullable().optional()
  })
)

export const BotGroupReplyPosition = lazyZodSchema(() =>
  z.object({ anchor: z.number().int().nonnegative(), id: z.number().int().nonnegative() })
)
const BotGroupReplyRangeSchema = lazyZodSchema(() =>
  z.object({
    first: z.number().int().positive(),
    last: z.number().int().positive(),
    afterId: z.number().int().nonnegative().optional(),
    throughId: z.number().int().nonnegative(),
    after: BotGroupReplyPosition.optional()
  })
)
export type BotGroupReplyRange = z.infer<typeof BotGroupReplyRangeSchema>

export const BotGroupRead = lazyZodSchema(() =>
  Room.extend({
    beforeSequence: z.number().int().positive().optional(),
    includeReplies: z.boolean().optional(),
    replyRange: BotGroupReplyRangeSchema.optional()
  })
)

export const BotGroupTurnRows = lazyZodSchema(() => Room.extend({ operationId: z.string().min(1) }))

export const BotGroupUpdate = lazyZodSchema(() =>
  Revision.extend({
    name: BotNameSchema.optional(),
    botIds: z.array(z.string().min(1)).min(1).max(32).optional(),
    /** The whole remote roster when present; absent keeps it. */
    remoteBots: RemoteBots.optional(),
    replyMode: BotGroupReplyMode.optional(),
    projectRepoIds: z.array(z.string().min(1)).max(24).optional(),
    autoRelayCap: z.union([z.number().int().min(1).max(64), z.null()]).optional(),
    relayPaused: z.boolean().optional(),
    pmoBotId: z.string().min(1).nullable().optional(),
    pmoApprovalMode: BotGroupPmoApprovalModeSchema.nullable().optional()
  })
)

export const BotGroupReorder = lazyZodSchema(() =>
  GroupId.extend({ sidebarOrder: z.number().int().nonnegative() })
)

export const BotGroupSend = lazyZodSchema(() =>
  Revision.extend({
    threadId: Room.shape.threadId,
    messageId: z.string().uuid(),
    text: z.string().trim().max(100_000),
    images: z
      .array(z.string().min(1).max(4096))
      .max(AGENT_SESSION_MESSAGE_IMAGE_MAX_COUNT, 'Group messages take up to 20 images.')
      .optional()
  }).refine(
    (value) => value.text.length > 0 || (value.images?.length ?? 0) > 0,
    'Message text or image is required.'
  )
)

export const BotGroupStop = lazyZodSchema(() =>
  Room.extend({ botId: z.string().min(1).optional() })
)

export const BotGroupNewThread = lazyZodSchema(() => GroupId.extend({}))

/** A thread named by hand. */
export const BotGroupRenameThread = lazyZodSchema(() =>
  Room.required({ threadId: true }).extend({ title: ThreadName })
)

export const BotGroupDelete = GroupId

export const BotGroupBriefRead = lazyZodSchema(() => GroupId.extend({}))

export const BotGroupBriefWrite = lazyZodSchema(() =>
  GroupId.extend({ content: z.string().max(32_768) })
)

export const BotGroupRelayContinue = lazyZodSchema(() =>
  Room.extend({ messageId: z.string().min(1).optional() })
)

export const BotGroupTasksList = lazyZodSchema(() => GroupId.extend({}))

export const BotGroupTaskCreate = lazyZodSchema(() =>
  GroupId.extend({
    code: z.string().max(BOT_GROUP_TASK_CODE_MAX).optional(),
    title: z.string().trim().min(1).max(BOT_GROUP_TASK_TITLE_MAX),
    description: z.string().max(BOT_GROUP_TASK_DESC_MAX).optional(),
    status: BotGroupTaskStatusSchema.optional(),
    assigneeBotId: z.string().min(1).nullable().optional(),
    repoId: z.string().min(1).nullable().optional(),
    worktreeId: z.string().min(1).nullable().optional(),
    worktreePath: z.string().min(1).nullable().optional(),
    branch: z.string().max(BOT_GROUP_TASK_BRANCH_MAX).nullable().optional()
  })
)

export const BotGroupTaskUpdate = lazyZodSchema(() =>
  GroupId.extend({
    taskId: z.string().min(1),
    code: z.string().max(BOT_GROUP_TASK_CODE_MAX).optional(),
    title: z.string().trim().min(1).max(BOT_GROUP_TASK_TITLE_MAX).optional(),
    description: z.string().max(BOT_GROUP_TASK_DESC_MAX).nullable().optional(),
    status: BotGroupTaskStatusSchema.optional(),
    assigneeBotId: z.string().min(1).nullable().optional(),
    repoId: z.string().min(1).nullable().optional(),
    worktreeId: z.string().min(1).nullable().optional(),
    worktreePath: z.string().min(1).nullable().optional(),
    branch: z.string().max(BOT_GROUP_TASK_BRANCH_MAX).nullable().optional()
  })
)

export const BotGroupTaskDelete = lazyZodSchema(() =>
  GroupId.extend({
    taskId: z.string().min(1)
  })
)
