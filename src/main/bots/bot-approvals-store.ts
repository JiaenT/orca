import { randomUUID } from 'node:crypto'
import { mkdir, readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import {
  BOT_APPROVALS_MAX,
  BotApprovalsDocumentSchema,
  type BotApprovalKind,
  type BotApprovalPayload,
  type BotApprovalRecord,
  type BotApprovalStatus,
  type BotApprovalsDocument
} from '../../shared/bots/bot-inbox-approvals'
import { runKeyedSerializedOperation } from '../../shared/concurrency/keyed-serialized-operations'
import { durableWriteTempPath, writeFileDurable } from '../filesystem/durable-file-write'
import { botsRootFolder } from './bot-home'

const INBOX_DIR = '_inbox'
const APPROVALS_FILE = 'approvals.json'
const EMPTY_DOC: BotApprovalsDocument = { version: 1, approvals: [] }
const approvalQueues = new Map<string, Promise<void>>()

export function botApprovalsPath(botsRoot: string = botsRootFolder()): string {
  return join(botsRoot, INBOX_DIR, APPROVALS_FILE)
}

export async function readBotApprovals(botsRoot?: string): Promise<BotApprovalsDocument> {
  const path = botApprovalsPath(botsRoot)
  const raw = await readFile(path, 'utf8').catch(() => null)
  if (raw === null) {
    return EMPTY_DOC
  }
  try {
    const parsed = BotApprovalsDocumentSchema.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : EMPTY_DOC
  } catch {
    return EMPTY_DOC
  }
}

async function writeBotApprovals(doc: BotApprovalsDocument, botsRoot?: string): Promise<void> {
  const path = botApprovalsPath(botsRoot)
  await mkdir(dirname(path), { recursive: true })
  await writeFileDurable(
    durableWriteTempPath(path),
    path,
    Buffer.from(`${JSON.stringify(doc, null, 2)}\n`, 'utf8')
  )
}

function enqueueApprovalWrite<T>(
  work: () => Promise<T>,
  botsRoot: string = botsRootFolder()
): Promise<T> {
  return runKeyedSerializedOperation(approvalQueues, botsRoot, work)
}

export type CreateBotApprovalInput = {
  kind: BotApprovalKind
  title: string
  summary: string
  requesterBotId: string
  requesterBotName: string
  groupId?: string
  groupName?: string
  payload: BotApprovalPayload
}

export async function listBotApprovals(
  options: {
    status?: BotApprovalStatus | 'all'
    groupId?: string
    limit?: number
  } = {},
  botsRoot?: string
): Promise<{ approvals: BotApprovalRecord[]; pendingCount: number }> {
  const doc = await readBotApprovals(botsRoot)
  const sorted = [...doc.approvals].sort((a, b) => b.createdAt - a.createdAt)
  const pendingCount = sorted.reduce(
    (count, entry) => (entry.status === 'pending' ? count + 1 : count),
    0
  )
  const filtered = sorted.filter((entry) => {
    if (options.groupId && entry.groupId !== options.groupId) {
      return false
    }
    if (options.status && options.status !== 'all' && entry.status !== options.status) {
      return false
    }
    return true
  })
  const limit = options.limit ?? filtered.length
  return { approvals: filtered.slice(0, limit), pendingCount }
}

export async function getBotApproval(
  approvalId: string,
  botsRoot?: string
): Promise<BotApprovalRecord> {
  const doc = await readBotApprovals(botsRoot)
  const found = doc.approvals.find((entry) => entry.id === approvalId)
  if (!found) {
    throw new Error('bot_approval_not_found')
  }
  return found
}

export async function createBotApproval(
  input: CreateBotApprovalInput,
  botsRoot?: string
): Promise<BotApprovalRecord> {
  return enqueueApprovalWrite(async () => {
    const doc = await readBotApprovals(botsRoot)
    const record: BotApprovalRecord = {
      id: randomUUID(),
      kind: input.kind,
      status: 'pending',
      title: input.title.trim(),
      summary: input.summary,
      requesterBotId: input.requesterBotId,
      requesterBotName: input.requesterBotName,
      ...(input.groupId ? { groupId: input.groupId } : {}),
      ...(input.groupName ? { groupName: input.groupName } : {}),
      payload: input.payload,
      createdAt: Date.now()
    }
    const nextApprovals = [record, ...doc.approvals].slice(0, BOT_APPROVALS_MAX)
    await writeBotApprovals({ version: 1, approvals: nextApprovals }, botsRoot)
    return record
  }, botsRoot)
}

export async function updateBotApproval(
  approvalId: string,
  updater: (current: BotApprovalRecord) => BotApprovalRecord,
  botsRoot?: string
): Promise<BotApprovalRecord> {
  return enqueueApprovalWrite(async () => {
    const doc = await readBotApprovals(botsRoot)
    const index = doc.approvals.findIndex((entry) => entry.id === approvalId)
    if (index === -1) {
      throw new Error('bot_approval_not_found')
    }
    const current = doc.approvals[index]!
    if (current.status !== 'pending') {
      throw new Error('bot_approval_already_resolved')
    }
    const updated = updater(current)
    const nextApprovals = [...doc.approvals]
    nextApprovals[index] = updated
    await writeBotApprovals({ version: 1, approvals: nextApprovals }, botsRoot)
    return updated
  }, botsRoot)
}

export async function countPendingBotApprovals(botsRoot?: string): Promise<number> {
  const doc = await readBotApprovals(botsRoot)
  return doc.approvals.reduce((count, entry) => (entry.status === 'pending' ? count + 1 : count), 0)
}
