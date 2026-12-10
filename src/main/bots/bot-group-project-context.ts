import type { Bot } from '../../shared/bot-types'
import {
  botGroupSessionIds,
  effectiveBotGroupPmoApprovalMode,
  type BotGroup
} from '../../shared/bots/bot-group'
import {
  BOT_ITEM_OPEN_STATUSES,
  formatBotItemNumber,
  type BotItemStatus
} from '../../shared/bots/bot-items'
import type { Repo } from '../../shared/repository/repo-types'
import { sliceAtCodeUnitLimit } from '../../shared/text/surrogate-safe-text-slice'
import { readBotGroupProjectBrief } from './bot-group-project-brief'
import type { BotItemsRemote } from './bot-items-ops'
import type { BotItemRecord } from './bot-items-schema'

const PROJECT_BRIEF_PROMPT_MAX_CHARS = 16_000

const ITEM_STATUS_PRIORITY: Record<BotItemStatus, number> = {
  needs_you: 0,
  working: 1,
  waiting: 2,
  planned: 3,
  done: 4,
  canceled: 5
}

type ContextItemsStore = Pick<BotItemsRemote, 'list' | 'links'>

export type BotGroupProjectContextHost = {
  runtime: {
    listRepos?: () => readonly Repo[]
    bots?: {
      list?: () => readonly Bot[]
    }
    botItems?: {
      store: () => ContextItemsStore
      chatRootOf: (sessionId: string) => string
    }
  }
  store?: {
    get: (id: string) => BotGroup
  }
}

type ContextOpenItem = {
  item: BotItemRecord
  worktreePaths: string[]
}

function formatItemContextLine(
  entry: ContextOpenItem,
  botNamesById: ReadonlyMap<string, string>
): string {
  const { item, worktreePaths } = entry
  const owner = botNamesById.get(item.ownerBotId) ?? item.ownerBotId
  const parts = [
    `- ${formatBotItemNumber(item.number)} (${item.status}) ${item.title}`,
    `owner: ${owner}`,
    ...(worktreePaths.length > 0 ? [`worktree: ${worktreePaths[0]}`] : [])
  ]
  return parts.join(' | ')
}

async function readGroupOpenItems(
  host: BotGroupProjectContextHost,
  group: BotGroup
): Promise<ContextOpenItem[]> {
  const botItems = host.runtime.botItems
  if (!botItems) {
    return []
  }
  const store = botItems.store()
  const groupChatIds = [
    ...new Set(
      botGroupSessionIds([group, ...(group.threads ?? [])]).map((sid) => botItems.chatRootOf(sid))
    )
  ]
  if (groupChatIds.length === 0) {
    return []
  }
  const memberBotIds = [...new Set(group.members.map((member) => member.botId))]
  const perBotLists = await Promise.all(
    memberBotIds.map((botId) =>
      Promise.resolve(
        store.list({
          botId,
          statuses: BOT_ITEM_OPEN_STATUSES,
          chatIds: groupChatIds,
          limit: 50,
          skipCounts: true
        })
      )
    )
  )
  const items = perBotLists.flatMap((res) => res.items)
  items.sort((a, b) => {
    const pDiff = ITEM_STATUS_PRIORITY[a.status] - ITEM_STATUS_PRIORITY[b.status]
    return pDiff !== 0 ? pDiff : b.lastActivityAt - a.lastActivityAt || b.number - a.number
  })
  return Promise.all(
    items.map(async (item) => {
      const links = await Promise.resolve(store.links(item.uid))
      const worktreePaths = links.filter((link) => link.kind === 'file').map((link) => link.ref)
      return { item, worktreePaths }
    })
  )
}

/** Builds structured `<project_room_context>` for project groups; returns undefined for ordinary groups. */
export async function buildBotGroupProjectContext(
  groups: BotGroupProjectContextHost,
  groupOrId: BotGroup | string,
  botsRoot?: string
): Promise<string | undefined> {
  const group = typeof groupOrId === 'string' ? groups.store?.get(groupOrId) : groupOrId
  if (!group) {
    return undefined
  }
  const repoIds = group.projectRepoIds ?? []
  const repos = groups.runtime.listRepos?.() ?? []
  const repoMap = new Map(repos.map((repo) => [repo.id, repo]))
  const matchedRepos = repoIds.flatMap((id) => {
    const repo = repoMap.get(id)
    return repo ? [repo] : []
  })
  const [brief, openItems] = await Promise.all([
    readBotGroupProjectBrief(group, botsRoot),
    readGroupOpenItems(groups, group)
  ])
  const briefText = brief.content.trim()
  if (
    matchedRepos.length === 0 &&
    briefText.length === 0 &&
    openItems.length === 0 &&
    !group.pmoBotId
  ) {
    return undefined
  }

  const allBots = groups.runtime.bots?.list?.() ?? []
  const botNamesById = new Map(allBots.map((bot) => [bot.id, bot.name]))
  const pmoBot = group.pmoBotId
    ? allBots.find((candidate) => candidate.id === group.pmoBotId)
    : null
  const localMemberLines = group.members.flatMap((member) => {
    const bot = allBots.find((candidate) => candidate.id === member.botId)
    if (!bot) {
      return []
    }
    const status = bot.paused ? 'paused' : 'active'
    const assignedCodes = openItems
      .filter((entry) => entry.item.ownerBotId === bot.id)
      .map((entry) => formatBotItemNumber(entry.item.number))
    const pmoNote = group.pmoBotId === bot.id ? ', role: PMO' : ''
    const tasksNote = assignedCodes.length > 0 ? `, tasks: ${assignedCodes.join(', ')}` : ''
    return [`- ${bot.name} (engine: ${bot.agent}, status: ${status}${pmoNote}${tasksNote})`]
  })
  const remoteMemberLines = (group.remoteMembers ?? []).map(
    (member) => `- ${member.name} (engine: ${member.agent}, host: ${member.computer})`
  )
  const memberLines = [...localMemberLines, ...remoteMemberLines]

  const sections: string[] = [`Group ID: ${group.id}`]
  if (pmoBot) {
    sections.push(
      `Project Manager (PMO): ${pmoBot.name} (approvalMode: ${effectiveBotGroupPmoApprovalMode(group)})\nNote: Only ${pmoBot.name} may update PROJECT.md using \`orca bot pmo brief write --group ${group.id}\`.`
    )
  }
  if (matchedRepos.length > 0) {
    sections.push(
      `Bound projects:\n${matchedRepos
        .map((repo) => `- ${repo.displayName} (${repo.kind ?? 'git'}) — ${repo.path}`)
        .join('\n')}`
    )
  }
  if (memberLines.length > 0) {
    sections.push(`Group members:\n${memberLines.join('\n')}`)
  }
  if (openItems.length > 0) {
    sections.push(
      `Active tasks:\n${openItems
        .map((entry) => formatItemContextLine(entry, botNamesById))
        .join(
          '\n'
        )}\nNote: Update task status or details with \`orca bot pmo task update --group ${group.id} --task #<number> --status planned|working|waiting|needs_you|done|canceled\`, and operate inside the linked worktree path when present.`
    )
  }
  if (briefText.length > 0) {
    sections.push(
      `<project_brief file="PROJECT.md">\n${sliceAtCodeUnitLimit(briefText, PROJECT_BRIEF_PROMPT_MAX_CHARS)}\n</project_brief>`
    )
  }

  return `<project_room_context>\n${sections.join('\n\n')}\n</project_room_context>`
}
