// Shared organization chart, reporting-line validation, and prompt formatting helpers for bots.

export const BOT_DELEGATION_POLICIES = [
  'direct_reports',
  'ask_before_delegate',
  'disabled'
] as const
export type BotDelegationPolicy = (typeof BOT_DELEGATION_POLICIES)[number]
export const DEFAULT_BOT_DELEGATION_POLICY: BotDelegationPolicy = 'direct_reports'
export const BOT_TITLE_MAX_LENGTH = 64

export type BotOrgFields = {
  id: string
  name: string
  title?: string
  reportsTo?: string
  isLead?: boolean
  isProjectManager?: boolean
  delegationPolicy?: BotDelegationPolicy
}

export type BotOrgNode<T extends BotOrgFields = BotOrgFields> = {
  bot: T
  children: BotOrgNode<T>[]
}

export type BotOrgValidationResult =
  | { ok: true }
  | { ok: false; reason: 'self' | 'not_found' | 'cycle' }

export type BotDelegationStatus = 'in_progress' | 'answered' | 'posted' | 'unanswered' | 'dropped'

export type BotDelegationSummary = {
  messageId: string
  fromBotId: string | null
  fromBotName: string
  toBotId: string
  toBotName: string
  subject: string
  status: BotDelegationStatus
  createdAt: string
}

export function normalizeBotTitle(raw: string | null | undefined): string | undefined {
  if (typeof raw !== 'string') {
    return undefined
  }
  const trimmed = raw.trim()
  if (!trimmed) {
    return undefined
  }
  return trimmed.slice(0, BOT_TITLE_MAX_LENGTH)
}

export function effectiveBotDelegationPolicy(
  bot: Pick<BotOrgFields, 'delegationPolicy'>
): BotDelegationPolicy {
  return bot.delegationPolicy ?? DEFAULT_BOT_DELEGATION_POLICY
}

export function hasConfiguredBotOrg(
  bots: readonly Pick<BotOrgFields, 'reportsTo' | 'isLead'>[]
): boolean {
  return bots.some((bot) => Boolean(bot.reportsTo) || bot.isLead === true)
}

export function validateBotReportsTo(
  botId: string,
  nextReportsTo: string | null | undefined,
  bots: readonly Pick<BotOrgFields, 'id' | 'reportsTo'>[]
): BotOrgValidationResult {
  if (!nextReportsTo) {
    return { ok: true }
  }
  if (nextReportsTo === botId) {
    return { ok: false, reason: 'self' }
  }
  const byId = new Map(bots.map((bot) => [bot.id, bot]))
  if (!byId.has(nextReportsTo)) {
    return { ok: false, reason: 'not_found' }
  }
  const visited = new Set<string>([botId])
  let cursor: string | undefined = nextReportsTo
  while (cursor) {
    if (visited.has(cursor)) {
      return { ok: false, reason: 'cycle' }
    }
    visited.add(cursor)
    cursor = byId.get(cursor)?.reportsTo
  }
  return { ok: true }
}

function compareOrgBots<T extends Pick<BotOrgFields, 'name' | 'isLead'>>(a: T, b: T): number {
  const leadDiff = Number(b.isLead === true) - Number(a.isLead === true)
  if (leadDiff !== 0) {
    return leadDiff
  }
  return a.name.localeCompare(b.name)
}

export function allowedManagerOptions<
  T extends Pick<BotOrgFields, 'id' | 'name' | 'title' | 'reportsTo' | 'isLead'>
>(botId: string, bots: readonly T[]): T[] {
  return bots
    .filter((candidate) => validateBotReportsTo(botId, candidate.id, bots).ok)
    .toSorted(compareOrgBots)
}

export function directReportsOf<
  T extends Pick<BotOrgFields, 'id' | 'name' | 'reportsTo' | 'isLead'>
>(botId: string, bots: readonly T[]): T[] {
  return bots.filter((bot) => bot.reportsTo === botId).toSorted(compareOrgBots)
}

