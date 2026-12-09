import { randomUUID } from 'node:crypto'
import { mkdir, readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { z } from 'zod'
import {
  BOT_GROUP_TASKS_MAX,
  BotGroupTasksDocumentSchema,
  deriveBotGroupTaskPrefix,
  normalizeTaskCode,
  parsePrefixedTaskSeq,
  sortBotGroupTasks,
  suggestNextTaskCode,
  type BotGroup,
  type BotGroupTask,
  type BotGroupTaskCreate,
  type BotGroupTaskUpdate,
  type BotGroupTasksDocument
} from '../../shared/bots/bot-group'
import type { Repo } from '../../shared/repository/repo-types'
import { durableWriteTempPath, writeFileDurable } from '../filesystem/durable-file-write'
import { botHomeFolder, botsRootFolder } from './bot-home'

export const BOT_GROUP_TASKS_FILE = 'tasks.json'

export type BotGroupTasksHost = {
  runtime: {
    listRepos?: () => readonly Repo[]
  }
  store: {
    get: (id: string) => BotGroup
  }
  changed: (groupId?: string) => void
}

const EMPTY_DOC: BotGroupTasksDocument = { nextSeq: 1, tasks: [] }
const groupTaskQueues = new Map<string, Promise<unknown>>()

function enqueueGroupTaskWrite<T>(groupId: string, work: () => Promise<T>): Promise<T> {
  const prev = groupTaskQueues.get(groupId) ?? Promise.resolve()
  const run = prev.then(work, work)
  const settled = run.then(
    () => undefined,
    () => undefined
  )
  groupTaskQueues.set(groupId, settled)
  return run
}

/** Disk path to a project room's `tasks.json` file inside its home folder. */
export function botGroupTasksPath(
  group: Pick<BotGroup, 'folder'>,
  botsRoot: string = botsRootFolder()
): string {
  return join(botHomeFolder({ folder: group.folder }, botsRoot), BOT_GROUP_TASKS_FILE)
}

export async function readBotGroupTasks(
  group: Pick<BotGroup, 'folder'>,
  botsRoot?: string
): Promise<BotGroupTasksDocument> {
  const path = botGroupTasksPath(group, botsRoot)
  const raw = await readFile(path, 'utf8').catch(() => null)
  if (raw === null) {
    return EMPTY_DOC
  }
  try {
    const parsed = BotGroupTasksDocumentSchema.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : EMPTY_DOC
  } catch {
    return EMPTY_DOC
  }
}

async function writeBotGroupTasks(
  group: Pick<BotGroup, 'folder'>,
  doc: BotGroupTasksDocument,
  botsRoot?: string
): Promise<void> {
  const path = botGroupTasksPath(group, botsRoot)
  await mkdir(dirname(path), { recursive: true })
  await writeFileDurable(
    durableWriteTempPath(path),
    path,
    Buffer.from(`${JSON.stringify(doc, null, 2)}\n`, 'utf8')
  )
}

export function resolveGroupTaskPrefix(
  group: Pick<BotGroup, 'name' | 'projectRepoIds'>,
  repos: readonly Pick<Repo, 'id' | 'displayName'>[]
): string {
  const firstRepoId = group.projectRepoIds?.[0]
  const firstRepoName = firstRepoId
    ? repos.find((repo) => repo.id === firstRepoId)?.displayName
    : undefined
  return deriveBotGroupTaskPrefix(group.name, firstRepoName)
}

function nextCodeForDoc(
  group: Pick<BotGroup, 'name' | 'projectRepoIds'>,
  doc: BotGroupTasksDocument,
  repos: readonly Pick<Repo, 'id' | 'displayName'>[]
): string {
  return suggestNextTaskCode(resolveGroupTaskPrefix(group, repos), doc.nextSeq, doc.tasks)
}

function applyNullableText(
  nextValue: string | null | undefined,
  currentValue: string | undefined,
  transform?: (trimmed: string) => string
): string | undefined {
  if (nextValue === null) {
    return undefined
  }
  if (nextValue !== undefined) {
    const trimmed = nextValue.trim()
    if (!trimmed) {
      return undefined
    }
    return transform ? transform(trimmed) : trimmed
  }
  return currentValue
}

function cleanBranchInput(value: string): string {
  return value.replace(/^refs\/heads\//, '')
}

function nextSeqAfterCreate(
  currentNextSeq: number,
  code: string,
  prefix: string,
  wasAutoCode: boolean
): number {
  const seqFromCode = parsePrefixedTaskSeq(code, prefix)
  if (seqFromCode !== null) {
    return Math.max(currentNextSeq, seqFromCode + 1)
  }
  return wasAutoCode ? currentNextSeq + 1 : currentNextSeq
}

export async function listGroupTasks(
  groups: BotGroupTasksHost,
  groupId: string,
  botsRoot?: string
): Promise<{ tasks: BotGroupTask[]; nextCode: string }> {
  const group = groups.store.get(groupId)
  const doc = await readBotGroupTasks(group, botsRoot)
  const repos = groups.runtime.listRepos?.() ?? []
  return {
    tasks: sortBotGroupTasks(doc.tasks),
    nextCode: nextCodeForDoc(group, doc, repos)
  }
}

export function createGroupTask(
  groups: BotGroupTasksHost,
  input: z.infer<typeof BotGroupTaskCreate>,
  botsRoot?: string
): Promise<{ task: BotGroupTask; tasks: BotGroupTask[]; nextCode: string }> {
  return enqueueGroupTaskWrite(input.groupId, async () => {
    const group = groups.store.get(input.groupId)
    const doc = await readBotGroupTasks(group, botsRoot)
    if (doc.tasks.length >= BOT_GROUP_TASKS_MAX) {
      throw new Error(`Project rooms hold at most ${BOT_GROUP_TASKS_MAX} tasks.`)
    }
    const repos = groups.runtime.listRepos?.() ?? []
    const prefix = resolveGroupTaskPrefix(group, repos)
    const normalizedInputCode = input.code ? normalizeTaskCode(input.code) : ''
    const code = normalizedInputCode || nextCodeForDoc(group, doc, repos)
    if (doc.tasks.some((task) => task.code.toLowerCase() === code.toLowerCase())) {
      throw new Error('bot_group_task_code_taken')
    }
    const now = Date.now()
    const description = applyNullableText(input.description, undefined)
    const assigneeBotId = applyNullableText(input.assigneeBotId, undefined)
    const repoId = applyNullableText(input.repoId, undefined)
    const worktreeId = applyNullableText(input.worktreeId, undefined)
    const worktreePath = applyNullableText(input.worktreePath, undefined)
    const branch = applyNullableText(input.branch, undefined, cleanBranchInput)
    const task: BotGroupTask = {
      id: randomUUID(),
      code,
      title: input.title.trim(),
      ...(description ? { description } : {}),
      status: input.status ?? 'todo',
      ...(assigneeBotId ? { assigneeBotId } : {}),
      ...(repoId ? { repoId } : {}),
      ...(worktreeId ? { worktreeId } : {}),
      ...(worktreePath ? { worktreePath } : {}),
      ...(branch ? { branch } : {}),
      createdAt: now,
      updatedAt: now
    }
    const updatedDoc: BotGroupTasksDocument = {
      nextSeq: nextSeqAfterCreate(doc.nextSeq, code, prefix, !normalizedInputCode),
      tasks: [...doc.tasks, task]
    }
    await writeBotGroupTasks(group, updatedDoc, botsRoot)
    groups.changed(group.id)
    return {
      task,
      tasks: sortBotGroupTasks(updatedDoc.tasks),
      nextCode: nextCodeForDoc(group, updatedDoc, repos)
    }
  })
}

export function updateGroupTask(
  groups: BotGroupTasksHost,
  input: z.infer<typeof BotGroupTaskUpdate>,
  botsRoot?: string
): Promise<{ task: BotGroupTask; tasks: BotGroupTask[]; nextCode: string }> {
  return enqueueGroupTaskWrite(input.groupId, async () => {
    const group = groups.store.get(input.groupId)
    const doc = await readBotGroupTasks(group, botsRoot)
    const existing = doc.tasks.find((task) => task.id === input.taskId)
    if (!existing) {
      throw new Error('bot_group_task_not_found')
    }
    const nextCodeValue =
      input.code !== undefined ? normalizeTaskCode(input.code) || existing.code : existing.code
    if (
      nextCodeValue.toLowerCase() !== existing.code.toLowerCase() &&
      doc.tasks.some(
        (task) => task.id !== existing.id && task.code.toLowerCase() === nextCodeValue.toLowerCase()
      )
    ) {
      throw new Error('bot_group_task_code_taken')
    }
    const description = applyNullableText(input.description, existing.description)
    const assigneeBotId = applyNullableText(input.assigneeBotId, existing.assigneeBotId)
    const repoId = applyNullableText(input.repoId, existing.repoId)
    const worktreeId = applyNullableText(input.worktreeId, existing.worktreeId)
    const worktreePath = applyNullableText(input.worktreePath, existing.worktreePath)
    const branch = applyNullableText(input.branch, existing.branch, cleanBranchInput)
    const task: BotGroupTask = {
      id: existing.id,
      code: nextCodeValue,
      title: input.title !== undefined ? input.title.trim() : existing.title,
      ...(description ? { description } : {}),
      status: input.status ?? existing.status,
      ...(assigneeBotId ? { assigneeBotId } : {}),
      ...(repoId ? { repoId } : {}),
      ...(worktreeId ? { worktreeId } : {}),
      ...(worktreePath ? { worktreePath } : {}),
      ...(branch ? { branch } : {}),
      createdAt: existing.createdAt,
      updatedAt: Date.now()
    }
    const updatedDoc: BotGroupTasksDocument = {
      nextSeq: doc.nextSeq,
      tasks: doc.tasks.map((entry) => (entry.id === task.id ? task : entry))
    }
    const repos = groups.runtime.listRepos?.() ?? []
    await writeBotGroupTasks(group, updatedDoc, botsRoot)
    groups.changed(group.id)
    return {
      task,
      tasks: sortBotGroupTasks(updatedDoc.tasks),
      nextCode: nextCodeForDoc(group, updatedDoc, repos)
    }
  })
}

export function deleteGroupTask(
  groups: BotGroupTasksHost,
  input: { groupId: string; taskId: string },
  botsRoot?: string
): Promise<{ deleted: boolean; tasks: BotGroupTask[]; nextCode: string }> {
  return enqueueGroupTaskWrite(input.groupId, async () => {
    const group = groups.store.get(input.groupId)
    const doc = await readBotGroupTasks(group, botsRoot)
    const nextTasks = doc.tasks.filter((task) => task.id !== input.taskId)
    const deleted = nextTasks.length !== doc.tasks.length
    const updatedDoc: BotGroupTasksDocument = {
      nextSeq: doc.nextSeq,
      tasks: nextTasks
    }
    if (deleted) {
      await writeBotGroupTasks(group, updatedDoc, botsRoot)
      groups.changed(group.id)
    }
    const repos = groups.runtime.listRepos?.() ?? []
    return {
      deleted,
      tasks: sortBotGroupTasks(updatedDoc.tasks),
      nextCode: nextCodeForDoc(group, updatedDoc, repos)
    }
  })
}
