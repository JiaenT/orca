import type { AgentSessionRecord } from '../../shared/agent-session/lifecycle/agent-session-record'
import type { BotDelegationSummary } from '../../shared/bot-types'
import { botOfHomeWorkspace } from '../../shared/bots/bot-homes'
import type {
  BotWorktreeAgentSession,
  BotWorktreeCandidateGroup,
  BotWorktreeGroupMessage,
  BotWorktreeParticipant,
  BotWorktreeWorkbenchInput,
  BotWorktreeWorkbenchSnapshot
} from '../../shared/bots/bot-worktree-workbench'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { readAgentSessionRecordStore } from '../runtime/orchestration/addressing/session-lineage/structured-session-lineage'
import { listBotApprovals } from './bot-approvals-store'
import { runtimeBotGroups } from './bot-group-runtime'
import { listRecentBotDelegations } from './bot-org-sync'
import { readWorktreeLinkedItems } from './bot-worktree-workbench-items'
import {
  approvalMatchesTaskMeta,
  approvalSearchText,
  buildCodeMatchers,
  mapWorktreeGroupMessage,
  normalizeWorktreeBranch,
  normalizeWorktreePath,
  specificWorktreeBranchOf,
  textMatchesWorktree,
  toWorktreeParticipant,
  worktreeSessionStatusOf
} from './bot-worktree-workbench-matchers'

const MAX_GROUP_MESSAGES = 30
const MAX_SESSIONS = 30
const MAX_APPROVALS = 20
const MAX_DELEGATIONS = 20

export { normalizeWorktreePath }

type SessionLike = Pick<
  AgentSessionRecord,
  | 'sessionId'
  | 'location'
  | 'provider'
  | 'conversationName'
  | 'providerConversationTitle'
  | 'lastTurn'
  | 'launchDirectory'
  | 'updatedAt'
  | 'createdAt'
>

