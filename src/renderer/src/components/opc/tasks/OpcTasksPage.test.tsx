// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Bot } from '../../../../../shared/bot-types'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import {
  OPC_ISSUE_LIST_STATUS_ORDER,
  OPC_ISSUE_OWNER_ID,
  OPC_ISSUE_STATUSES,
  type OpcIssue,
  type OpcIssueCreateInput,
  type OpcIssueUpdateInput
} from '../../../../../shared/opc'
import type { Repo } from '../../../../../shared/repository/repo-types'
import { Input } from '@/components/ui/input'
import OpcTasksPage from './OpcTasksPage'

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
    hostId: LOCAL_EXECUTION_HOST_ID
  } as unknown as Repo,
  {
    id: 'repo-sdk',
    displayName: 'workorder-sdk',
    path: '/tmp/workorder-sdk',
    kind: 'git',
    hostId: LOCAL_EXECUTION_HOST_ID
  } as unknown as Repo
]

const SAMPLE_ISSUES: OpcIssue[] = [
  {
    id: 'OPC-42',
    seq: 42,
    title: '重构任务面板：Linear 5 列状态流',
    description: 'Board and List views',
    status: 'in_progress',
    needsHuman: false,
    priority: 'high',
    assigneeType: 'agent',
    assigneeId: 'bot-claude',
    projectId: 'repo-opc',
    worktreeId: 'wt-42',
    branch: 'wt/opc-42-board',
    telemetry: { statusText: '正在编写 OpcTaskBoardView.tsx', diffAdd: 248, diffDel: 63 },
    runs: [],
    comments: [],
    createdAt: 100,
    updatedAt: 500
  },
  {
    id: 'OPC-39',
    seq: 39,
    title: '工单 SDK init/destroy 幂等封装',
    description: 'Needs decision on draft cache',
    status: 'in_review',
    needsHuman: true,
    attentionReason: '等待拍板：切工单是否缓存草稿',
    priority: 'high',
    assigneeType: 'agent',
    assigneeId: 'bot-codex',
    projectId: 'repo-sdk',
    worktreeId: 'wt-39',
    branch: 'wt/opc-39-sdk',
    telemetry: { statusText: '等待拍板：切工单是否缓存草稿', diffAdd: 186, diffDel: 24 },
    runs: [],
    comments: [],
    createdAt: 90,
    updatedAt: 450
  },
  {
    id: 'OPC-43',
    seq: 43,
    title: '准备 Todo 任务测试',
    description: '',
    status: 'todo',
    needsHuman: false,
    priority: 'medium',
    assigneeType: 'agent',
    assigneeId: 'bot-claude',
    projectId: 'repo-opc',
    telemetry: {},
    runs: [],
    comments: [],
    createdAt: 80,
    updatedAt: 400
  },
  {
    id: 'OPC-44',
    seq: 44,
    title: 'Backlog 规划任务',
    description: '',
    status: 'backlog',
    needsHuman: false,
    priority: 'low',
    assigneeType: 'human',
    assigneeId: OPC_ISSUE_OWNER_ID,
    projectId: 'repo-opc',
    telemetry: {},
    runs: [],
    comments: [],
    createdAt: 70,
    updatedAt: 300
  },
  {
    id: 'OPC-37',
    seq: 37,
    title: '已完成验收的任务',
    description: '',
    status: 'done',
    needsHuman: false,
    priority: 'medium',
    assigneeType: 'agent',
    assigneeId: 'bot-claude',
    projectId: 'repo-opc',
    branch: 'wt/opc-37-done',
    telemetry: { diffAdd: 142, diffDel: 19 },
    runs: [],
    comments: [],
    createdAt: 60,
    updatedAt: 200
  }
]

afterEach(() => {
  cleanup()
})

