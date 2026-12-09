import type { AgentSessionRecord } from '../../shared/agent-session/lifecycle/agent-session-record'
import type { Bot } from '../../shared/bot-types'
import { buildBotOrgInstructionsSection } from '../../shared/bots/bot-org'
import { BOT_ORCA_CLI } from './bot-preamble'
import type { BotProjectRuntimeEnvStore } from './bot-project-runtime-env'
import { appendBotBoundProjectInstructions } from './bot-project-session-context'
import { botSessionInstructions } from './bot-session-instructions'
import type { BotTurnContext } from './bot-turn-context'

export function wiredBotOrgContext(bots: readonly Bot[], botId: string): string | null {
  const bot = bots.find((entry) => entry.id === botId)
  return bot ? buildBotOrgInstructionsSection(bot, bots, BOT_ORCA_CLI) : null
}

export async function resolveWiredBotSessionInstructions(args: {
  turnContext: Pick<BotTurnContext, 'launched' | 'linkedSkillsLaunched'>
  bot: Bot | null
  store: { getBots?: () => readonly Bot[] } & BotProjectRuntimeEnvStore
  record: AgentSessionRecord
  launchDirectory: string
  linkedSkills: string | null
  instructionsEachStart: boolean
}): Promise<string | null> {
  const { turnContext, bot, store, record, launchDirectory, linkedSkills, instructionsEachStart } =
    args
  const base = await botSessionInstructions(
    turnContext,
    bot ? [bot] : [],
    { ...record, instructionsEachStart },
    launchDirectory,
    linkedSkills
  )
  const withProject = await appendBotBoundProjectInstructions(base, bot, store)
  if (withProject === null || !bot) {
    return withProject
  }
  const orgSection = wiredBotOrgContext(store.getBots?.() ?? [], bot.id)
  return orgSection ? `${withProject}\n\n${orgSection}` : withProject
}
