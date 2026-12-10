// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Bot } from '../../../../../../shared/bot-types'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../../shared/execution-host/execution-host'
import type {
  OpcIssue,
  OpcIssueAddCommentInput,
  OpcIssueUpdateInput
} from '../../../../../../shared/opc'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../../shared/worktree/types'
import OpcTasksPage from '../OpcTasksPage'

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
    error: vi.fn()
  }
}))

vi.mock('@/components/editor/combined-diff/CombinedDiffViewer', () => ({
  default: ({ file }: { file: { worktreeId: string } }) => (
    <div data-testid={`mock-diff-viewer-${file.worktreeId}`}>Mock CombinedDiffViewer</div>
  )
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

const WORKTREES: Worktree[] = [
  {
    id: 'wt-42',
    repoId: 'repo-opc',
    hostId: LOCAL_EXECUTION_HOST_ID,
    path: '/tmp/opc-platform-wt-42',
    head: 'abc123',
    branch: 'refs/heads/wt/opc-42-detail-fusion',
    isBare: false,
    isMainWorktree: false,
    displayName: 'OPC-42 Detail Fusion',
    comment: '',
    linkedIssue: null,
    linkedPR: null,
    linkedLinearIssue: null,
    isArchived: false,
    isUnread: false,
    isPinned: false,
    sortOrder: 0,
    lastActivityAt: 500
  }
]

const BOUND_ISSUE: OpcIssue = {
  id: 'OPC-42',
  seq: 42,
  title: '详情页 4-Tab 融合 Phase 6 Worktree 工作台',
  description: '将 Phase 6 Worktree Workbench 无缝嵌入详情页，切换不杀后台进程。',
  status: 'in_review',
  needsHuman: true,
  attentionReason: '已完成核心实现，请审阅 Diff 后验收',
  priority: 'high',
  assigneeType: 'agent',
  assigneeId: 'bot-claude',
  projectId: 'repo-opc',
  worktreeId: 'wt-42',
  worktreePath: '/tmp/opc-platform-wt-42',
  branch: 'wt/opc-42-detail-fusion',
  telemetry: { statusText: '已完成核心实现', diffAdd: 248, diffDel: 63 },
  runs: [
    {
      id: 'run-1',
      agentId: 'bot-claude',
      sessionId: 'sess-42',
      worktreeId: 'wt-42',
      branch: 'wt/opc-42-detail-fusion',
      status: 'completed',
      startedAt: 1_700_000_000_000,
      endedAt: 1_700_000_060_000,
      summary: '已完成 4-Tab 壳体与后台保活逻辑',
      diffAdd: 248,
      diffDel: 63,
      steps: [
        {
          kind: 'ok',
          text: '复用已绑定隔离 Worktree',
          code: 'wt/opc-42-detail-fusion',
          at: 1_700_000_000_000
        },
        {
          kind: 'ok',
          text: '运行单测与类型检查通过',
          code: 'pnpm tc:web',
          at: 1_700_000_050_000
        }
      ]
    }
  ],
  comments: [
    {
      id: 'c-1',
      authorType: 'human',
      authorId: 'owner',
      authorName: '我 (Owner)',
      body: '确保终端切换时不杀进程',
      createdAt: 1_700_000_010_000
    }
  ],
  createdAt: 100,
  updatedAt: 500
}

const UNBOUND_ISSUE: OpcIssue = {
  id: 'OPC-43',
  seq: 43,
  title: '未绑定 Worktree 的 Todo 任务',
  description: '进入 In Progress 后自动创建 Worktree',
  status: 'todo',
  needsHuman: false,
  priority: 'medium',
  assigneeType: 'agent',
  assigneeId: 'bot-codex',
  projectId: 'repo-opc',
  telemetry: {},
  runs: [],
  comments: [],
  createdAt: 120,
  updatedAt: 400
}

const DONE_ISSUE: OpcIssue = {
  ...BOUND_ISSUE,
  id: 'OPC-44',
  seq: 44,
  title: '已验收合并的任务',
  status: 'done',
  needsHuman: false,
  attentionReason: undefined
}

afterEach(() => {
  cleanup()
})

describe('OpcIssueDetailView (Phase 7.3 4-tab Worktree Fusion)', () => {
  it('opens full-canvas detail from Board, switches 4 tabs, keeps mounted workbench alive across tab switches and close, and closes via Back / Esc', async () => {
    const { container } = render(
      <OpcTasksPage
        issuesOverride={[BOUND_ISSUE, UNBOUND_ISSUE]}
        botsOverride={BOTS}
        reposOverride={REPOS}
        worktreesOverride={WORKTREES}
      />
    )

    // Click Board card -> opens full-canvas Issue Detail on timeline tab:
    fireEvent.click(container.querySelector('[data-opc-issue-card="OPC-42"]') as HTMLElement)
    const detailRoot = container.querySelector('[data-opc-issue-detail="OPC-42"]') as HTMLElement
    expect(detailRoot.getAttribute('data-opc-issue-detail-open')).toBe('true')
    expect(detailRoot.getAttribute('data-opc-issue-detail-tab')).toBe('timeline')

    // Diff tab displays compact +248 -63 stats:
    const diffTab = container.querySelector('[data-opc-detail-tab="diff"]') as HTMLElement
    expect(diffTab.textContent).toContain('+248')
    expect(diffTab.textContent).toContain('-63')

    // Collapsible Run card (Radix Collapsible, never native details element) toggles cleanly:
    expect(container.querySelector('details')).toBeNull()
    expect(screen.getByText('运行单测与类型检查通过')).toBeTruthy()
    fireEvent.click(container.querySelector('[data-opc-run-trigger="run-1"]') as HTMLElement)
    expect(screen.queryByText('运行单测与类型检查通过')).toBeNull()
    fireEvent.click(container.querySelector('[data-opc-run-trigger="run-1"]') as HTMLElement)
    expect(screen.getByText('运行单测与类型检查通过')).toBeTruthy()

    // Jump from Run card -> `工作记录与对话` (`chat`) tab mounts Phase 6 OpcWorktreeWorkbenchShell:
    fireEvent.click(container.querySelector('[data-opc-run-jump-chat="run-1"]') as HTMLElement)
    expect(detailRoot.getAttribute('data-opc-issue-detail-tab')).toBe('chat')
    const workbenchNode = container.querySelector('[data-opc-worktree-id="wt-42"]') as HTMLElement
    expect(workbenchNode).toBeTruthy()
    // Mark DOM instance identity to prove React NEVER unmounts/recreates it:
    workbenchNode.setAttribute('data-keepalive-probe', 'alive-1')

    // Switch to `终端` tab -> embedded terminal mounts inside the same workbench:
    fireEvent.click(container.querySelector('[data-opc-detail-tab="terminal"]') as HTMLElement)
    const embeddedTerm = container.querySelector(
      '[data-opc-embedded-terminal="wt-42"]'
    ) as HTMLElement
    expect(embeddedTerm).toBeTruthy()
    embeddedTerm.setAttribute('data-pty-probe', 'running-pty')

    // Switch to `Diff` tab -> human gate button visible, terminal still mounted in DOM (hidden):
    fireEvent.click(container.querySelector('[data-opc-detail-tab="diff"]') as HTMLElement)
    expect(container.querySelector('[data-opc-diff-approve]')).toBeTruthy()
    expect(
      container
        .querySelector('[data-opc-embedded-terminal="wt-42"]')
        ?.getAttribute('data-pty-probe')
    ).toBe('running-pty')

    // Switch back to `timeline` and close Detail via `← 返回` -> workbench + PTY STAY mounted!
    fireEvent.click(container.querySelector('[data-opc-detail-tab="timeline"]') as HTMLElement)
    fireEvent.click(container.querySelector('[data-opc-detail-back]') as HTMLElement)
    expect(detailRoot.getAttribute('data-opc-issue-detail-open')).toBe('false')
    expect(
      container
        .querySelector('[data-opc-worktree-id="wt-42"]')
        ?.getAttribute('data-keepalive-probe')
    ).toBe('alive-1')
    expect(
      container
        .querySelector('[data-opc-embedded-terminal="wt-42"]')
        ?.getAttribute('data-pty-probe')
    ).toBe('running-pty')

    // Reopen Detail -> test `Esc` ignores IME composition and open listbox, then closes cleanly:
    fireEvent.click(container.querySelector('[data-opc-issue-card="OPC-42"]') as HTMLElement)
    expect(detailRoot.getAttribute('data-opc-issue-detail-open')).toBe('true')

    act(() => {
      fireEvent.keyDown(window, { key: 'Escape', isComposing: true })
    })
    expect(detailRoot.getAttribute('data-opc-issue-detail-open')).toBe('true')

    // Simulate nested open Select listbox:
    const fakeListbox = document.createElement('div')
    fakeListbox.setAttribute('role', 'listbox')
    document.body.appendChild(fakeListbox)
    act(() => {
      fireEvent.keyDown(window, { key: 'Escape' })
    })
    expect(detailRoot.getAttribute('data-opc-issue-detail-open')).toBe('true')
    fakeListbox.remove()

    // Normal Esc closes Detail:
    act(() => {
      fireEvent.keyDown(window, { key: 'Escape' })
    })
    expect(detailRoot.getAttribute('data-opc-issue-detail-open')).toBe('false')
  })

  it('shows calm unbound Worktree empty state with one-click In Progress dispatch CTA', async () => {
    const onUpdateIssue = vi.fn(async (input: OpcIssueUpdateInput) => ({
      issue: { ...UNBOUND_ISSUE, status: input.status ?? 'in_progress' },
      issues: [UNBOUND_ISSUE],
      nextSeq: 45,
      needsHumanCount: 0,
      gateCoerced: false,
      dispatched: true
    }))

    const { container } = render(
      <OpcTasksPage
        issuesOverride={[UNBOUND_ISSUE]}
        botsOverride={BOTS}
        reposOverride={REPOS}
        initialDetailIssueId="OPC-43"
        initialDetailTab="chat"
        onUpdateIssue={onUpdateIssue}
      />
    )

    expect(container.querySelector('[data-opc-unbound-worktree]')).toBeTruthy()
    expect(screen.getByText('尚未绑定 1:1 隔离 Worktree')).toBeTruthy()

    fireEvent.click(container.querySelector('[data-opc-unbound-dispatch-cta]') as HTMLElement)
    await waitFor(() => {
      expect(onUpdateIssue).toHaveBeenCalledWith({
        issueId: 'OPC-43',
        status: 'in_progress',
        actor: 'human'
      })
    })
  })

  it('triggers human-gate Done approval from Diff tab and shows green merged badge when already done', async () => {
    const onUpdateIssue = vi.fn(async (input: OpcIssueUpdateInput) => ({
      issue: { ...BOUND_ISSUE, status: input.status ?? 'done', needsHuman: false },
      issues: [BOUND_ISSUE],
      nextSeq: 45,
      needsHumanCount: 0,
      gateCoerced: false,
      dispatched: false
    }))

    const { container, rerender } = render(
      <OpcTasksPage
        issuesOverride={[BOUND_ISSUE]}
        botsOverride={BOTS}
        reposOverride={REPOS}
        worktreesOverride={WORKTREES}
        initialDetailIssueId="OPC-42"
        initialDetailTab="diff"
        onUpdateIssue={onUpdateIssue}
      />
    )

    fireEvent.click(container.querySelector('[data-opc-diff-approve]') as HTMLElement)
    await waitFor(() => {
      expect(onUpdateIssue).toHaveBeenCalledWith({
        issueId: 'OPC-42',
        status: 'done',
        actor: 'human'
      })
    })

    // Already-done issue displays green merged badge instead of approval CTA:
    rerender(
      <OpcTasksPage
        issuesOverride={[DONE_ISSUE]}
        botsOverride={BOTS}
        reposOverride={REPOS}
        worktreesOverride={WORKTREES}
        initialDetailIssueId="OPC-44"
        initialDetailTab="diff"
        onUpdateIssue={onUpdateIssue}
      />
    )
    fireEvent.click(container.querySelector('[data-opc-issue-card="OPC-44"]') as HTMLElement)
    fireEvent.click(container.querySelector('[data-opc-detail-tab="diff"]') as HTMLElement)
    expect(container.querySelector('[data-opc-diff-done-indicator]')).toBeTruthy()
    expect(container.querySelector('[data-opc-diff-approve]')).toBeNull()
  })

  it('submits plain comments and @Agent continuation directives via bottom composer (respecting IME)', async () => {
    const onAddComment = vi.fn(async (input: OpcIssueAddCommentInput) => ({
      issue: BOUND_ISSUE,
      issues: [BOUND_ISSUE],
      nextSeq: 45,
      needsHumanCount: 0,
      gateCoerced: false,
      dispatched: Boolean(input.dispatchToAgent)
    }))

    const { container } = render(
      <OpcTasksPage
        issuesOverride={[BOUND_ISSUE]}
        botsOverride={BOTS}
        reposOverride={REPOS}
        worktreesOverride={WORKTREES}
        initialDetailIssueId="OPC-42"
        initialDetailTab="timeline"
        onAddComment={onAddComment}
      />
    )

    const input = container.querySelector('[data-opc-comment-input]') as HTMLInputElement

    // IME composing Enter must NOT submit:
    fireEvent.change(input, { target: { value: '中文输入中' } })
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true })
    expect(onAddComment).not.toHaveBeenCalled()

    // Plain comment -> dispatchToAgent: false
    fireEvent.change(input, { target: { value: '纯记录评论' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    await waitFor(() => {
      expect(onAddComment).toHaveBeenCalledWith({
        issueId: 'OPC-42',
        body: '纯记录评论',
        dispatchToAgent: false,
        actor: 'human'
      })
    })

    // @Claude Code mention -> auto-enables continuation (dispatchToAgent: true):
    fireEvent.change(input, { target: { value: '@Claude Code 请补充边界测试' } })
    expect(container.querySelector('[data-opc-composer-followup-hint]')).toBeTruthy()
    fireEvent.click(container.querySelector('[data-opc-comment-send]') as HTMLElement)
    await waitFor(() => {
      expect(onAddComment).toHaveBeenLastCalledWith({
        issueId: 'OPC-42',
        body: '@Claude Code 请补充边界测试',
        dispatchToAgent: true,
        actor: 'human'
      })
    })
  })

  it('renders right properties sidebar with project chip, 1:1 worktree card, and quick tab jumps', () => {
    const { container } = render(
      <OpcTasksPage
        issuesOverride={[BOUND_ISSUE]}
        botsOverride={BOTS}
        reposOverride={REPOS}
        worktreesOverride={WORKTREES}
        initialDetailIssueId="OPC-42"
        initialDetailTab="timeline"
      />
    )

    const sidebar = container.querySelector('[data-opc-detail-sidebar]') as HTMLElement
    expect(sidebar).toBeTruthy()
    expect(container.querySelector('[data-opc-prop-project]')?.textContent).toContain(
      'opc-platform'
    )
    expect(container.querySelector('[data-opc-prop-worktree-card]')?.textContent).toContain(
      'wt/opc-42-detail-fusion'
    )
    expect(container.querySelector('[data-opc-prop-status]')).toBeTruthy()
    expect(container.querySelector('[data-opc-prop-assignee]')).toBeTruthy()
    expect(container.querySelector('[data-opc-prop-priority]')).toBeTruthy()

    // Quick jumps from Worktree card switch directly to Diff and Terminal tabs:
    fireEvent.click(container.querySelector('[data-opc-sidebar-jump-diff]') as HTMLElement)
    expect(
      container
        .querySelector('[data-opc-issue-detail="OPC-42"]')
        ?.getAttribute('data-opc-issue-detail-tab')
    ).toBe('diff')

    fireEvent.click(container.querySelector('[data-opc-sidebar-jump-terminal]') as HTMLElement)
    expect(
      container
        .querySelector('[data-opc-issue-detail="OPC-42"]')
        ?.getAttribute('data-opc-issue-detail-tab')
    ).toBe('terminal')
  })
})
