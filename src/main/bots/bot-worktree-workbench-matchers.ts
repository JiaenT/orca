import { resolve } from 'node:path'
import type { AgentSessionRecord } from '../../shared/agent-session/lifecycle/agent-session-record'
import type { Bot } from '../../shared/bot-types'
import {
  botGroupTurnReplyText,
  type BotGroup,
  type BotGroupMessage
} from '../../shared/bots/bot-group'
import type { BotApprovalRecord } from '../../shared/bots/bot-inbox-approvals'
import type {
  BotWorktreeAgentSession,
  BotWorktreeGroupMessage,
  BotWorktreeGroupTurnReply,
  BotWorktreeParticipant
} from '../../shared/bots/bot-worktree-workbench'

const GENERIC_BRANCHES = new Set(['main', 'master', 'develop', 'dev', 'head'])

/** Normalizes host filesystem paths so worktree matches are separator- and trailing-slash-safe. */
export function normalizeWorktreePath(rawPath: string): string {
  const trimmed = rawPath.trim().replace(/[\\/]+$/, '')
  if (!trimmed) {
    return ''
  }
  const normalized =
    trimmed.startsWith('/') || /^[A-Za-z]:[\\/]/.test(trimmed) ? resolve(trimmed) : trimmed
  return process.platform === 'win32' ? normalized.toLowerCase() : normalized
}

export function normalizeWorktreeBranch(branch: string | null | undefined): string | null {
  if (!branch) {
    return null
  }
  const stripped = branch.replace(/^refs\/heads\//, '').trim()
  return stripped.length > 0 ? stripped : null
}

export function specificWorktreeBranchOf(branch: string | null): string | null {
  if (!branch || branch.length < 3) {
    return null
  }
  return GENERIC_BRANCHES.has(branch.toLowerCase()) ? null : branch
}

export function toWorktreeParticipant(bot: Bot): BotWorktreeParticipant {
  return {
    id: bot.id,
    hostId: bot.hostId,
    name: bot.name,
    agent: bot.agent,
    avatar: bot.avatar,
    ...(bot.avatarColor !== undefined ? { avatarColor: bot.avatarColor } : {}),
    ...(bot.avatarOutfit !== undefined ? { avatarOutfit: bot.avatarOutfit } : {}),
    ...(bot.title ? { title: bot.title } : {}),
    ...(bot.isProjectManager ? { isProjectManager: true } : {})
  }
}

export function buildCodeMatchers(codes: readonly string[]): { code: string; re: RegExp }[] {
  return [...new Set(codes)].map((code) => {
    const hashNum = /^#(\d+)$/.exec(code.trim())
    const re = hashNum
      ? new RegExp(`(?<![A-Za-z0-9#])#${hashNum[1]}(?![0-9])`, 'i')
      : new RegExp(
          `(?<![A-Za-z0-9])${code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9])`,
          'i'
        )
    return { code, re }
  })
}

function matchedCodesIn(text: string, codeMatchers: { code: string; re: RegExp }[]): string[] {
  return text ? codeMatchers.filter(({ re }) => re.test(text)).map(({ code }) => code) : []
}

export function textMatchesWorktree(
  text: string,
  codeMatchers: { code: string; re: RegExp }[],
  specificBranch: string | null,
  normalizedPath: string,
  worktreeId: string
): boolean {
  if (!text) {
    return false
  }
  if (matchedCodesIn(text, codeMatchers).length > 0) {
    return true
  }
  const lower = text.toLowerCase()
  if (specificBranch && lower.includes(specificBranch.toLowerCase())) {
    return true
  }
  if (normalizedPath && lower.includes(normalizedPath.toLowerCase())) {
    return true
  }
  return lower.includes(worktreeId.toLowerCase())
}

export function approvalSearchText(approval: BotApprovalRecord): string {
  const parts = [approval.title, approval.summary]
  const payload = approval.payload
  if (payload.kind === 'create_group_task') {
    parts.push(payload.code ?? '', payload.branch ?? '', payload.title, payload.description ?? '')
  } else if (payload.kind === 'delegate_handoff') {
    parts.push(payload.subject ?? '', payload.body)
  } else if (payload.kind === 'decision') {
    parts.push(payload.question, payload.recommendation ?? '')
  } else if (payload.kind === 'add_group_members') {
    parts.push(payload.reason ?? '')
  }
  return parts.filter(Boolean).join('\n')
}

export function approvalMatchesTaskMeta(
  approval: BotApprovalRecord,
  taskCodeSet: ReadonlySet<string>,
  specificBranch: string | null
): boolean {
  if (approval.payload.kind !== 'create_group_task') {
    return false
  }
  if (approval.payload.code && taskCodeSet.has(approval.payload.code.toUpperCase())) {
    return true
  }
  const payloadBranch = normalizeWorktreeBranch(approval.payload.branch)
  return Boolean(
    specificBranch && payloadBranch && payloadBranch.toLowerCase() === specificBranch.toLowerCase()
  )
}

export function mapWorktreeGroupMessage(
  group: BotGroup,
  message: BotGroupMessage,
  botById: ReadonlyMap<string, BotWorktreeParticipant>,
  codeMatchers: { code: string; re: RegExp }[],
  specificBranch: string | null,
  normalizedPath: string,
  worktreeId: string,
  matchedApprovalIds: ReadonlySet<string>
): BotWorktreeGroupMessage | null {
  const turnReplies: BotWorktreeGroupTurnReply[] = []
  for (const turn of message.turns) {
    const reply = botGroupTurnReplyText(turn.reply, turn.answer)
    if (reply) {
      turnReplies.push({
        botId: turn.botId,
        botName: turn.botName,
        agent: turn.agent,
        avatar: turn.avatar,
        text: reply
      })
    }
  }
  const combinedText = [message.text, ...turnReplies.map((t) => t.text)].join('\n')
  const noticeMatch =
    message.approvalNotice !== undefined &&
    matchedApprovalIds.has(message.approvalNotice.approvalId)
  if (
    !noticeMatch &&
    !textMatchesWorktree(combinedText, codeMatchers, specificBranch, normalizedPath, worktreeId)
  ) {
    return null
  }
  const matchedTaskCodes = matchedCodesIn(combinedText, codeMatchers)
  const authorBot = message.author.kind === 'bot' ? botById.get(message.author.id) : undefined
  return {
    id: message.id,
    groupId: group.id,
    groupName: group.name,
    sequence: message.sequence,
    createdAt: message.createdAt,
    authorKind: message.author.kind,
    ...(message.author.kind === 'bot' ? { authorId: message.author.id } : {}),
    authorName: message.author.kind === 'bot' ? message.author.name : 'Owner',
    ...(authorBot ? { authorAgent: authorBot.agent, authorAvatar: authorBot.avatar } : {}),
    text: message.text,
    matchedTaskCodes,
    ...(message.approvalNotice ? { approvalDecision: message.approvalNotice.decision } : {}),
    ...(turnReplies.length > 0 ? { turnReplies } : {})
  }
}

export function worktreeSessionStatusOf(
  lastTurn: AgentSessionRecord['lastTurn']
): BotWorktreeAgentSession['status'] {
  if (!lastTurn) {
    return 'idle'
  }
  if (lastTurn.state === 'open') {
    return 'running'
  }
  if (lastTurn.outcome === 'failure' || lastTurn.outcome === 'interruption') {
    return 'error'
  }
  return 'idle'
}
