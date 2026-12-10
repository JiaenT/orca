// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Input } from '@/components/ui/input'
import { useAppStore } from '@/store'
import type { Bot } from '../../../../../shared/bot-types'
import type { BotApprovalRecord, BotInboxNeedsYouItem } from '../../../../../shared/bots/bot-group'
import type { BotItem, BotItemStatus } from '../../../../../shared/bots/bot-items'
import type { BotItemBoardEntry } from '../../../../../shared/bots/bot-items-board'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import type { Repo } from '../../../../../shared/repository/repo-types'
import { clearOpcTaskSidebarCollapseOverrides } from './opc-task-sidebar-collapse'
import OpcTasksPage from './OpcTasksPage'

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
    error: vi.fn()
  }
}))

vi.mock('@/components/bots/items/BotItemPane', async () => {
  const { Button } = await import('@/components/ui/button')
  return {
    BotItemPane: ({
      bot,
      uid,
      listed,
      walk,
      onBack,
      named
    }: {
      bot: { id: string }
      uid: string
      listed?: { uid: string }
      walk: { place: { index: number; total: number } | null; step: (direction: 1 | -1) => void }
      onBack: () => void
      named?: boolean
    }) => (
      <div
        data-native-bot-item-pane={uid}
        data-bot-id={bot.id}
        data-listed-uid={listed?.uid ?? ''}
        data-named={named ? 'true' : 'false'}
        data-walk-place={walk.place ? `${walk.place.index}/${walk.place.total}` : ''}
      >
        <Button type="button" data-pane-step-next="" onClick={() => walk.step(1)}>
          Next
        </Button>
        <Button type="button" data-pane-back="" onClick={onBack}>
          Back
        </Button>
      </div>
    )
  }
})

function makeBot(partial: Pick<Bot, 'id' | 'name' | 'folder' | 'agent' | 'chatSessionId'>): Bot {
  return {
    folderWorkspaceId: `fw-${partial.id}`,
    avatar: null,
    paused: false,
    notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
    members: [],
    slack: null,
    linear: null,
    github: null,
    hostId: LOCAL_EXECUTION_HOST_ID,
    createdAt: 1,
    updatedAt: 1,
    ...partial
  }
}

const BOTS: Bot[] = [
  makeBot({
    id: 'bot-linus',
    name: 'Linus Torvalds',
    folder: 'linus',
    agent: 'codex',
    chatSessionId: 'home-linus'
  }),
  makeBot({
    id: 'bot-jobs',
    name: 'Steve Jobs',
    folder: 'jobs',
    agent: 'claude',
    chatSessionId: 'home-jobs'
  })
]

const REPOS: Repo[] = [
  {
    id: 'repo-orca',
    displayName: 'orca',
    path: '/repos/orca',
    kind: 'git',
    badgeColor: '',
    addedAt: 1
  },
  {
    id: 'repo-empty',
    displayName: 'idle-repo',
    path: '/repos/idle-repo',
    kind: 'git',
    badgeColor: '',
    addedAt: 1
  }
]

function makeEntry(
  uid: string,
  number: number,
  title: string,
  status: BotItemStatus,
  overrides: Partial<BotItemBoardEntry> & { itemOverrides?: Partial<BotItem> } = {}
): BotItemBoardEntry {
  const { itemOverrides, ...rest } = overrides
  return {
    botId: 'bot-linus',
    botName: 'Linus Torvalds',
    botAgent: 'codex',
    botAvatar: null,
    hostId: LOCAL_EXECUTION_HOST_ID,
    worktreeId: null,
    worktreePath: null,
    groupId: null,
    groupName: null,
    groupRepoIds: ['repo-orca'],
    ...rest,
    item: {
      uid,
      number,
      owner: { botId: rest.botId ?? 'bot-linus', name: rest.botName ?? 'Linus Torvalds' },
      title,
      description: null,
      doneMeans: null,
      status,
      chat: { id: 'home-linus', kind: 'home', title: 'Home Chat' },
      madeBy: null,
      question: null,
      closeNote: null,
      wait: null,
      links: [],
      version: 1,
      lastEventId: 'e1',
      othersLastEventId: 'e1',
      snoozedUntil: null,
      lastActivityAt: 1000 + number,
      createdAt: 1000,
      updatedAt: 1000 + number,
      closedAt: null,
      ...itemOverrides
    }
  }
}

