import {
  OpcIssueAddCommentParams,
  OpcIssueAgentReportParams,
  OpcIssueCreateParams,
  OpcIssueDeleteParams,
  OpcIssueDiffPreviewParams,
  OpcIssueUpdateParams,
  OpcIssuesListParams
} from '../../../../shared/opc/opc-issue-rpc-schemas'
import type { OpcIssueActor } from '../../../../shared/opc/opc-issue-types'
import {
  addOpcIssueCommentWithContinuation,
  createOpcIssueWithAutomation,
  createRuntimeOpcIssueAutomationDeps,
  getOpcIssueDiffPreview,
  listLegacyBotGroupsForMigration,
  reportOpcIssueAgentOutcome,
  updateOpcIssueWithAutomation
} from '../../../opc/opc-issue-automation'
import { deleteOpcIssue, listOpcIssues } from '../../../opc/opc-issues-store'
import { defineMethod, notShared, type RpcContext } from '../core'
import { ownerOnly } from './bots-caller-gates'

/**
 * Derives the authoritative actor from the RPC caller so an agent/worker session
 * can NEVER spoof `actor: 'human'` to bypass the Hard Human Gate.
 */
export function resolveOpcIssueActor(
  context: Pick<RpcContext, 'caller'>,
  requestedActor?: OpcIssueActor
): OpcIssueActor {
  const isHumanOwnerCaller =
    context.caller?.kind === 'desktop' ||
    (context.caller?.kind === 'paired-device' && !context.caller.agent)
  if (!isHumanOwnerCaller) {
    return 'agent'
  }
  return requestedActor ?? 'human'
}

export const OPC_ISSUE_METHODS = [
  defineMethod({
    name: 'opc.issues.list',
    ...notShared('workspace'),
    params: OpcIssuesListParams,
    handler: async (params, { runtime }) =>
      listOpcIssues({
        projectId: params.projectId,
        assigneeId: params.assigneeId,
        needsHumanOnly: params.needsHumanOnly,
        legacyGroups: runtime.bots.enabled() ? listLegacyBotGroupsForMigration(runtime) : undefined
      })
  }),
  defineMethod({
    name: 'opc.issues.create',
    ...notShared('workspace'),
    params: OpcIssueCreateParams,
    handler: async (params, context) => {
      const actor = resolveOpcIssueActor(context, params.actor)
      const deps = createRuntimeOpcIssueAutomationDeps(context.runtime)
      return createOpcIssueWithAutomation(deps, params, actor)
    }
  }),
  defineMethod({
    name: 'opc.issues.update',
    ...notShared('workspace'),
    params: OpcIssueUpdateParams,
    handler: async (params, context) => {
      const actor = resolveOpcIssueActor(context, params.actor)
      const deps = createRuntimeOpcIssueAutomationDeps(context.runtime)
      return updateOpcIssueWithAutomation(deps, params, actor)
    }
  }),
  defineMethod({
    name: 'opc.issues.addComment',
    ...notShared('workspace'),
    params: OpcIssueAddCommentParams,
    handler: async (params, context) => {
      const actor = resolveOpcIssueActor(context, params.actor)
      const deps = createRuntimeOpcIssueAutomationDeps(context.runtime)
      return addOpcIssueCommentWithContinuation(deps, params, actor)
    }
  }),
  defineMethod({
    name: 'opc.issues.getDiffPreview',
    ...notShared('workspace'),
    params: OpcIssueDiffPreviewParams,
    handler: async (params, context) => {
      const deps = createRuntimeOpcIssueAutomationDeps(context.runtime)
      return getOpcIssueDiffPreview(deps, params.issueId, params.maxLines)
    }
  }),
  defineMethod({
    name: 'opc.issues.delete',
    ...notShared('workspace'),
    params: OpcIssueDeleteParams,
    handler: async (params, context) => {
      ownerOnly(context, 'Only the human owner can delete OPC tasks.')
      const result = await deleteOpcIssue(params.issueId)
      if (result.deleted) {
        context.runtime.notifyBotsChanged({ kinds: ['opcIssues', 'approvals'] })
      }
      return result
    }
  }),
  defineMethod({
    name: 'opc.issues.report',
    ...notShared('workspace'),
    params: OpcIssueAgentReportParams,
    handler: async (params, context) => {
      const deps = createRuntimeOpcIssueAutomationDeps(context.runtime)
      return reportOpcIssueAgentOutcome(deps, params)
    }
  })
] as const
