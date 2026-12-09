import {
  BOT_APPROVAL_SUMMARY_MAX,
  BOT_APPROVAL_TITLE_MAX,
  BotApprovalCreateParams,
  BotApprovalResolveParams,
  BotApprovalsListParams,
  BotInboxNeedsYouParams,
  type BotInboxNeedsYouItem
} from '../../../../shared/bots/bot-group'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import { resolveBotApproval } from '../../../bots/bot-approvals-executor'
import { createBotApproval, listBotApprovals } from '../../../bots/bot-approvals-store'
import { defineMethod, InvalidArgumentError, notShared } from '../core'
import {
  clipApprovalText,
  groupNameOrUndefined,
  resolveApprovalCallingBot
} from './bots-approvals-caller'
import { ownerOnly } from './bots-caller-gates'
import { ownerViews } from './bots-items-owner-reads'

export const BOT_APPROVAL_METHODS = [
  defineMethod({
    name: 'bots.approvals.list',
    ...notShared('workspace'),
    params: BotApprovalsListParams,
    handler: async (params, { runtime }) =>
      runtime.bots.enabled() ? listBotApprovals(params) : { approvals: [], pendingCount: 0 }
  }),
  defineMethod({
    name: 'bots.approvals.create',
    ...notShared('workspace'),
    params: BotApprovalCreateParams,
    handler: async (params, context) => {
      context.runtime.bots.assertEnabled()
      const callerBot = resolveApprovalCallingBot(params.callerSessionId, context)
      const delegateFromBotId =
        params.payload.kind === 'delegate_handoff' ? params.payload.fromBotId : null
      const fallbackBot =
        !callerBot && delegateFromBotId
          ? (context.runtime.bots.list().find((entry) => entry.id === delegateFromBotId) ?? null)
          : null
      const actor = callerBot ?? fallbackBot
      if (!actor && context.caller?.kind !== 'desktop') {
        throw new InvalidArgumentError(
          'Run this from an Agent chat so Orca knows who is requesting approval.'
        )
      }
      const groupId = params.payload.groupId
      const groupName = groupNameOrUndefined(context.runtime, groupId)
      const approval = await createBotApproval({
        kind: params.payload.kind,
        title: clipApprovalText(params.title, BOT_APPROVAL_TITLE_MAX),
        summary: clipApprovalText(params.summary, BOT_APPROVAL_SUMMARY_MAX),
        requesterBotId: actor?.id ?? 'owner',
        requesterBotName: actor?.name ?? 'Owner',
        ...(groupId ? { groupId } : {}),
        ...(groupName ? { groupName } : {}),
        payload: params.payload
      })
      context.runtime.notifyBotApprovalsChanged?.()
      return { approval }
    }
  }),
  defineMethod({
    name: 'bots.approvals.resolve',
    ...notShared('workspace'),
    params: BotApprovalResolveParams,
    handler: async (params, context) => {
      ownerOnly(context, 'Only the human owner can resolve Inbox approvals.')
      context.runtime.bots.assertEnabled()
      const approval = await resolveBotApproval(context.runtime, params)
      return { approval }
    }
  }),
  defineMethod({
    name: 'bots.inbox.needsYou',
    ...notShared('workspace'),
    params: BotInboxNeedsYouParams,
    handler: async (params, context) => {
      ownerOnly(context, 'Only the human owner can read the global Inbox.')
      if (!context.runtime.bots.enabled()) {
        const empty: BotInboxNeedsYouItem[] = []
        return { items: empty, totalCount: 0 }
      }
      const store = context.runtime.botItems.store()
      const localBots = context.runtime.bots
        .list()
        .filter((bot) => bot.hostId === LOCAL_EXECUTION_HOST_ID)
      const perBot = await Promise.all(
        localBots.map(async (bot) => {
          const res = await store.list({
            botId: bot.id,
            statuses: ['needs_you'],
            limit: 100
          })
          if (res.items.length === 0) {
            const none: BotInboxNeedsYouItem[] = []
            return none
          }
          const views = await ownerViews(context, bot.id, res.items, true)
          return views.map((item): BotInboxNeedsYouItem => ({
            botId: bot.id,
            botName: bot.name,
            ...(bot.title ? { botTitle: bot.title } : {}),
            ...(bot.isProjectManager ? { botIsProjectManager: true } : {}),
            botAgent: bot.agent,
            botAvatar: bot.avatar,
            hostId: bot.hostId,
            item
          }))
        })
      )
      const sorted = perBot.flat().sort((a, b) => b.item.lastActivityAt - a.item.lastActivityAt)
      const totalCount = sorted.length
      const limit = params.limit ?? totalCount
      return { items: sorted.slice(0, limit), totalCount }
    }
  })
]
