import { useState } from 'react'
import { Bot as BotIcon, CheckSquare2, Folder, Inbox, Plus, User, Users } from 'lucide-react'
import { BotAvatar } from '@/components/bots/BotAvatar'
import { OpcStatusIcon } from '@/components/opc/OpcStatusIcon'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatUiShortTimeAgo } from '@/i18n/short-time-ago'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import type { Bot } from '../../../../../shared/bot-types'
import type { BotApprovalRecord, BotInboxNeedsYouItem } from '../../../../../shared/bots/bot-group'
import type { BotItemBoardEntry } from '../../../../../shared/bots/bot-items-board'
import type { Repo } from '../../../../../shared/repository/repo-types'
import { buildInboxAttentionItems } from '../inbox/opc-inbox-items'
import {
  readOpcTaskSidebarCollapseOverrides,
  resolveCollapsibleOpen,
  writeOpcTaskSidebarCollapseOverrides
} from './opc-task-sidebar-collapse'
import {
  OpcSidebarBranchCollapsible,
  OpcSidebarSectionCollapsible,
  SidebarPreviewBranch
} from './OpcTaskSidebarPrimitives'
import {
  matchesSidebarView,
  resolveEntryRepoId,
  type OpcProjectFilterId,
  type OpcTaskSidebarView
} from './opc-task-presentation'

const SIDEBAR_PREVIEW_LIMIT = 2

type InboxPreviewRow = {
  key: string
  title: string
  at: number
}

function previewEntriesFor(
  entries: readonly BotItemBoardEntry[],
  predicate: (entry: BotItemBoardEntry) => boolean
): BotItemBoardEntry[] {
  const open = entries.filter(
    (entry) => entry.item.status !== 'done' && entry.item.status !== 'canceled' && predicate(entry)
  )
  return open.slice(0, SIDEBAR_PREVIEW_LIMIT)
}

