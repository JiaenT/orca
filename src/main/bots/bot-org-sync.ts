// Organization synchronization across bot homes and recent delegation queries.
import type { Bot, BotDelegationStatus, BotDelegationSummary } from '../../shared/bot-types'
import { buildBotOrgInstructionsSection, validateBotReportsTo } from '../../shared/bots/bot-org'
import { botHomeFolder, writeBotHome, type BotHomeFilesystem } from './bot-home'
import { BOT_ORCA_CLI } from './bot-preamble'
import type { BotStore } from './bot-controller-store'
import type { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'

export function assertValidBotReportsTo(
  botId: string,
  nextReportsTo: string | null | undefined,
  bots: readonly Bot[]
): void {
  const result = validateBotReportsTo(botId, nextReportsTo, bots)
  if (result.ok) {
    return
  }
  if (result.reason === 'self') {
    throw new Error('bot_org_self_report')
  }
  if (result.reason === 'not_found') {
    throw new Error('bot_org_manager_not_found')
  }
  throw new Error('bot_org_cycle')
}

type OrgHomeDeps = {
  filesystem: BotHomeFilesystem
  botsRoot: () => string
}

export function botOrgChanged(before: Bot, after: Bot): boolean {
  return (
    before.name !== after.name ||
    before.title !== after.title ||
    before.reportsTo !== after.reportsTo ||
    before.isLead !== after.isLead ||
    before.isProjectManager !== after.isProjectManager ||
    before.delegationPolicy !== after.delegationPolicy
  )
}

async function refreshBotOrgHome(
  deps: OrgHomeDeps,
  target: Bot,
  allBots: readonly Bot[]
): Promise<void> {
  const orgSection = buildBotOrgInstructionsSection(target, allBots, BOT_ORCA_CLI)
  await writeBotHome(
    deps.filesystem,
    botHomeFolder(target, deps.botsRoot()),
    target,
    undefined,
    orgSection
  ).catch(() => undefined)
}

/** Refreshes AGENTS.md for other bots impacted when one bot's org metadata or name changes. */
export async function syncAffectedBotOrgHomes(
  deps: OrgHomeDeps,
  previous: Bot,
  next: Bot,
  allBots: readonly Bot[]
): Promise<void> {
  if (!botOrgChanged(previous, next)) {
    return
  }
  const affectedIds = new Set<string>()
  if (previous.reportsTo) {
    affectedIds.add(previous.reportsTo)
  }
  if (next.reportsTo) {
    affectedIds.add(next.reportsTo)
  }
  for (const candidate of allBots) {
    if (candidate.reportsTo === next.id) {
      affectedIds.add(candidate.id)
    }
  }
  affectedIds.delete(next.id)
  if (affectedIds.size === 0) {
    return
  }
  const targets = allBots.filter((candidate) => affectedIds.has(candidate.id))
  await Promise.all(targets.map((target) => refreshBotOrgHome(deps, target, allBots)))
}

/** Clears `reportsTo` pointers to a deleted bot and updates affected AGENTS.md files. */
export async function clearDeletedBotReportsTo(
  store: BotStore,
  deps: OrgHomeDeps,
  deletedBot: Bot
): Promise<void> {
  const affected: Bot[] = []
  for (const candidate of store.getBots()) {
    if (candidate.reportsTo === deletedBot.id) {
      const { reportsTo: _cleared, ...rest } = candidate
      const updated: Bot = { ...rest, updatedAt: Date.now() }
      store.saveBot(updated)
      affected.push(updated)
    }
  }
  const remaining = store.getBots()
  if (deletedBot.reportsTo) {
    const formerManager = remaining.find((candidate) => candidate.id === deletedBot.reportsTo)
    if (formerManager && !affected.some((entry) => entry.id === formerManager.id)) {
      affected.push(formerManager)
    }
  }
  if (affected.length > 0) {
    await Promise.all(affected.map((target) => refreshBotOrgHome(deps, target, remaining)))
  }
}

function readStringField(record: Record<string, unknown>, key: string): string | null {
  const value = record[key]
  return typeof value === 'string' ? value : null
}

function parseJsonRecordNames(jsonText: string | null): {
  fromBotName: string | null
  toBotName: string | null
} {
  if (!jsonText) {
    return { fromBotName: null, toBotName: null }
  }
  try {
    const parsed: unknown = JSON.parse(jsonText)
    if (typeof parsed !== 'object' || parsed === null) {
      return { fromBotName: null, toBotName: null }
    }
    const obj: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(parsed)) {
      obj[k] = v
    }
    return {
      fromBotName: readStringField(obj, 'fromBotName'),
      toBotName: readStringField(obj, 'toBotName')
    }
  } catch {
    return { fromBotName: null, toBotName: null }
  }
}

function normalizeDelegationStatus(outcome: string | null): BotDelegationStatus {
  if (
    outcome === 'answered' ||
    outcome === 'posted' ||
    outcome === 'unanswered' ||
    outcome === 'dropped'
  ) {
    return outcome
  }
  return 'in_progress'
}

export function listRecentBotDelegations(
  orchestrationDb: OrchestrationDb,
  bots: readonly Pick<Bot, 'id' | 'name'>[],
  limit = 20
): BotDelegationSummary[] {
  const safeLimit = Math.max(1, Math.min(50, Math.floor(limit)))
  const botNames = new Map(bots.map((bot) => [bot.id, bot.name]))
  const rows = orchestrationDb.db
    .prepare(
      `SELECT
         r.message_id,
         r.from_bot_id,
         r.to_bot_id,
         r.record,
         r.created_at,
         m.subject,
         o.outcome
       FROM bot_requests r
       JOIN messages m ON m.id = r.message_id
       LEFT JOIN bot_request_outcomes o ON o.message_id = r.message_id
       WHERE r.purpose = 'handoff'
       ORDER BY r.created_at DESC, r.rowid DESC
       LIMIT ?`
    )
    .all(safeLimit)

  const summaries: BotDelegationSummary[] = []
  for (const raw of rows) {
    if (typeof raw !== 'object' || raw === null) {
      continue
    }
    const row: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(raw)) {
      row[k] = v
    }
    const messageId = readStringField(row, 'message_id')
    const toBotId = readStringField(row, 'to_bot_id')
    const createdAt = readStringField(row, 'created_at')
    if (!messageId || !toBotId || !createdAt) {
      continue
    }
    const fromBotId = readStringField(row, 'from_bot_id')
    const subject = readStringField(row, 'subject') ?? ''
    const outcome = readStringField(row, 'outcome')
    const recordedNames = parseJsonRecordNames(readStringField(row, 'record'))
    const fromBotName =
      (fromBotId ? botNames.get(fromBotId) : null) ?? recordedNames.fromBotName ?? 'Owner'
    const toBotName = botNames.get(toBotId) ?? recordedNames.toBotName ?? toBotId

    summaries.push({
      messageId,
      fromBotId,
      fromBotName,
      toBotId,
      toBotName,
      subject,
      status: normalizeDelegationStatus(outcome),
      createdAt
    })
  }
  return summaries
}
