import { BotWorktreeWorkbenchParams } from '../../../../shared/bots/bot-worktree-workbench'
import { buildBotWorktreeWorkbench } from '../../../bots/bot-worktree-workbench'
import { defineMethod, notShared } from '../core'
import { ownerOnly } from './bots-caller-gates'

/** Owner-only RPC methods backing the per-worktree collaboration workbench. */
export const BOT_WORKTREE_WORKBENCH_METHODS = [
  defineMethod({
    name: 'bots.worktree.workbench',
    ...notShared('workspace'),
    params: BotWorktreeWorkbenchParams,
    handler: async (params, context) => {
      ownerOnly(context, 'Only the human owner can read the worktree workbench.')
      context.runtime.bots.assertEnabled()
      return buildBotWorktreeWorkbench(context.runtime, params)
    }
  })
]
