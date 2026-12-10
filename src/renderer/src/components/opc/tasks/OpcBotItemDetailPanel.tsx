import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { toast } from 'sonner'
import { showBotItem, type BotItemShow } from '@/components/bots/items/use-bot-items'
import { OpcStatusIcon } from '@/components/opc/OpcStatusIcon'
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
import type { BotRef } from '@/lib/bot-hosts'
import { onBotsChanged } from '@/lib/bots-changed-window-event'
import type { Bot } from '../../../../../shared/bot-types'
import type { BotGroup } from '../../../../../shared/bots/bot-group'
import {
  BOT_ITEM_STATUSES,
  botItemAssignee,
  formatBotItemNumber,
  isOpenBotItemStatus,
  type BotItemStatus
} from '../../../../../shared/bots/bot-items'
import type { BotItemBoardEntry } from '../../../../../shared/bots/bot-items-board'
import type { Repo } from '../../../../../shared/repository/repo-types'
import { OpcBotItemDetailLinks } from './OpcBotItemDetailLinks'
import {
  OpcBotItemCommentComposer,
  OpcBotItemDecisions,
  OpcBotItemTimeline,
  itemStatusLabel
} from './OpcBotItemTimeline'
import { resolveEntryRepoId } from './opc-task-presentation'

const OWNER_ASSIGNEE_SENTINEL = '__owner__'

type DetailPanelProps = {
  entry: BotItemBoardEntry
  bots: readonly Bot[]
  repos: readonly Repo[]
  groups: readonly BotGroup[]
  onClose: () => void
  onMoveStatus: (bot: BotRef, uid: string, status: BotItemStatus, note?: string) => Promise<void>
  onReassign: (
    bot: BotRef,
    uid: string,
    assignee: { kind: 'bot'; botId: string } | { kind: 'owner' }
  ) => Promise<void>
  onComment: (bot: BotRef, uid: string, text: string, questionId?: string) => Promise<void>
  onShowItem?: (bot: BotRef, uid: string) => Promise<BotItemShow>
}

