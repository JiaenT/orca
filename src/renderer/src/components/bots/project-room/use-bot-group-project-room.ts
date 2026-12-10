import { useCallback, useMemo, useState } from 'react'
import { toast } from 'sonner'
import {
  findActiveRelayBlockedMessage,
  isProjectBotGroup,
  type BotGroup,
  type BotGroupMessage
} from '../../../../../shared/bots/bot-group'
import { callBotGroupRpc } from '@/lib/bot-group-rpc'
import { botErrorText } from '../bot-presentation'

export function useBotGroupProjectRoom({
  group,
  threadId,
  messages,
  onGroupChange
}: {
  group: BotGroup | undefined
  threadId: string | undefined
  messages: readonly BotGroupMessage[]
  onGroupChange: (group: BotGroup) => void
}) {
  const [relayBusy, setRelayBusy] = useState(false)

  const isProjectRoom = useMemo(() => isProjectBotGroup(group), [group])

  const refreshCatalog = useCallback(async () => {
    const mod = await import('@/lib/bot-group-list')
    await mod.refreshBotGroups?.()
  }, [])

  const toggleRelayPause = useCallback(async () => {
    if (!group || relayBusy) {
      return
    }
    setRelayBusy(true)
    try {
      const { group: updated } = await callBotGroupRpc<{ group: BotGroup }>(
        group,
        'bots.groups.update',
        {
          groupId: group.id,
          revision: group.revision,
          relayPaused: !group.relayPaused
        }
      )
      onGroupChange(updated)
      await refreshCatalog()
    } catch (error) {
      toast.error(botErrorText(error))
    } finally {
      setRelayBusy(false)
    }
  }, [group, onGroupChange, refreshCatalog, relayBusy])

  const continueRelay = useCallback(
    async (messageId?: string) => {
      if (!group || relayBusy) {
        return
      }
      setRelayBusy(true)
      try {
        const { group: updated } = await callBotGroupRpc<{ woken: number; group: BotGroup }>(
          group,
          'bots.groups.relay.continue',
          { groupId: group.id, threadId, ...(messageId ? { messageId } : {}) }
        )
        onGroupChange(updated)
        await refreshCatalog()
      } catch (error) {
        toast.error(botErrorText(error))
      } finally {
        setRelayBusy(false)
      }
    },
    [group, onGroupChange, refreshCatalog, relayBusy, threadId]
  )

  const activeRelayBlocked = useMemo(() => findActiveRelayBlockedMessage(messages), [messages])

  return {
    isProjectRoom,
    relayBusy,
    activeRelayBlocked,
    toggleRelayPause,
    continueRelay
  }
}
