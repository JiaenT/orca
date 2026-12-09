import { useState } from 'react'
import { ChevronRight, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { useTranslate } from '@/i18n/use-translate'
import type { Bot } from '../../../../shared/bot-types'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import type { FolderWorkspace } from '../../../../shared/folder-workspaces/folder-workspace-types'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import {
  botGroupMemberBots,
  type BotSidebarEntry as BotSidebarEntryRecord
} from '../../../../shared/bots/bot-sidebar-entries'
import { WorktreeSidebarDropIndicator } from '@/components/sidebar/worktree-list/drag/WorktreeSidebarDropIndicator'
import { BotGroupRow } from './BotGroupRow'
import { BotSidebarDragFrame, BotSidebarEntry, type BotSidebarEntryDrag } from './BotSidebarEntry'
import { BotSidebarVirtualRows } from './BotSidebarVirtualRows'

type MessagesSplitEntry = BotSidebarEntryRecord<Bot, BotGroup, FolderWorkspace>

export function SidebarMessagesSplit({
  entries,
  bots,
  activeGroupId,
  activeWorkspaceId,
  draggable,
  dropIndicatorY = null,
  pendingRenameKey,
  onClearPendingRename,
  onOpen,
  onManageMembers,
  onDeleteGroup,
  onNewGroup,
  onNewBot,
  buildDrag
}: {
  entries: readonly MessagesSplitEntry[]
  bots: readonly Bot[]
  activeGroupId: string | null
  activeWorkspaceId: string | null
  draggable: boolean
  dropIndicatorY?: number | null
  pendingRenameKey: string | null
  onClearPendingRename: (entryId: string) => void
  onOpen: () => void
  onManageMembers: (group: BotGroup) => void
  onDeleteGroup: (group: BotGroup) => void
  onNewGroup: () => void
  onNewBot: () => void
  buildDrag: (entryId: string, index: number) => BotSidebarEntryDrag | undefined
}): React.JSX.Element {
  const t = useTranslate()
  const [groupsOpen, setGroupsOpen] = useState(true)
  const [agentsOpen, setAgentsOpen] = useState(true)

  const indexedEntries = entries.map((entry, index) => ({ entry, index }))
  const groupItems = indexedEntries.filter(
    (item): item is { entry: Extract<MessagesSplitEntry, { kind: 'group' }>; index: number } =>
      item.entry.kind === 'group'
  )
  const botItems = indexedEntries.filter(
    (item): item is { entry: Extract<MessagesSplitEntry, { kind: 'bot' }>; index: number } =>
      item.entry.kind === 'bot'
  )

  return (
    <div className="flex flex-col gap-2 py-0.5">
      <div className="px-1">
        <Collapsible open={groupsOpen} onOpenChange={setGroupsOpen}>
          <div className="flex items-center gap-1 px-1">
            <div className="min-w-0 flex-1">
              <CollapsibleTrigger variant="row">
                <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-worktree-sidebar-foreground/75">
                  <ChevronRight
                    className="size-3.5 shrink-0 transition-transform group-data-[state=open]:rotate-90"
                    aria-hidden
                  />
                  <span className="truncate">
                    {t('bots.groups.sectionTitle', 'Project Rooms & Groups')}
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                    {groupItems.length}
                  </span>
                </span>
              </CollapsibleTrigger>
            </div>
            <Button
              type="button"
              variant="ghost-muted"
              size="icon-xs"
              disabled={bots.length < 2}
              onClick={onNewGroup}
              aria-label={t('bots.groups.newGroup', 'New group')}
              title={t('bots.groups.newGroup', 'New group')}
            >
              <Plus aria-hidden />
            </Button>
          </div>
          <CollapsibleContent animation="fade">
            {groupItems.length === 0 ? (
              <div className="px-2 py-1.5 text-xs text-muted-foreground">
                {t('bots.groups.noGroupsHint', 'No groups yet.')}
              </div>
            ) : (
              <div className="flex flex-col gap-0.5">
                {groupItems.map(({ entry, index }) => (
                  <BotSidebarDragFrame
                    key={entry.id}
                    id={entry.id}
                    drag={buildDrag(entry.id, index)}
                  >
                    <BotGroupRow
                      group={entry.group}
                      home={entry.home}
                      members={botGroupMemberBots(entry.group, bots)}
                      isActive={activeGroupId === entry.group.id}
                      onOpen={onOpen}
                      onManageMembers={() => onManageMembers(entry.group)}
                      onDelete={() => onDeleteGroup(entry.group)}
                      dragHandle={draggable}
                    />
                  </BotSidebarDragFrame>
                ))}
              </div>
            )}
          </CollapsibleContent>
        </Collapsible>
      </div>

      <div className="border-t border-worktree-sidebar-section-divider px-1 pt-1.5">
        <Collapsible open={agentsOpen} onOpenChange={setAgentsOpen}>
          <div className="flex items-center gap-1 px-1">
            <div className="min-w-0 flex-1">
              <CollapsibleTrigger variant="row">
                <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-worktree-sidebar-foreground/75">
                  <ChevronRight
                    className="size-3.5 shrink-0 transition-transform group-data-[state=open]:rotate-90"
                    aria-hidden
                  />
                  <span className="truncate">{t('bots.agents.sectionTitle', 'Agents')}</span>
                  <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                    {botItems.length}
                  </span>
                </span>
              </CollapsibleTrigger>
            </div>
            <Button
              type="button"
              variant="ghost-muted"
              size="icon-xs"
              onClick={onNewBot}
              aria-label={t('bots.new.title', 'New bot')}
              title={t('bots.new.title', 'New bot')}
            >
              <Plus aria-hidden />
            </Button>
          </div>
          <CollapsibleContent animation="fade">
            {botItems.length === 0 ? (
              <div className="px-2 py-1.5 text-xs text-muted-foreground">
                {t('bots.agents.noAgentsHint', 'No Agents yet.')}
              </div>
            ) : (
              <div className="flex flex-col gap-0.5">
                {botItems.map(({ entry, index }) => (
                  <BotSidebarEntry
                    key={entry.id}
                    bot={entry.bot}
                    home={entry.home}
                    isActive={activeWorkspaceId === folderWorkspaceKey(entry.home.id)}
                    onOpen={onOpen}
                    drag={buildDrag(entry.id, index)}
                    beginRename={pendingRenameKey === entry.id}
                    onBeginRenameConsumed={() => onClearPendingRename(entry.id)}
                  />
                ))}
              </div>
            )}
          </CollapsibleContent>
        </Collapsible>
      </div>
      {dropIndicatorY !== null ? <WorktreeSidebarDropIndicator y={dropIndicatorY} /> : null}
    </div>
  )
}

export function SidebarBotsFlatList({
  entries,
  bots,
  activeGroupId,
  activeWorkspaceId,
  draggable,
  pendingRenameKey,
  revealTargetKey,
  draggingId,
  dropIndicatorY,
  onClearPendingRename,
  onOpen,
  onManageMembers,
  onDeleteGroup,
  buildDrag
}: {
  entries: readonly MessagesSplitEntry[]
  bots: readonly Bot[]
  activeGroupId: string | null
  activeWorkspaceId: string | null
  draggable: boolean
  pendingRenameKey: string | null
  revealTargetKey: string | undefined
  draggingId: string | null
  dropIndicatorY: number | null
  onClearPendingRename: (entryId: string) => void
  onOpen: () => void
  onManageMembers: (group: BotGroup) => void
  onDeleteGroup: (group: BotGroup) => void
  buildDrag: (entryId: string, index: number) => BotSidebarEntryDrag | undefined
}): React.JSX.Element {
  return (
    <>
      <BotSidebarVirtualRows
        entries={entries}
        draggingId={draggingId}
        revealId={pendingRenameKey ?? revealTargetKey}
        renderEntry={(entry, index) => {
          const entryDrag = buildDrag(entry.id, index)
          return entry.kind === 'group' ? (
            <BotSidebarDragFrame id={entry.id} drag={entryDrag}>
              <BotGroupRow
                group={entry.group}
                home={entry.home}
                members={botGroupMemberBots(entry.group, bots)}
                isActive={activeGroupId === entry.group.id}
                onOpen={onOpen}
                onManageMembers={() => onManageMembers(entry.group)}
                onDelete={() => onDeleteGroup(entry.group)}
                dragHandle={draggable}
              />
            </BotSidebarDragFrame>
          ) : (
            <BotSidebarEntry
              bot={entry.bot}
              home={entry.home}
              isActive={activeWorkspaceId === folderWorkspaceKey(entry.home.id)}
              onOpen={onOpen}
              drag={entryDrag}
              beginRename={pendingRenameKey === entry.id}
              onBeginRenameConsumed={() => onClearPendingRename(entry.id)}
            />
          )
        }}
      />
      {dropIndicatorY !== null ? <WorktreeSidebarDropIndicator y={dropIndicatorY} /> : null}
    </>
  )
}
