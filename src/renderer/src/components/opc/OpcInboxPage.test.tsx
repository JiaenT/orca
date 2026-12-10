// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useAppStore } from '@/store/index'
import type { Bot } from '../../../../shared/bot-types'
import type { BotApprovalRecord, BotInboxNeedsYouItem } from '../../../../shared/bots/bot-group'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import type { OpcIssue, OpcIssueDiffPreview, OpcIssueUpdateInput } from '../../../../shared/opc'
import type { Repo } from '../../../../shared/repository/repo-types'
import OpcInboxPage from './OpcInboxPage'

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
    error: vi.fn()
  }
}))

const BOTS: Bot[] = [
  {
    id: 'bot-claude',
    name: 'Claude Code',
    folder: 'claude',
    folderWorkspaceId: 'fw-claude',
    agent: 'claude',
    avatar: null,
    avatarColor: null,
    avatarOutfit: null,
    hostId: LOCAL_EXECUTION_HOST_ID,
    createdAt: 1,
    updatedAt: 1
  } as unknown as Bot,
  {
    id: 'bot-codex',
    name: 'Codex',
    folder: 'codex',
    folderWorkspaceId: 'fw-codex',
    agent: 'codex',
    avatar: null,
    avatarColor: null,
    avatarOutfit: null,
    hostId: LOCAL_EXECUTION_HOST_ID,
    createdAt: 1,
    updatedAt: 1
  } as unknown as Bot
]

const REPOS: Repo[] = [
  {
    id: 'repo-opc',
    displayName: 'opc-platform',
    path: '/tmp/opc-platform',
    kind: 'git',
    badgeColor: '',
    addedAt: 1,
    hostId: LOCAL_EXECUTION_HOST_ID
  } as unknown as Repo
]

const REVIEW_ISSUE: OpcIssue = {
  id: 'OPC-42',
  seq: 42,
  title: '详情页 4-Tab 融合 Worktree 工作台',
  description: 'Review diff before Done',
  status: 'in_review',
  needsHuman: true,
  attentionReason: '已完成 4-Tab 与后台保活，请验收',
  priority: 'high',
  assigneeType: 'agent',
  assigneeId: 'bot-claude',
  projectId: 'repo-opc',
  worktreeId: 'wt-42',
  worktreePath: '/tmp/wt-42',
  branch: 'wt/opc-42-detail',
  telemetry: { statusText: '等待人工验收', diffAdd: 120, diffDel: 18 },
  runs: [],
  comments: [],
  createdAt: 100,
  updatedAt: 900
}

const BLOCKED_ISSUE: OpcIssue = {
  id: 'OPC-39',
  seq: 39,
  title: '工单 SDK 草稿缓存策略确认',
  description: 'Blocked awaiting decision',
  status: 'in_progress',
  needsHuman: true,
  attentionReason: '需要拍板：切工单是否缓存未发送草稿',
  priority: 'high',
  assigneeType: 'agent',
  assigneeId: 'bot-codex',
  projectId: 'repo-opc',
  worktreeId: 'wt-39',
  worktreePath: '/tmp/wt-39',
  branch: 'wt/opc-39-sdk',
  telemetry: { statusText: '等待拍板', diffAdd: 42, diffDel: 5 },
  runs: [],
  comments: [],
  createdAt: 100,
  updatedAt: 600
}

const QUIET_ISSUE: OpcIssue = {
  ...BLOCKED_ISSUE,
  id: 'OPC-40',
  seq: 40,
  title: '后台静默推进中的任务',
  needsHuman: false,
  attentionReason: undefined,
  updatedAt: 1_000
}

const PENDING_APPROVAL: BotApprovalRecord = {
  id: 'appr-1',
  kind: 'decision',
  status: 'pending',
  title: '允许新增 PMO 成员到项目群',
  summary: '需要确认后执行入群操作',
  requesterBotId: 'bot-claude',
  requesterBotName: 'Claude Code',
  payload: {
    kind: 'decision',
    question: '是否允许将 Codex 加入项目群？',
    recommendation: '建议同意'
  },
  createdAt: 750
}

const RESOLVED_APPROVAL: BotApprovalRecord = {
  ...PENDING_APPROVAL,
  id: 'appr-resolved',
  status: 'approved',
  title: '已通过的历史审批',
  createdAt: 500
}

const NEEDS_YOU_ITEM: BotInboxNeedsYouItem = {
  hostId: LOCAL_EXECUTION_HOST_ID,
  botId: 'bot-codex',
  botName: 'Codex',
  botAgent: 'codex',
  botAvatar: null,
  item: {
    uid: 'item-1',
    number: 7,
    title: '确认生产部署窗口',
    description: '需要选择发布时间窗口',
    state: 'needs_you',
    createdAt: 400,
    lastActivityAt: 450
  } as unknown as BotInboxNeedsYouItem['item']
}

const SAMPLE_DIFF_PREVIEW: OpcIssueDiffPreview = {
  fileHeader: 'src/renderer/src/components/opc/OpcInboxPage.tsx',
  diffAdd: 120,
  diffDel: 18,
  hasChanges: true,
  truncated: false,
  branch: 'wt/opc-42-detail',
  lines: [
    { kind: 'meta', text: '@@ -1,3 +1,4 @@' },
    { kind: 'ctx', text: ' export function OpcInboxPage() {' },
    { kind: 'del', text: '-  return <OldInbox />' },
    { kind: 'add', text: '+  return <TwoPaneInbox />' }
  ]
}

afterEach(() => {
  cleanup()
  useAppStore.getState().clearPendingOpcIssueDetail()
})

