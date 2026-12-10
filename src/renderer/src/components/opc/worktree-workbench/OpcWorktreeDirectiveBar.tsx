import { useEffect, useMemo, useState } from 'react'
import { Link2, Send, Terminal as TerminalIcon } from 'lucide-react'
import { toast } from 'sonner'
import { botErrorMessage } from '@/components/bots/bot-presentation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useTranslate } from '@/i18n/use-translate'
import { useBotGroups } from '@/lib/bot-group-list'
import { callBotRpc, ownBotHost } from '@/lib/bot-hosts'
import type { BotGroupMessage } from '../../../../../shared/bots/bot-group'
import type {
  BotWorktreeCandidateGroup,
  BotWorktreeLinkedTask
} from '../../../../../shared/bots/bot-worktree-workbench'
import { createNonSecureContextUuid as createBrowserUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'
import type { Worktree } from '../../../../../shared/worktree/types'

const ROOM_TARGET_VALUE = '__room__'

export function OpcWorktreeDirectiveBar({
  worktree,
  linkedTasks,
  candidateGroups,
  onSent,
  onOpenLinkTask,
  onSwitchToTerminal
}: {
  worktree: Worktree
  linkedTasks: readonly BotWorktreeLinkedTask[]
  candidateGroups: readonly BotWorktreeCandidateGroup[]
  onSent: () => void
  onOpenLinkTask: () => void
  onSwitchToTerminal: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const groups = useBotGroups()
  const primaryTask = linkedTasks[0] ?? null
  const [selectedBotId, setSelectedBotId] = useState('')
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)

  useEffect(() => {
    setSelectedBotId(primaryTask?.assignee?.id ?? '')
  }, [primaryTask?.item.uid, primaryTask?.assignee?.id])

  const fallbackGroup = useMemo(
    () => candidateGroups.find((group) => group.repoMatched) ?? candidateGroups[0] ?? null,
    [candidateGroups]
  )
  const targetGroupId = primaryTask?.groupId ?? fallbackGroup?.id ?? null
  const targetGroupName = primaryTask?.groupName ?? fallbackGroup?.name ?? ''
  const targetGroupRevision = primaryTask?.groupRevision ?? fallbackGroup?.revision ?? 1

  const groupMembers = useMemo(() => {
    if (!targetGroupId) {
      return []
    }
    return candidateGroups.find((group) => group.id === targetGroupId)?.members ?? []
  }, [candidateGroups, targetGroupId])

  if (!primaryTask || !targetGroupId) {
    return (
      <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border bg-background px-4 py-2.5">
        <span className="truncate text-xs text-muted-foreground">
          {t(
            'opc.worktree.unlinkedBarHint',
            'Link this worktree to a project task to message the responsible Agent directly from here.'
          )}
        </span>
        <div className="flex shrink-0 items-center gap-2">
          {candidateGroups.length > 0 ? (
            <Button type="button" variant="outline" size="xs" onClick={onOpenLinkTask}>
              <Link2 className="size-3.5" aria-hidden />
              <span>{t('opc.worktree.linkTaskAction', 'Link project task')}</span>
            </Button>
          ) : null}
          <Button type="button" variant="ghost" size="xs" onClick={onSwitchToTerminal}>
            <TerminalIcon className="size-3.5" aria-hidden />
            <span>{t('opc.worktree.switchToTerminal', 'Open terminal')}</span>
          </Button>
        </div>
      </div>
    )
  }

  const targetBot = selectedBotId
    ? (groupMembers.find((member) => member.id === selectedBotId) ?? primaryTask.assignee)
    : null
  const liveGroup = groups.find((candidate) => candidate.id === targetGroupId)
  const branchLabel = worktree.branch.replace(/^refs\/heads\//, '') || worktree.displayName

  const handleSend = async (): Promise<void> => {
    const trimmed = draft.trim()
    if (!trimmed || sending) {
      return
    }
    setSending(true)
    try {
      const targetPrefix = targetBot ? `@${targetBot.name} ` : ''
      const text = `${targetPrefix}${primaryTask.item.code} ${trimmed}\n(${branchLabel} · ${worktree.path})`
      await callBotRpc<{ message: BotGroupMessage }>(
        liveGroup ?? ownBotHost(),
        'bots.groups.send',
        {
          groupId: targetGroupId,
          revision: liveGroup?.revision ?? targetGroupRevision,
          messageId: createBrowserUuid(),
          text
        }
      )
      setDraft('')
      toast.success(
        targetBot
          ? t('opc.worktree.directiveSentToBot', 'Sent to @{{name}} in {{group}}', {
              name: targetBot.name,
              group: targetGroupName
            })
          : t('opc.worktree.directiveSentToRoom', 'Posted to {{group}}', {
              group: targetGroupName
            })
      )
      onSent()
    } catch (error) {
      toast.error(botErrorMessage(error))
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="shrink-0 border-t border-border bg-background px-4 py-2.5">
      <div className="mx-auto flex w-full max-w-4xl items-center gap-2">
        <Select
          value={selectedBotId || ROOM_TARGET_VALUE}
          disabled={sending}
          onValueChange={(next) => setSelectedBotId(next === ROOM_TARGET_VALUE ? '' : next)}
        >
          <SelectTrigger
            size="sm"
            density="compact"
            aria-label={t('opc.worktree.targetMemberLabel', 'Target Agent')}
            className="w-36 shrink-0"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper">
            <SelectItem value={ROOM_TARGET_VALUE}>
              {t('opc.worktree.postToRoomOnly', 'Room only')}
            </SelectItem>
            {groupMembers.map((member) => (
              <SelectItem key={member.id} value={member.id}>
                @{member.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Input
          value={draft}
          disabled={sending}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              void handleSend()
            }
          }}
          placeholder={
            targetBot
              ? t(
                  'opc.worktree.directivePlaceholder',
                  'Send instruction to @{{name}} about {{code}}…',
                  {
                    name: targetBot.name,
                    code: primaryTask.item.code
                  }
                )
              : t(
                  'opc.worktree.directiveRoomPlaceholder',
                  'Post update to {{group}} about {{code}}…',
                  {
                    group: targetGroupName,
                    code: primaryTask.item.code
                  }
                )
          }
          className="min-w-0 flex-1"
        />

        <Button
          type="button"
          size="sm"
          disabled={sending || draft.trim().length === 0}
          onClick={() => void handleSend()}
        >
          <Send className="size-3.5" aria-hidden />
          <span>{t('opc.worktree.sendDirective', 'Send')}</span>
        </Button>
      </div>
    </div>
  )
}
