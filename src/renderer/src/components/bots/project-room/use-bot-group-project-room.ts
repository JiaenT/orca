import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { botGroupRoomConcerned } from '../../../../../shared/bots/bot-change-scope'
import {
  findActiveRelayBlockedMessage,
  isProjectBotGroup,
  type BotGroup,
  type BotGroupMessage
} from '../../../../../shared/bots/bot-group'
import { onBotsChanged } from '@/lib/bots-changed-window-event'
import { callBotRpc } from '@/lib/bot-hosts'
import { callBotGroupRpc } from '@/lib/bot-group-rpc'
import { botErrorText } from '../bot-presentation'
import { useBotGroupTasks } from './use-bot-group-tasks'

export type GroupBriefState = {
  groupId: string | null
  content: string
  path: string
  exists: boolean
  loaded: boolean
}

const EMPTY_BRIEF: GroupBriefState = {
  groupId: null,
  content: '',
  path: '',
  exists: false,
  loaded: false
}

export function useBotGroupProjectRoom({
  group,
  threadId,
  messages,
  isVisible,
  onGroupChange
}: {
  group: BotGroup | undefined
  threadId: string | undefined
  messages: readonly BotGroupMessage[]
  isVisible: boolean
  onGroupChange: (group: BotGroup) => void
}) {
  const [briefState, setBriefState] = useState<GroupBriefState>(EMPTY_BRIEF)
  const [panelOverrides, setPanelOverrides] = useState<Record<string, boolean>>({})
  const [relayBusy, setRelayBusy] = useState(false)
  const [savingBrief, setSavingBrief] = useState(false)
  const tasksController = useBotGroupTasks({ group, threadId, isVisible })

  const groupId = group?.id ?? null
  const groupHostId = group?.hostId
  const groupRevision = group?.revision

  useEffect(() => {
    if (!groupId || !groupHostId || !isVisible) {
      return
    }
    let cancelled = false
    const readBrief = () => {
      void callBotRpc<{ content: string; path: string; exists: boolean }>(
        { hostId: groupHostId },
        'bots.groups.brief.read',
        { groupId }
      )
        .then((res) => {
          if (!cancelled) {
            setBriefState({
              groupId,
              content: res.content,
              path: res.path,
              exists: res.exists,
              loaded: true
            })
          }
        })
        .catch(() => {
          // Offline or mock test host: keep existing brief state quietly.
        })
    }
    readBrief()
    const stopListening = onBotsChanged(
      (_host, scope) => {
        if (botGroupRoomConcerned(scope, groupId)) {
          readBrief()
        }
      },
      groupHostId,
      { kinds: ['groups'] }
    )
    return () => {
      cancelled = true
      stopListening()
    }
  }, [groupId, groupHostId, groupRevision, isVisible])

  const brief = useMemo<GroupBriefState>(
    () => (briefState.groupId === groupId ? briefState : EMPTY_BRIEF),
    [briefState, groupId]
  )

  const isProjectRoom = useMemo(
    () => isProjectBotGroup(group, brief.content, tasksController.state.tasks.length),
    [group, brief.content, tasksController.state.tasks.length]
  )

  const panelOpen = group ? (panelOverrides[group.id] ?? isProjectRoom) : false

  const togglePanel = useCallback(() => {
    if (!group) {
      return
    }
    setPanelOverrides((prev) => ({
      ...prev,
      [group.id]: !(prev[group.id] ?? isProjectRoom)
    }))
  }, [group, isProjectRoom])

  const openPanel = useCallback(() => {
    if (!group) {
      return
    }
    setPanelOverrides((prev) => ({ ...prev, [group.id]: true }))
  }, [group])

  const refreshCatalog = useCallback(async () => {
    const mod = await import('@/lib/bot-group-list')
    await mod.refreshBotGroups?.()
  }, [])

  const saveBrief = useCallback(
    async (content: string): Promise<boolean> => {
      if (!group) {
        return false
      }
      setSavingBrief(true)
      try {
        const res = await callBotRpc<{
          brief: { content: string; path: string; exists: boolean }
        }>(group, 'bots.groups.brief.write', { groupId: group.id, content })
        setBriefState({
          groupId: group.id,
          content: res.brief.content,
          path: res.brief.path,
          exists: res.brief.exists,
          loaded: true
        })
        await refreshCatalog()
        return true
      } catch (error) {
        toast.error(botErrorText(error))
        return false
      } finally {
        setSavingBrief(false)
      }
    },
    [group, refreshCatalog]
  )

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
    brief,
    tasksController,
    savingBrief,
    isProjectRoom,
    panelOpen,
    relayBusy,
    activeRelayBlocked,
    togglePanel,
    openPanel,
    saveBrief,
    toggleRelayPause,
    continueRelay
  }
}
