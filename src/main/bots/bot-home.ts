// A bot's home folder: what it is (SOUL.md), what it remembers (MEMORY.md, memory/) and the files that point its agent at both.
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { getAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import {
  buildBotAgentsSystemHeader,
  mergeBotAgentsSystemUpdate,
  splitBotAgentsFile
} from '../../shared/bots/bot-agents-instructions'
import { BOT_MEMORY_SEED_INTRO } from '../../shared/bot-memory-lines'
import type { Bot } from '../../shared/bot-types'
import { starterSoul } from '../../shared/bot-soul'
import {
  BOT_PMO_SKILL_RELATIVE_PATH,
  buildBotPmoSkillMarkdown
} from '../../shared/bots/bot-pmo-skill'
import { ORCA_CLI_SHELL_LAUNCHER } from '../../shared/cli/orca-cli-display-command'
import { normalizeRuntimePathForComparison } from '../../shared/file-access/cross-platform-path'
import { errnoCodeOrUnknown } from '../../shared/errors/errno-code'
import type { ProjectGroup } from '../../shared/project/groups/project-group-types'
import { getDiskBaselineSignature } from '../../shared/file-write/disk-baseline-signature'
import { writeLocalTextFileWithDiskPrecondition } from '../filesystem/local-file-io/local-disk-write-precondition'
import { durableWriteTempPath, writeFileDurable } from '../filesystem/durable-file-write'
import { getCanonicalUserDataPath } from '../persistence/loading-store/user-data-path'

/** The disk a bot home lives on; only this computer's today, an SSH/WSL adapter later. */
export type BotHomeFilesystem = {
  /** Null when the file is missing or unreadable. */
  readText(path: string): Promise<string | null>
  /** Null when the file is missing or unreadable. */
  readBytes(path: string): Promise<Buffer | null>
  /** A folder's entry names; none when it is missing or unreadable. */
  listNames(path: string): Promise<string[]>
  /** A file's size and last change; null when it is missing or unreadable. */
  statFile(path: string): Promise<{ size: number; mtimeMs: number } | null>
  writeBytes(path: string, bytes: Uint8Array): Promise<void>
  /** Replaces the file whole or not at all: a crash mid-write leaves the old one. */
  replaceBytes(path: string, bytes: Uint8Array): Promise<void>
  /** `exclusive` leaves an existing file untouched and reports false. */
  writeText(path: string, text: string, options?: { exclusive?: boolean }): Promise<boolean>
  /** Writes `text` only if the file still holds `expected`; false when it changed meanwhile. */
  replaceText(path: string, expected: string, text: string): Promise<boolean>
  /** Creates missing parents; false when `path` itself already existed, so two creators never share it. */
  reserveDirectory(path: string): Promise<boolean>
  makeDirectory(path: string): Promise<void>
  removeTree(path: string): Promise<void>
}

export const localBotHomeFilesystem: BotHomeFilesystem = {
  readText: (path) => readFile(path, 'utf8').catch(() => null),
  readBytes: (path) => readFile(path).catch(() => null),
  listNames: (path) => readdir(path).catch(() => []),
  statFile: (path) =>
    stat(path).then(
      ({ size, mtimeMs }) => ({ size, mtimeMs }),
      () => null
    ),
  writeBytes: (path, bytes) => writeFile(path, bytes),
  replaceBytes: (path, bytes) => writeFileDurable(durableWriteTempPath(path), path, bytes),
  writeText: async (path, text, options) => {
    try {
      await writeFile(path, text, options?.exclusive ? { flag: 'wx' } : undefined)
      return true
    } catch (error) {
      if (options?.exclusive && errnoCodeOrUnknown(error) === 'EEXIST') {
        return false
      }
      throw error
    }
  },
  replaceText: async (path, expected, text) =>
    (
      await writeLocalTextFileWithDiskPrecondition(path, text, {
        expectedSignature: getDiskBaselineSignature(expected)
      })
    ).ok,
  reserveDirectory: async (path) => {
    await mkdir(dirname(path), { recursive: true })
    try {
      await mkdir(path)
      return true
    } catch (error) {
      if (errnoCodeOrUnknown(error) === 'EEXIST') {
        return false
      }
      throw error
    }
  },
  makeDirectory: async (path) => {
    await mkdir(path, { recursive: true })
  },
  removeTree: (path) => rm(path, { recursive: true, force: true })
}

export type BotsRootPaths = {
  userData: string
  appData: string
  home: string
  xdgDataHome?: string
}

// A shared-home SSH server's per-machine data root, `~/.orca-<machine key prefix>`.
const MACHINE_DATA_ROOT = /^\.orca-[a-f0-9]{8}$/u

/** The hidden Bots project group's folder: `~/.orca/bots` for every profile a real setup runs on
 *  (desktop, shared dev, orcad's defaults, shared-home servers), `<userData>/bots` for any other
 *  data folder, so isolated runs never write into the real setup. */
export function botsRootFolder(paths: BotsRootPaths = currentBotsRootPaths()): string {
  // Case-folded: app.setName can recase a default profile's path on case-insensitive disks.
  const comparable = (path: string) => normalizeRuntimePathForComparison(path).toLowerCase()
  const userData = comparable(paths.userData)
  const standardProfiles = [
    join(paths.appData, 'orca'),
    join(paths.appData, 'orca-dev'),
    join(paths.home, '.orca'),
    ...(paths.xdgDataHome ? [join(paths.xdgDataHome, 'Orca')] : [])
  ].map(comparable)
  const machineDataRoot =
    comparable(dirname(paths.userData)) === comparable(paths.home) &&
    MACHINE_DATA_ROOT.test(basename(userData))
  return standardProfiles.includes(userData) || machineDataRoot
    ? join(paths.home, '.orca', 'bots')
    : join(paths.userData, 'bots')
}

function currentBotsRootPaths(): BotsRootPaths {
  return {
    userData: getCanonicalUserDataPath(),
    appData: getAppEnvironment().getPath('appData'),
    home: homedir(),
    xdgDataHome: process.env.XDG_DATA_HOME || undefined
  }
}

/** Bots are listed as bots, never as a project. */
export function isBotsProjectGroup(
  group: Pick<ProjectGroup, 'parentPath' | 'connectionId'>,
  botsRoot: string = botsRootFolder()
): boolean {
  return (
    !group.connectionId &&
    typeof group.parentPath === 'string' &&
    normalizeRuntimePathForComparison(group.parentPath) ===
      normalizeRuntimePathForComparison(botsRoot)
  )
}

/** `<bots root>/<bot.folder>`. */
export function botHomeFolder(
  bot: Pick<Bot, 'folder'>,
  botsRoot: string = botsRootFolder()
): string {
  return join(botsRoot, bot.folder)
}

type BotHomeFile = { path: string; text: string }

/** Apostrophes in single quotes, in the shells a bot's agent runs here; cmd.exe has none. */
export const BOT_SHELL_QUOTING =
  process.platform === 'win32'
    ? "write an apostrophe as `''` in PowerShell or `'\\''` in Bash; cmd.exe has no single quotes, so use double quotes there"
    : "write an apostrophe as `'\\''`"

/** Orca's auto-maintained header above the custom-instructions markers in AGENTS.md. */
export function botAgentsSystemSection(bot: Pick<Bot, 'name'>, orgSection?: string | null): string {
  const base = buildBotAgentsSystemHeader(bot.name, BOT_SHELL_QUOTING)
  const extra = orgSection?.trim()
  return extra ? `${base}\n\n${extra}` : base
}

export const BOT_HOME_ORCA_CLI = process.platform === 'win32' ? 'orca' : ORCA_CLI_SHELL_LAUNCHER

/** Orca owns these headers and rewrites them on drift while preserving custom AGENTS.md instructions. */
export function generatedBotHomeFiles(
  bot: Bot,
  existingAgentsMd?: string | null,
  orgSection?: string | null
): BotHomeFile[] {
  const clearedLook = bot.avatarRevision ? null : undefined
  const files: BotHomeFile[] = [
    {
      path: 'AGENTS.md',
      text: mergeBotAgentsSystemUpdate(existingAgentsMd, botAgentsSystemSection(bot, orgSection))
    },
    { path: 'CLAUDE.md', text: '@AGENTS.md\n' },
    {
      path: 'bot.json',
      text: `${JSON.stringify(
        {
          id: bot.id,
          name: bot.name,
          ...(bot.title ? { title: bot.title } : {}),
          ...(bot.reportsTo ? { reportsTo: bot.reportsTo } : {}),
          ...(bot.isLead ? { isLead: true } : {}),
          ...(bot.isProjectManager ? { isProjectManager: true } : {}),
          ...(bot.delegationPolicy ? { delegationPolicy: bot.delegationPolicy } : {}),
          agent: bot.agent,
          avatar: bot.avatar,
          avatarColor: bot.avatarColor ?? clearedLook,
          avatarOutfit: bot.avatarOutfit ?? clearedLook,
          generatedOverMascot: bot.generatedOverMascot,
          avatarRevisionEpoch: bot.avatarRevisionEpoch,
          // Kept here as well as in the record, which saves on a debounce: after a crash the higher of
          // the two is still at least every revision a write acknowledged.
          ...(bot.avatarRevision ? { avatarRevision: bot.avatarRevision } : {}),
          members: bot.members,
          ...(bot.skillProjects?.length ? { skillProjects: bot.skillProjects } : {})
        },
        null,
        2
      )}\n`
    }
  ]
  if (bot.isProjectManager) {
    files.push({
      path: BOT_PMO_SKILL_RELATIVE_PATH,
      text: buildBotPmoSkillMarkdown(bot.name, BOT_HOME_ORCA_CLI)
    })
  }
  return files
}

/** The user's own; written only when missing, so a re-created bot keeps its soul and memory. A bot
 *  made from a template or proposal starts with that soul instead of the starter. */
export function seededBotHomeFiles(bot: Bot, soul?: string): BotHomeFile[] {
  return [
    {
      path: 'SOUL.md',
      text: soul ?? starterSoul(bot.name)
    },
    { path: 'MEMORY.md', text: BOT_MEMORY_SEED }
  ]
}

export const BOT_MEMORY_SEED = `# Memory\n\n${BOT_MEMORY_SEED_INTRO}\n`

function preservedOrgSection(existingAgentsMd: string | null | undefined): string | null {
  const { system } = splitBotAgentsFile(existingAgentsMd)
  const heading = '## Organization & Reporting'
  const idx = system.indexOf(heading)
  return idx === -1 ? null : system.slice(idx).trim()
}

/** Safe to repeat: seeded files are never overwritten and generated ones are written only on change. */
export async function writeBotHome(
  fs: BotHomeFilesystem,
  folder: string,
  bot: Bot,
  soul?: string,
  orgSection?: string | null
): Promise<void> {
  await assertBotOwnsHome(fs, folder, bot.id)
  await fs.makeDirectory(join(folder, 'memory'))
  for (const file of seededBotHomeFiles(bot, soul)) {
    await fs.writeText(join(folder, file.path), file.text, { exclusive: true })
  }
  const existingAgentsMd = await fs.readText(join(folder, 'AGENTS.md'))
  const resolvedOrg = orgSection === undefined ? preservedOrgSection(existingAgentsMd) : orgSection
  for (const file of generatedBotHomeFiles(bot, existingAgentsMd, resolvedOrg)) {
    const path = join(folder, file.path)
    const current = file.path === 'AGENTS.md' ? existingAgentsMd : await fs.readText(path)
    if (current !== file.text) {
      if (file.path.includes('/')) {
        await fs.makeDirectory(dirname(path))
      }
      await fs.writeText(path, file.text)
    }
  }
  if (!bot.isProjectManager) {
    const pmoSkillPath = join(folder, BOT_PMO_SKILL_RELATIVE_PATH)
    if ((await fs.readText(pmoSkillPath)) !== null) {
      await fs.removeTree(dirname(pmoSkillPath)).catch(() => undefined)
    }
  }
}

/** Refuses a home whose bot.json names another bot; a missing one (new or partly removed home) is this bot's. */
export async function assertBotOwnsHome(
  fs: BotHomeFilesystem,
  folder: string,
  botId: string
): Promise<void> {
  const text = await fs.readText(join(folder, 'bot.json'))
  let id: unknown
  try {
    const record: unknown = text === null ? null : JSON.parse(text)
    id = typeof record === 'object' && record !== null && 'id' in record ? record.id : undefined
  } catch {
    id = undefined
  }
  if (typeof id === 'string' && id !== botId) {
    throw new Error('bot_folder_not_owned')
  }
}
