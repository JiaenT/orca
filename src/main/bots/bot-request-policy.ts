// Whether one bot (or anything acting for one) may mail another: the rules Orca applies at the
// receiving bot, whatever address named it. Each refusal is one sentence that says what to do instead.
// Whom the request is for travels with it as information and never refuses it: every bot runs as the owner.
import type { Bot } from '../../shared/bot-types'
import {
  directReportsOf,
  effectiveBotDelegationPolicy,
  hasConfiguredBotOrg
} from '../../shared/bots/bot-org'
import { botAddressArgument, botOfAddress, botSendTarget } from '../../shared/bot-roster'
import type { CachedPairedBotRoster } from './paired-bot-rosters'

/** A bot takes these kinds of mail from outside itself; status is information, with no job in it. */
export const BOT_REQUEST_PURPOSES = ['status', 'handoff', 'question'] as const
export type BotRequestPurpose = (typeof BOT_REQUEST_PURPOSES)[number]

/** Status informs: nothing comes back, so Orca never waits on it or tells its sender how it ended. */
export function awaitsAnswer(purpose: BotRequestPurpose): boolean {
  return purpose !== 'status'
}

export type BotRequestRefusal = { code: BotRequestRefusalCode; message: string }
export type BotRequestRefusalCode =
  | 'bots_disabled'
  | 'bot_not_found'
  | 'bot_chat_not_found'
  | 'bot_paused'
  | 'bot_self'
  | 'bot_request_type'
  | 'bot_request_worker'
  | 'bot_delegation_policy'

type TargetBot = Pick<Bot, 'id' | 'name' | 'paused' | 'reportsTo'>

export function isBotRequestPurpose(type: string | undefined): type is BotRequestPurpose {
  return BOT_REQUEST_PURPOSES.some((purpose) => purpose === type)
}

/** Why an address names no one here, listing who is. Given `paired`, a send's miss also names the
 *  paired computers last read to have that name, with the `--on` that reaches each. */
export function botNotFound(
  name: string,
  bots: readonly Pick<Bot, 'name'>[],
  paired?: readonly CachedPairedBotRoster[]
): BotRequestRefusal {
  const elsewhere = paired ? pairedSendsTo(name, paired) : null
  if (elsewhere) {
    return { code: 'bot_not_found', message: elsewhere }
  }
  const here =
    bots.length === 0
      ? `There is no bot named ${name} and no other bot on this computer, so do the work yourself or tell the asker who could.`
      : `There is no bot named ${name} on this computer (its bots: ${bots.map((bot) => botAddressArgument(bot.name)).join(', ')}), so pick one of those or do the work yourself.`
  return {
    code: 'bot_not_found',
    message: paired ? `${here} One on a paired computer needs --on <computer> before --to.` : here
  }
}

// Read from the cache only: a send never waits on a paired computer to refuse.
function pairedSendsTo(name: string, paired: readonly CachedPairedBotRoster[]): string | null {
  const matches = paired.flatMap(({ server, bots }) => {
    const match = botOfAddress(bots, name)
    return match ? [{ name: match.name, server }] : []
  })
  if (matches.length === 0) {
    return null
  }
  const sends = matches.map(
    (match) =>
      `${match.name} is on ${match.server.name}: use ${botSendTarget(botAddressArgument(match.name), match.server)}`
  )
  return `There is no bot named ${name} on this computer. ${sends.join('; ')}.`
}

export const BOT_REQUEST_TYPE_REFUSAL: BotRequestRefusal = {
  code: 'bot_request_type',
  message:
    'A bot takes --type question (it answers you), --type handoff (it takes over the job) or --type status (information with no job; a bot here records it on your item instead of waking the other bot, and refused while the other bot waits on your answer), so send it again as one of those. To answer a bot, reply to its message: orca orchestration reply --id <msg>.'
}

export const BOT_REQUEST_WORKER_HANDOFF_REFUSAL: BotRequestRefusal = {
  code: 'bot_request_worker',
  message:
    'Giving the job away is the call of the bot that started you, so report to it, or send --type question or --type status if you only need an answer or want to inform.'
}