describe('OpcInboxPage (Phase 7.3 Two-Pane Inbox Triage Hub)', () => {
  it('aggregates needsHuman issues, pending approvals, and needs-you items newest-first and renders diff preview', async () => {
    const onFetchDiffPreview = vi.fn(async () => SAMPLE_DIFF_PREVIEW)

    const { container } = render(
      <OpcInboxPage
        issuesOverride={[BLOCKED_ISSUE, QUIET_ISSUE, REVIEW_ISSUE]}
        approvalsOverride={[PENDING_APPROVAL, RESOLVED_APPROVAL]}
        needsYouOverride={[NEEDS_YOU_ITEM]}
        botsOverride={BOTS}
        reposOverride={REPOS}
        onFetchDiffPreview={onFetchDiffPreview}
      />
    )

    // Excludes non-needsHuman issues and sorts newest-updated first:
    // OPC-42 (900) -> appr-1 (750) -> OPC-39 (600) -> item-1 (450)
    const rowKeys = Array.from(container.querySelectorAll('[data-opc-inbox-item]')).map((el) =>
      el.getAttribute('data-opc-inbox-item')
    )
    expect(rowKeys).toEqual([
      'issue:OPC-42',
      'approval:appr-1',
      'issue:OPC-39',
      `needs_you:${LOCAL_EXECUTION_HOST_ID}:bot-codex:item-1`
    ])

    // Right pane shows top item (OPC-42) and real Diff preview lines:
    expect(container.querySelector('[data-opc-inbox-issue-detail="OPC-42"]')).toBeTruthy()
    await waitFor(() => {
      expect(container.querySelector('[data-opc-diff-line-kind="add"]')?.textContent).toBe(
        '+  return <TwoPaneInbox />'
      )
    })
    expect(container.querySelector('[data-opc-diff-line-kind="del"]')?.textContent).toBe(
      '-  return <OldInbox />'
    )

    // Keyboard J/K navigates across aggregated items cleanly:
    act(() => {
      fireEvent.keyDown(window, { key: 'j' })
    })
    expect(container.querySelector('[data-inbox-approval-card="appr-1"]')).toBeTruthy()

    act(() => {
      fireEvent.keyDown(window, { key: 'j' })
    })
    expect(container.querySelector('[data-opc-inbox-issue-detail="OPC-39"]')).toBeTruthy()

    act(() => {
      fireEvent.keyDown(window, { key: 'k' })
    })
    expect(container.querySelector('[data-inbox-approval-card="appr-1"]')).toBeTruthy()

    // Resolved tab still shows resolved approvals:
    fireEvent.click(container.querySelector('[data-opc-inbox-tab="resolved"]') as HTMLElement)
    expect(container.querySelector('[data-inbox-approval-card="appr-resolved"]')).toBeTruthy()
  })

  it('supports one-click approve to Done, return to In Progress rework, and jump to Issue Detail Diff tab', async () => {
    const onUpdateIssue = vi.fn(async (input: OpcIssueUpdateInput) => ({
      issue: { ...REVIEW_ISSUE, status: input.status ?? 'done', needsHuman: false },
      issues: [REVIEW_ISSUE],
      nextSeq: 45,
      needsHumanCount: 0,
      gateCoerced: false,
      dispatched: input.status === 'in_progress'
    }))

    const { container } = render(
      <OpcInboxPage
        issuesOverride={[REVIEW_ISSUE]}
        approvalsOverride={[]}
        needsYouOverride={[]}
        botsOverride={BOTS}
        reposOverride={REPOS}
        onUpdateIssue={onUpdateIssue}
        onFetchDiffPreview={async () => SAMPLE_DIFF_PREVIEW}
      />
    )

    // 1. One-click `✓ 通过并移入 Done`:
    fireEvent.click(container.querySelector('[data-opc-inbox-approve]') as HTMLElement)
    await waitFor(() => {
      expect(onUpdateIssue).toHaveBeenCalledWith({
        issueId: 'OPC-42',
        status: 'done',
        actor: 'human'
      })
    })

    // 2. One-click `↩ 退回 In Progress 继续改`:
    fireEvent.click(container.querySelector('[data-opc-inbox-rework]') as HTMLElement)
    await waitFor(() => {
      expect(onUpdateIssue).toHaveBeenLastCalledWith({
        issueId: 'OPC-42',
        status: 'in_progress',
        forceDispatch: true,
        actor: 'human'
      })
    })

    // 3. `进入 Worktree 审 Diff →` routes directly into Issue Detail opened on the `diff` tab:
    fireEvent.click(container.querySelector('[data-opc-inbox-open-diff]') as HTMLElement)
    const state = useAppStore.getState()
    expect(state.activeView).toBe('opc-tasks')
    expect(state.pendingOpcIssueDetail).toEqual({
      issueId: 'OPC-42',
      initialTab: 'diff',
      returnToView: 'inbox'
    })
  })

  it('renders Inbox Zero empty state when all needsHuman issues and approvals are cleared', () => {
    const { container } = render(
      <OpcInboxPage
        issuesOverride={[QUIET_ISSUE]}
        approvalsOverride={[RESOLVED_APPROVAL]}
        needsYouOverride={[]}
        botsOverride={BOTS}
        reposOverride={REPOS}
      />
    )

    expect(container.querySelector('[data-opc-inbox-zero]')).toBeTruthy()
    expect(screen.getByText('收件箱已清零')).toBeTruthy()
    expect(screen.getByText('所有 Agent 都在安静推进中，无需你介入。')).toBeTruthy()
  })
})
