import { startTransition, useRef } from 'react'
import {
  FolderGit2,
  Kanban,
  MessageSquare,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Settings
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { useBotsEnabled } from '@/lib/bot-catalog'
import { cn } from '@/lib/class-names'
import { useOpcInboxBadgeCount } from '@/lib/opc-inbox-store'
import { useAppStore } from '@/store/index'
import { OpcGlassLens } from './liquid-glass/OpcGlassLens'
import { OpcRailAppearancePopover } from './liquid-glass/OpcRailAppearancePopover'

export const OPC_RAIL_COLLAPSED_WIDTH = 56
export const OPC_RAIL_EXPANDED_WIDTH = 148

function RailNavButton({
  expanded,
  active,
  glassKey,
  icon,
  label,
  badgeCount = 0,
  onClick
}: {
  expanded: boolean
  active: boolean
  glassKey?: string
  icon: React.ReactNode
  label: string
  badgeCount?: number
  onClick: () => void
}): React.JSX.Element {
  const button = (
    <Button
      type="button"
      variant={active ? 'rail-active' : 'ghost-muted'}
      size={expanded ? 'sm' : 'icon-sm'}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      data-opc-glass-key={glassKey}
      onClick={onClick}
      className={expanded ? 'w-full justify-start' : 'relative'}
    >
      {icon}
      {expanded ? <span className="min-w-0 flex-1 truncate text-left">{label}</span> : null}
      {badgeCount > 0 ? (
        expanded ? (
          <Badge variant="accountAttentionTag">{badgeCount > 99 ? '99+' : badgeCount}</Badge>
        ) : (
          <span className="pointer-events-none absolute -top-1 -right-1">
            <Badge variant="accountAttentionTag">{badgeCount > 9 ? '9+' : badgeCount}</Badge>
          </span>
        )
      ) : null}
    </Button>
  )

  if (expanded) {
    return button
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent side="right" sideOffset={8}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

export function OpcPrimaryRail({
  style,
  inboxCount,
  listVisible = false
}: {
  style?: React.CSSProperties
  inboxCount?: number
  listVisible?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const botsEnabled = useBotsEnabled()
  const liveInboxCount = useOpcInboxBadgeCount(botsEnabled && inboxCount === undefined)
  const resolvedInboxCount = inboxCount ?? liveInboxCount
  const activeView = useAppStore((s) => s.activeView)
  const opcRailExpanded = useAppStore((s) => s.opcRailExpanded)
  const opcSidebarMode = useAppStore((s) => s.opcSidebarMode)
  const toggleOpcRailExpanded = useAppStore((s) => s.toggleOpcRailExpanded)
  const setOpcSidebarMode = useAppStore((s) => s.setOpcSidebarMode)
  const openOpcTasksPage = useAppStore((s) => s.openOpcTasksPage)
  const openOrgChartPage = useAppStore((s) => s.openOrgChartPage)
  const openSettingsPage = useAppStore((s) => s.openSettingsPage)
  const navGroupRef = useRef<HTMLDivElement | null>(null)
  const activeNavKey =
    activeView === 'opc-tasks'
      ? 'tasks'
      : activeView === 'terminal' && opcSidebarMode === 'messages'
        ? 'messages'
        : activeView === 'org-chart'
          ? 'org-chart'
          : activeView === 'terminal' && opcSidebarMode === 'projects'
            ? 'projects'
            : ''

  const tasksLabel = t('opc.rail.tasks', 'Tasks')
  const messagesLabel = t('opc.rail.messages', 'Messages')
  const orgChartLabel = t('bots.org.sidebarEntry', 'Org Chart')
  const projectsLabel = t('opc.rail.projects', 'Code')
  const collapseLabel = opcRailExpanded
    ? t('opc.rail.collapse', 'Collapse navigation')
    : t('opc.rail.expand', 'Expand navigation')
  const settingsLabel = t('opc.rail.settings', 'Settings')

  const handleSelectNavKey = (key: string): void => {
    startTransition(() => {
      switch (key) {
        case 'tasks':
          openOpcTasksPage()
          break
        case 'messages':
          setOpcSidebarMode('messages')
          break
        case 'org-chart':
          openOrgChartPage()
          break
        case 'projects':
          setOpcSidebarMode('projects')
          break
      }
    })
  }

  return (
    <TooltipProvider delayDuration={300}>
      <nav
        aria-label={t('opc.rail.navigationLabel', 'OPC Navigation')}
        data-opc-primary-rail={opcRailExpanded ? 'expanded' : 'collapsed'}
        className={cn(
          'relative flex min-h-0 flex-1 shrink-0 flex-col justify-between bg-worktree-sidebar py-2 transition-[width] duration-150',
          listVisible &&
            'after:pointer-events-none after:absolute after:top-2.5 after:right-0 after:bottom-2.5 after:w-px after:bg-worktree-sidebar-border',
          opcRailExpanded ? 'w-[148px] px-2' : 'w-14 items-center px-1.5'
        )}
        style={style}
      >
        <div
          ref={navGroupRef}
          data-opc-glass-host=""
          className={cn('relative flex flex-col gap-1', !opcRailExpanded && 'items-center')}
        >
          <OpcGlassLens
            activeKey={activeNavKey}
            hostRef={navGroupRef}
            orientation="vertical"
            onSelectKey={handleSelectNavKey}
          />
          <RailNavButton
            expanded={opcRailExpanded}
            active={activeView === 'opc-tasks'}
            glassKey="tasks"
            icon={<Kanban className="size-4 shrink-0" aria-hidden />}
            label={tasksLabel}
            badgeCount={resolvedInboxCount}
            onClick={() => startTransition(openOpcTasksPage)}
          />
          <RailNavButton
            expanded={opcRailExpanded}
            active={activeView === 'terminal' && opcSidebarMode === 'messages'}
            glassKey="messages"
            icon={<MessageSquare className="size-4 shrink-0" aria-hidden />}
            label={messagesLabel}
            onClick={() => startTransition(() => setOpcSidebarMode('messages'))}
          />
          <RailNavButton
            expanded={opcRailExpanded}
            active={activeView === 'org-chart'}
            glassKey="org-chart"
            icon={<Network className="size-4 shrink-0" aria-hidden />}
            label={orgChartLabel}
            onClick={() => startTransition(openOrgChartPage)}
          />
          <RailNavButton
            expanded={opcRailExpanded}
            active={activeView === 'terminal' && opcSidebarMode === 'projects'}
            glassKey="projects"
            icon={<FolderGit2 className="size-4 shrink-0" aria-hidden />}
            label={projectsLabel}
            onClick={() => startTransition(() => setOpcSidebarMode('projects'))}
          />
        </div>

        <div
          className={cn(
            'flex flex-col gap-1 border-t border-worktree-sidebar-border pt-2',
            !opcRailExpanded && 'items-center'
          )}
        >
          <OpcRailAppearancePopover expanded={opcRailExpanded} />
          <RailNavButton
            expanded={opcRailExpanded}
            active={false}
            icon={
              opcRailExpanded ? (
                <PanelLeftClose className="size-4 shrink-0" aria-hidden />
              ) : (
                <PanelLeftOpen className="size-4 shrink-0" aria-hidden />
              )
            }
            label={collapseLabel}
            onClick={toggleOpcRailExpanded}
          />
          <RailNavButton
            expanded={opcRailExpanded}
            active={activeView === 'settings'}
            icon={<Settings className="size-4 shrink-0" aria-hidden />}
            label={settingsLabel}
            onClick={() => startTransition(openSettingsPage)}
          />
        </div>
      </nav>
    </TooltipProvider>
  )
}
