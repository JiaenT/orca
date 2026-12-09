import { describe, expect, it } from 'vitest'
import {
  activeTasksForBot,
  buildTaskDispatchMessage,
  deriveBotGroupTaskPrefix,
  extractTaskCodeFromBranch,
  normalizeTaskCode,
  sanitizeWorktreeSeedName,
  sortBotGroupTasks,
  suggestNextTaskCode,
  suggestTaskBranchName,
  type BotGroupTask
} from './bot-group-tasks'

describe('bot-group-tasks shared helpers', () => {
  it('derives short uppercase ticket prefixes from repo and group names', () => {
    expect(deriveBotGroupTaskPrefix('bigsmart', 'big_smart')).toBe('BS')
    expect(deriveBotGroupTaskPrefix('Orca OPC')).toBe('OO')
    expect(deriveBotGroupTaskPrefix('orca')).toBe('ORCA')
    expect(deriveBotGroupTaskPrefix('paperclip')).toBe('PAP')
    expect(deriveBotGroupTaskPrefix('项目研发群')).toBe('TASK')
  })

  it('normalizes codes, suggests non-conflicting sequences, and derives git branch slugs', () => {
    expect(normalizeTaskCode('  qnr 4821  ')).toBe('qnr-4821')
    expect(
      suggestNextTaskCode('BS', 1, [{ code: 'BS-1' }, { code: 'bs-2' }, { code: 'QNR-4821' }])
    ).toBe('BS-3')
    expect(suggestTaskBranchName('BS-101')).toBe('feat/bs-101')
    expect(suggestTaskBranchName('QNR-4821')).toBe('feat/qnr-4821')
    expect(sanitizeWorktreeSeedName('BS-101')).toBe('bs-101')
    expect(extractTaskCodeFromBranch('feat/bs-101-retry')).toBe('BS-101')
    expect(extractTaskCodeFromBranch('refs/heads/fix/QNR-4821')).toBe('QNR-4821')
    expect(extractTaskCodeFromBranch('main')).toBeNull()
  })

  it('sorts tasks by active status priority and filters active tasks per assignee', () => {
    const tasks: BotGroupTask[] = [
      {
        id: '1',
        code: 'BS-1',
        title: 'Done work',
        status: 'done',
        assigneeBotId: 'a',
        createdAt: 1,
        updatedAt: 100
      },
      {
        id: '2',
        code: 'BS-2',
        title: 'Queued',
        status: 'todo',
        assigneeBotId: 'a',
        createdAt: 1,
        updatedAt: 200
      },
      {
        id: '3',
        code: 'BS-3',
        title: 'Reviewing',
        status: 'in_review',
        assigneeBotId: 'b',
        createdAt: 1,
        updatedAt: 50
      },
      {
        id: '4',
        code: 'BS-4',
        title: 'Coding',
        status: 'in_progress',
        assigneeBotId: 'a',
        createdAt: 1,
        updatedAt: 80
      }
    ]
    expect(sortBotGroupTasks(tasks).map((task) => task.code)).toEqual([
      'BS-4',
      'BS-3',
      'BS-2',
      'BS-1'
    ])
    expect(activeTasksForBot(tasks, 'a').map((task) => task.code)).toEqual(['BS-4', 'BS-2'])
  })

  it('formats dispatch message with mention, ticket ID, branch, and worktree path', () => {
    const text = buildTaskDispatchMessage(
      {
        code: 'BS-101',
        title: 'Retry timed out webhooks',
        description: 'Backoff 3 attempts',
        branch: 'feat/bs-101',
        worktreePath: '/tmp/wt/bs-101'
      },
      '313'
    )
    expect(text).toContain('@313 [BS-101] Retry timed out webhooks')
    expect(text).toContain('Backoff 3 attempts')
    expect(text).toContain('branch: `feat/bs-101`')
    expect(text).toContain('worktree: `/tmp/wt/bs-101`')
  })
})