const ENTRIES: BotItemBoardEntry[] = [
  makeEntry('uid-1', 1, 'Planned database cleanup', 'planned'),
  makeEntry('uid-2', 2, 'Refactor sidebar layout', 'working', {
    botId: 'bot-jobs',
    botName: 'Steve Jobs',
    worktreeId: 'wt-2',
    worktreePath: '/repos/orca-wt2'
  }),
  makeEntry('uid-3', 3, 'Waiting on CI webhook', 'waiting', {
    itemOverrides: {
      wait: { text: 'CI run #42', at: 2000 },
      lastActivityAt: 9999
    }
  }),
  makeEntry('uid-4', 4, 'Confirm release target', 'needs_you', {
    itemOverrides: {
      question: {
        eventId: 'e9',
        text: 'Ship v2?',
        gist: 'Ship v2?',
        decisions: [
          {
            question: 'Ready to ship v2?',
            replies: [
              { label: 'Ship now', recommended: true },
              { label: 'Wait until tomorrow', recommended: false }
            ]
          }
        ]
      },
      lastActivityAt: 1100
    }
  }),
  makeEntry('uid-5', 5, 'Shipped dark mode', 'done'),
  makeEntry('uid-6', 6, 'Dropped duplicate script', 'canceled')
]

const APPROVAL: BotApprovalRecord = {
  id: 'apr-1',
  kind: 'decision',
  title: 'Approve dmg notarization key',
  summary: 'Need signing cert choice',
  status: 'pending',
  requesterBotId: 'bot-jobs',
  requesterBotName: 'Steve Jobs',
  createdAt: 5000,
  payload: {
    kind: 'decision',
    groupId: 'group-1',
    question: 'Approve dmg notarization key?',
    recommendation: 'Use Developer ID'
  }
}

afterEach(() => {
  useAppStore.getState().setOpcTasksSection('tasks')
  clearOpcTaskSidebarCollapseOverrides()
  cleanup()
})

