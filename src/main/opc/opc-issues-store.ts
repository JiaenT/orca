import { randomUUID } from 'node:crypto'
import { mkdir, readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { runKeyedSerializedOperation } from '../../shared/concurrency/keyed-serialized-operations'
import {
  OPC_ISSUE_COMMENTS_MAX,
  OPC_ISSUE_OWNER_ID,
  OPC_ISSUES_MAX,
  OpcIssuesDocumentSchema,
  countNeedsHumanIssues,
  formatOpcIssueId,
  sortOpcIssues,
  type OpcIssue,
  type OpcIssueComment,
  type OpcIssuesDocument
} from '../../shared/opc'
import type { BotGroup, BotGroupTask } from '../../shared/bots/bot-group'
import { durableWriteTempPath, writeFileDurable } from '../filesystem/durable-file-write'
import { botsRootFolder } from '../bots/bot-home'
import { readBotGroupTasks } from '../bots/bot-group-tasks-store'

const OPC_DIR = '_opc'
const ISSUES_FILE = 'issues.json'
const EMPTY_DOC: OpcIssuesDocument = { version: 1, nextSeq: 1, issues: [] }
const issueQueues = new Map<string, Promise<void>>()

export function opcIssuesPath(botsRoot: string = botsRootFolder()): string {
  return join(botsRoot, OPC_DIR, ISSUES_FILE)
}

function enqueueIssueWrite<T>(
  work: () => Promise<T>,
  botsRoot: string = botsRootFolder()
): Promise<T> {
  return runKeyedSerializedOperation(issueQueues, botsRoot, work)
}

export async function readOpcIssuesDocument(botsRoot?: string): Promise<OpcIssuesDocument> {
  const path = opcIssuesPath(botsRoot)
  const raw = await readFile(path, 'utf8').catch(() => null)
  if (raw === null) {
    return EMPTY_DOC
  }
  try {
    const parsed = OpcIssuesDocumentSchema.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : EMPTY_DOC
  } catch {
    return EMPTY_DOC
  }
}

async function writeOpcIssuesDocument(doc: OpcIssuesDocument, botsRoot?: string): Promise<void> {
  const path = opcIssuesPath(botsRoot)
  await mkdir(dirname(path), { recursive: true })
  await writeFileDurable(
    durableWriteTempPath(path),
    path,
    Buffer.from(`${JSON.stringify(doc, null, 2)}\n`, 'utf8')
  )
}

function convertLegacyGroupTask(
  group: Pick<BotGroup, 'id' | 'projectRepoIds'>,
  task: BotGroupTask,
  seq: number
): OpcIssue {
  const hasAgent = Boolean(task.assigneeBotId)
  return {
    id: formatOpcIssueId(seq),
    seq,
    title: task.title,
    description: task.description ?? '',
    status: task.status,
    needsHuman: task.status === 'in_review',
    ...(task.status === 'in_review' ? { attentionReason: '已完成执行 · 等待人工验收' } : {}),
    priority: 'medium',
    assigneeType: hasAgent ? 'agent' : 'human',
    assigneeId: task.assigneeBotId ?? OPC_ISSUE_OWNER_ID,
    projectId: task.repoId ?? group.projectRepoIds?.[0] ?? '',
    ...(task.worktreeId ? { worktreeId: task.worktreeId } : {}),
    ...(task.worktreePath ? { worktreePath: task.worktreePath } : {}),
    ...(task.branch ? { branch: task.branch } : {}),
    telemetry: {},
    runs: [],
    comments: [],
    sourceGroupId: group.id,
    sourceTaskId: task.id,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt
  }
}

/** One-time backward-compatible migration from legacy BotGroup `tasks.json` into `_opc/issues.json`. */
export async function ensureMigratedOpcIssues(
  groups: readonly Pick<BotGroup, 'id' | 'folder' | 'projectRepoIds'>[],
  botsRoot?: string
): Promise<OpcIssuesDocument> {
  const existing = await readOpcIssuesDocument(botsRoot)
  if (existing.migratedGroupTasks || existing.issues.length > 0 || groups.length === 0) {
    return existing
  }
  return enqueueIssueWrite(async () => {
    const current = await readOpcIssuesDocument(botsRoot)
    if (current.migratedGroupTasks || current.issues.length > 0) {
      return current
    }
    const migrated: OpcIssue[] = []
    let seq = current.nextSeq
    for (const group of groups) {
      const doc = await readBotGroupTasks(group, botsRoot)
      for (const task of doc.tasks) {
        if (migrated.length >= OPC_ISSUES_MAX) {
          break
        }
        migrated.push(convertLegacyGroupTask(group, task, seq))
        seq += 1
      }
    }
    const nextDoc: OpcIssuesDocument = {
      version: 1,
      nextSeq: seq,
      migratedGroupTasks: true,
      issues: migrated
    }
    if (migrated.length > 0) {
      await writeOpcIssuesDocument(nextDoc, botsRoot)
    }
    return nextDoc
  }, botsRoot)
}

export async function listOpcIssues(
  options: {
    projectId?: string
    assigneeId?: string
    needsHumanOnly?: boolean
    legacyGroups?: readonly Pick<BotGroup, 'id' | 'folder' | 'projectRepoIds'>[]
  } = {},
  botsRoot?: string
): Promise<{ issues: OpcIssue[]; nextSeq: number; needsHumanCount: number }> {
  const doc = options.legacyGroups
    ? await ensureMigratedOpcIssues(options.legacyGroups, botsRoot)
    : await readOpcIssuesDocument(botsRoot)
  const needsHumanCount = countNeedsHumanIssues(doc.issues)
  const filtered = doc.issues.filter((issue) => {
    if (options.projectId && issue.projectId !== options.projectId) {
      return false
    }
    if (options.assigneeId && issue.assigneeId !== options.assigneeId) {
      return false
    }
    if (options.needsHumanOnly && !issue.needsHuman) {
      return false
    }
    return true
  })
  return {
    issues: sortOpcIssues(filtered),
    nextSeq: doc.nextSeq,
    needsHumanCount
  }
}

export async function getOpcIssue(issueId: string, botsRoot?: string): Promise<OpcIssue | null> {
  const doc = await readOpcIssuesDocument(botsRoot)
  return doc.issues.find((issue) => issue.id === issueId) ?? null
}

export async function findOpcIssueByActiveSessionId(
  sessionId: string,
  botsRoot?: string
): Promise<OpcIssue | null> {
  const doc = await readOpcIssuesDocument(botsRoot)
  return doc.issues.find((issue) => issue.activeSessionId === sessionId) ?? null
}

export async function countNeedsHumanOpcIssues(botsRoot?: string): Promise<number> {
  const doc = await readOpcIssuesDocument(botsRoot)
  return countNeedsHumanIssues(doc.issues)
}

export async function appendOpcIssue(
  builder: (seq: number) => OpcIssue,
  botsRoot?: string
): Promise<{ issue: OpcIssue; issues: OpcIssue[]; nextSeq: number; needsHumanCount: number }> {
  return enqueueIssueWrite(async () => {
    const doc = await readOpcIssuesDocument(botsRoot)
    if (doc.issues.length >= OPC_ISSUES_MAX) {
      throw new Error(`OPC task board holds at most ${OPC_ISSUES_MAX} issues.`)
    }
    const usedIds = new Set(doc.issues.map((item) => item.id.toUpperCase()))
    let seq = Math.max(1, doc.nextSeq)
    while (usedIds.has(formatOpcIssueId(seq).toUpperCase())) {
      seq += 1
    }
    const issue = builder(seq)
    const nextDoc: OpcIssuesDocument = {
      version: 1,
      nextSeq: seq + 1,
      migratedGroupTasks: doc.migratedGroupTasks ?? true,
      issues: [...doc.issues, issue]
    }
    await writeOpcIssuesDocument(nextDoc, botsRoot)
    return {
      issue,
      issues: sortOpcIssues(nextDoc.issues),
      nextSeq: nextDoc.nextSeq,
      needsHumanCount: countNeedsHumanIssues(nextDoc.issues)
    }
  }, botsRoot)
}

export async function mutateOpcIssue(
  issueId: string,
  updater: (current: OpcIssue) => OpcIssue,
  botsRoot?: string
): Promise<{ issue: OpcIssue; issues: OpcIssue[]; nextSeq: number; needsHumanCount: number }> {
  return enqueueIssueWrite(async () => {
    const doc = await readOpcIssuesDocument(botsRoot)
    const index = doc.issues.findIndex((item) => item.id === issueId)
    if (index === -1) {
      throw new Error('opc_issue_not_found')
    }
    const updated = updater(doc.issues[index]!)
    const nextIssues = [...doc.issues]
    nextIssues[index] = updated
    const nextDoc: OpcIssuesDocument = {
      version: 1,
      nextSeq: doc.nextSeq,
      migratedGroupTasks: doc.migratedGroupTasks ?? true,
      issues: nextIssues
    }
    await writeOpcIssuesDocument(nextDoc, botsRoot)
    return {
      issue: updated,
      issues: sortOpcIssues(nextDoc.issues),
      nextSeq: nextDoc.nextSeq,
      needsHumanCount: countNeedsHumanIssues(nextDoc.issues)
    }
  }, botsRoot)
}

export async function deleteOpcIssue(
  issueId: string,
  botsRoot?: string
): Promise<{ deleted: boolean; issues: OpcIssue[]; nextSeq: number; needsHumanCount: number }> {
  return enqueueIssueWrite(async () => {
    const doc = await readOpcIssuesDocument(botsRoot)
    const nextIssues = doc.issues.filter((item) => item.id !== issueId)
    const deleted = nextIssues.length !== doc.issues.length
    const nextDoc: OpcIssuesDocument = {
      version: 1,
      nextSeq: doc.nextSeq,
      migratedGroupTasks: doc.migratedGroupTasks ?? true,
      issues: nextIssues
    }
    if (deleted) {
      await writeOpcIssuesDocument(nextDoc, botsRoot)
    }
    return {
      deleted,
      issues: sortOpcIssues(nextDoc.issues),
      nextSeq: nextDoc.nextSeq,
      needsHumanCount: countNeedsHumanIssues(nextDoc.issues)
    }
  }, botsRoot)
}

export function buildOpcIssueComment(input: {
  authorType: 'human' | 'agent'
  authorId: string
  authorName?: string
  body: string
  now?: number
}): OpcIssueComment {
  return {
    id: randomUUID(),
    authorType: input.authorType,
    authorId: input.authorId,
    ...(input.authorName ? { authorName: input.authorName } : {}),
    body: input.body.trim(),
    createdAt: input.now ?? Date.now()
  }
}

export function appendOpcIssueComment(
  comments: readonly OpcIssueComment[],
  comment: OpcIssueComment
): OpcIssueComment[] {
  return [...comments, comment].slice(-OPC_ISSUE_COMMENTS_MAX)
}
