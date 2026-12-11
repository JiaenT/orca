import { startTransition, useRef } from 'react'
import { CheckSquare2, ChevronDown, Columns3, List, ListFilter, SquarePen } from 'lucide-react'
import { OpcGlassLens } from '../liquid-glass/OpcGlassLens'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import type { Bot } from '../../../../../shared/bot-types'
import type { Repo } from '../../../../../shared/repository/repo-types'
import type {
  OpcProjectFilterId,
  OpcTaskSidebarView,
  OpcTaskViewMode
} from './opc-task-presentation'

const ALL_SENTINEL = '__all__'

export function OpcTasksHeader({
  activeHeaderTitle,
  bots,
  repos,
  selectedAgentId,
  selectedProjectId,
  includeCanceled,
  viewMode,
  onSelectView,
  onChangeAgentId,
  onChangeProjectId,
  onChangeIncludeCanceled,
  onClearFilters,
  onToggleViewMode,
  onChangeViewMode,
  onOpenQuickCreate
}: {
  activeHeaderTitle: string
  bots: readonly Bot[]
  repos: readonly Repo[]
  selectedAgentId: string | null
  selectedProjectId: OpcProjectFilterId
  includeCanceled: boolean
  viewMode: OpcTaskViewMode
  onSelectView: (view: OpcTaskSidebarView) => void
  onChangeAgentId: (agentId: string | null) => void
  onChangeProjectId: (projectId: OpcProjectFilterId) => void
  onChangeIncludeCanceled: (value: boolean) => void
  onClearFilters: () => void
  onToggleViewMode: () => void
  onChangeViewMode?: (next: OpcTaskViewMode) => void
  onOpenQuickCreate: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const viewHostRef = useRef<HTMLDivElement | null>(null)
  const hasFilterActive = selectedAgentId !== null || selectedProjectId !== 'all' || includeCanceled
  const selectViewMode = (next: string): void => {
    if (next !== 'board' && next !== 'list') {
      return
    }
    if (next === viewMode) {
      return
    }
    if (onChangeViewMode) {
      startTransition(() => onChangeViewMode(next))
    } else {
      startTransition(() => onToggleViewMode())
    }
  }

  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-mc-border px-5">
      <div className="flex min-w-0 items-center gap-1.5">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="sm" data-opc-view-dropdown="">
              <CheckSquare2 className="size-4 text-mc-fg-secondary" aria-hidden />
              <span className="truncate font-semibold text-mc-fg">{activeHeaderTitle}</span>
              <ChevronDown className="size-3.5 text-mc-fg-muted" aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {(
              [
                ['all', t('opc.tasks.viewAll', 'All tasks')],
                ['needs_me', t('opc.tasks.viewNeedsMe', 'My work')],
                ['running', t('opc.tasks.viewRunning', 'Running')],
                ['by_agent', t('opc.tasks.viewByAgent', 'By Agent')]
              ] as const
            ).map(([id, label]) => (
              <DropdownMenuItem key={id} onSelect={() => onSelectView(id)}>
                {label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <Popover>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant={hasFilterActive ? 'outline' : 'ghost-muted'}
              size="icon-xs"
              aria-label={t('opc.tasks.filterAria', 'Filter tasks')}
              title={t('opc.tasks.filterAria', 'Filter tasks')}
              data-opc-filter-trigger=""
            >
              <ListFilter aria-hidden />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start">
            <div className="flex w-60 flex-col gap-3 p-3">
              <div className="flex flex-col gap-1">
                <Label variant="settings">{t('opc.tasks.fieldAgent', 'Agent')}</Label>
                <Select
                  value={selectedAgentId ?? ALL_SENTINEL}
                  onValueChange={(next) => onChangeAgentId(next === ALL_SENTINEL ? null : next)}
                >
                  <SelectTrigger size="xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_SENTINEL}>
                      {t('opc.tasks.allAgentsOption', 'All Agents')}
                    </SelectItem>
                    {bots.map((bot) => (
                      <SelectItem key={bot.id} value={bot.id}>
                        {bot.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col gap-1">
                <Label variant="settings">{t('opc.tasks.sidebarProjects', 'Projects')}</Label>
                <Select
                  value={selectedProjectId === 'all' ? ALL_SENTINEL : selectedProjectId}
                  onValueChange={(next) => onChangeProjectId(next === ALL_SENTINEL ? 'all' : next)}
                >
                  <SelectTrigger size="xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_SENTINEL}>
                      {t('opc.tasks.allProjectsOption', 'All projects')}
                    </SelectItem>
                    {repos.map((repo) => (
                      <SelectItem key={repo.id} value={repo.id}>
                        {repo.displayName}
                      </SelectItem>
                    ))}
                    <SelectItem value="unassigned">
                      {t('opc.tasks.noProject', 'No project')}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-2 pt-0.5">
                <Checkbox
                  id="opc-include-canceled"
                  checked={includeCanceled}
                  onCheckedChange={(checked) => onChangeIncludeCanceled(checked === true)}
                />
                <Label htmlFor="opc-include-canceled">
                  {t('opc.tasks.showCanceledInList', 'Show canceled in list view')}
                </Label>
              </div>

              {hasFilterActive ? (
                <Button type="button" variant="ghost" size="xs" onClick={onClearFilters}>
                  {t('opc.tasks.clearFilters', 'Clear filters')}
                </Button>
              ) : null}
            </div>
          </PopoverContent>
        </Popover>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <div ref={viewHostRef} data-opc-glass-host="" className="relative shrink-0">
          <OpcGlassLens
            activeKey={viewMode}
            hostRef={viewHostRef}
            orientation="horizontal"
            onSelectKey={selectViewMode}
          />
          <ToggleGroup
            type="single"
            variant="segmented-pill"
            size="xs"
            value={viewMode}
            data-opc-view-toggle={viewMode}
            aria-label={t('opc.tasks.viewModeAria', 'Task view layout')}
            onValueChange={selectViewMode}
          >
            <ToggleGroupItem
              value="board"
              data-opc-glass-key="board"
              aria-label={t('opc.tasks.boardLabel', 'Board view')}
            >
              <span className="inline-flex items-center gap-1">
                <Columns3 className="size-3.5 shrink-0" aria-hidden />
                <span>{t('opc.tasks.boardShort', 'Board')}</span>
              </span>
            </ToggleGroupItem>
            <ToggleGroupItem
              value="list"
              data-opc-glass-key="list"
              aria-label={t('opc.tasks.listLabel', 'List view')}
            >
              <span className="inline-flex items-center gap-1">
                <List className="size-3.5 shrink-0" aria-hidden />
                <span>{t('opc.tasks.listShort', 'List')}</span>
              </span>
            </ToggleGroupItem>
          </ToggleGroup>
        </div>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost-muted"
              size="icon-xs"
              data-opc-new-task-cta=""
              aria-label={t('opc.tasks.quickCreateTitle', 'New task')}
              onClick={onOpenQuickCreate}
            >
              <SquarePen aria-hidden />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{t('opc.tasks.quickCreateShortcut', 'New task (C)')}</TooltipContent>
        </Tooltip>
      </div>
    </header>
  )
}