/** Builds a strictly worktree-scoped collaboration snapshot without leaking unrelated global sessions. */
export async function buildBotWorktreeWorkbench(
  runtime: OrcaRuntimeService,
  params: BotWorktreeWorkbenchInput,
  options?: {
    botsRoot?: string
    sessionRecords?: readonly SessionLike[]
  }
): Promise<BotWorktreeWorkbenchSnapshot> {
  const botsRoot = options?.botsRoot
  const normalizedPath = normalizeWorktreePath(params.worktreePath)
  const branch = normalizeWorktreeBranch(params.branch)
  const specificBranch = specificWorktreeBranchOf(branch)

  const allBots = runtime.bots.list()
  const botById = new Map<string, BotWorktreeParticipant>(
    allBots.map((bot) => [bot.id, toWorktreeParticipant(bot)])
  )
  const groupRuntime = runtimeBotGroups(runtime)
  const groups = groupRuntime.store.list()

  const candidateGroups: BotWorktreeCandidateGroup[] = groups
    .map((group) => ({
      id: group.id,
      name: group.name,
      revision: group.revision,
      repoMatched: Boolean(params.repoId && group.projectRepoIds?.includes(params.repoId)),
      members: group.members.flatMap((member) => {
        const participant = botById.get(member.botId)
        return participant ? [participant] : []
      })
    }))
    .sort((a, b) => {
      if (a.repoMatched !== b.repoMatched) {
        return a.repoMatched ? -1 : 1
      }
      return a.name.localeCompare(b.name)
    })

  const records = options?.sessionRecords ?? readAgentSessionRecordStore()?.listRecords() ?? []
  const matchingWorktreeSessionIds = new Set<string>()
  for (const record of records) {
    const launchNormalized = record.launchDirectory
      ? normalizeWorktreePath(record.launchDirectory)
      : ''
    if (
      record.location.workspaceId === params.worktreeId ||
      (Boolean(normalizedPath) && launchNormalized === normalizedPath)
    ) {
      matchingWorktreeSessionIds.add(record.sessionId)
    }
  }

  const linkedTasks = await readWorktreeLinkedItems(
    runtime,
    groups,
    botById,
    matchingWorktreeSessionIds,
    specificBranch,
    normalizedPath,
    params.worktreeId
  )

  const codeMatchers = buildCodeMatchers(linkedTasks.map((entry) => entry.item.code))
  const taskCodeSet = new Set(linkedTasks.map((entry) => entry.item.code.toUpperCase()))
  const linkedGroups = [
    ...new Set([
      ...linkedTasks.flatMap((entry) => (entry.groupId ? [entry.groupId] : [])),
      ...candidateGroups.filter((group) => group.repoMatched).map((group) => group.id)
    ])
  ]
  const linkedGroupSet = new Set(linkedGroups)

  const approvalList = await listBotApprovals({ status: 'all', limit: 100 }, botsRoot)
  const approvals = approvalList.approvals
    .filter((approval) => {
      if (linkedGroupSet.size > 0 && approval.groupId && !linkedGroupSet.has(approval.groupId)) {
        return false
      }
      if (approvalMatchesTaskMeta(approval, taskCodeSet, specificBranch)) {
        return true
      }
      if (linkedGroupSet.size === 0 && !specificBranch && codeMatchers.length === 0) {
        return false
      }
      return textMatchesWorktree(
        approvalSearchText(approval),
        codeMatchers,
        specificBranch,
        normalizedPath,
        params.worktreeId
      )
    })
    .slice(0, MAX_APPROVALS)
  const matchedApprovalIds = new Set(approvals.map((entry) => entry.id))

  const groupById = new Map(groups.map((group) => [group.id, group]))
  const groupMessages: BotWorktreeGroupMessage[] = []
  for (const groupId of linkedGroups) {
    const group = groupById.get(groupId)
    if (!group) {
      continue
    }
    for (const msg of groupRuntime.store.messages(groupId, 120)) {
      const mapped = mapWorktreeGroupMessage(
        group,
        msg,
        botById,
        codeMatchers,
        specificBranch,
        normalizedPath,
        params.worktreeId,
        matchedApprovalIds
      )
      if (mapped) {
        groupMessages.push(mapped)
      }
    }
  }
  groupMessages.sort((a, b) => b.createdAt - a.createdAt || b.sequence - a.sequence)

  let rawDelegations: BotDelegationSummary[] = []
  try {
    if (typeof runtime.getOrchestrationDb === 'function') {
      rawDelegations = listRecentBotDelegations(runtime.getOrchestrationDb(), allBots, 40)
    }
  } catch {
    rawDelegations = []
  }
  const delegations = rawDelegations
    .filter((item) =>
      codeMatchers.length > 0 || specificBranch
        ? textMatchesWorktree(
            item.subject,
            codeMatchers,
            specificBranch,
            normalizedPath,
            params.worktreeId
          )
        : Boolean(
            normalizedPath && item.subject.toLowerCase().includes(normalizedPath.toLowerCase())
          )
    )
    .slice(0, MAX_DELEGATIONS)

  const sessions: BotWorktreeAgentSession[] = []
  for (const record of records) {
    if (!matchingWorktreeSessionIds.has(record.sessionId)) {
      continue
    }
    const groupRoom = groupRuntime.store.memberOf(record.sessionId)
    const homeBot = botOfHomeWorkspace(allBots, record.location.workspaceId)
    const resolvedBot = groupRoom
      ? (botById.get(groupRoom.member.botId) ?? null)
      : homeBot
        ? (botById.get(homeBot.id) ?? null)
        : null
    sessions.push({
      sessionId: record.sessionId,
      workspaceId: record.location.workspaceId,
      executionHostId: record.location.executionHostId,
      provider: record.provider,
      title: record.conversationName ?? record.providerConversationTitle?.title ?? null,
      bot: resolvedBot,
      status: worktreeSessionStatusOf(record.lastTurn),
      ...(record.lastTurn?.prompt ? { lastPrompt: record.lastTurn.prompt } : {}),
      ...(record.lastTurn?.reply ? { lastReply: record.lastTurn.reply } : {}),
      updatedAt: record.updatedAt,
      createdAt: record.createdAt
    })
  }
  sessions.sort((a, b) => b.updatedAt - a.updatedAt)

  return {
    worktreeId: params.worktreeId,
    worktreePath: params.worktreePath,
    branch,
    linkedTasks,
    candidateGroups,
    groupMessages: groupMessages.slice(0, MAX_GROUP_MESSAGES),
    sessions: sessions.slice(0, MAX_SESSIONS),
    approvals,
    delegations
  }
}
