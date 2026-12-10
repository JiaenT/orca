import {
  botItemAssignee,
  isBotItemLive,
  type BotItemStatus
} from '../../../../../shared/bots/bot-items'
import type { BotItemBoardEntry } from '../../../../../shared/bots/bot-items-board'
import type { Repo } from '../../../../../shared/repository/repo-types'

export const OPC_BOARD_COLUMNS = ['planned', 'working', 'attention', 'done'] as const
export type OpcBoardColumnId = (typeof OPC_BOARD_COLUMNS)[number]

export type OpcTaskSidebarView = 'all' | 'needs_me' | 'running' | 'by_agent'
export type OpcTaskViewMode = 'board' | 'list'
export type OpcProjectFilterId = string

export function isOpcTaskViewMode(value: string): value is OpcTaskViewMode {
  return value === 'board' || value === 'list'
}

export function boardColumnOfStatus(status: BotItemStatus): OpcBoardColumnId | null {
  switch (status) {
    case 'planned':
      return 'planned'
    case 'working':
      return 'working'
    case 'needs_you':
    case 'waiting':
      return 'attention'
    case 'done':
      return 'done'
    case 'canceled':
      return null
  }
}

export function dropStatusOfColumn(column: OpcBoardColumnId): BotItemStatus {
  return column === 'attention' ? 'needs_you' : column
}

export function columnStatusIcon(column: OpcBoardColumnId): BotItemStatus {
  return column === 'attention' ? 'needs_you' : column
}

export function sortColumnEntries(
  column: OpcBoardColumnId,
  entries: readonly BotItemBoardEntry[]
): BotItemBoardEntry[] {
  return [...entries].sort((a, b) => {
    if (column === 'attention' && a.item.status !== b.item.status) {
      return a.item.status === 'needs_you' ? -1 : 1
    }
    return b.item.lastActivityAt - a.item.lastActivityAt || b.item.number - a.item.number
  })
}

export function normalizeRepoPath(rawPath: string): string {
  const normalized = rawPath.trim().replaceAll('\\', '/').replace(/\/+$/, '')
  if (/^[A-Za-z]:\//.test(normalized)) {
    return normalized.toLowerCase()
  }
  return normalized
}

export function resolveEntryRepoId(
  entry: Pick<BotItemBoardEntry, 'groupRepoIds' | 'worktreePath' | 'item'>,
  repos: readonly Pick<Repo, 'id' | 'path'>[]
): string | null {
  const repoIds = new Set(repos.map((repo) => repo.id))
  for (const candidateId of entry.groupRepoIds) {
    if (repoIds.has(candidateId)) {
      return candidateId
    }
  }

  const candidatePaths: string[] = []
  if (entry.worktreePath) {
    candidatePaths.push(normalizeRepoPath(entry.worktreePath))
  }
  for (const link of entry.item.links) {
    if (link.kind === 'file' && (link.ref.startsWith('/') || /^[A-Za-z]:[\\/]/.test(link.ref))) {
      candidatePaths.push(normalizeRepoPath(link.ref))
    }
  }

  let matchedId: string | null = null
  let longestMatchLen = -1
  for (const repo of repos) {
    const repoPath = normalizeRepoPath(repo.path)
    if (!repoPath) {
      continue
    }
    const matched = candidatePaths.some(
      (candidate) => candidate === repoPath || candidate.startsWith(`${repoPath}/`)
    )
    if (matched && repoPath.length > longestMatchLen) {
      matchedId = repo.id
      longestMatchLen = repoPath.length
    }
  }
  return matchedId
}

export function matchesSidebarView(entry: BotItemBoardEntry, view: OpcTaskSidebarView): boolean {
  if (view === 'needs_me') {
    return entry.item.status === 'needs_you' || botItemAssignee(entry.item).kind === 'owner'
  }
  if (view === 'running') {
    return entry.item.status === 'working' || isBotItemLive(entry.item)
  }
  return true
}

export function filterBoardEntries(
  entries: readonly BotItemBoardEntry[],
  {
    view,
    agentId,
    projectId,
    includeCanceled
  }: {
    view: OpcTaskSidebarView
    agentId: string | null
    projectId: OpcProjectFilterId
    includeCanceled: boolean
  },
  repos: readonly Pick<Repo, 'id' | 'path'>[]
): BotItemBoardEntry[] {
  return entries.filter((entry) => {
    if (!includeCanceled && entry.item.status === 'canceled') {
      return false
    }
    if (!matchesSidebarView(entry, view)) {
      return false
    }
    if (agentId && entry.botId !== agentId) {
      return false
    }
    if (projectId !== 'all') {
      const repoId = resolveEntryRepoId(entry, repos)
      if (projectId === 'unassigned') {
        if (repoId !== null) {
          return false
        }
      } else if (repoId !== projectId) {
        return false
      }
    }
    return true
  })
}

export function isEditableKeyboardTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false
  }
  if (target.isContentEditable) {
    return true
  }
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
}
