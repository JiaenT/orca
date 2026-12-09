import {
  BotGroupTaskCreate,
  BotGroupTaskDelete,
  BotGroupTaskUpdate,
  BotGroupTasksList
} from '../../../../shared/bots/bot-group'
import { runtimeBotGroups } from '../../../bots/bot-group-runtime'
import {
  createGroupTask,
  deleteGroupTask,
  listGroupTasks,
  updateGroupTask
} from '../../../bots/bot-group-tasks-store'
import { defineMethod, type RpcContext } from '../core'

function assertOwner(context: Pick<RpcContext, 'caller'>): void {
  if (context.caller?.kind === 'desktop' || context.caller?.kind === 'paired-device') {
    return
  }
  throw new Error(
    'Use the group chat as its human owner. Bots use the explicit question or handoff action.'
  )
}

export const BOT_GROUP_TASK_METHODS = [
  defineMethod({
    name: 'bots.groups.tasks.list',
    permission: 'workspace',
    share: 'not-shared',
    params: BotGroupTasksList,
    handler: async (params, context) => {
      assertOwner(context)
      context.runtime.bots.assertEnabled()
      return listGroupTasks(runtimeBotGroups(context.runtime), params.groupId)
    }
  }),
  defineMethod({
    name: 'bots.groups.tasks.create',
    permission: 'workspace',
    share: 'not-shared',
    params: BotGroupTaskCreate,
    handler: async (params, context) => {
      assertOwner(context)
      context.runtime.bots.assertEnabled()
      return createGroupTask(runtimeBotGroups(context.runtime), params)
    }
  }),
  defineMethod({
    name: 'bots.groups.tasks.update',
    permission: 'workspace',
    share: 'not-shared',
    params: BotGroupTaskUpdate,
    handler: async (params, context) => {
      assertOwner(context)
      context.runtime.bots.assertEnabled()
      return updateGroupTask(runtimeBotGroups(context.runtime), params)
    }
  }),
  defineMethod({
    name: 'bots.groups.tasks.delete',
    permission: 'workspace',
    share: 'not-shared',
    params: BotGroupTaskDelete,
    handler: async (params, context) => {
      assertOwner(context)
      context.runtime.bots.assertEnabled()
      return deleteGroupTask(runtimeBotGroups(context.runtime), params)
    }
  })
]