describe('OpcTasksPage (Phase 8 native BotItems + Multica UI)', () => {
  it('maps 4 borderless columns, pins needs_you before waiting, and hides canceled until list toggle', () => {
    const { container } = render(
      <OpcTasksPage
        entriesOverride={ENTRIES}
        botsOverride={BOTS}
        reposOverride={REPOS}
        groupsOverride={[]}
        inboxApprovalsOverride={[APPROVAL]}
        inboxNeedsYouOverride={[]}
      />
    )

    expect(container.querySelector('[data-opc-board-column="planned"]')).not.toBeNull()
    expect(container.querySelector('[data-opc-board-column="working"]')).not.toBeNull()
    expect(container.querySelector('[data-opc-board-column="attention"]')).not.toBeNull()
    expect(container.querySelector('[data-opc-board-column="done"]')).not.toBeNull()

    // Borderless warm light-gray columns (no hard border classes on column containers).
    const plannedCol = container.querySelector('[data-opc-board-column="planned"]')
    expect(plannedCol?.className).toContain('bg-mc-surface-subtle')
    expect(plannedCol?.className).not.toContain('border-mc-border')

    // Needs attention column puts needs_you (#4) before waiting (#3) despite waiting having newer activity.
    const attentionCol = container.querySelector('[data-opc-board-column="attention"]')
    const attentionCards = [...(attentionCol?.querySelectorAll('[data-opc-item-card]') ?? [])].map(
      (el) => el.getAttribute('data-opc-item-card')
    )
    expect(attentionCards).toEqual(['uid-4', 'uid-3'])

    // Canceled item (#6) is omitted on Board view.
    expect(container.querySelector('[data-opc-item-card="uid-6"]')).toBeNull()

    // Multica sidebar shows Inbox preview + collapses empty repo/view branches by default until expanded.
    expect(screen.getByText('Approve dmg notarization key')).toBeDefined()
    expect(screen.queryByText('No tasks')).toBeNull()
    fireEvent.click(container.querySelector('[data-opc-branch-toggle="project:repo-empty"]')!)
    expect(screen.getByText('No tasks')).toBeDefined()
  })

  it('shows quiet "No tasks" inside empty columns', () => {
    const { container } = render(
      <OpcTasksPage
        entriesOverride={[makeEntry('uid-1', 1, 'Only planned', 'planned')]}
        botsOverride={BOTS}
        reposOverride={REPOS}
        groupsOverride={[]}
        inboxApprovalsOverride={[]}
        inboxNeedsYouOverride={[]}
      />
    )

    expect(container.querySelector('[data-opc-column-empty="working"]')?.textContent).toBe(
      'No tasks'
    )
    expect(container.querySelector('[data-opc-column-empty="attention"]')?.textContent).toBe(
      'No tasks'
    )
    expect(container.querySelector('[data-opc-column-empty="done"]')?.textContent).toBe('No tasks')
  })

  it('maps drag-and-drop transitions onto native BotItem statuses', async () => {
    const onMoveStatus = vi.fn(async () => {})
    const { container } = render(
      <OpcTasksPage
        entriesOverride={ENTRIES}
        botsOverride={BOTS}
        reposOverride={REPOS}
        groupsOverride={[]}
        inboxApprovalsOverride={[]}
        inboxNeedsYouOverride={[]}
        onMoveStatus={onMoveStatus}
      />
    )

    const plannedCard = container.querySelector('[data-opc-item-card="uid-1"]')
    const attentionColumn = container.querySelector('[data-opc-board-column="attention"]')
    expect(plannedCard).not.toBeNull()
    expect(attentionColumn).not.toBeNull()
    const dataTransfer = {
      data: new Map<string, string>(),
      effectAllowed: 'move',
      dropEffect: 'move',
      setData(key: string, value: string) {
        this.data.set(key, value)
      },
      getData(key: string) {
        return this.data.get(key) ?? ''
      }
    }

    fireEvent.dragStart(plannedCard!, { dataTransfer })
    fireEvent.dragOver(attentionColumn!, { dataTransfer })
    fireEvent.drop(attentionColumn!, { dataTransfer })

    await waitFor(() => {
      expect(onMoveStatus).toHaveBeenCalledWith(
        { id: 'bot-linus', hostId: LOCAL_EXECUTION_HOST_ID },
        'uid-1',
        'needs_you',
        undefined
      )
    })
  })

  it('opens Quick Create via C shortcut and calls onCreateItem', async () => {
    const createdItem = makeEntry('uid-99', 99, 'New native item', 'planned').item
    const onCreateItem = vi.fn(async () => createdItem)

    render(
      <div>
        <Input aria-label="outside-input" />
        <OpcTasksPage
          entriesOverride={ENTRIES}
          botsOverride={BOTS}
          reposOverride={REPOS}
          groupsOverride={[]}
          inboxApprovalsOverride={[]}
          inboxNeedsYouOverride={[]}
          onCreateItem={onCreateItem}
        />
      </div>
    )

    const outsideInput = screen.getByLabelText('outside-input')
    act(() => {
      outsideInput.focus()
      fireEvent.keyDown(outsideInput, { key: 'c' })
    })
    expect(document.querySelector('[data-opc-quick-create-dialog]')).toBeNull()

    act(() => {
      outsideInput.blur()
      fireEvent.keyDown(window, { key: 'c' })
    })
    await waitFor(() => {
      expect(document.querySelector('[data-opc-quick-create-dialog]')).not.toBeNull()
    })

    const titleInput = document.querySelector('[data-opc-quick-create-title]')
    if (!(titleInput instanceof HTMLInputElement)) {
      throw new Error('Missing quick create title input')
    }
    fireEvent.change(titleInput, { target: { value: 'Wire BotItems owner RPC' } })
    fireEvent.click(document.querySelector('[data-opc-quick-create-submit]')!)

    await waitFor(() => {
      expect(onCreateItem).toHaveBeenCalledWith(
        expect.objectContaining({
          botId: 'bot-linus',
          title: 'Wire BotItems owner RPC',
          status: 'planned',
          wake: false
        })
      )
    })
  })

  it('opens native BotItemPane in the detail drawer, supports walk stepping, and closes onBack', () => {
    const { container } = render(
      <OpcTasksPage
        entriesOverride={ENTRIES}
        botsOverride={BOTS}
        reposOverride={REPOS}
        groupsOverride={[]}
        inboxApprovalsOverride={[]}
        inboxNeedsYouOverride={[]}
      />
    )

    fireEvent.click(container.querySelector('[data-opc-item-card="uid-4"]')!)
    const drawer = document.querySelector('[data-opc-item-detail="uid-4"]')
    expect(drawer).not.toBeNull()
    const pane = drawer?.querySelector('[data-native-bot-item-pane="uid-4"]')
    expect(pane).not.toBeNull()
    expect(pane?.getAttribute('data-bot-id')).toBe('bot-linus')
    expect(pane?.getAttribute('data-listed-uid')).toBe('uid-4')
    expect(pane?.getAttribute('data-named')).toBe('true')
    expect(pane?.getAttribute('data-walk-place')).toBe('4/5')

    fireEvent.click(drawer!.querySelector('[data-pane-step-next]')!)
    const nextDrawer = document.querySelector('[data-opc-item-detail="uid-5"]')
    expect(nextDrawer).not.toBeNull()
    expect(
      nextDrawer
        ?.querySelector('[data-native-bot-item-pane="uid-5"]')
        ?.getAttribute('data-walk-place')
    ).toBe('5/5')

    fireEvent.click(nextDrawer!.querySelector('[data-pane-back]')!)
    expect(document.querySelector('[data-opc-item-detail]')).toBeNull()
  })

  it('embeds Inbox cleanly into Work sidebar with a single button and restores board on view click', () => {
    const newerNeedsYou: BotInboxNeedsYouItem = {
      botId: 'bot-linus',
      botName: 'Linus Torvalds',
      botTitle: 'Lead Engineer',
      botAgent: 'codex',
      botAvatar: null,
      hostId: LOCAL_EXECUTION_HOST_ID,
      item: {
        ...makeEntry('uid-90', 90, 'Confirm notarization keychain', 'needs_you', {
          itemOverrides: {
            question: { eventId: 'e90', text: 'Unlock keychain?', gist: 'Unlock keychain?' },
            lastActivityAt: 9999
          }
        }).item
      }
    }

    const { container } = render(
      <OpcTasksPage
        entriesOverride={ENTRIES}
        botsOverride={BOTS}
        reposOverride={REPOS}
        groupsOverride={[]}
        inboxApprovalsOverride={[APPROVAL]}
        inboxNeedsYouOverride={[newerNeedsYou]}
      />
    )

    const inboxSection = container.querySelector('[data-opc-sidebar-inbox]')
    expect(inboxSection).not.toBeNull()
    expect(inboxSection?.querySelectorAll('[data-opc-sidebar-nav="inbox"]').length).toBe(1)
    expect(inboxSection?.querySelectorAll('[data-opc-branch-toggle="inbox"]').length).toBe(1)
    expect(container.querySelector('[data-opc-sidebar-inbox-count]')?.textContent).toBe('2')

    fireEvent.click(container.querySelector('[data-opc-sidebar-inbox-preview="approval:apr-1"]')!)
    expect(container.querySelector('[data-opc-task-sidebar]')).not.toBeNull()
    expect(container.querySelector('[data-opc-inbox-page]')).not.toBeNull()
    expect(container.querySelector('[data-inbox-approval-card="apr-1"]')).not.toBeNull()
    expect(
      container.querySelector('[data-opc-sidebar-nav="inbox"]')?.getAttribute('aria-current')
    ).toBe('page')

    fireEvent.click(container.querySelector('[data-opc-sidebar-nav="all"]')!)
    expect(container.querySelector('[data-opc-inbox-page]')).toBeNull()
    expect(container.querySelector('[data-opc-board-column="planned"]')).not.toBeNull()
    expect(
      container.querySelector('[data-opc-sidebar-nav="inbox"]')?.getAttribute('aria-current')
    ).toBeNull()

    fireEvent.click(container.querySelector('[data-opc-sidebar-nav="inbox"]')!)
    expect(container.querySelector('[data-opc-inbox-page]')).not.toBeNull()
    expect(
      container.querySelector('[data-opc-sidebar-nav="inbox"]')?.getAttribute('aria-current')
    ).toBe('page')
    expect(container.querySelector('[data-opc-sidebar-nav="all"]')?.className).not.toContain(
      'bg-mc-surface-selected'
    )

    // Single outer card contract: no nested rounded-canvas border or edge inset gutters.
    const root = container.querySelector('[data-opc-tasks-page]')
    const main = container.querySelector('[data-opc-tasks-page] > main')
    const sidebar = container.querySelector('[data-opc-task-sidebar]')
    expect(root?.className).not.toContain('pr-2')
    expect(root?.className).not.toContain('pb-2')
    expect(main?.className).not.toContain('rounded-mc-canvas')
    expect(main?.className).not.toContain('border-mc-border-canvas')
    expect(sidebar?.className).toContain('border-r')
    expect(sidebar?.className).toContain('border-mc-border')
  })

  it('supports two-level sidebar collapsing, hides empty branches by default, and persists manual toggles', () => {
    const first = render(
      <OpcTasksPage
        entriesOverride={[]}
        botsOverride={BOTS}
        reposOverride={REPOS}
        groupsOverride={[]}
        inboxApprovalsOverride={[]}
        inboxNeedsYouOverride={[]}
      />
    )

    const sidebar = first.container.querySelector('[data-opc-task-sidebar]')
    expect(sidebar).not.toBeNull()
    expect(sidebar?.textContent).not.toContain('No tasks')
    expect(sidebar?.textContent).not.toContain('All clear')

    fireEvent.click(first.container.querySelector('[data-opc-branch-toggle="inbox"]')!)
    expect(first.container.querySelector('[data-opc-sidebar-inbox]')?.textContent).toContain(
      'All clear'
    )

    fireEvent.click(first.container.querySelector('[data-opc-branch-toggle="view:all"]')!)
    expect(first.container.querySelector('[data-opc-task-sidebar]')?.textContent).toContain(
      'No tasks'
    )

    fireEvent.click(first.container.querySelector('[data-opc-sidebar-section-toggle="views"]')!)
    expect(first.container.querySelector('[data-opc-sidebar-nav="all"]')).toBeNull()

    fireEvent.click(first.container.querySelector('[data-opc-sidebar-section-toggle="projects"]')!)
    expect(first.container.querySelector('[data-opc-project-filter="repo-orca"]')).toBeNull()

    first.unmount()

    const remounted = render(
      <OpcTasksPage
        entriesOverride={[]}
        botsOverride={BOTS}
        reposOverride={REPOS}
        groupsOverride={[]}
        inboxApprovalsOverride={[]}
        inboxNeedsYouOverride={[]}
      />
    )

    expect(remounted.container.querySelector('[data-opc-sidebar-nav="all"]')).toBeNull()
    expect(remounted.container.querySelector('[data-opc-project-filter="repo-orca"]')).toBeNull()
    expect(remounted.container.querySelector('[data-opc-sidebar-inbox]')?.textContent).toContain(
      'All clear'
    )
  })
})
