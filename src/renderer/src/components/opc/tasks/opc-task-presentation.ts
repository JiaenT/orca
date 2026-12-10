import type { Bot } from '../../../../../shared/bot-types'
import {
  OPC_ISSUE_OWNER_ID,
  OPC_ISSUE_STATUSES,
  type OpcIssue,
  type OpcIssuePriority,
  type OpcIssueStatus
} from '../../../../../shared/opc'

export type OpcTaskViewMode = 'board' | 'list'
export type OpcTaskQuickFilter = 'all' | 'running' | 'needs'
export type OpcAgentRuntimeState = 'running' | 'needs' | 'idle'

export const OPC_STATUS_LABELS: Record<OpcIssueStatus, string> = {
  backlog: 'Backlog',
  todo: 'Todo',
  in_progress: 'In Progress',
  in_review: 'In Review',
  done: 'Done'
}

export const OPC_PRIORITY_LABELS: Record<OpcIssuePriority, string> = {
  high: '高优先级',
  medium: '中优先级',
  low: '低优先级'
}

export function isOpcIssueStatus(value: string): value is OpcIssueStatus {
  return OPC_ISSUE_STATUSES.some((status) => status === value)
}

export function isOpcTaskViewMode(value: string): value is OpcTaskViewMode {
  return value === 'board' || value === 'list'
}

export function filterOpcIssues(
  issues: readonly OpcIssue[],
  filters: {
    projectId: string | 'all'
    agentId: string | null
    quickFilter: OpcTaskQuickFilter
  }
): OpcIssue[] {
  return issues.filter((issue) => {
    if (filters.projectId !== 'all' && issue.projectId !== filters.projectId) {
      return false
    }
    if (filters.agentId && issue.assigneeId !== filters.agentId) {
      return false
    }
    if (
      filters.quickFilter === 'running' &&
      !(issue.status === 'in_progress' && issue.assigneeType === 'agent')
    ) {
      return false
    }
    if (filters.quickFilter === 'needs' && !issue.needsHuman) {
      return false
    }
    return true
  })
}

export function deriveAgentRuntimeState(
  issues: readonly OpcIssue[],
  agentId: string
): OpcAgentRuntimeState {
  let hasRunning = false
  for (const issue of issues) {
    if (issue.assigneeId !== agentId || issue.status === 'done') {
      continue
    }
    if (issue.needsHuman) {
      return 'needs'
    }
    if (issue.status === 'in_progress') {
      hasRunning = true
    }
  }
  return hasRunning ? 'running' : 'idle'
}

export function countOpenIssuesForAgent(issues: readonly OpcIssue[], agentId: string): number {
  let count = 0
  for (const issue of issues) {
    if (issue.assigneeId === agentId && issue.status !== 'done') {
      count += 1
    }
  }
  return count
}

export function resolveAssigneeDisplayName(
  issue: Pick<OpcIssue, 'assigneeType' | 'assigneeId'>,
  bots: readonly Pick<Bot, 'id' | 'name'>[]
): string {
  if (issue.assigneeType === 'human' || issue.assigneeId === OPC_ISSUE_OWNER_ID) {
    return '我 (Owner)'
  }
  return bots.find((bot) => bot.id === issue.assigneeId)?.name ?? issue.assigneeId
}

export function isEditableKeyboardTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false
  }
  const tag = target.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true
  }
  if (target.isContentEditable) {
    return true
  }
  return Boolean(target.closest('[contenteditable="true"], [role="textbox"]'))
}
