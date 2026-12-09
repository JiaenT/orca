import type { BotGroup, BotGroupMessage, BotGroupPmoApprovalMode } from './bot-group-schema'

export const DEFAULT_BOT_GROUP_AUTO_RELAY_CAP = 4
export const BOT_GROUP_AUTO_RELAY_CAP_OPTIONS = [2, 4, 8, null] as const
export const BOT_GROUP_PROJECT_REPOS_MAX = 24
export const BOT_GROUP_PROJECT_BRIEF_MAX_CHARS = 32_768
export const DEFAULT_BOT_GROUP_PMO_APPROVAL_MODE: BotGroupPmoApprovalMode = 'approve'

/** Normalizes bound repo IDs: trims, removes empties, deduplicates in order, and caps length. */
export function normalizeBotGroupProjectRepoIds(repoIds: readonly string[] | undefined): string[] {
  if (!repoIds?.length) {
    return []
  }
  const seen = new Set<string>()
  const normalized: string[] = []
  for (const raw of repoIds) {
    const id = raw.trim()
    if (!id || seen.has(id)) {
      continue
    }
    seen.add(id)
    normalized.push(id)
    if (normalized.length >= BOT_GROUP_PROJECT_REPOS_MAX) {
      break
    }
  }
  return normalized
}

/** Effective consecutive auto-relay cap (`null` means unlimited). */
export function effectiveBotGroupAutoRelayCap(
  group: Pick<BotGroup, 'autoRelayCap'>
): number | null {
  return group.autoRelayCap === undefined ? DEFAULT_BOT_GROUP_AUTO_RELAY_CAP : group.autoRelayCap
}

/** Effective approval policy for PMO actions inside a project group. */
export function effectiveBotGroupPmoApprovalMode(
  group: Pick<BotGroup, 'pmoApprovalMode'> | null | undefined
): BotGroupPmoApprovalMode {
  return group?.pmoApprovalMode ?? DEFAULT_BOT_GROUP_PMO_APPROVAL_MODE
}

/** Whether a group is configured as a project room (has bound repos, a PMO, a brief, or tracked tasks). */
export function isProjectBotGroup(
  group: Pick<BotGroup, 'projectRepoIds' | 'pmoBotId'> | null | undefined,
  briefContent?: string | null,
  taskCount = 0
): boolean {
  return (
    (group?.projectRepoIds?.length ?? 0) > 0 ||
    Boolean(group?.pmoBotId) ||
    Boolean(briefContent?.trim()) ||
    taskCount > 0
  )
}

/** Returns the newest unresolved relay-blocked notice unless a newer owner message already took over. */
export function findActiveRelayBlockedMessage(
  messages: readonly BotGroupMessage[]
): BotGroupMessage | null {
  const ordered = [...messages].sort((left, right) => right.sequence - left.sequence)
  for (const message of ordered) {
    if (message.author.kind === 'owner') {
      return null
    }
    if (message.relayBlocked) {
      return message.relayBlocked.resolved === true ? null : message
    }
  }
  return null
}
