import type { Bot } from '../bot-types'
import type { ExecutionHostId } from '../execution-host/execution-host'
import type { BotItem } from './bot-items'

export type BotItemBoardEntry = {
  botId: string
  botName: string
  botTitle?: string
  botIsProjectManager?: boolean
  botAgent: Bot['agent']
  botAvatar: Bot['avatar']
  hostId: ExecutionHostId
  item: BotItem
  worktreeId: string | null
  worktreePath: string | null
  groupId: string | null
  groupName: string | null
  groupRepoIds: readonly string[]
}

export type BotItemBoardResult = {
  entries: BotItemBoardEntry[]
}
