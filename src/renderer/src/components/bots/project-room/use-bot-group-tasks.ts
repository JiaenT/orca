import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { useAppStore } from '@/store'
import { callBotRpc } from '@/lib/bot-hosts'
import { onBotsChanged } from '@/lib/bots-changed-window-event'
import { botGroupRoomConcerned } from '../../../../../shared/bots/bot-change-scope'
import {
  buildTaskDispatchMessage,
  sanitizeWorktreeSeedName,
  type BotGroup,
  type BotGroupMessage,
  type BotGroupTask,
  type BotGroupTaskStatus
} from '../../../../../shared/bots/bot-group'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import { createNonSecureContextUuid as createBrowserUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'
import { botErrorMessage } from '../bot-presentation'

export type GroupTasksState = {
  groupId: string | null
  tasks: BotGroupTask[]
  nextCode: string
  loaded: boolean
}

export type GroupTaskCreatePayload = {
  code?: string
  title: string
  description?: string
  status?: BotGroupTaskStatus
  assigneeBotId?: string | null
  repoId?: string | null
  worktreeId?: string | null
  worktreePath?: string | null
  branch?: string | null
}

export type GroupTaskUpdatePayload = {
  taskId: string
  code?: string
  title?: string
  description?: string | null
  status?: BotGroupTaskStatus
  assigneeBotId?: string | null
  repoId?: string | null
  worktreeId?: string | null
  worktreePath?: string | null
  branch?: string | null
}

export type GroupTasksController = {
  state: GroupTasksState
  createTask: (payload: GroupTaskCreatePayload) => Promise<BotGroupTask | null>
  updateTask: (payload: GroupTaskUpdatePayload) => Promise<BotGroupTask | null>
  deleteTask: (taskId: string) => Promise<boolean>
  createWorktreeForTask: (args: {
    repoId: string
    code: string
    title: string
    branch: string
  }) => Promise<{ repoId: string; worktreeId: string; worktreePath: string; branch: string } | null>
  dispatchTask: (
    task: BotGroupTask,
    assigneeBotName: string,
    onSent: (message: BotGroupMessage) => void
  ) => Promise<boolean>
}

const EMPTY_TASKS: GroupTasksState = {
  groupId: null,
  tasks: [],
  nextCode: 'TASK-1',
  loaded: false
}

export function openWorktreeInTerminal(worktreeId: string, hostId?: ExecutionHostId): void {
  const store = useAppStore.getState()
  if (store.setActiveWorktree(worktreeId, hostId)) {
    store.setOpcSidebarMode('projects')
    store.setActiveView('terminal')
  }
}

export function useBotGroupTasks({
  group,
  threadId,
  isVisible
}: {
  group: BotGroup | undefined
  threadId: string | undefined
  isVisible: boolean
}): GroupTasksController {
  const [rawState, setRawState] = useState<GroupTasksState>(EMPTY_TASKS)
  const groupId = group?.id ?? null
  const groupHostId = group?.hostId
  const groupRevision = group?.revision

  useEffect(() => {
    if (!groupId || !groupHostId || !isVisible) {
      return
    }
    let cancelled = false
    const readTasks = () => {
      void callBotRpc<{ tasks: BotGroupTask[]; nextCode: string }>(
        { hostId: groupHostId },
        'bots.groups.tasks.list',
        { groupId }
      )
        .then((res) => {
          if (!cancelled) {
            setRawState({
              groupId,
              tasks: res.tasks,
              nextCode: res.nextCode,
              loaded: true
            })
          }
        })
        .catch(() => {
          // Offline or test mock host: keep existing tasks state quietly.
        })
    }
    readTasks()
    const stopListening = onBotsChanged(
      (_host, scope) => {
        if (botGroupRoomConcerned(scope, groupId)) {
          readTasks()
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

  const state = useMemo<GroupTasksState>(
    () => (rawState.groupId === groupId ? rawState : EMPTY_TASKS),
    [rawState, groupId]
  )

  const createTask = useCallback(
    async (payload: GroupTaskCreatePayload): Promise<BotGroupTask | null> => {
      if (!group) {
        return null
      }
      try {
        const res = await callBotRpc<{
          task: BotGroupTask
          tasks: BotGroupTask[]
          nextCode: string
        }>(group, 'bots.groups.tasks.create', { groupId: group.id, ...payload })
        setRawState({ groupId: group.id, tasks: res.tasks, nextCode: res.nextCode, loaded: true })
        return res.task
      } catch (error) {
        toast.error(botErrorMessage(error))
        return null
      }
    },
    [group]
  )

  const updateTask = useCallback(
    async (payload: GroupTaskUpdatePayload): Promise<BotGroupTask | null> => {
      if (!group) {
        return null
      }
      try {
        const res = await callBotRpc<{
          task: BotGroupTask
          tasks: BotGroupTask[]
          nextCode: string
        }>(group, 'bots.groups.tasks.update', { groupId: group.id, ...payload })
        setRawState({ groupId: group.id, tasks: res.tasks, nextCode: res.nextCode, loaded: true })
        return res.task
      } catch (error) {
        toast.error(botErrorMessage(error))
        return null
      }
    },
    [group]
  )

  const deleteTask = useCallback(
    async (taskId: string): Promise<boolean> => {
      if (!group) {
        return false
      }
      try {
        const res = await callBotRpc<{
          deleted: boolean
          tasks: BotGroupTask[]
          nextCode: string
        }>(group, 'bots.groups.tasks.delete', { groupId: group.id, taskId })
        setRawState({ groupId: group.id, tasks: res.tasks, nextCode: res.nextCode, loaded: true })
        return res.deleted
      } catch (error) {
        toast.error(botErrorMessage(error))
        return false
      }
    },
    [group]
  )

  const createWorktreeForTask = useCallback(
    async (args: {
      repoId: string
      code: string
      title: string
      branch: string
    }): Promise<{
      repoId: string
      worktreeId: string
      worktreePath: string
      branch: string
    } | null> => {
      try {
        const result = await useAppStore
          .getState()
          .createWorktree(
            args.repoId,
            sanitizeWorktreeSeedName(args.code),
            undefined,
            'inherit',
            undefined,
            undefined,
            `${args.code} ${args.title}`.trim(),
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            args.branch.trim()
          )
        const branch = result.worktree.branch.replace(/^refs\/heads\//, '') || args.branch.trim()
        return {
          repoId: result.worktree.repoId,
          worktreeId: result.worktree.id,
          worktreePath: result.worktree.path,
          branch
        }
      } catch (error) {
        toast.error(botErrorMessage(error))
        return null
      }
    },
    []
  )

  const dispatchTask = useCallback(
    async (
      task: BotGroupTask,
      assigneeBotName: string,
      onSent: (message: BotGroupMessage) => void
    ): Promise<boolean> => {
      if (!group) {
        return false
      }
      try {
        const text = buildTaskDispatchMessage(task, assigneeBotName)
        const { message } = await callBotRpc<{ message: BotGroupMessage }>(
          group,
          'bots.groups.send',
          {
            groupId: group.id,
            threadId,
            revision: group.revision,
            messageId: createBrowserUuid(),
            text
          }
        )
        onSent(message)
        return true
      } catch (error) {
        toast.error(botErrorMessage(error))
        return false
      }
    },
    [group, threadId]
  )

  return {
    state,
    createTask,
    updateTask,
    deleteTask,
    createWorktreeForTask,
    dispatchTask
  }
}
