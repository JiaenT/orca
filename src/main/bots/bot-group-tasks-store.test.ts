import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, onTestFinished } from 'vitest'
import type { Bot } from '../../shared/bot-types'
import type { BotGroup } from '../../shared/bots/bot-group'
import type { Repo } from '../../shared/repository/repo-types'
import { buildBotGroupProjectContext } from './bot-group-project-context'
import {
  createGroupTask,
  deleteGroupTask,
  listGroupTasks,
  updateGroupTask,
  type BotGroupTasksHost
} from './bot-group-tasks-store'

function tempBotsRoot(): string {
  const dir = mkdtempSync(join(tmpdir(), 'orca-group-tasks-'))
  onTestFinished(() => {
    rmSync(dir, { recursive: true, force: true })
  })
  return dir
}

function makeGroup(overrides: Partial<BotGroup> = {}): BotGroup {
  return {
    id: 'group-bs',
    name: 'BigSmart Squad',
    hostId: 'local',
    revision: 1,
    folder: 'group-bigsmart',
    folderWorkspaceId: 'folder:group-bs',
    createdAt: 1,
    projectRepoIds: ['repo-1'],
    members: [
      { botId: 'bot-a', sessionId: 'bot-group-member-a' },
      { botId: 'bot-b', sessionId: 'bot-group-member-b' }
    ],
    replyMode: { kind: 'mentions' },
    ...overrides
  }
}

function makeBot(id: string, name: string, agent: Bot['agent']): Bot {
  return {
    id,
    name,
    hostId: 'local',
    folder: id,
    folderWorkspaceId: `w-${id}`,
    agent,
    avatar: null,
    paused: false,
    notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
    members: [],
    slack: null,
    chatSessionId: null,
    linear: null,
    github: null,
    createdAt: 1,
    updatedAt: 1
  }
}

const REPO: Repo = {
  id: 'repo-1',
  displayName: 'big_smart',
  path: '/tmp/big_smart',
  badgeColor: '#3b82f6',
  addedAt: 1,
  kind: 'git'
}

describe('bot-group-tasks-store & project context linkage', () => {
  it('supports task CRUD, custom ticket IDs, duplicate rejection, handoff, and delete', async () => {
    const botsRoot = tempBotsRoot()
    const group = makeGroup()
    const changedGroups: string[] = []
    const host: BotGroupTasksHost = {
      runtime: { listRepos: () => [REPO] },
      store: { get: () => group },
      changed: (id) => {
        if (id) {
          changedGroups.push(id)
        }
      }
    }

    const empty = await listGroupTasks(host, group.id, botsRoot)
    expect(empty.tasks).toEqual([])
    expect(empty.nextCode).toBe('BS-1')

    const createdAuto = await createGroupTask(
      host,
      {
        groupId: group.id,
        title: 'Retry timed out webhooks',
        status: 'in_progress',
        assigneeBotId: 'bot-a',
        repoId: REPO.id,
        worktreeId: 'wt-1',
        worktreePath: '/tmp/wt/bs-1',
        branch: 'refs/heads/feat/bs-1'
      },
      botsRoot
    )
    expect(createdAuto.task.code).toBe('BS-1')
    expect(createdAuto.task.branch).toBe('feat/bs-1')
    expect(createdAuto.nextCode).toBe('BS-2')

    const createdCustom = await createGroupTask(
      host,
      {
        groupId: group.id,
        code: 'QNR-4821',
        title: 'Validate widget input'
      },
      botsRoot
    )
    expect(createdCustom.task.code).toBe('QNR-4821')

    await expect(
      createGroupTask(host, { groupId: group.id, code: 'bs-1', title: 'Dup' }, botsRoot)
    ).rejects.toThrow('bot_group_task_code_taken')

    // Handoff custom task from unassigned to bot-b and transition to in_review.
    const handedOff = await updateGroupTask(
      host,
      {
        groupId: group.id,
        taskId: createdCustom.task.id,
        status: 'in_review',
        assigneeBotId: 'bot-b',
        branch: 'feat/qnr-4821',
        worktreeId: 'wt-2',
        worktreePath: '/tmp/wt/qnr-4821'
      },
      botsRoot
    )
    expect(handedOff.task.assigneeBotId).toBe('bot-b')
    expect(handedOff.task.status).toBe('in_review')

    // Injects per-member task IDs + Active tasks into <project_room_context>, omitting done tasks.
    await createGroupTask(
      host,
      { groupId: group.id, title: 'Already finished', status: 'done', assigneeBotId: 'bot-a' },
      botsRoot
    )
    const context = await buildBotGroupProjectContext(
      {
        runtime: {
          listRepos: () => [REPO],
          bots: {
            list: () => [makeBot('bot-a', '313', 'claude'), makeBot('bot-b', 'Neon', 'codex')]
          }
        },
        store: { get: () => group }
      },
      group,
      botsRoot
    )
    expect(context).toContain('313 (engine: claude, status: active, tasks: BS-1)')
    expect(context).toContain('Neon (engine: codex, status: active, tasks: QNR-4821)')
    expect(context).toContain(
      '- [BS-1] (in_progress) Retry timed out webhooks | assignee: 313 | branch: feat/bs-1 | worktree: /tmp/wt/bs-1'
    )
    expect(context).not.toContain('Already finished')

    const removed = await deleteGroupTask(
      host,
      { groupId: group.id, taskId: createdCustom.task.id },
      botsRoot
    )
    expect(removed.deleted).toBe(true)
    expect(changedGroups.length).toBeGreaterThanOrEqual(4)
  })
})
