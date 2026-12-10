import { Suspense, useCallback, useState } from 'react'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { lazyWithRetry as lazy } from '@/app-shell/startup/lazy-with-retry'
import { Button } from '@/components/ui/button'
import { OpcQuickCreateDialog } from '@/components/opc/tasks/OpcQuickCreateDialog'
import { useTranslate } from '@/i18n/use-translate'
import { createOwnerBotItem } from '@/lib/opc-bot-items-store'
import { useAppStore } from '@/store'
import { selectActiveTabForWorktree } from '@/store/slices/tabs/active-tab-selection'
import type { Bot } from '../../../../../shared/bot-types'
import type { BotGroup } from '../../../../../shared/bots/bot-group'
import { botGroupReplyDraft } from '../../../../../shared/bots/bot-group-mentions'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import { folderWorkspaceKey } from '../../../../../shared/workspace/identity/workspace-scope'
import type { BotItemsOwnerAddParams } from '../../../../../shared/rpc-contract/bots-items-params'
import {
  readNativeChatDraftCache,
  writeNativeChatDraftCache
} from '../../native-chat/drafts/native-chat-draft-views'
import { botErrorMessage } from '../bot-presentation'
import { BotGroupApprovalsSection } from './BotGroupApprovalsSection'
import { BotGroupMembersSection } from './BotGroupMembersSection'

const LazyBotGroupMembersDialog = lazy(() =>
  import('../BotGroupMembersDialog').then((module) => ({ default: module.BotGroupMembersDialog }))
)

export function BotGroupHomeTopSections({
  group,
  members,
  openCounts,
  onOpenSettings
}: {
  group: BotGroup
  members: readonly Bot[]
  openCounts: ReadonlyMap<string, number>
  onOpenSettings: () => void
}): React.JSX.Element {
  const onMentionBot = useCallback(
    (botId: string) => {
      const workspaceId = folderWorkspaceKey(group.folderWorkspaceId)
      const frontTab = selectActiveTabForWorktree(useAppStore.getState(), workspaceId)
      const roomId = frontTab?.contentType === 'room' ? frontTab.entityId : group.id
      const scope = `bot-group:${roomId}`
      writeNativeChatDraftCache(
        scope,
        botGroupReplyDraft(botId, readNativeChatDraftCache(scope), group, members)
      )
      const editor = document.querySelector<HTMLElement>(
        `[data-bot-group="${group.id}"] [contenteditable="true"]`
      )
      editor?.focus()
    },
    [group, members]
  )

  return (
    <>
      <BotGroupApprovalsSection group={group} />
      {members.length > 0 || (group.remoteMembers?.length ?? 0) > 0 ? (
        <BotGroupMembersSection
          group={group}
          memberBots={members}
          openCounts={openCounts}
          onMentionBot={onMentionBot}
          onOpenSettings={onOpenSettings}
        />
      ) : null}
    </>
  )
}

export function BotGroupHomeTasksBar({
  group,
  members,
  managing,
  onCloseManaging
}: {
  group: BotGroup
  members: readonly Bot[]
  managing: boolean
  onCloseManaging: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [createOpen, setCreateOpen] = useState(false)
  const localMembers = members.filter((bot) => bot.hostId === LOCAL_EXECUTION_HOST_ID)
  const canCreate = group.hostId === LOCAL_EXECUTION_HOST_ID && localMembers.length > 0
  const defaultBot =
    localMembers.find((bot) => bot.id !== group.pmoBotId) ?? localMembers[0] ?? null

  const handleCreate = useCallback(async (input: BotItemsOwnerAddParams): Promise<boolean> => {
    try {
      await createOwnerBotItem(input)
      return true
    } catch (error) {
      toast.error(botErrorMessage(error))
      return false
    }
  }, [])

  return (
    <>
      <div className="flex items-center justify-between gap-2 px-1">
        <span className="text-xs font-medium text-muted-foreground">
          {t('bots.groups.items.tasksHeading', 'Tasks')}
        </span>
        {canCreate ? (
          <Button
            type="button"
            variant="ghost-muted"
            size="xs"
            onClick={() => setCreateOpen(true)}
            data-group-new-task=""
          >
            <Plus className="size-3.5" aria-hidden />
            <span>{t('bots.groups.items.newTask', 'New task')}</span>
          </Button>
        ) : null}
      </div>

      {canCreate ? (
        <OpcQuickCreateDialog
          open={createOpen}
          defaultStatus="planned"
          defaultBotId={defaultBot?.id ?? ''}
          defaultGroupId={group.id}
          bots={localMembers}
          groups={[group]}
          onOpenChange={setCreateOpen}
          onSubmit={handleCreate}
        />
      ) : null}

      {managing ? (
        <Suspense fallback={null}>
          <LazyBotGroupMembersDialog group={group} onClose={onCloseManaging} />
        </Suspense>
      ) : null}
    </>
  )
}
