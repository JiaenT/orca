import {
  BOT_APPROVAL_SUMMARY_MAX,
  BOT_APPROVAL_TITLE_MAX,
  BotPmoAddMembersParams,
  BotPmoBriefReadParams,
  BotPmoBriefWriteParams,
  BotPmoTaskCreateParams,
  BotPmoTaskUpdateParams,
  effectiveBotGroupPmoApprovalMode
} from '../../../../shared/bots/bot-group'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import { createBotApproval } from '../../../bots/bot-approvals-store'
import { runtimeBotGroups } from '../../../bots/bot-group-runtime'
import { createGroupTask, updateGroupTask } from '../../../bots/bot-group-tasks-store'
import { defineMethod, InvalidArgumentError, notShared } from '../core'
import {
  assertGroupPmoCaller,
  clipApprovalText,
  resolveApprovalCallingBot
} from './bots-approvals-caller'

/** Deterministic RPC methods restricted to a project room's assigned PMO (plus member brief reads). */
export const BOT_PMO_METHODS = [
  defineMethod({
    name: 'bots.pmo.brief.read',
    ...notShared('workspace'),
    params: BotPmoBriefReadParams,
    handler: async (params, context) => {
      context.runtime.bots.assertEnabled()
      const groups = runtimeBotGroups(context.runtime)
      const group = groups.store.get(params.groupId)
      const callerBot = resolveApprovalCallingBot(params.callerSessionId, context)
      if (!callerBot) {
        if (context.caller?.kind === 'desktop' || context.caller?.kind === 'paired-device') {
          return groups.readBrief(params.groupId)
        }
        throw new InvalidArgumentError('bot_pmo_forbidden')
      }
      if (!group.members.some((member) => member.botId === callerBot.id)) {
        throw new InvalidArgumentError('bot_pmo_forbidden')
      }
      return groups.readBrief(params.groupId)
    }
  }),
  defineMethod({
    name: 'bots.pmo.brief.write',
    ...notShared('workspace'),
    params: BotPmoBriefWriteParams,
    handler: async (params, context) => {
      const { groups } = assertGroupPmoCaller(params.groupId, params.callerSessionId, context)
      return groups.writeBrief(params.groupId, params.content)
    }
  }),
  defineMethod({
    name: 'bots.pmo.addMembers',
    ...notShared('workspace'),
    params: BotPmoAddMembersParams,
    handler: async (params, context) => {
      const { groups, group, callerBot } = assertGroupPmoCaller(
        params.groupId,
        params.callerSessionId,
        context
      )
      const allBots = context.runtime.bots.list()
      const requestedUnique = [...new Set(params.botIds)]
      for (const id of requestedUnique) {
        const match = allBots.find((bot) => bot.id === id)
        if (!match || match.hostId !== LOCAL_EXECUTION_HOST_ID) {
          throw new InvalidArgumentError('bot_not_found')
        }
      }
      const existingIds = group.members.map((member) => member.botId)
      const newIds = requestedUnique.filter((id) => !existingIds.includes(id))
      const mode = effectiveBotGroupPmoApprovalMode(group)
      if (newIds.length === 0) {
        return { mode, executed: true, alreadyMembers: true, group }
      }
      if (mode === 'auto') {
        const updated = await groups.update({
          groupId: group.id,
          revision: group.revision,
          botIds: [...existingIds, ...newIds]
        })
        return { mode, executed: true, group: updated }
      }
      const names = newIds.map((id) => allBots.find((bot) => bot.id === id)?.name ?? id)
      const approval = await createBotApproval({
        kind: 'add_group_members',
        title: clipApprovalText(`Add ${names.join(', ')} to ${group.name}`, BOT_APPROVAL_TITLE_MAX),
        summary: clipApprovalText(
          params.reason?.trim() ||
            `${callerBot.name} requested adding ${names.join(', ')} to ${group.name}.`,
          BOT_APPROVAL_SUMMARY_MAX
        ),
        requesterBotId: callerBot.id,
        requesterBotName: callerBot.name,
        groupId: group.id,
        groupName: group.name,
        payload: {
          kind: 'add_group_members',
          groupId: group.id,
          botIds: newIds,
          ...(params.reason?.trim() ? { reason: params.reason.trim() } : {})
        }
      })
      context.runtime.notifyBotApprovalsChanged?.()
      return { mode, queued: true, approval }
    }
  }),
  defineMethod({
    name: 'bots.pmo.task.create',
    ...notShared('workspace'),
    params: BotPmoTaskCreateParams,
    handler: async (params, context) => {
      const { groups, group, callerBot } = assertGroupPmoCaller(
        params.groupId,
        params.callerSessionId,
        context
      )
      const mode = effectiveBotGroupPmoApprovalMode(group)
      if (mode === 'auto') {
        const result = await createGroupTask(groups, {
          groupId: group.id,
          ...(params.code ? { code: params.code } : {}),
          title: params.title,
          ...(params.description ? { description: params.description } : {}),
          status: params.status ?? 'todo',
          assigneeBotId: params.assigneeBotId ?? null,
          repoId: params.repoId ?? null,
          branch: params.branch ?? null
        })
        return { mode, executed: true, task: result.task }
      }
      const assigneeName = params.assigneeBotId
        ? context.runtime.bots.list().find((bot) => bot.id === params.assigneeBotId)?.name
        : undefined
      const summaryParts = [
        params.description?.trim(),
        assigneeName ? `Assignee: ${assigneeName}` : null,
        params.branch ? `Branch: ${params.branch}` : null
      ].filter(Boolean)
      const approval = await createBotApproval({
        kind: 'create_group_task',
        title: clipApprovalText(
          `Create task${params.code ? ` [${params.code}]` : ''}: ${params.title}`,
          BOT_APPROVAL_TITLE_MAX
        ),
        summary: clipApprovalText(
          summaryParts.join('\n') || `${callerBot.name} proposed creating "${params.title}".`,
          BOT_APPROVAL_SUMMARY_MAX
        ),
        requesterBotId: callerBot.id,
        requesterBotName: callerBot.name,
        groupId: group.id,
        groupName: group.name,
        payload: {
          kind: 'create_group_task',
          groupId: group.id,
          ...(params.code ? { code: params.code } : {}),
          title: params.title,
          ...(params.description ? { description: params.description } : {}),
          ...(params.status ? { status: params.status } : {}),
          ...(params.assigneeBotId !== undefined ? { assigneeBotId: params.assigneeBotId } : {}),
          ...(params.repoId !== undefined ? { repoId: params.repoId } : {}),
          ...(params.branch !== undefined ? { branch: params.branch } : {})
        }
      })
      context.runtime.notifyBotApprovalsChanged?.()
      return { mode, queued: true, approval }
    }
  }),
  defineMethod({
    name: 'bots.pmo.task.update',
    ...notShared('workspace'),
    params: BotPmoTaskUpdateParams,
    handler: async (params, context) => {
      const { groups, group } = assertGroupPmoCaller(
        params.groupId,
        params.callerSessionId,
        context
      )
      const result = await updateGroupTask(groups, {
        groupId: group.id,
        taskId: params.taskId,
        ...(params.code !== undefined ? { code: params.code } : {}),
        ...(params.title !== undefined ? { title: params.title } : {}),
        ...(params.description !== undefined ? { description: params.description } : {}),
        ...(params.status !== undefined ? { status: params.status } : {}),
        ...(params.assigneeBotId !== undefined ? { assigneeBotId: params.assigneeBotId } : {}),
        ...(params.repoId !== undefined ? { repoId: params.repoId } : {}),
        ...(params.branch !== undefined ? { branch: params.branch } : {})
      })
      return { task: result.task }
    }
  })
]
