import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { OpcStatusIcon } from '@/components/opc/OpcStatusIcon'
import type { Bot } from '../../../../../shared/bot-types'
import {
  OPC_ISSUE_DESC_MAX,
  OPC_ISSUE_OWNER_ID,
  OPC_ISSUE_PRIORITIES,
  OPC_ISSUE_STATUSES,
  OPC_ISSUE_TITLE_MAX,
  type OpcIssueCreateInput,
  type OpcIssuePriority,
  type OpcIssueStatus
} from '../../../../../shared/opc'
import type { Repo } from '../../../../../shared/repository/repo-types'
import { OpcPriorityIcon } from './OpcPriorityIcon'
import { OPC_PRIORITY_LABELS, OPC_STATUS_LABELS, isOpcIssueStatus } from './opc-task-presentation'

const NO_PROJECT_VALUE = '__no_project__'

function OpcQuickCreateForm({
  defaultStatus,
  defaultProjectId,
  defaultAssigneeId,
  bots,
  repos,
  onSubmit,
  onClose
}: {
  defaultStatus: OpcIssueStatus
  defaultProjectId: string
  defaultAssigneeId: string
  bots: readonly Bot[]
  repos: readonly Repo[]
  onSubmit: (input: OpcIssueCreateInput) => Promise<boolean>
  onClose: () => void
}): React.JSX.Element {
  const titleInputRef = useRef<HTMLInputElement | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [status, setStatus] = useState<OpcIssueStatus>(defaultStatus)
  const [assigneeId, setAssigneeId] = useState<string>(defaultAssigneeId)
  const [projectId, setProjectId] = useState<string>(defaultProjectId)
  const [priority, setPriority] = useState<OpcIssuePriority>('medium')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      titleInputRef.current?.focus()
    })
    return () => window.cancelAnimationFrame(id)
  }, [])

  const isAgentAssignee = assigneeId !== OPC_ISSUE_OWNER_ID
  const willAutoExecute = status === 'in_progress' && isAgentAssignee

  const handleSubmit = async (): Promise<void> => {
    const trimmed = title.trim()
    if (!trimmed || submitting) {
      titleInputRef.current?.focus()
      return
    }
    setSubmitting(true)
    try {
      const ok = await onSubmit({
        title: trimmed,
        description: description.trim(),
        status,
        priority,
        assigneeType: isAgentAssignee ? 'agent' : 'human',
        assigneeId,
        projectId
      })
      if (ok) {
        onClose()
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <DialogContent className="sm:max-w-[520px]" data-opc-quick-create-dialog="">
      <DialogHeader>
        <DialogTitle>OPC 个人公司 · 新建任务</DialogTitle>
        <DialogDescription>
          指派给 Agent 且状态设为 In Progress 时，将自动创建/复用 1:1 隔离 Worktree 并立即唤醒执行。
        </DialogDescription>
      </DialogHeader>

      <div className="grid gap-3 py-1">
        <div className="grid gap-1.5">
          <Label variant="settings" htmlFor="opc-quick-create-title">
            任务标题
          </Label>
          <Input
            id="opc-quick-create-title"
            ref={titleInputRef}
            value={title}
            disabled={submitting}
            maxLength={OPC_ISSUE_TITLE_MAX}
            placeholder="例如：实现任务卡片拖拽与自动拉起 Worktree"
            onChange={(event) => setTitle(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                event.preventDefault()
                void handleSubmit()
              }
            }}
          />
        </div>

        <div className="grid gap-1.5">
          <Label variant="settings" htmlFor="opc-quick-create-desc">
            任务描述（可选）
          </Label>
          <Textarea
            id="opc-quick-create-desc"
            value={description}
            disabled={submitting}
            maxLength={OPC_ISSUE_DESC_MAX}
            rows={3}
            placeholder="补充验收标准或背景说明…"
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="grid gap-1.5">
            <Label variant="settings">状态</Label>
            <Select
              value={status}
              disabled={submitting}
              onValueChange={(next) => {
                if (isOpcIssueStatus(next)) {
                  setStatus(next)
                }
              }}
            >
              <SelectTrigger size="sm" density="compact" aria-label="任务状态">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                {OPC_ISSUE_STATUSES.map((item) => (
                  <SelectItem key={item} value={item}>
                    <span className="inline-flex items-center gap-1.5">
                      <OpcStatusIcon status={item} size={14} />
                      <span>
                        {item === 'in_progress'
                          ? 'In Progress (立即执行)'
                          : item === 'todo'
                            ? 'Todo (待派发)'
                            : OPC_STATUS_LABELS[item]}
                      </span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-1.5">
            <Label variant="settings">执行者 Assignee</Label>
            <Select value={assigneeId} disabled={submitting} onValueChange={setAssigneeId}>
              <SelectTrigger size="sm" density="compact" aria-label="执行者">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                {bots.map((bot) => (
                  <SelectItem key={bot.id} value={bot.id}>
                    {bot.name}
                  </SelectItem>
                ))}
                <SelectItem value={OPC_ISSUE_OWNER_ID}>我 (Owner)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="grid gap-1.5">
            <Label variant="settings">项目仓库</Label>
            <Select
              value={projectId || NO_PROJECT_VALUE}
              disabled={submitting}
              onValueChange={(next) => setProjectId(next === NO_PROJECT_VALUE ? '' : next)}
            >
              <SelectTrigger size="sm" density="compact" aria-label="项目仓库">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectItem value={NO_PROJECT_VALUE}>暂不绑定仓库</SelectItem>
                {repos.map((repo) => (
                  <SelectItem key={repo.id} value={repo.id}>
                    {repo.displayName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-1.5">
            <Label variant="settings">优先级</Label>
            <Select
              value={priority}
              disabled={submitting}
              onValueChange={(next) => {
                const matched = OPC_ISSUE_PRIORITIES.find((p) => p === next)
                if (matched) {
                  setPriority(matched)
                }
              }}
            >
              <SelectTrigger size="sm" density="compact" aria-label="优先级">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                {OPC_ISSUE_PRIORITIES.map((item) => (
                  <SelectItem key={item} value={item}>
                    <span className="inline-flex items-center gap-1.5">
                      <OpcPriorityIcon priority={item} />
                      <span>{OPC_PRIORITY_LABELS[item]}</span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" size="sm" disabled={submitting} onClick={onClose}>
          取消
        </Button>
        <Button
          type="button"
          variant="mc-accent"
          size="sm"
          disabled={submitting || title.trim().length === 0}
          onClick={() => void handleSubmit()}
        >
          {submitting ? '正在创建…' : willAutoExecute ? '创建并派发' : '创建任务'}
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}

export function OpcQuickCreateDialog({
  open,
  defaultStatus,
  defaultProjectId,
  defaultAssigneeId,
  bots,
  repos,
  onOpenChange,
  onSubmit
}: {
  open: boolean
  defaultStatus: OpcIssueStatus
  defaultProjectId: string
  defaultAssigneeId: string
  bots: readonly Bot[]
  repos: readonly Repo[]
  onOpenChange: (next: boolean) => void
  onSubmit: (input: OpcIssueCreateInput) => Promise<boolean>
}): React.JSX.Element {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <OpcQuickCreateForm
          key={`${defaultStatus}:${defaultProjectId}:${defaultAssigneeId}`}
          defaultStatus={defaultStatus}
          defaultProjectId={defaultProjectId}
          defaultAssigneeId={defaultAssigneeId}
          bots={bots}
          repos={repos}
          onSubmit={onSubmit}
          onClose={() => onOpenChange(false)}
        />
      ) : null}
    </Dialog>
  )
}