export function buildBotOrgForest<T extends BotOrgFields>(
  bots: readonly T[]
): { arrangedRoots: BotOrgNode<T>[]; unarranged: T[] } {
  const byId = new Map(bots.map((bot) => [bot.id, bot]))
  const childrenMap = new Map<string, T[]>()
  const validManagerId = new Map<string, string>()

  for (const bot of bots) {
    if (bot.reportsTo && bot.reportsTo !== bot.id && byId.has(bot.reportsTo)) {
      validManagerId.set(bot.id, bot.reportsTo)
      const list = childrenMap.get(bot.reportsTo)
      if (list) {
        list.push(bot)
      } else {
        childrenMap.set(bot.reportsTo, [bot])
      }
    }
  }

  for (const list of childrenMap.values()) {
    list.sort(compareOrgBots)
  }

  const placed = new Set<string>()
  const buildNode = (bot: T, ancestry: Set<string>): BotOrgNode<T> => {
    placed.add(bot.id)
    const nextAncestry = new Set(ancestry)
    nextAncestry.add(bot.id)
    const rawChildren = childrenMap.get(bot.id) ?? []
    const children = rawChildren
      .filter((child) => !nextAncestry.has(child.id) && !placed.has(child.id))
      .map((child) => buildNode(child, nextAncestry))
    return { bot, children }
  }

  const rootCandidates = bots
    .filter((bot) => !validManagerId.has(bot.id))
    .filter((bot) => bot.isLead === true || (childrenMap.get(bot.id)?.length ?? 0) > 0)
    .toSorted(compareOrgBots)

  const arrangedRoots = rootCandidates.map((root) => buildNode(root, new Set()))
  const unarranged = bots.filter((bot) => !placed.has(bot.id)).toSorted(compareOrgBots)

  return { arrangedRoots, unarranged }
}

function formatBotLabel(bot: Pick<BotOrgFields, 'name' | 'title'>): string {
  return bot.title ? `${bot.name} (${bot.title})` : bot.name
}

function policyInstructionLine(policy: BotDelegationPolicy): string {
  if (policy === 'disabled') {
    return '- Delegation policy: `disabled` — do not delegate tasks with `--type handoff`; complete work yourself or ask questions with `--type question`.'
  }
  if (policy === 'ask_before_delegate') {
    return '- Delegation policy: `ask_before_delegate` — ask your owner for confirmation before delegating (`--type handoff`); automatic handoffs to other bots are blocked.'
  }
  return '- Delegation policy: `direct_reports` — you may hand off tasks (`--type handoff`) to your direct reports (or collaborate inside a shared project group); do not hand off outside your reporting line.'
}

export function buildBotOrgInstructionsSection(
  bot: BotOrgFields,
  allBots: readonly BotOrgFields[],
  cliCommand = 'orca'
): string | null {
  const manager =
    bot.reportsTo && bot.reportsTo !== bot.id
      ? allBots.find((candidate) => candidate.id === bot.reportsTo)
      : undefined
  const reports = directReportsOf(bot.id, allBots)
  if (
    !bot.title &&
    !bot.isLead &&
    !bot.isProjectManager &&
    !manager &&
    reports.length === 0 &&
    !bot.delegationPolicy
  ) {
    return null
  }

  const lines: string[] = ['## Organization & Reporting']
  if (bot.title || bot.isLead || bot.isProjectManager) {
    const roleLabel = [
      bot.title,
      bot.isLead ? 'Team Lead' : null,
      bot.isProjectManager ? 'PMO' : null
    ]
      .filter(Boolean)
      .join(' · ')
    lines.push(`- Role: ${roleLabel}`)
  }
  if (manager) {
    lines.push(`- Reports to: ${formatBotLabel(manager)}`)
  } else if (bot.isLead || reports.length > 0) {
    lines.push('- Reports to: Owner (top-level)')
  }
  if (reports.length > 0) {
    lines.push('- Direct reports:')
    for (const report of reports) {
      lines.push(`  - ${formatBotLabel(report)}`)
    }
    lines.push(
      `- Delegate to a direct report with: \`${cliCommand} orchestration send --to bot:<name> --type handoff --subject '<task>' --body '<details>'\``
    )
  } else {
    lines.push('- Direct reports: none')
  }
  lines.push(policyInstructionLine(effectiveBotDelegationPolicy(bot)))
  if (bot.isProjectManager) {
    lines.push(
      '',
      '## Project Management (PMO)',
      '- Built-in skill installed at `skills/project-management/SKILL.md` — read and follow it in every project room.',
      '- Keep each room’s `PROJECT.md` Onepage concise (Goal, Current Milestone, Key Progress newest-first, Blockers & Risks); never copy chat transcripts.',
      `- Always manage briefs, tasks, and member requests via \`${cliCommand} bot pmo …\` and \`${cliCommand} bot approve request …\`; never edit PROJECT.md or tasks.json directly on disk.`
    )
  }
  return lines.join('\n')
}
