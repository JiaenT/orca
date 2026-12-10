import { readFile } from 'node:fs/promises'
import {
  BOT_APPROVAL_STATUSES,
  BOT_PMO_TASK_STATUS_INPUTS,
  type BotApprovalRecord,
  type BotApprovalStatus,
  type BotGroup,
  type BotPmoTaskStatusInput
} from '../../shared/bots/bot-group'
import type { BotItem } from '../../shared/bots/bot-items'
import { resolveCallerFilePath } from '../arguments/caller-file-path'
import {
  getOptionalStringFlag,
  getOptionalStringFlagAllowingEmpty,
  getRepeatedStringFlag,
  getRequiredStringFlag
} from '../arguments/flags'
import { callerChat } from '../automations/automation-caller-chat'
import type { CommandHandler } from '../dispatch/dispatch'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import { callBots, findBot } from './bot'

function parseTaskStatus(raw: string | undefined): BotPmoTaskStatusInput | undefined {
  if (raw === undefined) {
    return undefined
  }
  const match = BOT_PMO_TASK_STATUS_INPUTS.find((status) => status === raw)
  if (!match) {
    throw new RuntimeClientError(
      'invalid_argument',
      `--status must be one of: ${BOT_PMO_TASK_STATUS_INPUTS.join(', ')}`
    )
  }
  return match
}

function parseApprovalStatus(raw: string | undefined): BotApprovalStatus | 'all' | undefined {
  if (raw === undefined || raw === 'all') {
    return raw
  }
  const match = BOT_APPROVAL_STATUSES.find((status) => status === raw)
  if (!match) {
    throw new RuntimeClientError(
      'invalid_argument',
      `--status must be one of: ${BOT_APPROVAL_STATUSES.join(', ')}, all`
    )
  }
  return match
}

function nullableFlagValue(raw: string | undefined): string | null | undefined {
  if (raw === undefined) {
    return undefined
  }
  const trimmed = raw.trim()
  return trimmed === 'none' || trimmed === '' ? null : trimmed
}

