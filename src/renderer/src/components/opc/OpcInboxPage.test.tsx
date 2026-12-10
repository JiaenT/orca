// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { BotApprovalRecord, BotInboxNeedsYouItem } from '../../../../shared/bots/bot-group'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import OpcInboxPage from './OpcInboxPage'

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
    error: vi.fn()
  }
}))

const APPROVAL: BotApprovalRecord = {
  id: 'approval-9',
  kind: 'decision',
  title: '是否合并 Release PR',
  summary: '所有单元测试均已通过，请拍板是否合入主分支。',
  status: 'pending',
  requesterBotId: 'bot-jobs',
  requesterBotName: 'Steve Jobs',
  createdAt: 950,
  payload: {
    kind: 'decision',
    groupId: 'group-1',
    question: '是否合并 Release PR？',
    recommendation: '立即合入'
  }
}

const RESOLVED_APPROVAL: BotApprovalRecord = {
  ...APPROVAL,
  id: 'approval-old',
  title: '早期已处理审批',
  status: 'approved',
  resolvedAt: 800,
  createdAt: 400
}

const NEEDS_YOU_ITEM: BotInboxNeedsYouItem = {
  botId: 'bot-linus',
  botName: 'Linus Torvalds',
  botTitle: 'Lead Engineer',
  botAgent: 'codex',
  botAvatar: null,
  hostId: LOCAL_EXECUTION_HOST_ID,
  item: {
    uid: 'item-uid-7',
    number: 7,
    owner: { botId: 'bot-linus', name: 'Linus Torvalds' },
    title: '确认签名证书环境',
    description: null,
    doneMeans: null,
    status: 'needs_you',
    chat: { id: 'home-linus', kind: 'home', title: 'Home Chat' },
    madeBy: null,
    question: { eventId: 'e12', text: '使用哪张 Developer ID 证书？', gist: '选择签发证书' },
    closeNote: null,
    wait: null,
    links: [],
    version: 1,
    lastEventId: 'e12',
    othersLastEventId: 'e12',
    snoozedUntil: null,
    lastActivityAt: 1000,
    createdAt: 500,
    updatedAt: 1000,
    closedAt: null
  }
}

afterEach(() => {
  cleanup()
})

describe('OpcInboxPage (Unified Approval + Native BotItems Needs-You)', () => {
  it('renders two-pane unified Inbox sorted newest-first with J/K navigation and Resolved tab', () => {
    const { container } = render(
      <OpcInboxPage
        approvalsOverride={[APPROVAL, RESOLVED_APPROVAL]}
        needsYouOverride={[NEEDS_YOU_ITEM]}
      />
    )

    expect(container.querySelector('[data-opc-inbox-two-pane]')).not.toBeNull()
    expect(container.querySelector('[data-opc-inbox-count]')?.textContent).toBe('2')

    const rows = [...container.querySelectorAll('[data-opc-inbox-item]')].map((el) =>
      el.getAttribute('data-opc-inbox-item')
    )
    expect(rows).toEqual([
      `needs_you:${LOCAL_EXECUTION_HOST_ID}:bot-linus:item-uid-7`,
      'approval:approval-9'
    ])

    // First item (Needs-you) is active by default.
    expect(container.querySelector('[data-inbox-needs-you-card="item-uid-7"]')).not.toBeNull()

    // Press J to advance selection to the pending approval item.
    act(() => {
      fireEvent.keyDown(window, { key: 'j' })
    })
    expect(container.querySelector('[data-inbox-approval-card="approval-9"]')).not.toBeNull()

    // Switch to Resolved tab via ToggleGroupItem.
    fireEvent.click(container.querySelector('[data-opc-inbox-tab="resolved"]')!)
    expect(container.querySelector('[data-inbox-approval-card="approval-old"]')).not.toBeNull()
  })

  it('renders Inbox Zero calm empty state when there are no pending items', () => {
    const { container } = render(<OpcInboxPage approvalsOverride={[]} needsYouOverride={[]} />)

    expect(container.querySelector('[data-opc-inbox-zero]')).not.toBeNull()
    expect(screen.getByText('All caught up')).toBeDefined()
    expect(container.querySelector('[data-opc-inbox-count]')?.textContent).toBe('0')
  })
})
