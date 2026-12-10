import { randomUUID } from 'node:crypto'
import {
  getRepoExecutionHostIdOrDefault,
  LOCAL_EXECUTION_HOST_ID
} from '../../shared/execution-host/execution-host'
import { botMessageBody } from '../bots/bot-chat-delivery'
import { runtimeBotGroups } from '../bots/bot-group-runtime'
import { botStartOptions } from '../bots/bot-start-options'
import { botStructuredHost } from '../bots/bot-structured-host'
import { supportedStructuredSeedOptions } from '../runtime/agent-session/installation/structured-agent-runtime-metadata'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { readAgentSessionRecordStore } from '../runtime/orchestration/addressing/session-lineage/structured-session-lineage'
import { mintAgentSessionOperationId } from '../runtime/orchestration/mailbox/structured-pointer/structured-pointer-operation-id'
import { createBackgroundStructuredAgentSession } from '../runtime/rpc/methods/structured-agent-session-create-background'
import { readWorktreeDiffStats } from './opc-issue-diff-stats'
import type { OpcIssueAutomationDeps } from './opc-issue-worktree-dispatch'

/** Creates production automation dependencies wired to Orca's local runtime. */
export function createRuntimeOpcIssueAutomationDeps(
  runtime: OrcaRuntimeService
): OpcIssueAutomationDeps {
  return {
    listRepos: () => runtime.listRepos(),
    listBots: () => runtime.bots.list(),
    findWorktreeById: async (worktreeId) => {
      try {
        return await runtime.showManagedWorktree(worktreeId)
      } catch {
        return null
      }
    },
    listRepoWorktrees: async (repoId) => {
      try {
        const listed = await runtime.listManagedWorktrees(repoId)
        return listed.worktrees
      } catch {
        return []
      }
    },
    createWorktree: async ({ repoId, name, branch, displayName }) => {
      const repo = runtime.listRepos().find((entry) => entry.id === repoId)
      const result = await runtime.createManagedWorktree({
        repoSelector: {
          selector: repoId,
          hostId: getRepoExecutionHostIdOrDefault(repo, LOCAL_EXECUTION_HOST_ID)
        },
        name,
        branchNameOverride: branch,
        displayName,
        activate: false,
        setupDecision: 'inherit'
      })
      return result.worktree
    },
    dispatchAgentInWorktree: async ({ issue, bot, worktree, prompt }) => {
      const sessionId = randomUUID()
      const runId = randomUUID()
      const settings = () => runtime.requireStore().getSettings()
      const saved = botStartOptions(settings, bot, true)
      const launch = supportedStructuredSeedOptions(bot.agent, saved)
      const host = botStructuredHost(runtime)
      const created = await createBackgroundStructuredAgentSession({
        runtime,
        ensureHost: host,
        caller: { callerKey: `opc-issue:${issue.id}` },
        envelope: {
          sessionId,
          clientOperationId: mintAgentSessionOperationId(Date.now()),
          expectedRuntimeFence: null,
          payloadFingerprint: ''
        },
        worktree: worktree.worktreeId,
        agent: bot.agent,
        ...(Object.keys(launch).length > 0
          ? { optionsMode: 'replace-model-selection' as const, options: launch }
          : {}),
        firstMessage: {
          clientMessageId: runId,
          body: botMessageBody(prompt)
        },
        userConversationName: `${issue.id} ${issue.title}`.trim(),
        atRest: true,
        activate: false
      })
      if (!created.ok) {
        throw new Error(created.refusal.message || created.refusal.code || 'agent_session_refused')
      }
      return { runId, sessionId, agentName: bot.name }
    },
    readWorktreeDiffStats,
    readSessionLastReply: (sessionId) =>
      readAgentSessionRecordStore()?.getRecord(sessionId)?.lastTurn?.reply ?? undefined,
    notifyChanged: () => {
      runtime.notifyBotsChanged({ kinds: ['opcIssues', 'approvals'] })
    }
  }
}

export function listLegacyBotGroupsForMigration(runtime: OrcaRuntimeService) {
  try {
    return runtimeBotGroups(runtime).store.list()
  } catch {
    return []
  }
}