export const BOT_PMO_HANDLERS: Record<string, CommandHandler> = {
  'bot pmo brief read': async ({ flags, client, json }) => {
    const groupId = getRequiredStringFlag(flags, 'group')
    const result = await callBots<{ content: string; path: string; exists: boolean }>(
      client,
      'bots.pmo.brief.read',
      { ...callerChat(), groupId }
    )
    printResult(result, json, (value) => (value.exists ? value.content : '(PROJECT.md is empty.)'))
  },
  'bot pmo brief write': async ({ flags, client, cwd, json }) => {
    const groupId = getRequiredStringFlag(flags, 'group')
    const inline = getOptionalStringFlagAllowingEmpty(flags, 'content')
    const file = getOptionalStringFlag(flags, 'file')
    if (inline !== undefined && file !== undefined) {
      throw new RuntimeClientError('invalid_argument', 'Pass either --content or --file, not both.')
    }
    if (inline === undefined && file === undefined) {
      throw new RuntimeClientError('invalid_argument', 'Pass --content or --file.')
    }
    const content =
      file !== undefined ? await readFile(resolveCallerFilePath(file, cwd), 'utf8') : inline!
    const result = await callBots<{
      brief: { content: string; path: string; exists: boolean }
    }>(client, 'bots.pmo.brief.write', { ...callerChat(), groupId, content })
    printResult(result, json, (value) => `Updated PROJECT.md (${value.brief.path}).`)
  },
  'bot pmo add-members': async ({ flags, client, json }) => {
    const groupId = getRequiredStringFlag(flags, 'group')
    const selectors = getRepeatedStringFlag(flags, 'bot')
    if (selectors.length === 0) {
      throw new RuntimeClientError('invalid_argument', 'Pass at least one --bot <name-or-id>.')
    }
    const reason = getOptionalStringFlag(flags, 'reason')
    const resolvedBots = await Promise.all(selectors.map((selector) => findBot(client, selector)))
    const botIds = resolvedBots.map((bot) => bot.id)
    const result = await callBots<{
      mode: 'approve' | 'auto'
      executed?: boolean
      alreadyMembers?: boolean
      queued?: boolean
      group?: BotGroup
      approval?: BotApprovalRecord
    }>(client, 'bots.pmo.addMembers', {
      ...callerChat(),
      groupId,
      botIds,
      ...(reason ? { reason } : {})
    })
    printResult(result, json, (value) => {
      if (value.alreadyMembers) {
        return 'Requested Agents are already members of this group.'
      }
      if (value.queued && value.approval) {
        return `Queued Inbox approval ${value.approval.id}: ${value.approval.title}`
      }
      return `Added ${resolvedBots.map((bot) => bot.name).join(', ')} to the group.`
    })
  },
  'bot pmo task create': async ({ flags, client, json }) => {
    const groupId = getRequiredStringFlag(flags, 'group')
    const title = getRequiredStringFlag(flags, 'title')
    const code = getOptionalStringFlag(flags, 'code')
    const description = getOptionalStringFlag(flags, 'description')
    const status = parseTaskStatus(getOptionalStringFlag(flags, 'status'))
    const assigneeRaw = getOptionalStringFlag(flags, 'assignee')
    const assigneeBotId =
      assigneeRaw && assigneeRaw !== 'none' ? (await findBot(client, assigneeRaw)).id : undefined
    const branch = getOptionalStringFlag(flags, 'branch')
    const repoId = getOptionalStringFlag(flags, 'repo')
    const worktreePath = getOptionalStringFlag(flags, 'worktree')

    const result = await callBots<{
      mode: 'approve' | 'auto'
      executed?: boolean
      queued?: boolean
      item?: BotItem
      approval?: BotApprovalRecord
    }>(client, 'bots.pmo.task.create', {
      ...callerChat(),
      groupId,
      title,
      ...(code ? { code } : {}),
      ...(description ? { description } : {}),
      ...(status ? { status } : {}),
      ...(assigneeBotId ? { assigneeBotId } : {}),
      ...(repoId ? { repoId } : {}),
      ...(branch ? { branch } : {}),
      ...(worktreePath ? { worktreePath } : {})
    })
    printResult(result, json, (value) => {
      if (value.queued && value.approval) {
        return `Queued Inbox approval ${value.approval.id}: ${value.approval.title}`
      }
      return value.item
        ? `Created task #${value.item.number} ${value.item.title}.`
        : 'Task created.'
    })
  },
  'bot pmo task update': async ({ flags, client, json }) => {
    const groupId = getRequiredStringFlag(flags, 'group')
    const taskId = getRequiredStringFlag(flags, 'task')
    const code = getOptionalStringFlag(flags, 'code')
    const title = getOptionalStringFlag(flags, 'title')
    const descriptionRaw = getOptionalStringFlagAllowingEmpty(flags, 'description')
    const status = parseTaskStatus(getOptionalStringFlag(flags, 'status'))
    const note = getOptionalStringFlag(flags, 'note')
    const assigneeRaw = getOptionalStringFlag(flags, 'assignee')
    const assigneeBotId =
      assigneeRaw === undefined
        ? undefined
        : assigneeRaw === 'none'
          ? null
          : (await findBot(client, assigneeRaw)).id
    const branch = nullableFlagValue(getOptionalStringFlagAllowingEmpty(flags, 'branch'))
    const repoId = nullableFlagValue(getOptionalStringFlagAllowingEmpty(flags, 'repo'))
    const worktreePath = nullableFlagValue(getOptionalStringFlagAllowingEmpty(flags, 'worktree'))
    const description =
      descriptionRaw === undefined ? undefined : descriptionRaw.trim() ? descriptionRaw : null

    const result = await callBots<{ item: BotItem }>(client, 'bots.pmo.task.update', {
      ...callerChat(),
      groupId,
      taskId,
      ...(code !== undefined ? { code } : {}),
      ...(title !== undefined ? { title } : {}),
      ...(description !== undefined ? { description } : {}),
      ...(status !== undefined ? { status } : {}),
      ...(note !== undefined ? { note } : {}),
      ...(assigneeBotId !== undefined ? { assigneeBotId } : {}),
      ...(repoId !== undefined ? { repoId } : {}),
      ...(branch !== undefined ? { branch } : {}),
      ...(worktreePath !== undefined ? { worktreePath } : {})
    })
    printResult(
      result,
      json,
      (value) => `Updated #${value.item.number} ${value.item.title} (${value.item.status}).`
    )
  },
  'bot approve request': async ({ flags, client, json }) => {
    const kind = getOptionalStringFlag(flags, 'kind') ?? 'decision'
    if (kind !== 'decision') {
      throw new RuntimeClientError(
        'invalid_argument',
        `--kind ${kind} is queued via its dedicated PMO command; use --kind decision here.`
      )
    }
    const groupId = getOptionalStringFlag(flags, 'group')
    const title = getRequiredStringFlag(flags, 'title')
    const question = getRequiredStringFlag(flags, 'question')
    const summary = getOptionalStringFlag(flags, 'summary') ?? question
    const recommendation = getOptionalStringFlag(flags, 'recommendation')

    const result = await callBots<{ approval: BotApprovalRecord }>(
      client,
      'bots.approvals.create',
      {
        ...callerChat(),
        title,
        summary,
        payload: {
          kind: 'decision',
          ...(groupId ? { groupId } : {}),
          question,
          ...(recommendation ? { recommendation } : {})
        }
      }
    )
    printResult(
      result,
      json,
      (value) => `Queued decision in owner Inbox (${value.approval.id}): ${value.approval.title}`
    )
  },
  'bot approve list': async ({ flags, client, json }) => {
    const status = parseApprovalStatus(getOptionalStringFlag(flags, 'status'))
    const groupId = getOptionalStringFlag(flags, 'group')
    const result = await callBots<{ approvals: BotApprovalRecord[]; pendingCount: number }>(
      client,
      'bots.approvals.list',
      {
        ...(status ? { status } : {}),
        ...(groupId ? { groupId } : {})
      }
    )
    printResult(result, json, (value) => {
      if (value.approvals.length === 0) {
        return 'No matching Inbox approvals.'
      }
      return value.approvals
        .map(
          (entry) =>
            `[${entry.status}] ${entry.id} (${entry.kind}) — ${entry.title} (by ${entry.requesterBotName})`
        )
        .join('\n')
    })
  }
}