export function OpcTaskSidebar({
  entries,
  approvals,
  needsYouItems,
  bots,
  repos,
  inboxActive,
  selectedView,
  selectedAgentId,
  selectedProjectId,
  onOpenInbox,
  onSelectView,
  onToggleAgent,
  onSelectProject,
  onSelectEntry,
  onOpenQuickCreate
}: {
  entries: readonly BotItemBoardEntry[]
  approvals: readonly BotApprovalRecord[]
  needsYouItems: readonly BotInboxNeedsYouItem[]
  bots: readonly Bot[]
  repos: readonly Repo[]
  inboxActive: boolean
  selectedView: OpcTaskSidebarView
  selectedAgentId: string | null
  selectedProjectId: OpcProjectFilterId
  onOpenInbox: (focusKey?: string) => void
  onSelectView: (view: OpcTaskSidebarView) => void
  onToggleAgent: (agentId: string) => void
  onSelectProject: (projectId: OpcProjectFilterId) => void
  onSelectEntry: (entry: BotItemBoardEntry) => void
  onOpenQuickCreate: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const [collapseOverrides, setCollapseOverrides] = useState<Record<string, boolean>>(
    readOpcTaskSidebarCollapseOverrides
  )

  const setOpenOverride = (key: string, nextOpen: boolean): void => {
    const updated = { ...collapseOverrides, [key]: nextOpen }
    setCollapseOverrides(updated)
    writeOpcTaskSidebarCollapseOverrides(updated)
  }

  const toggleLabel = (label: string): string =>
    t('opc.tasks.toggleBranchAria', 'Toggle {{label}}', { label })

  const inboxItems = buildInboxAttentionItems({
    pendingApprovals: approvals.filter((record) => record.status === 'pending'),
    needsYouItems
  })
  const totalPendingInbox = inboxItems.length
  const inboxPreviews: InboxPreviewRow[] = inboxItems.slice(0, 3).map((item) => ({
    key: item.key,
    title: item.kind === 'approval' ? item.record.title : item.entry.item.title,
    at: item.updatedAt
  }))

  const noTasksLabel = t('opc.tasks.noTasks', 'No tasks')
  const unassignedLabel = t('opc.tasks.noProject', 'No project')
  const inboxLabel = t('opc.tasks.inboxLabel', 'Inbox')
  const viewsLabel = t('opc.tasks.sidebarViews', 'Views')
  const projectsLabel = t('opc.tasks.sidebarProjects', 'Projects')
  const unassignedPreviews = previewEntriesFor(
    entries,
    (entry) => resolveEntryRepoId(entry, repos) === null
  )

  const viewsOpen = resolveCollapsibleOpen(collapseOverrides, 'section:views', true)
  const projectsOpen = resolveCollapsibleOpen(collapseOverrides, 'section:projects', true)
  const inboxOpen = resolveCollapsibleOpen(
    collapseOverrides,
    'branch:inbox',
    inboxPreviews.length > 0
  )
  const unassignedOpen = resolveCollapsibleOpen(
    collapseOverrides,
    'branch:project:unassigned',
    unassignedPreviews.length > 0
  )

  const viewOptions: readonly {
    id: OpcTaskSidebarView
    label: string
    icon: React.ReactNode
  }[] = [
    {
      id: 'all',
      label: t('opc.tasks.viewAll', 'All tasks'),
      icon: <CheckSquare2 className="size-3.5 shrink-0" aria-hidden />
    },
    {
      id: 'needs_me',
      label: t('opc.tasks.viewNeedsMe', 'My work'),
      icon: <User className="size-3.5 shrink-0" aria-hidden />
    },
    {
      id: 'running',
      label: t('opc.tasks.viewRunning', 'Running'),
      icon: <BotIcon className="size-3.5 shrink-0" aria-hidden />
    },
    {
      id: 'by_agent',
      label: t('opc.tasks.viewByAgent', 'By Agent'),
      icon: <Users className="size-3.5 shrink-0" aria-hidden />
    }
  ]

  return (
    <aside
      aria-label={t('opc.tasks.sidebarAria', 'Work navigation')}
      data-opc-task-sidebar=""
      className="flex w-[236px] shrink-0 flex-col overflow-hidden border-r border-mc-border bg-mc-app-shell"
    >
      <div className="flex h-12 shrink-0 items-center border-b border-mc-border px-4 text-[14.5px] font-semibold text-mc-fg">
        {t('opc.tasks.sidebarWork', 'Work')}
      </div>

      <div className="scrollbar-sleek flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-2.5 pt-3 pb-4">
        <section className="flex flex-col gap-1" data-opc-sidebar-inbox="">
          <OpcSidebarBranchCollapsible
            branchId="inbox"
            open={inboxOpen}
            onOpenChange={(nextOpen) => setOpenOverride('branch:inbox', nextOpen)}
            toggleAriaLabel={toggleLabel(inboxLabel)}
            row={
              <Button
                type="button"
                variant={inboxActive ? 'mc-nav-active' : 'mc-nav'}
                size="sm"
                data-opc-sidebar-nav="inbox"
                aria-current={inboxActive ? 'page' : undefined}
                onClick={() => onOpenInbox()}
                className="w-full justify-between"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Inbox className="size-3.5 shrink-0" aria-hidden />
                  <span className="truncate">{inboxLabel}</span>
                </span>
                {totalPendingInbox > 0 ? (
                  <Badge variant="mcAmber" data-opc-sidebar-inbox-count="">
                    <span className="font-mono tabular-nums">
                      {totalPendingInbox > 99 ? '99+' : totalPendingInbox}
                    </span>
                  </Badge>
                ) : null}
              </Button>
            }
          >
            <div className="ml-[11px] flex flex-col gap-0.5 border-l border-mc-border py-0.5 pl-3">
              {inboxPreviews.length === 0 ? (
                <div className="px-2 py-0.5 text-[11.5px] text-mc-fg-muted">
                  {t('opc.tasks.noPendingInbox', 'All clear')}
                </div>
              ) : (
                inboxPreviews.map((row) => (
                  <Button
                    key={row.key}
                    type="button"
                    variant="mc-nav"
                    size="xs"
                    data-opc-sidebar-inbox-preview={row.key}
                    onClick={() => onOpenInbox(row.key)}
                    className="w-full justify-between"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <OpcStatusIcon status="needs_you" size={12} />
                      <span className="truncate font-normal text-mc-fg">{row.title}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[10.5px] font-normal tabular-nums text-mc-fg-muted">
                      {formatUiShortTimeAgo(row.at, intlLocale)}
                    </span>
                  </Button>
                ))
              )}
            </div>
          </OpcSidebarBranchCollapsible>
        </section>

        <OpcSidebarSectionCollapsible
          sectionId="views"
          label={viewsLabel}
          open={viewsOpen}
          onOpenChange={(nextOpen) => setOpenOverride('section:views', nextOpen)}
          toggleAriaLabel={toggleLabel(viewsLabel)}
          action={
            <Button
              type="button"
              variant="ghost-muted"
              size="icon-xs"
              aria-label={t('opc.tasks.quickCreateShortcut', 'New task (C)')}
              title={t('opc.tasks.quickCreateShortcut', 'New task (C)')}
              onClick={onOpenQuickCreate}
            >
              <Plus aria-hidden />
            </Button>
          }
        >
          <div className="flex flex-col gap-1" data-opc-sidebar-views="">
            {viewOptions.map((option) => {
              const active = !inboxActive && selectedView === option.id && selectedAgentId === null
              const isAgentList = option.id === 'by_agent'
              const branchKey = `branch:view:${option.id}`
              const branchEntries = isAgentList
                ? []
                : previewEntriesFor(entries, (entry) => matchesSidebarView(entry, option.id))
              const branchOpen = resolveCollapsibleOpen(
                collapseOverrides,
                branchKey,
                isAgentList ? bots.length > 0 : branchEntries.length > 0
              )
              return (
                <OpcSidebarBranchCollapsible
                  key={option.id}
                  branchId={`view:${option.id}`}
                  open={branchOpen}
                  onOpenChange={(nextOpen) => setOpenOverride(branchKey, nextOpen)}
                  toggleAriaLabel={toggleLabel(option.label)}
                  row={
                    <Button
                      type="button"
                      variant={active ? 'mc-nav-active' : 'mc-nav'}
                      size="sm"
                      data-opc-sidebar-nav={option.id}
                      onClick={() => onSelectView(option.id)}
                      className="w-full justify-start"
                    >
                      {option.icon}
                      <span className="truncate">{option.label}</span>
                    </Button>
                  }
                >
                  {isAgentList ? (
                    <div className="ml-[11px] flex flex-col gap-0.5 border-l border-mc-border py-0.5 pl-3">
                      {bots.length === 0 ? (
                        <div className="px-2 py-0.5 text-[11.5px] text-mc-fg-muted">
                          {noTasksLabel}
                        </div>
                      ) : (
                        bots.map((bot) => {
                          const agentActive = !inboxActive && selectedAgentId === bot.id
                          return (
                            <Button
                              key={bot.id}
                              type="button"
                              variant={agentActive ? 'mc-nav-active' : 'mc-nav'}
                              size="xs"
                              data-opc-agent-filter={bot.id}
                              aria-pressed={agentActive}
                              onClick={() => onToggleAgent(bot.id)}
                              className="w-full justify-start"
                            >
                              <BotAvatar
                                bot={bot}
                                className="size-4 shrink-0 rounded-[4px] text-[9px]"
                              />
                              <span className="truncate font-normal">{bot.name}</span>
                            </Button>
                          )
                        })
                      )}
                    </div>
                  ) : (
                    <SidebarPreviewBranch
                      entries={branchEntries}
                      emptyLabel={noTasksLabel}
                      onSelectEntry={onSelectEntry}
                    />
                  )}
                </OpcSidebarBranchCollapsible>
              )
            })}
          </div>
        </OpcSidebarSectionCollapsible>

        <OpcSidebarSectionCollapsible
          sectionId="projects"
          label={projectsLabel}
          open={projectsOpen}
          onOpenChange={(nextOpen) => setOpenOverride('section:projects', nextOpen)}
          toggleAriaLabel={toggleLabel(projectsLabel)}
        >
          <div className="flex flex-col gap-1" data-opc-sidebar-projects="">
            {repos.map((repo) => {
              const active = !inboxActive && selectedProjectId === repo.id
              const repoEntries = previewEntriesFor(
                entries,
                (entry) => resolveEntryRepoId(entry, repos) === repo.id
              )
              const branchKey = `branch:project:${repo.id}`
              const repoOpen = resolveCollapsibleOpen(
                collapseOverrides,
                branchKey,
                repoEntries.length > 0
              )
              return (
                <OpcSidebarBranchCollapsible
                  key={repo.id}
                  branchId={`project:${repo.id}`}
                  open={repoOpen}
                  onOpenChange={(nextOpen) => setOpenOverride(branchKey, nextOpen)}
                  toggleAriaLabel={toggleLabel(repo.displayName)}
                  row={
                    <Button
                      type="button"
                      variant={active ? 'mc-nav-active' : 'mc-nav'}
                      size="sm"
                      data-opc-project-filter={repo.id}
                      aria-pressed={active}
                      onClick={() => onSelectProject(active ? 'all' : repo.id)}
                      className="w-full justify-start"
                    >
                      <Folder className="size-3.5 shrink-0 text-mc-fg-muted" aria-hidden />
                      <span className="truncate">{repo.displayName}</span>
                    </Button>
                  }
                >
                  <SidebarPreviewBranch
                    entries={repoEntries}
                    emptyLabel={noTasksLabel}
                    onSelectEntry={onSelectEntry}
                  />
                </OpcSidebarBranchCollapsible>
              )
            })}

            <OpcSidebarBranchCollapsible
              branchId="project:unassigned"
              open={unassignedOpen}
              onOpenChange={(nextOpen) => setOpenOverride('branch:project:unassigned', nextOpen)}
              toggleAriaLabel={toggleLabel(unassignedLabel)}
              row={
                <Button
                  type="button"
                  variant={
                    !inboxActive && selectedProjectId === 'unassigned' ? 'mc-nav-active' : 'mc-nav'
                  }
                  size="sm"
                  data-opc-project-filter="unassigned"
                  aria-pressed={!inboxActive && selectedProjectId === 'unassigned'}
                  onClick={() =>
                    onSelectProject(selectedProjectId === 'unassigned' ? 'all' : 'unassigned')
                  }
                  className="w-full justify-start"
                >
                  <Folder className="size-3.5 shrink-0 text-mc-fg-muted" aria-hidden />
                  <span className="truncate">{unassignedLabel}</span>
                </Button>
              }
            >
              <SidebarPreviewBranch
                entries={unassignedPreviews}
                emptyLabel={noTasksLabel}
                onSelectEntry={onSelectEntry}
              />
            </OpcSidebarBranchCollapsible>
          </div>
        </OpcSidebarSectionCollapsible>
      </div>
    </aside>
  )
}
