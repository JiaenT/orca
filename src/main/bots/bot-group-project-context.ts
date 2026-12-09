import type { Bot } from '../../shared/bot-types'
import {
  activeTasksForBot,
  effectiveBotGroupPmoApprovalMode,
  sortBotGroupTasks,
  type BotGroup,
  type BotGroupTask
} from '../../shared/bots/bot-group'
import type { Repo } from '../../shared/repository/repo-types'
import { sliceAtCodeUnitLimit } from '../../shared/text/surrogate-safe-text-slice'
import { readBotGroupProjectBrief } from './bot-group-project-brief'
import { readBotGroupTasks } from './bot-group-tasks-store'

const PROJECT_BRIEF_PROMPT_MAX_CHARS = 16_000

export type BotGroupProjectContextHost = {
  runtime: {
    listRepos?: () => readonly Repo[]
    bots?: {
      list?: () => readonly Bot[]
    }
  }
  store?: {
    get: (id: string) => BotGroup
  }
}

function formatTaskContextLine(
  task: BotGroupTask,
  botNamesById: ReadonlyMap<string, string>
): string {
  const assignee = task.assigneeBotId
    ? (botNamesById.get(task.assigneeBotId) ?? task.assigneeBotId)
    : 'unassigned'
  const parts = [
    `- [${task.code}] (${task.status}) ${task.title}`,
    `assignee: ${assignee}`,
    ...(task.branch ? [`branch: ${task.branch}`] : []),
    ...(task.worktreePath ? [`worktree: ${task.worktreePath}`] : [])
  ]
  return parts.join(' | ')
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
  const [brief, tasksDoc] = await Promise.all([
    readBotGroupProjectBrief(group, botsRoot),
    readBotGroupTasks(group, botsRoot)
  ])
  const briefText = brief.content.trim()
  const activeTasks = sortBotGroupTasks(tasksDoc.tasks.filter((task) => task.status !== 'done'))
  if (
    matchedRepos.length === 0 &&
    briefText.length === 0 &&
    tasksDoc.tasks.length === 0 &&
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
    const assignedCodes = activeTasksForBot(activeTasks, bot.id).map((task) => task.code)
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
  if (activeTasks.length > 0) {
    sections.push(
      `Active tasks:\n${activeTasks
        .map((task) => formatTaskContextLine(task, botNamesById))
        .join(
          '\n'
        )}\nNote: When working on a task, operate directly inside its bound branch/worktree path rather than switching branches inside another worktree.`
    )
  }
  if (briefText.length > 0) {
    sections.push(
      `<project_brief file="PROJECT.md">\n${sliceAtCodeUnitLimit(briefText, PROJECT_BRIEF_PROMPT_MAX_CHARS)}\n</project_brief>`
    )
  }

  return `<project_room_context>\n${sections.join('\n\n')}\n</project_room_context>`
}
