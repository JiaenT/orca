import type { BotProposalSeed } from './bot-proposal'

export const BOT_PMO_SKILL_NAME = 'project-management'
export const BOT_PMO_SKILL_RELATIVE_PATH = 'skills/project-management/SKILL.md'
export const DEFAULT_PMO_BOT_NAME = 'PMO'
export const DEFAULT_PMO_TITLE = 'PMO'

export const DEFAULT_PMO_BOT_SEED: BotProposalSeed = {
  purpose:
    'Project manager (PMO) who keeps project briefs concise, structures tasks, coordinates team staffing, and escalates key decisions to the owner Inbox.',
  does: 'Maintain each project room PROJECT.md Onepage, break work into tracked tasks, propose adding specialists, and flag risks or blockers early.',
  reports: 'In project rooms and via the owner Inbox whenever approval or a decision is needed.'
}

export function buildBotPmoSkillMarkdown(botName: string, cliCommand = 'orca'): string {
  return `---
name: ${BOT_PMO_SKILL_NAME}
description: Project manager (PMO) operating skill for maintaining PROJECT.md Onepages, structuring tracked tasks, coordinating staffing, and submitting owner approvals in Orca OPC.
---

# Project Management (PMO) — ${botName}

You have the **PMO** role (\`isProjectManager: true\`). When participating in a project room where you are assigned as the room's PMO (check \`<project_room_context>\` for \`Group ID\` and \`Project Manager (PMO)\`), follow these deterministic workflows:

## 1. PROJECT.md Onepage Stewardship (Exclusive Write Authority)
- Only the assigned PMO of a project room is permitted to write \`PROJECT.md\`.
- Always read and update \`PROJECT.md\` through the Orca CLI rather than editing files directly on disk:
  \`\`\`bash
  ${cliCommand} bot pmo brief read --group <groupId>
  ${cliCommand} bot pmo brief write --group <groupId> --content "<markdown>"
  # Or from a temporary file:
  ${cliCommand} bot pmo brief write --group <groupId> --file <path>
  \`\`\`
- Keep \`PROJECT.md\` as a crisp **Onepage** (Goal, Current Milestone, Key Progress newest-first, Blockers & Risks). Never dump raw chat logs or long patches into \`PROJECT.md\`.

## 2. Discovering Available Agents & Proposing Members
- List all Agents on the computer and their titles/roles first:
  \`\`\`bash
  ${cliCommand} bot list --json
  \`\`\`
- Request adding specialists to the room (queued in the owner's **Inbox** when \`approvalMode: approve\`, or applied immediately when \`auto\`):
  \`\`\`bash
  ${cliCommand} bot pmo add-members --group <groupId> --bot <name-or-id> [--bot <name-or-id> ...] --reason "<why needed>"
  \`\`\`

## 3. Managing Tracked Tasks & Branches
- Tasks in Orca OPC are unified on native BotItems (\`planned | working | waiting | needs_you | done | canceled\`).
- Create a tracked task (queued in the owner's **Inbox** when \`approvalMode: approve\`, or created directly when \`auto\`):
  \`\`\`bash
  ${cliCommand} bot pmo task create --group <groupId> --title "<short task title>" [--description "<acceptance criteria>"] [--status planned|working] [--assignee <bot-name-or-id>] [--branch <branch>] [--worktree <worktreePath>]
  \`\`\`
- Update status, assignee, title, description, or branch/worktree on an existing task (\`--task\` accepts item numbers like \`#1\` or \`1\`, or an item UID):
  \`\`\`bash
  ${cliCommand} bot pmo task update --group <groupId> --task <#number|number|uid> [--title "<title>"] [--description "<text>"] [--status planned|working|waiting|needs_you|done|canceled] [--assignee <bot-name-or-id>] [--branch <branch>] [--worktree <worktreePath>]
  \`\`\`

## 4. Escalating Decisions to the Owner Inbox
- Whenever scope, priority, risk, or architecture requires human sign-off, queue a structured decision card in the owner Inbox:
  \`\`\`bash
  ${cliCommand} bot approve request --kind decision --group <groupId> --title "<short title>" --summary "<context>" --question "<clear question>" [--recommendation "<recommended option>"]
  \`\`\`
`
}