describe('OpcTasksPage', () => {
  it('renders strictly 5 canonical columns with needsHuman signal and accurate Inbox badge count', () => {
    const { container } = render(
      <OpcTasksPage issuesOverride={SAMPLE_ISSUES} botsOverride={BOTS} reposOverride={REPOS} />
    )

    const columns = [...container.querySelectorAll('[data-opc-board-column]')].map((el) =>
      el.getAttribute('data-opc-board-column')
    )
    expect(columns).toEqual([...OPC_ISSUE_STATUSES])
    expect(columns).toHaveLength(5)

    const needsCard = container.querySelector('[data-opc-issue-card="OPC-39"]')
    expect(needsCard?.getAttribute('data-opc-needs-human')).toBe('true')
    expect(container.querySelector('[data-opc-sidebar-inbox-badge]')?.textContent).toBe('1')
  })

  it('switches between Board and List views with exact PRD List group ordering', () => {
    const { container } = render(
      <OpcTasksPage issuesOverride={SAMPLE_ISSUES} botsOverride={BOTS} reposOverride={REPOS} />
    )

    expect(container.querySelector('[data-opc-task-view="board"]')).toBeTruthy()
    const listSwitch = container.querySelector('[data-opc-view-switch="list"]') as HTMLElement
    fireEvent.click(listSwitch)

    expect(container.querySelector('[data-opc-task-view="list"]')).toBeTruthy()
    const listGroups = [...container.querySelectorAll('[data-opc-list-group]')].map((el) =>
      el.getAttribute('data-opc-list-group')
    )
    expect(listGroups).toEqual([...OPC_ISSUE_LIST_STATUS_ORDER])
  })

  it('triggers human status update on cross-column drag-and-drop', async () => {
    const onUpdateIssue = vi.fn(async (input: OpcIssueUpdateInput) => ({
      issue: { ...SAMPLE_ISSUES[2]!, status: input.status ?? 'in_progress' },
      issues: SAMPLE_ISSUES,
      nextSeq: 45,
      needsHumanCount: 1,
      gateCoerced: false,
      dispatched: input.status === 'in_progress'
    }))

    const { container } = render(
      <OpcTasksPage
        issuesOverride={SAMPLE_ISSUES}
        botsOverride={BOTS}
        reposOverride={REPOS}
        onUpdateIssue={onUpdateIssue}
      />
    )

    const todoCard = container.querySelector('[data-opc-issue-card="OPC-43"]') as HTMLElement
    const inProgressCol = container.querySelector(
      '[data-opc-board-column="in_progress"]'
    ) as HTMLElement

    const store: Record<string, string> = {}
    const dataTransfer = {
      setData: (type: string, val: string) => {
        store[type] = val
      },
      getData: (type: string) => store[type] ?? '',
      effectAllowed: 'move',
      dropEffect: 'move'
    }

    fireEvent.dragStart(todoCard, { dataTransfer })
    fireEvent.dragOver(inProgressCol, { dataTransfer })
    fireEvent.drop(inProgressCol, { dataTransfer })

    await waitFor(() => {
      expect(onUpdateIssue).toHaveBeenCalledWith({
        issueId: 'OPC-43',
        status: 'in_progress',
        actor: 'human'
      })
    })
  })

  it('filters by sidebar agent roster, project repository, and quick filter pills', () => {
    const { container } = render(
      <OpcTasksPage issuesOverride={SAMPLE_ISSUES} botsOverride={BOTS} reposOverride={REPOS} />
    )

    // Filter by Codex agent in sidebar:
    const codexBtn = container.querySelector('[data-opc-agent-filter="bot-codex"]') as HTMLElement
    fireEvent.click(codexBtn)
    expect(screen.getByRole('heading', { name: 'Codex 负责的任务' })).toBeTruthy()
    expect(container.querySelectorAll('[data-opc-issue-card]')).toHaveLength(1)
    expect(container.querySelector('[data-opc-issue-card="OPC-39"]')).toBeTruthy()

    // Toggle Codex off:
    fireEvent.click(codexBtn)
    expect(screen.getByRole('heading', { name: '全部任务' })).toBeTruthy()
    expect(container.querySelectorAll('[data-opc-issue-card]')).toHaveLength(5)

    // Filter by project repo `workorder-sdk`:
    const sdkRepoBtn = container.querySelector(
      '[data-opc-project-filter="repo-sdk"]'
    ) as HTMLElement
    fireEvent.click(sdkRepoBtn)
    expect(container.querySelectorAll('[data-opc-issue-card]')).toHaveLength(1)
    expect(container.querySelector('[data-opc-issue-card="OPC-39"]')).toBeTruthy()

    // Back to all repos + quick filter "待我处理":
    fireEvent.click(container.querySelector('[data-opc-project-filter="all"]') as HTMLElement)
    fireEvent.click(container.querySelector('[data-opc-quick-filter="needs"]') as HTMLElement)
    expect(container.querySelectorAll('[data-opc-issue-card]')).toHaveLength(1)
    expect(container.querySelector('[data-opc-issue-card="OPC-39"]')).toBeTruthy()
  })

  it('supports C shortcut quick-create (suppressed inside inputs) and Esc close', async () => {
    const onCreateIssue = vi.fn(async (input: OpcIssueCreateInput) => ({
      issue: {
        ...SAMPLE_ISSUES[0]!,
        id: 'OPC-45',
        seq: 45,
        title: input.title,
        status: input.status ?? 'in_progress'
      },
      issues: SAMPLE_ISSUES,
      nextSeq: 46,
      needsHumanCount: 1,
      gateCoerced: false,
      dispatched: true
    }))

    render(
      <div>
        <Input aria-label="outside-input" />
        <OpcTasksPage
          issuesOverride={SAMPLE_ISSUES}
          botsOverride={BOTS}
          reposOverride={REPOS}
          onCreateIssue={onCreateIssue}
        />
      </div>
    )

    // Suppressed when typing `c` inside an input:
    const outsideInput = screen.getByLabelText('outside-input')
    fireEvent.keyDown(outsideInput, { key: 'c' })
    expect(document.querySelector('[data-opc-quick-create-dialog]')).toBeNull()

    // Suppressed with Ctrl/Cmd modifier:
    fireEvent.keyDown(window, { key: 'c', metaKey: true })
    expect(document.querySelector('[data-opc-quick-create-dialog]')).toBeNull()

    // Pressing plain `C` opens quick-create dialog:
    act(() => {
      fireEvent.keyDown(window, { key: 'c' })
    })
    expect(document.querySelector('[data-opc-quick-create-dialog]')).toBeTruthy()

    // Submit via Enter inside title input:
    const titleInput = screen.getByLabelText('任务标题')
    fireEvent.change(titleInput, { target: { value: '自动派单测试任务' } })
    fireEvent.keyDown(titleInput, { key: 'Enter' })

    await waitFor(() => {
      expect(onCreateIssue).toHaveBeenCalledWith(
        expect.objectContaining({
          title: '自动派单测试任务',
          status: 'in_progress',
          assigneeType: 'agent',
          assigneeId: 'bot-claude',
          actor: 'human'
        })
      )
    })

    // Reopen with `C`, then verify `Esc` closes it cleanly:
    act(() => {
      fireEvent.keyDown(window, { key: 'C' })
    })
    expect(document.querySelector('[data-opc-quick-create-dialog]')).toBeTruthy()

    act(() => {
      fireEvent.keyDown(window, { key: 'Escape' })
    })
    await waitFor(() => {
      expect(document.querySelector('[data-opc-quick-create-dialog]')).toBeNull()
    })
  })
})
