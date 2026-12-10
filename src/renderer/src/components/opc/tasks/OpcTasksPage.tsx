import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import type { BotItemShow } from '@/components/bots/items/use-bot-items'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { useBots, useBotsEnabled } from '@/lib/bot-catalog'
import { useBotGroups } from '@/lib/bot-group-list'
import type { BotRef } from '@/lib/bot-hosts'
import {
  commentOwnerBotItem,
  createOwnerBotItem,
  moveOwnerBotItemStatus,
  reassignOwnerBotItem,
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
import { OpcBotItemDetailPanel } from './OpcBotItemDetailPanel'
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
  onReassign?: (
    bot: BotRef,
    uid: string,
    assignee: { kind: 'bot'; botId: string } | { kind: 'owner' }
  ) => Promise<void>
  onComment?: (bot: BotRef, uid: string, text: string, questionId?: string) => Promise<void>
  onShowItem?: (bot: BotRef, uid: string) => Promise<BotItemShow>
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
  onReassign,
  onComment,
  onShowItem,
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
      <div
        data-opc-tasks-page=""
        className="flex min-h-0 flex-1 overflow-hidden bg-mc-app-shell pr-2 pb-2"
      >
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

        <main className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden rounded-mc-canvas border border-mc-border-canvas bg-mc-page-canvas">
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
                    setViewMode((prev) => (prev === 'board' ? 'list' : 'board'))
                  }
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

              {selectedEntry ? (
                <OpcBotItemDetailPanel
                  entry={selectedEntry}
                  bots={bots}
                  repos={repos}
                  groups={groups}
                  onClose={() => setSelectedUid(null)}
                  onMoveStatus={handleMoveStatus}
                  onReassign={onReassign ?? reassignOwnerBotItem}
                  onComment={onComment ?? commentOwnerBotItem}
                  onShowItem={onShowItem}
                />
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
