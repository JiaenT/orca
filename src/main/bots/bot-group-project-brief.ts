import { mkdir, readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { z } from 'zod'
import {
  BOT_GROUP_PROJECT_BRIEF_MAX_CHARS,
  normalizeBotGroupProjectRepoIds,
  type BotGroup,
  type BotGroupCreate,
  type BotGroupUpdate
} from '../../shared/bots/bot-group'
import { sliceAtCodeUnitLimit } from '../../shared/text/surrogate-safe-text-slice'
import { durableWriteTempPath, writeFileDurable } from '../filesystem/durable-file-write'
import { botHomeFolder, botsRootFolder } from './bot-home'

export const BOT_GROUP_PROJECT_BRIEF_FILE = 'PROJECT.md'

export type BotGroupProjectBrief = {
  content: string
  path: string
  exists: boolean
}

/** Disk path to a group room's pinned `PROJECT.md` brief inside its home folder. */
export function botGroupBriefPath(
  group: Pick<BotGroup, 'folder'>,
  botsRoot: string = botsRootFolder()
): string {
  return join(botHomeFolder({ folder: group.folder }, botsRoot), BOT_GROUP_PROJECT_BRIEF_FILE)
}

/** Reads `PROJECT.md` for a group; returns empty metadata when absent. */
export async function readBotGroupProjectBrief(
  group: Pick<BotGroup, 'folder'>,
  botsRoot?: string
): Promise<BotGroupProjectBrief> {
  const path = botGroupBriefPath(group, botsRoot)
  const raw = await readFile(path, 'utf8').catch(() => null)
  if (raw === null) {
    return { content: '', path, exists: false }
  }
  const content = sliceAtCodeUnitLimit(raw, BOT_GROUP_PROJECT_BRIEF_MAX_CHARS)
  return { content, path, exists: content.trim().length > 0 }
}

/** Writes `PROJECT.md` durably inside the group's home folder. */
export async function writeBotGroupProjectBrief(
  group: Pick<BotGroup, 'folder'>,
  content: string,
  botsRoot?: string
): Promise<BotGroupProjectBrief> {
  const path = botGroupBriefPath(group, botsRoot)
  const normalized = sliceAtCodeUnitLimit(content, BOT_GROUP_PROJECT_BRIEF_MAX_CHARS)
  await mkdir(dirname(path), { recursive: true })
  await writeFileDurable(durableWriteTempPath(path), path, Buffer.from(normalized, 'utf8'))
  return { content: normalized, path, exists: normalized.trim().length > 0 }
}

export function buildBotGroupProjectCreateFields(
  input: Pick<
    z.infer<typeof BotGroupCreate>,
    'projectRepoIds' | 'autoRelayCap' | 'pmoBotId' | 'pmoApprovalMode'
  >
): Pick<BotGroup, 'projectRepoIds' | 'autoRelayCap' | 'pmoBotId' | 'pmoApprovalMode'> {
  const projectRepoIds = normalizeBotGroupProjectRepoIds(input.projectRepoIds)
  const pmoBotId = input.pmoBotId?.trim() ? input.pmoBotId.trim() : undefined
  return {
    ...(projectRepoIds.length > 0 ? { projectRepoIds } : {}),
    ...(input.autoRelayCap !== undefined ? { autoRelayCap: input.autoRelayCap } : {}),
    ...(pmoBotId ? { pmoBotId } : {}),
    ...(pmoBotId && input.pmoApprovalMode ? { pmoApprovalMode: input.pmoApprovalMode } : {})
  }
}

export function buildBotGroupProjectUpdateFields(
  previous: Pick<
    BotGroup,
    'projectRepoIds' | 'autoRelayCap' | 'relayPaused' | 'pmoBotId' | 'pmoApprovalMode'
  >,
  input: Pick<
    z.infer<typeof BotGroupUpdate>,
    'projectRepoIds' | 'autoRelayCap' | 'relayPaused' | 'pmoBotId' | 'pmoApprovalMode'
  >
): Pick<
  BotGroup,
  'projectRepoIds' | 'autoRelayCap' | 'relayPaused' | 'pmoBotId' | 'pmoApprovalMode'
> {
  const nextRepoIds =
    input.projectRepoIds !== undefined
      ? normalizeBotGroupProjectRepoIds(input.projectRepoIds)
      : previous.projectRepoIds
  const projectRepoIds = nextRepoIds && nextRepoIds.length > 0 ? nextRepoIds : undefined
  const autoRelayCap = input.autoRelayCap !== undefined ? input.autoRelayCap : previous.autoRelayCap
  const relayPaused =
    input.relayPaused !== undefined ? (input.relayPaused ? true : undefined) : previous.relayPaused
  const pmoBotId =
    input.pmoBotId === null
      ? undefined
      : input.pmoBotId !== undefined
        ? input.pmoBotId.trim() || undefined
        : previous.pmoBotId
  const pmoApprovalMode =
    !pmoBotId || input.pmoApprovalMode === null
      ? undefined
      : input.pmoApprovalMode !== undefined
        ? input.pmoApprovalMode
        : previous.pmoApprovalMode
  return {
    projectRepoIds,
    autoRelayCap,
    relayPaused,
    pmoBotId,
    pmoApprovalMode
  }
}
