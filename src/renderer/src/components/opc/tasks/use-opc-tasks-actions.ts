import { useCallback, useState } from 'react'
import { toast } from 'sonner'
import {
  addOpcIssueComment,
  createOpcIssue,
  deleteOpcIssueById,
  updateOpcIssue,
  type OpcIssueMutationResponse
} from '@/lib/opc-issues-store'
import type { Bot } from '../../../../../shared/bot-types'
import {
  OPC_ISSUE_OWNER_ID,
  type OpcIssue,
  type OpcIssueAddCommentInput,
  type OpcIssueCreateInput,
  type OpcIssuePriority,
  type OpcIssueStatus,
  type OpcIssueUpdateInput
} from '../../../../../shared/opc'
import { OPC_STATUS_LABELS, resolveAssigneeDisplayName } from './opc-task-presentation'

export function useOpcTasksActions({
  issues,
  bots,
  onCreateIssue,
  onUpdateIssue,
  onAddComment,
  onDeleteIssue
}: {
  issues: readonly OpcIssue[]
  bots: readonly Bot[]
  onCreateIssue?: (input: OpcIssueCreateInput) => Promise<OpcIssueMutationResponse | null>
  onUpdateIssue?: (input: OpcIssueUpdateInput) => Promise<OpcIssueMutationResponse | null>
  onAddComment?: (input: OpcIssueAddCommentInput) => Promise<OpcIssueMutationResponse | null>
  onDeleteIssue?: (issueId: string) => Promise<boolean>
}) {
  const [submittingComment, setSubmittingComment] = useState(false)

  const handleMoveStatus = useCallback(
    async (issueId: string, nextStatus: OpcIssueStatus) => {
      const target = issues.find((entry) => entry.id === issueId)
      if (!target || target.status === nextStatus) {
        return
      }
      const mutate = onUpdateIssue ?? updateOpcIssue
      try {
        const res = await mutate({ issueId, status: nextStatus, actor: 'human' })
        if (!res) {
          return
        }
        const assigneeName = resolveAssigneeDisplayName(res.issue, bots)
        if (res.dispatched) {
          toast.success(
            `⚡ ${res.issue.id} 进入 In Progress：已绑定 ${res.issue.branch ?? 'Worktree'} 并唤醒 ${assigneeName}`
          )
        } else if (res.dispatchError) {
          toast.warning(`${res.issue.id}：${res.dispatchError}`)
        } else if (nextStatus === 'done') {
          toast.success(`✓ ${res.issue.id} 已验收完成并移入 Done`)
        } else if (nextStatus === 'in_review') {
          toast.info(`${res.issue.id} 已移入 In Review 并同步至 Inbox`)
        } else {
          toast.info(`${res.issue.id} 已移动至 ${OPC_STATUS_LABELS[nextStatus]}`)
        }
      } catch (error) {
        toast.error(error instanceof Error ? error.message : String(error))
      }
    },
    [bots, issues, onUpdateIssue]
  )

  const handleChangeAssignee = useCallback(
    async (issueId: string, assigneeId: string) => {
      const mutate = onUpdateIssue ?? updateOpcIssue
      try {
        await mutate({
          issueId,
          assigneeType: assigneeId === OPC_ISSUE_OWNER_ID ? 'human' : 'agent',
          assigneeId,
          actor: 'human'
        })
      } catch (error) {
        toast.error(error instanceof Error ? error.message : String(error))
      }
    },
    [onUpdateIssue]
  )

  const handleChangePriority = useCallback(
    async (issueId: string, priority: OpcIssuePriority) => {
      const mutate = onUpdateIssue ?? updateOpcIssue
      try {
        await mutate({ issueId, priority, actor: 'human' })
      } catch (error) {
        toast.error(error instanceof Error ? error.message : String(error))
      }
    },
    [onUpdateIssue]
  )

  const handleSubmitComment = useCallback(
    async (
      issueId: string,
      payload: { body: string; dispatchToAgent: boolean }
    ): Promise<boolean> => {
      const submit = onAddComment ?? addOpcIssueComment
      setSubmittingComment(true)
      try {
        const res = await submit({
          issueId,
          body: payload.body,
          dispatchToAgent: payload.dispatchToAgent,
          actor: 'human'
        })
        if (!res) {
          return false
        }
        const assigneeName = resolveAssigneeDisplayName(res.issue, bots)
        if (res.dispatched) {
          toast.success(`⚡ 指令已续发至 ${assigneeName}（${res.issue.branch ?? 'Worktree'}）`)
        } else if (res.dispatchError) {
          toast.warning(`评论已保存，但续发指令未完成：${res.dispatchError}`)
        } else {
          toast.success(`已添加评论至 ${res.issue.id}`)
        }
        return true
      } catch (error) {
        toast.error(error instanceof Error ? error.message : String(error))
        return false
      } finally {
        setSubmittingComment(false)
      }
    },
    [bots, onAddComment]
  )

  const handleDeleteIssue = useCallback(
    async (issueId: string) => {
      const del = onDeleteIssue ?? deleteOpcIssueById
      try {
        const removed = await del(issueId)
        if (removed) {
          toast.info(`已删除任务 ${issueId}`)
        }
      } catch (error) {
        toast.error(error instanceof Error ? error.message : String(error))
      }
    },
    [onDeleteIssue]
  )

  const handleCreateIssue = useCallback(
    async (input: OpcIssueCreateInput): Promise<boolean> => {
      const create = onCreateIssue ?? createOpcIssue
      try {
        const res = await create({ ...input, actor: 'human' })
        if (!res) {
          return false
        }
        const assigneeName = resolveAssigneeDisplayName(res.issue, bots)
        if (res.dispatched) {
          toast.success(
            `⚡ 已创建 ${res.issue.id}，绑定 ${res.issue.branch ?? 'Worktree'} 并唤醒 ${assigneeName}`
          )
        } else if (res.dispatchError) {
          toast.warning(`已创建 ${res.issue.id}，但自动执行未完成：${res.dispatchError}`)
        } else {
          toast.success(`已创建任务 ${res.issue.id}`)
        }
        return true
      } catch (error) {
        toast.error(error instanceof Error ? error.message : String(error))
        return false
      }
    },
    [bots, onCreateIssue]
  )

  return {
    submittingComment,
    handleMoveStatus,
    handleChangeAssignee,
    handleChangePriority,
    handleSubmitComment,
    handleDeleteIssue,
    handleCreateIssue
  }
}
