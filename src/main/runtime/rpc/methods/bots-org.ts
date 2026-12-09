import { BotDelegationsRecent } from '../../../../shared/rpc-contract/bots-params'
import { listRecentBotDelegations } from '../../../bots/bot-org-sync'
import { defineMethod, notShared } from '../core'

export const BOT_ORG_METHODS = [
  defineMethod({
    name: 'bots.delegations.recent',
    ...notShared('workspace'),
    params: BotDelegationsRecent,
    handler: async (params, { runtime }) => ({
      delegations: listRecentBotDelegations(
        runtime.getOrchestrationDb(),
        runtime.bots.list(),
        params.limit
      )
    })
  })
]
