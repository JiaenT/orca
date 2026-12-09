import { CLI_GLOBAL_FLAGS as GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'
import type { CommandSpec } from '../discovery/command-spec'

export const BOT_PMO_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['bot', 'pmo', 'brief', 'read'],
    hidden: true,
    summary: 'Read a project room PROJECT.md Onepage brief',
    usage: 'orca bot pmo brief read --group <groupId> [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'group']
  },
  {
    path: ['bot', 'pmo', 'brief', 'write'],
    hidden: true,
    summary: 'Update a project room PROJECT.md Onepage brief (assigned PMO only)',
    usage:
      'orca bot pmo brief write --group <groupId> (--content <markdown> | --file <path>) [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'group', 'content', 'file']
  },
  {
    path: ['bot', 'pmo', 'add-members'],
    hidden: true,
    summary: 'Add or propose adding Agents to a project room (assigned PMO only)',
    usage:
      'orca bot pmo add-members --group <groupId> --bot <name-or-id>... [--reason <text>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'group', 'bot', 'reason'],
    repeatableFlags: ['bot']
  },
  {
    path: ['bot', 'pmo', 'task', 'create'],
    hidden: true,
    summary: 'Create or propose a tracked task in a project room (assigned PMO only)',
    usage:
      'orca bot pmo task create --group <groupId> --title <title> [--code <ID>] [--description <text>] [--status todo|in_progress|in_review|done] [--assignee <name-or-id>] [--branch <branch>] [--repo <repoId>] [--json]',
    allowedFlags: [
      ...GLOBAL_FLAGS,
      'group',
      'title',
      'code',
      'description',
      'status',
      'assignee',
      'branch',
      'repo'
    ]
  },
  {
    path: ['bot', 'pmo', 'task', 'update'],
    hidden: true,
    summary:
      'Update status, assignee, or branch on an existing project room task (assigned PMO only)',
    usage:
      'orca bot pmo task update --group <groupId> --task <taskId> [--code <ID>] [--title <title>] [--description <text>] [--status todo|in_progress|in_review|done] [--assignee <name-or-id|none>] [--branch <branch|none>] [--repo <repoId|none>] [--json]',
    allowedFlags: [
      ...GLOBAL_FLAGS,
      'group',
      'task',
      'code',
      'title',
      'description',
      'status',
      'assignee',
      'branch',
      'repo'
    ]
  },
  {
    path: ['bot', 'approve', 'request'],
    hidden: true,
    summary: 'Submit a structured decision request to the owner Inbox',
    usage:
      'orca bot approve request [--kind decision] [--group <groupId>] --title <title> [--summary <text>] --question <question> [--recommendation <text>] [--json]',
    allowedFlags: [
      ...GLOBAL_FLAGS,
      'kind',
      'group',
      'title',
      'summary',
      'question',
      'recommendation'
    ]
  },
  {
    path: ['bot', 'approve', 'list'],
    hidden: true,
    summary: 'List owner Inbox approval requests',
    usage:
      'orca bot approve list [--status pending|approved|rejected|failed|all] [--group <groupId>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'status', 'group']
  }
]
