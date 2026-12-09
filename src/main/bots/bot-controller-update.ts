import type { Bot } from '../../shared/bot-types'
import { buildBotOrgInstructionsSection } from '../../shared/bots/bot-org'
import { stampBotLinkOwners } from '../../shared/bot-link-owners'
import { applyBotUpdates } from '../../shared/rpc-contract/bots-params'
import { botForManualPicture, knownBotPicture, readBotHomePicture } from './bot-avatar-revision'
import type { BotEdit, BotStore } from './bot-controller-store'
import type { BotControllerDependencies } from './bot-controller'
import { assertBotNameFree } from './bot-free-name'
import { botHomeFolder, writeBotHome } from './bot-home'
import { assertValidBotReportsTo, botOrgChanged, syncAffectedBotOrgHomes } from './bot-org-sync'
import { BOT_ORCA_CLI } from './bot-preamble'
import { requireStoredBot } from './bot-controller-store'

export async function executeBotControllerUpdate(
  deps: BotControllerDependencies,
  store: BotStore,
  botId: string,
  edit: BotEdit,
  onSaved: (previous: Bot, next: Bot) => void
): Promise<Bot> {
  const home = await readBotHomePicture(deps, requireStoredBot(store, botId))
  const updates = typeof edit === 'function' ? edit(home.bot) : edit
  if (updates === null) {
    return home.bot
  }
  const pictureChoice = [updates.avatar, updates.avatarColor, updates.avatarOutfit].some(
    (value) => value !== undefined
  )
  const bot =
    updates.avatar !== undefined
      ? botForManualPicture(deps, home, () => store.getFolderWorkspaces())
      : pictureChoice
        ? knownBotPicture(home)
        : home.bot
  if (updates.name !== undefined) {
    assertBotNameFree(store.getBotsIncludingPending?.() ?? store.getBots(), updates.name, botId)
  }
  if (updates.reportsTo !== undefined) {
    assertValidBotReportsTo(botId, updates.reportsTo, store.getBots())
  }
  const updated: Bot = { ...applyBotUpdates(bot, updates), updatedAt: Date.now() }
  // Any picture, color or outfit choice counts, even one that sets the same value again. Every other edit
  // keeps the highest revision seen, so rewriting bot.json from a record that lost it can't lower it.
  if (pictureChoice) {
    delete updated.generatedOverMascot
    updated.avatarRevision = (bot.avatarRevision ?? 0) + 1
  }
  const next = stampBotLinkOwners(bot, updated, () => deps.accountUserId?.() ?? null)
  const allBotsAfter = store.getBots().map((entry) => (entry.id === next.id ? next : entry))
  if (home.known || pictureChoice || botOrgChanged(bot, next)) {
    const orgSection = buildBotOrgInstructionsSection(next, allBotsAfter, BOT_ORCA_CLI)
    await writeBotHome(
      deps.filesystem,
      botHomeFolder(next, deps.botsRoot()),
      next,
      undefined,
      orgSection
    )
  }
  if (next.name !== bot.name) {
    store.updateFolderWorkspace(bot.folderWorkspaceId, { name: next.name })
  }
  store.saveBot(next)
  await syncAffectedBotOrgHomes(deps, bot, next, allBotsAfter)
  onSaved(bot, next)
  return next
}