function OpcBotItemDetailBody({
  entry,
  bots,
  repos,
  groups,
  onClose,
  onMoveStatus,
  onReassign,
  onComment,
  onShowItem
}: DetailPanelProps): React.JSX.Element {
  const t = useTranslate()
  const [detail, setDetail] = useState<BotItemShow | null>(null)
  const [reloadTick, setReloadTick] = useState(0)
  const [waitDraftOpen, setWaitDraftOpen] = useState(false)
  const [waitNote, setWaitNote] = useState('')
  const [commentDraft, setCommentDraft] = useState('')
  const [busy, setBusy] = useState(false)

  const botRef: BotRef = { id: entry.botId, hostId: entry.hostId }

  useEffect(() => {
    let active = true
    const reader =
      onShowItem ?? ((ref: BotRef, uid: string) => showBotItem(ref, uid, { newest: true }))
    void reader({ id: entry.botId, hostId: entry.hostId }, entry.item.uid)
      .then((res) => {
        if (active) {
          setDetail(res)
        }
      })
      .catch(() => {
        if (active) {
          setDetail((prev) => prev)
        }
      })
    const stop = onBotsChanged(
      () => {
        setReloadTick((tick) => tick + 1)
      },
      entry.hostId,
      { botId: entry.botId, kinds: ['items', 'workers'] }
    )
    return () => {
      active = false
      stop()
    }
  }, [entry.botId, entry.hostId, entry.item.uid, onShowItem, reloadTick])

  const item = detail?.item.uid === entry.item.uid ? detail.item : entry.item
  const events = detail?.item.uid === entry.item.uid ? detail.events : []
  const bot = bots.find((candidate) => candidate.id === entry.botId)
  const group = entry.groupId
    ? groups.find((candidate) => candidate.id === entry.groupId)
    : undefined
  const repoId = resolveEntryRepoId(entry, repos)
  const repoName = repoId ? repos.find((candidate) => candidate.id === repoId)?.displayName : null
  const assignee = botItemAssignee(item)
  const assigneeValue = assignee.kind === 'owner' ? OWNER_ASSIGNEE_SENTINEL : assignee.botId
  const closed = !isOpenBotItemStatus(item.status)
  const numLabel = formatBotItemNumber(item.number)

  const handleStatusChange = async (nextValue: string): Promise<void> => {
    const nextStatus = BOT_ITEM_STATUSES.find((candidate) => candidate === nextValue)
    if (!nextStatus || nextStatus === item.status) {
      return
    }
    if (nextStatus === 'waiting') {
      setWaitDraftOpen(true)
      return
    }
    setWaitDraftOpen(false)
    setBusy(true)
    try {
      await onMoveStatus(botRef, item.uid, nextStatus)
      setReloadTick((tick) => tick + 1)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    } finally {
      setBusy(false)
    }
  }

  const handleConfirmWait = async (): Promise<void> => {
    const trimmed = waitNote.trim()
    if (!trimmed) {
      return
    }
    setBusy(true)
    try {
      await onMoveStatus(botRef, item.uid, 'waiting', trimmed)
      setWaitDraftOpen(false)
      setWaitNote('')
      setReloadTick((tick) => tick + 1)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    } finally {
      setBusy(false)
    }
  }

  const handleAssigneeChange = async (nextValue: string): Promise<void> => {
    if (closed) {
      return
    }
    const target =
      nextValue === OWNER_ASSIGNEE_SENTINEL
        ? ({ kind: 'owner' } as const)
        : ({ kind: 'bot', botId: nextValue } as const)
    setBusy(true)
    try {
      await onReassign(botRef, item.uid, target)
      setReloadTick((tick) => tick + 1)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    } finally {
      setBusy(false)
    }
  }

  const submitComment = async (text: string, questionId?: string): Promise<void> => {
    const trimmed = text.trim()
    if (!trimmed || busy) {
      return
    }
    setBusy(true)
    try {
      await onComment(botRef, item.uid, trimmed, questionId)
      if (!questionId) {
        setCommentDraft('')
      }
      setReloadTick((tick) => tick + 1)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <aside
      data-opc-item-detail={item.uid}
      className="flex min-h-0 w-[450px] max-w-[54%] shrink-0 flex-col border-l border-mc-border bg-mc-page-canvas"
    >
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-mc-border px-4">
        <div className="flex min-w-0 items-center gap-2">
          <span className="font-mono text-xs font-medium tabular-nums text-mc-fg-muted">
            {numLabel}
          </span>
          {repoName ? (
            <span className="truncate text-xs text-mc-fg-muted">· {repoName}</span>
          ) : null}
        </div>
        <Button
          type="button"
          variant="ghost-muted"
          size="icon-xs"
          aria-label={t('common.close', 'Close')}
          onClick={onClose}
          data-opc-detail-close=""
        >
          <X aria-hidden />
        </Button>
      </div>

      <div className="scrollbar-sleek min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
        <h2 className="text-[15px] leading-snug font-semibold text-mc-fg">{item.title}</h2>

        <div className="grid grid-cols-2 gap-2.5">
          <Select
            value={item.status}
            onValueChange={(next) => void handleStatusChange(next)}
            disabled={busy}
          >
            <SelectTrigger size="xs" data-opc-detail-status="">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {BOT_ITEM_STATUSES.map((status) => (
                <SelectItem key={status} value={status}>
                  <span className="inline-flex items-center gap-1.5">
                    <OpcStatusIcon status={status} size={13} />
                    <span>{itemStatusLabel(t, status)}</span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={assigneeValue}
            onValueChange={(next) => void handleAssigneeChange(next)}
            disabled={closed || busy}
          >
            <SelectTrigger
              size="xs"
              data-opc-detail-assignee=""
              title={
                closed
                  ? t('opc.tasks.closedReassignHint', 'Reopen task before reassigning')
                  : undefined
              }
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {bots.map((candidate) => (
                <SelectItem key={candidate.id} value={candidate.id}>
                  {candidate.name}
                </SelectItem>
              ))}
              <SelectItem value={OWNER_ASSIGNEE_SENTINEL}>
                {t('opc.tasks.assigneeOwner', 'Me (Owner)')}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        {waitDraftOpen ? (
          <div className="flex items-center gap-2 rounded-lg border border-mc-border bg-mc-surface-subtle p-2.5">
            <Input
              value={waitNote}
              onChange={(event) => setWaitNote(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  void handleConfirmWait()
                }
              }}
              placeholder={t('opc.tasks.waitNotePlaceholder', 'What is this waiting on?')}
              data-opc-wait-note-input=""
            />
            <Button
              type="button"
              size="xs"
              disabled={!waitNote.trim() || busy}
              onClick={() => void handleConfirmWait()}
            >
              {t('common.save', 'Save')}
            </Button>
          </div>
        ) : null}

        {item.wait?.text ? (
          <div className="rounded-lg border border-mc-border bg-mc-surface-subtle px-3 py-2 text-xs text-mc-fg-secondary">
            {t('opc.tasks.waitingPrefix', 'Waiting on: {{text}}', { text: item.wait.text })}
          </div>
        ) : null}

        {item.description ? (
          <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-mc-fg-secondary">
            {item.description}
          </p>
        ) : null}

        {item.doneMeans ? (
          <div className="space-y-1">
            <div className="text-[11px] font-medium text-mc-fg-muted">
              {t('bots.items.field.doneMeans', 'Done means')}
            </div>
            <p className="whitespace-pre-wrap text-xs text-mc-fg-secondary">{item.doneMeans}</p>
          </div>
        ) : null}

        {item.closeNote ? (
          <div className="rounded-lg border border-mc-border bg-mc-surface-subtle px-3 py-2 text-xs text-mc-fg-secondary">
            {item.closeNote}
          </div>
        ) : null}

        <OpcBotItemDetailLinks entry={entry} item={item} bot={bot} group={group} />

        {item.question?.decisions?.length ? (
          <OpcBotItemDecisions
            decisions={item.question.decisions}
            busy={busy}
            onReply={(label) => void submitComment(label, item.question?.eventId)}
          />
        ) : null}

        <OpcBotItemTimeline events={events} botName={entry.botName} />
      </div>

      <OpcBotItemCommentComposer
        draft={commentDraft}
        hasQuestion={Boolean(item.question)}
        busy={busy}
        onChangeDraft={setCommentDraft}
        onSubmit={() => void submitComment(commentDraft, item.question?.eventId)}
      />
    </aside>
  )
}

export function OpcBotItemDetailPanel(props: DetailPanelProps): React.JSX.Element {
  return <OpcBotItemDetailBody key={props.entry.item.uid} {...props} />
}
