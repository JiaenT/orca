import { BotDelete } from '../../../../shared/rpc-contract/bots-params'
import { composioSetupHomes } from '../../../composio/composio-setup-homes'
import { googleSetupRuns } from '../../../google/google-setup-runs'
import { refuseUnsavedFolderDrafts } from '../../repositories/folder-workspace-deletion'
import { defineMethod, notShared } from '../core'
import { composioBotsOf } from './bots-composio'
import { releaseDeletedBotLinks } from './bots-home-release'
import { forgetDeletedBotTools } from './bots-tools'
import { dropUnreadBotRequests } from './orchestration/messaging/bot-request-outcome'

export const BOT_DELETE_METHOD = defineMethod({
  name: 'bots.delete',
  ...notShared('workspace'),
  params: BotDelete,
  handler: async (params, { runtime }) => {
    const bot = runtime.bots.list().find((entry) => entry.id === params.botId)
    if (bot) {
      // Before anything goes: its home's purge would drop unsaved editor text, as on the desktop.
      refuseUnsavedFolderDrafts(runtime.requireStore(), bot.folderWorkspaceId)
      // Listed first so a crash mid-delete still cleans up; nothing goes while the bot is here.
      await composioBotsOf(runtime).willDelete(bot.id)
      await forgetDeletedBotTools(runtime, bot)
    }
    const deleted = await runtime.bots.delete(params)
    if (bot) {
      releaseDeletedBotLinks(runtime, bot)
      await composioBotsOf(runtime).forget(bot.id)
    }
    await dropUnreadBotRequests(runtime, params.botId, 'deleted')
    googleSetupRuns().forget(params.botId)
    await composioSetupHomes().forget(params.botId)
    return deleted
  }
})
