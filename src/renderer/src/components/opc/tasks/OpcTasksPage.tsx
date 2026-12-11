import { startTransition, useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { BotItemPane } from '@/components/bots/items/BotItemPane'
import type { BotItemWalkState } from '@/components/bots/items/use-bot-item-walk'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { useBots, useBotsEnabled } from '@/lib/bot-catalog'
import { useBotGroups } from '@/lib/bot-group-list'
import type { BotRef } from '@/lib/bot-hosts'
import {
  createOwnerBotItem,
  moveOwnerBotItemStatus,
  refreshOpcBotItemsBoard,
  useOpcBotItemsBoard
} from '@/lib/opc-bot-items-store'
import { useOpcInboxSnapshot } from '@/lib/opc-inbox-store'
import { useAppStore } from '@/store'
import type { Bot } from '../../../../../shared/bot-types'
import type {
  BotApprovalRecord,
  BotGroup,
  BotInboxNeedsYouItem
} from '../../../../../shared/bots/bot-group'
import type { BotItem, BotItemStatus } from '../../../../../shared/bots/bot-items'
import type { BotItemBoardEntry } from '../../../../../shared/bots/bot-items-board'
import type { Repo } from '../../../../../shared/repository/repo-types'
import type { BotItemsOwnerAddParams } from '../../../../../shared/rpc-contract/bots-items-params'
import OpcInboxPage from '../OpcInboxPage'
import { OpcQuickCreateDialog } from './OpcQuickCreateDialog'
import { OpcTaskBoardView } from './OpcTaskBoardView'
import { OpcTaskListView } from './OpcTaskListView'
import { OpcTaskSidebar } from './OpcTaskSidebar'
import { OpcTasksHeader } from './OpcTasksHeader'
import {
  dropStatusOfColumn,
  filterBoardEntries,
  isEditableKeyboardTarget,
  type OpcBoardColumnId,
  type OpcProjectFilterId,
  type OpcTaskSidebarView,
  type OpcTaskViewMode
} from './opc-task-presentation'

export type OpcTasksPageProps = {
  entriesOverride?: readonly BotItemBoardEntry[]
  botsOverride?: readonly Bot[]
  reposOverride?: readonly Repo[]
  groupsOverride?: readonly BotGroup[]
  inboxApprovalsOverride?: readonly BotApprovalRecord[]
  inboxNeedsYouOverride?: readonly BotInboxNeedsYouItem[]
  onCreateItem?: (input: BotItemsOwnerAddParams) => Promise<BotItem | null>
  onMoveStatus?: (bot: BotRef, uid: string, status: BotItemStatus, note?: string) => Promise<void>
  onOpenInbox?: () => void
}

function hasOpenNestedFloatingOverlay(): boolean {
  return Boolean(
    document.querySelector(
      '[data-slot="select-content"][data-state="open"], [data-slot="popover-content"][data-state="open"], [data-slot="dropdown-menu-content"][data-state="open"], [role="listbox"]'
    )
  )
}

export default function OpcTasksPage({
  entriesOverride,
  botsOverride,
  reposOverride,
  groupsOverride,
  inboxApprovalsOverride,
  inboxNeedsYouOverride,
  onCreateItem,
  onMoveStatus,
  onOpenInbox
}: OpcTasksPageProps = {}): React.JSX.Element {
  const t = useTranslate()
  const botsEnabled = useBotsEnabled()
  const storeRepos = useAppStore((s) => s.repos)
  const opcTasksSection = useAppStore((s) => s.opcTasksSection)
  const setOpcTasksSection = useAppStore((s) => s.setOpcTasksSection)
  const liveBoard = useOpcBotItemsBoard(botsEnabled && entriesOverride === undefined)
  const liveInbox = useOpcInboxSnapshot(
    botsEnabled && inboxApprovalsOverride === undefined && inboxNeedsYouOverride === undefined
  )
  const liveBots = useBots(botsEnabled && botsOverride === undefined)
  const liveGroups = useBotGroups(botsEnabled && groupsOverride === undefined)

  const entries = entriesOverride ?? liveBoard.entries
  const bots = botsOverride ?? liveBots
  const repos = reposOverride ?? storeRepos
  const groups = groupsOverride ?? liveGroups
  const approvals = inboxApprovalsOverride ?? liveInbox.approvals
  const needsYouItems = inboxNeedsYouOverride ?? liveInbox.needsYouItems

  const [viewMode, setViewMode] = useState<OpcTaskViewMode>('board')
  const [selectedView, setSelectedView] = useState<OpcTaskSidebarView>('all')
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null)
  const [selectedProjectId, setSelectedProjectId] = useState<OpcProjectFilterId>('all')
  const [includeCanceled, setIncludeCanceled] = useState(false)
  const [selectedUid, setSelectedUid] = useState<string | null>(null)
  const [inboxSelectedKey, setInboxSelectedKey] = useState<string | null>(null)
  const [quickCreateOpen, setQuickCreateOpen] = useState(false)
  const [quickCreateStatus, setQuickCreateStatus] = useState<'planned' | 'working'>('planned')
  const isInboxActive = opcTasksSection === 'inbox'

  const botById = useMemo(() => new Map(bots.map((bot) => [bot.id, bot])), [bots])
  const repoNameById = useMemo(
    () => new Map(repos.map((repo) => [repo.id, repo.displayName])),
    [repos]
  )

  const filteredEntries = useMemo(
    () =>
      filterBoardEntries(
        entries,
        {
          view: selectedView,
          agentId: selectedAgentId,
          projectId: selectedProjectId,
          includeCanceled: viewMode === 'list' && includeCanceled
        },
        repos
      ),
    [entries, includeCanceled, repos, selectedAgentId, selectedProjectId, selectedView, viewMode]
  )

  const selectedEntry = useMemo(
    () => (selectedUid ? (entries.find((entry) => entry.item.uid === selectedUid) ?? null) : null),
    [entries, selectedUid]
  )
  const selectedBot = selectedEntry
    ? (botById.get(selectedEntry.item.owner.botId) ?? botById.get(selectedEntry.botId) ?? null)
    : null
  const orderedUids = useMemo(
    () => filteredEntries.map((entry) => entry.item.uid),
    [filteredEntries]
  )
  const boardWalk = useMemo<BotItemWalkState>(() => {
    const uid = selectedEntry?.item.uid ?? null
    const currentIndex = uid ? orderedUids.indexOf(uid) : -1
    return {
      uid,
      place: currentIndex >= 0 ? { index: currentIndex + 1, total: orderedUids.length } : null,
      pending: false,
      failed: false,
      canStep: (direction) =>
        currentIndex >= 0 &&
        currentIndex + direction >= 0 &&
        currentIndex + direction < orderedUids.length,
      open: (nextUid) => setSelectedUid(nextUid),
      step: (direction) => {
        const nextUid = orderedUids[currentIndex + direction]
        if (nextUid) {
          setSelectedUid(nextUid)
        }
      },
      retry: () => {
        void refreshOpcBotItemsBoard()
      },
      markGone: () => {
        setSelectedUid(null)
        void refreshOpcBotItemsBoard()
      },
      close: () => {
        setSelectedUid(null)
        return null
      }
    }
  }, [orderedUids, selectedEntry])

  const openQuickCreate = useCallback((initial: 'planned' | 'working' = 'planned') => {
    setQuickCreateStatus(initial)
    setQuickCreateOpen(true)
  }, [])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.isComposing) {
        return
      }
      if (event.key === 'Escape') {
        if (hasOpenNestedFloatingOverlay()) {
          return
        }
        if (quickCreateOpen) {
          event.preventDefault()
          setQuickCreateOpen(false)
        } else if (selectedUid) {
          event.preventDefault()
          setSelectedUid(null)
        }
        return
      }
      if (
        !selectedUid &&
        (event.key === 'c' || event.key === 'C') &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !isEditableKeyboardTarget(event.target)
      ) {
        event.preventDefault()
        openQuickCreate('planned')
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [openQuickCreate, quickCreateOpen, selectedUid])

  const handleMoveStatus = useCallback(
    async (bot: BotRef, uid: string, status: BotItemStatus, note?: string) => {
      await (onMoveStatus ?? moveOwnerBotItemStatus)(bot, uid, status, note)
    },
    [onMoveStatus]
  )

  const handleDropToColumn = useCallback(
    (uid: string, column: OpcBoardColumnId) => {
      const target = entries.find((entry) => entry.item.uid === uid)
      if (!target) {
        return
      }
      const nextStatus = dropStatusOfColumn(column)
      if (target.item.status === nextStatus) {
        return
      }
      void handleMoveStatus({ id: target.botId, hostId: target.hostId }, uid, nextStatus).catch(
        (error: unknown) => toast.error(error instanceof Error ? error.message : String(error))
      )
    },
    [entries, handleMoveStatus]
  )

  const handleCreate = useCallback(
    async (input: BotItemsOwnerAddParams): Promise<boolean> => {
      try {
        const created = await (onCreateItem ?? createOwnerBotItem)(input)
        return created !== null
      } catch (error) {
        toast.error(error instanceof Error ? error.message : String(error))
        return false
      }
    },
    [onCreateItem]
  )

  const activeAgent = selectedAgentId ? botById.get(selectedAgentId) : undefined
  const activeHeaderTitle = activeAgent
    ? activeAgent.name
    : selectedView === 'needs_me'
      ? t('opc.tasks.viewNeedsMe', 'My work')
      : selectedView === 'running'
        ? t('opc.tasks.viewRunning', 'Running')
        : selectedView === 'by_agent'
          ? t('opc.tasks.viewByAgent', 'By Agent')
          : t('opc.tasks.viewAll', 'All tasks')

  return (
    <TooltipProvider delayDuration={300}>
      <div data-opc-tasks-page="" className="flex min-h-0 flex-1 overflow-hidden bg-mc-page-canvas">
        <OpcTaskSidebar
          entries={entries}
          approvals={approvals}
          needsYouItems={needsYouItems}
          bots={bots}
          repos={repos}
          inboxActive={isInboxActive}
          selectedView={selectedView}
          selectedAgentId={selectedAgentId}
          selectedProjectId={selectedProjectId}
          onOpenInbox={(focusKey) => {
            setInboxSelectedKey(focusKey ?? null)
            setSelectedUid(null)
            setOpcTasksSection('inbox')
            onOpenInbox?.()
          }}
          onSelectView={(nextView) => {
            setSelectedView(nextView)
            setSelectedAgentId(null)
            setSelectedUid(null)
            setOpcTasksSection('tasks')
          }}
          onToggleAgent={(agentId) => {
            const togglingOff = selectedAgentId === agentId
            setSelectedAgentId(togglingOff ? null : agentId)
            setSelectedView(togglingOff ? 'all' : 'by_agent')
            setSelectedUid(null)
            setOpcTasksSection('tasks')
          }}
          onSelectProject={(projectId) => {
            setSelectedProjectId(projectId)
            setSelectedUid(null)
            setOpcTasksSection('tasks')
          }}
          onSelectEntry={(entry) => {
            setSelectedUid(entry.item.uid)
            setOpcTasksSection('tasks')
          }}
          onOpenQuickCreate={() => openQuickCreate('planned')}
        />

        <main
          data-opc-tasks-main=""
          className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden bg-mc-page-canvas"
        >
          {isInboxActive ? (
            <OpcInboxPage
              embedded
              approvalsOverride={inboxApprovalsOverride}
              needsYouOverride={inboxNeedsYouOverride}
              selectedKey={inboxSelectedKey}
              onSelectKey={setInboxSelectedKey}
            />
          ) : (
            <>
              <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
                <OpcTasksHeader
                  activeHeaderTitle={activeHeaderTitle}
                  bots={bots}
                  repos={repos}
                  selectedAgentId={selectedAgentId}
                  selectedProjectId={selectedProjectId}
                  includeCanceled={includeCanceled}
                  viewMode={viewMode}
                  onSelectView={(id) => {
                    setSelectedView(id)
                    setSelectedAgentId(null)
                  }}
                  onChangeAgentId={setSelectedAgentId}
                  onChangeProjectId={setSelectedProjectId}
                  onChangeIncludeCanceled={setIncludeCanceled}
                  onClearFilters={() => {
                    setSelectedAgentId(null)
                    setSelectedProjectId('all')
                    setIncludeCanceled(false)
                  }}
                  onToggleViewMode={() =>
                    startTransition(() =>
                      setViewMode((prev) => (prev === 'board' ? 'list' : 'board'))
                    )
                  }
                  onChangeViewMode={(next) => startTransition(() => setViewMode(next))}
                  onOpenQuickCreate={() => openQuickCreate('planned')}
                />

                {viewMode === 'board' ? (
                  <OpcTaskBoardView
                    entries={filteredEntries}
                    botById={botById}
                    repos={repos}
                    repoNameById={repoNameById}
                    onSelectEntry={(entry) => setSelectedUid(entry.item.uid)}
                    onMoveEntryToColumn={handleDropToColumn}
                    onQuickCreateInColumn={(column) =>
                      openQuickCreate(column === 'working' ? 'working' : 'planned')
                    }
                    onRefresh={() => void refreshOpcBotItemsBoard()}
                  />
                ) : (
                  <OpcTaskListView
                    entries={filteredEntries}
                    botById={botById}
                    repos={repos}
                    repoNameById={repoNameById}
                    includeCanceled={includeCanceled}
                    onSelectEntry={(entry) => setSelectedUid(entry.item.uid)}
                  />
                )}
              </div>

              {selectedEntry && selectedBot ? (
                <aside
                  data-opc-item-detail={selectedEntry.item.uid}
                  className="flex min-h-0 w-[460px] max-w-[54%] shrink-0 flex-col border-l border-mc-border bg-mc-page-canvas"
                >
                  <BotItemPane
                    bot={selectedBot}
                    uid={selectedEntry.item.uid}
                    listed={selectedEntry.item}
                    walk={boardWalk}
                    offline={false}
                    onBack={() => {
                      setSelectedUid(null)
                      void refreshOpcBotItemsBoard()
                    }}
                    named
                  />
                </aside>
              ) : null}
            </>
          )}
        </main>

        <OpcQuickCreateDialog
          open={quickCreateOpen}
          defaultStatus={quickCreateStatus}
          defaultBotId={selectedAgentId ?? bots[0]?.id ?? ''}
          bots={bots}
          groups={groups}
          onOpenChange={setQuickCreateOpen}
          onSubmit={handleCreate}
        />
      </div>
    </TooltipProvider>
  )
}
