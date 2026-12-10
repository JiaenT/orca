import * as z from 'zod'
import type { Bot, BotAgent, BotDelegationSummary } from '../bot-types'
import type { ExecutionHostId } from '../execution-host/execution-host'
import { lazyZodSchema } from '../schema/lazy-zod-schema'
import type { BotItemStatus } from './bot-items'
import type { BotApprovalRecord } from './bot-inbox-approvals'

export const BotWorktreeWorkbenchParams = lazyZodSchema(() =>
  z.object({
    worktreeId: z.string().min(1),
    worktreePath: z.string().min(1),
    repoId: z.string().min(1).optional(),
    branch: z.string().optional()
  })
)
export type BotWorktreeWorkbenchInput = z.infer<typeof BotWorktreeWorkbenchParams>

export type BotWorktreeParticipant = {
  id: string
  hostId?: ExecutionHostId
  name: string
  agent: BotAgent
  avatar: string | null
  avatarColor?: Bot['avatarColor']
  avatarOutfit?: Bot['avatarOutfit']
  title?: string
  isProjectManager?: boolean
}

export type BotWorktreeLinkedItem = {
  uid: string
  number: number
  code: string
  title: string
  description: string | null
  status: BotItemStatus
  ownerBotId: string
  updatedAt: number
}

export type BotWorktreeLinkedTask = {
  groupId: string | null
  groupName: string | null
  groupRevision: number | null
  item: BotWorktreeLinkedItem
  assignee: BotWorktreeParticipant | null
}

export type BotWorktreeCandidateGroup = {
  id: string
  name: string
  revision: number
  repoMatched: boolean
  members: BotWorktreeParticipant[]
}

export type BotWorktreeGroupTurnReply = {
  botId: string
  botName: string
  agent: BotAgent
  avatar: string | null
  text: string
}

export type BotWorktreeGroupMessage = {
  id: string
  groupId: string
  groupName: string
  sequence: number
  createdAt: number
  authorKind: 'owner' | 'bot'
  authorId?: string
  authorName: string
  authorAgent?: BotAgent
  authorAvatar?: string | null
  text: string
  matchedTaskCodes: string[]
  approvalDecision?: 'approved' | 'rejected'
  turnReplies?: BotWorktreeGroupTurnReply[]
}

export type BotWorktreeAgentSession = {
  sessionId: string
  workspaceId: string
  executionHostId: string
  provider: string
  title: string | null
  bot: BotWorktreeParticipant | null
  status: 'running' | 'idle' | 'error'
  lastPrompt?: string
  lastReply?: string
  updatedAt: number
  createdAt: number
}

export type BotWorktreeWorkbenchSnapshot = {
  worktreeId: string
  worktreePath: string
  branch: string | null
  linkedTasks: BotWorktreeLinkedTask[]
  candidateGroups: BotWorktreeCandidateGroup[]
  groupMessages: BotWorktreeGroupMessage[]
  sessions: BotWorktreeAgentSession[]
  approvals: BotApprovalRecord[]
  delegations: BotDelegationSummary[]
}
