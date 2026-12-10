import { useState } from 'react'
import { AtSign, Send, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { Bot } from '../../../../../../shared/bot-types'
import { detectOpcAgentMention, type OpcIssue } from '../../../../../../shared/opc'

export function OpcIssueCommentComposer({
  issue,
  assignedBot,
  submitting = false,
  onSubmit
}: {
  issue: OpcIssue
  assignedBot?: Bot
  submitting?: boolean
  onSubmit: (payload: { body: string; dispatchToAgent: boolean }) => Promise<boolean>
}): React.JSX.Element {
  const [draft, setDraft] = useState('')
  const [followUpMode, setFollowUpMode] = useState(false)

  const hasAgentAssignee = issue.assigneeType === 'agent' && Boolean(assignedBot)
  const agentName = assignedBot?.name ?? 'Agent'
  const mentionDetected = hasAgentAssignee && detectOpcAgentMention(draft, assignedBot?.name)
  const willDispatchToAgent = hasAgentAssignee && (followUpMode || mentionDetected)

  const handleSend = async (): Promise<void> => {
    const trimmed = draft.trim()
    if (!trimmed || submitting) {
      return
    }
    const ok = await onSubmit({
      body: trimmed,
      dispatchToAgent: willDispatchToAgent
    })
    if (ok) {
      setDraft('')
      setFollowUpMode(false)
    }
  }

  const placeholder = hasAgentAssignee
    ? `输入评论，或 @${agentName} 下达追问/返工指令，回车发送…`
    : '输入任务评论记录上下文，回车发送…'

  return (
    <div
      data-opc-comment-composer=""
      className="flex shrink-0 flex-col gap-1.5 border-t border-mc-border bg-mc-surface-subtle px-4 py-2.5"
    >
      {hasAgentAssignee ? (
        <div className="flex items-center justify-between gap-2 text-[11px] text-mc-fg-muted">
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant={willDispatchToAgent ? 'mc-filter-active' : 'mc-filter'}
              size="xs"
              data-opc-composer-followup-toggle=""
              aria-pressed={willDispatchToAgent}
              onClick={() => setFollowUpMode((prev) => !prev)}
            >
              <AtSign className="size-3" aria-hidden />
              <span>@{agentName} 续发指令</span>
            </Button>
            {willDispatchToAgent ? (
              <span
                data-opc-composer-followup-hint=""
                className="inline-flex items-center gap-1 text-mc-accent"
              >
                <Sparkles className="size-3" aria-hidden />
                <span>
                  {issue.worktreeId
                    ? '将直接续发至绑定 Worktree 会话并切回 In Progress'
                    : '将自动创建 1:1 Worktree 并唤醒 Agent 执行'}
                </span>
              </span>
            ) : (
              <span>普通评论仅留存时间线；输入 @Agent 或开启右侧开关即可续发执行</span>
            )}
          </div>
        </div>
      ) : null}

      <div className="flex items-center gap-2">
        <Input
          type="text"
          density="compact"
          data-opc-comment-input=""
          aria-label="评论或追问指令"
          disabled={submitting}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              void handleSend()
            }
          }}
          placeholder={placeholder}
          className="min-w-0 flex-1"
        />
        <Button
          type="button"
          variant="mc-accent"
          size="sm"
          data-opc-comment-send=""
          disabled={submitting || draft.trim().length === 0}
          onClick={() => void handleSend()}
        >
          <Send className="size-3" aria-hidden />
          <span>{willDispatchToAgent ? '续发指令' : '发送'}</span>
        </Button>
      </div>
    </div>
  )
}