export const BOT_REQUEST_GROUP_WORKER_REFUSAL: BotRequestRefusal = {
  code: 'bot_request_worker',
  message: "A group's bots talk in the group's own chats, so report to the bot that started you."
}

export type BotRequestCheck = {
  enabled: boolean
  target: TargetBot
  /** The bot the sender acts for; null for the owner's own agents. */
  senderBotId: string | null
  /** Whether the mail names a chat other than the sending one: a bot's other chats are other agents. */
  toOtherChat: boolean
  type: string | undefined
  /** Sent by a worker that bot started, acting for it. */
  fromWorker?: boolean
  /** Sent from a bot group member session, which can only reach chats inside its group room. */
  inGroup?: boolean
  /** Sender bot metadata used when enforcing organization delegation rules. */
  senderBot?: Pick<Bot, 'id' | 'name' | 'reportsTo' | 'isLead' | 'delegationPolicy'> | null
  /** Full bot roster on this host so hierarchical delegation checks see the org tree. */
  allBots?: readonly Pick<Bot, 'id' | 'name' | 'reportsTo' | 'isLead'>[]
}

function delegationPolicyRefusal(
  check: Pick<BotRequestCheck, 'target' | 'senderBot' | 'allBots' | 'inGroup'>
): BotRequestRefusal | null {
  const { senderBot, target, allBots, inGroup } = check
  if (!senderBot || senderBot.id === target.id) {
    return null
  }
  const policy = effectiveBotDelegationPolicy(senderBot)
  if (policy === 'disabled') {
    return {
      code: 'bot_delegation_policy',
      message: `Delegation is disabled for ${senderBot.name}. Handle the task yourself or use --type question to ask ${target.name} instead.`
    }
  }
  if (policy === 'ask_before_delegate') {
    return {
      code: 'bot_delegation_policy',
      message: `${senderBot.name} requires owner confirmation before delegating work to ${target.name}. Ask your owner first, or use --type question if you only need information.`
    }
  }
  if (allBots && hasConfiguredBotOrg(allBots) && !inGroup && target.reportsTo !== senderBot.id) {
    const reports = directReportsOf(senderBot.id, allBots)
    return {
      code: 'bot_delegation_policy',
      message:
        reports.length > 0
          ? `${target.name} is not a direct report of ${senderBot.name}. You may only hand off tasks to your direct reports (${reports.map((report) => report.name).join(', ')}), collaborate inside a shared project group, or use --type question.`
          : `${senderBot.name} has no direct reports to delegate tasks to. Do the work yourself, collaborate inside a shared project group, or use --type question to ask ${target.name}.`
    }
  }
  return null
}

/** Every rule but the duplicate send, which the database checks as it stores. */
export function botRequestRefusal(check: BotRequestCheck): BotRequestRefusal | null {
  const { target } = check
  if (!check.enabled) {
    return {
      code: 'bots_disabled',
      message: 'Bots are off on this computer, so do the work yourself.'
    }
  }
  if (check.senderBotId === target.id && !check.toOtherChat) {
    return check.fromWorker
      ? {
          code: 'bot_self',
          message: "That's the chat that started you, so report to it as usual."
        }
      : {
          code: 'bot_self',
          message: check.inGroup
            ? 'You are already in that chat; nothing was sent. Do the work here.'
            : 'You are already in that chat; nothing was sent. Do the work here, or send it to another of your chats with --chat <id> (`orca bot chats` lists them) or --chat new.'
        }
  }
  if (target.paused) {
    return {
      code: 'bot_paused',
      message: `${target.name} is paused, so do the work yourself or tell the asker to try again once its owner unpauses it.`
    }
  }
  if (!isBotRequestPurpose(check.type)) {
    return BOT_REQUEST_TYPE_REFUSAL
  }
  if (check.fromWorker && check.type === 'handoff') {
    return BOT_REQUEST_WORKER_HANDOFF_REFUSAL
  }
  return check.type === 'handoff' ? delegationPolicyRefusal(check) : null
}
