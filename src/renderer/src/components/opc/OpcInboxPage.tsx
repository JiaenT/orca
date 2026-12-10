import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Inbox, RefreshCw, Sparkles } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useTranslate } from '@/i18n/use-translate'
import { useBotsEnabled } from '@/lib/bot-catalog'
import { cn } from '@/lib/class-names'
import { refreshOpcInbox, useOpcInboxSnapshot } from '@/lib/opc-inbox-store'
import type { BotApprovalRecord, BotInboxNeedsYouItem } from '../../../../shared/bots/bot-group'
import { OpcInboxApprovalCard } from './OpcInboxApprovalCard'
import { OpcInboxNeedsYouCard } from './OpcInboxNeedsYouCard'
import { OpcInboxListPane } from './inbox/OpcInboxListPane'
import { buildInboxAttentionItems } from './inbox/opc-inbox-items'
import { isEditableKeyboardTarget } from './tasks/opc-task-presentation'

type InboxTab = 'pending' | 'resolved'

function isInboxTab(value: string): value is InboxTab {
  return value === 'pending' || value === 'resolved'
}

export type OpcInboxPageProps = {
  /** Optional overrides for isolated testing. */
  approvalsOverride?: readonly BotApprovalRecord[]
  needsYouOverride?: readonly BotInboxNeedsYouItem[]
  embedded?: boolean
  selectedKey?: string | null
  onSelectKey?: (key: string | null) => void
  onClose?: () => void
}

export default function OpcInboxPage({
  approvalsOverride,
  needsYouOverride,
  embedded = false,
  selectedKey,
  onSelectKey,
  onClose
}: OpcInboxPageProps = {}): React.JSX.Element {
  const t = useTranslate()
  const botsEnabled = useBotsEnabled()

  const useLiveInbox = approvalsOverride === undefined && needsYouOverride === undefined
  const snapshot = useOpcInboxSnapshot(botsEnabled && useLiveInbox)

  const approvals = approvalsOverride ?? snapshot.approvals
  const needsYouItems = needsYouOverride ?? snapshot.needsYouItems

  const [tab, setTab] = useState<InboxTab>('pending')
  const [localSelectedKey, setLocalSelectedKey] = useState<string | null>(null)
  const currentSelectedKey = selectedKey !== undefined ? selectedKey : localSelectedKey
  const updateSelectedKey = useCallback(
    (key: string | null) => {
      if (onSelectKey) {
        onSelectKey(key)
      } else {
        setLocalSelectedKey(key)
      }
    },
    [onSelectKey]
  )

  const pendingApprovals = useMemo(
    () => approvals.filter((entry) => entry.status === 'pending'),
    [approvals]
  )
  const resolvedApprovals = useMemo(
    () => approvals.filter((entry) => entry.status !== 'pending'),
    [approvals]
  )

  const attentionItems = useMemo(
    () =>
      buildInboxAttentionItems({
        pendingApprovals,
        needsYouItems
      }),
    [needsYouItems, pendingApprovals]
  )

  const activeItem = useMemo(() => {
    if (attentionItems.length === 0) {
      return null
    }
    if (currentSelectedKey) {
      const matched = attentionItems.find((entry) => entry.key === currentSelectedKey)
      if (matched) {
        return matched
      }
    }
    return attentionItems[0] ?? null
  }, [attentionItems, currentSelectedKey])

  // Non-intrusive J/K keyboard triage navigation in Pending view (suppressed inside editable inputs).
  useEffect(() => {
    if (tab !== 'pending' || attentionItems.length <= 1) {
      return
    }
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (
        event.isComposing ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        isEditableKeyboardTarget(event.target)
      ) {
        return
      }
      if (event.key !== 'j' && event.key !== 'J' && event.key !== 'k' && event.key !== 'K') {
        return
      }
      event.preventDefault()
      const currentIndex = activeItem
        ? attentionItems.findIndex((entry) => entry.key === activeItem.key)
        : 0
      const delta = event.key === 'j' || event.key === 'J' ? 1 : -1
      const nextIndex = Math.max(0, Math.min(attentionItems.length - 1, currentIndex + delta))
      const nextItem = attentionItems[nextIndex]
      if (nextItem) {
        updateSelectedKey(nextItem.key)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [activeItem, attentionItems, tab, updateSelectedKey])

  const totalPending = attentionItems.length

  const content = (
    <>
      <header className="flex h-[46px] shrink-0 items-center justify-between gap-3 border-b border-mc-border px-4">
        <div className="flex min-w-0 items-center gap-2">
          {!embedded && onClose ? (
            <Button
              type="button"
              variant="ghost-muted"
              size="icon-xs"
              onClick={onClose}
              aria-label={t('bots.org.back', 'Back')}
              title={t('bots.org.back', 'Back')}
            >
              <ArrowLeft aria-hidden />
            </Button>
          ) : null}
          <Inbox className="size-4 shrink-0 text-mc-fg-muted" aria-hidden />
          <h1 className="truncate text-[13.5px] font-semibold text-mc-fg">
            {t('opc.inbox.pageTitle', 'Inbox')}
          </h1>
          <Badge variant={totalPending > 0 ? 'mcAmber' : 'compactMuted'} data-opc-inbox-count="">
            <span className="font-mono tabular-nums">{totalPending}</span>
          </Badge>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <ToggleGroup
            type="single"
            variant="segmented-pill"
            size="xs"
            value={tab}
            aria-label={t('opc.inbox.tabSwitchAria', 'Inbox view switcher')}
            onValueChange={(next) => {
              if (isInboxTab(next)) {
                setTab(next)
              }
            }}
          >
            <ToggleGroupItem value="pending" data-opc-inbox-tab="pending">
              {t('opc.inbox.tabPending', 'Pending ({{count}})', { count: totalPending })}
            </ToggleGroupItem>
            <ToggleGroupItem value="resolved" data-opc-inbox-tab="resolved">
              {t('opc.inbox.tabResolved', 'Resolved ({{count}})', {
                count: resolvedApprovals.length
              })}
            </ToggleGroupItem>
          </ToggleGroup>

          <Button
            type="button"
            variant="ghost-muted"
            size="icon-xs"
            disabled={snapshot.loading}
            aria-label={t('opc.inbox.refresh', 'Refresh inbox')}
            onClick={() => void refreshOpcInbox()}
          >
            <RefreshCw className={cn('size-3.5', snapshot.loading && 'animate-spin')} aria-hidden />
          </Button>
        </div>
      </header>

      {tab === 'pending' ? (
        totalPending === 0 ? (
          <div
            data-opc-inbox-zero=""
            className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-6 text-center"
          >
            <div className="flex size-10 items-center justify-center rounded-mc-card border border-mc-border bg-mc-surface-subtle text-mc-fg-muted">
              <Sparkles className="size-5" aria-hidden />
            </div>
            <div className="text-[14px] font-medium text-mc-fg">
              {t('opc.inbox.emptyPendingTitle', 'All caught up')}
            </div>
            <p className="text-xs text-mc-fg-muted">
              {t(
                'opc.inbox.emptyPendingDesc',
                'Pending PMO approvals and Agent questions will appear here.'
              )}
            </p>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 overflow-hidden" data-opc-inbox-two-pane="">
            <OpcInboxListPane
              items={attentionItems}
              activeKey={activeItem?.key ?? null}
              onSelect={updateSelectedKey}
            />

            <div
              data-opc-inbox-detail=""
              className="scrollbar-sleek min-w-0 flex-1 overflow-y-auto px-6 py-5"
            >
              {activeItem?.kind === 'approval' ? (
                <div className="mx-auto max-w-2xl">
                  <OpcInboxApprovalCard record={activeItem.record} />
                </div>
              ) : activeItem?.kind === 'needs_you' ? (
                <div className="mx-auto max-w-2xl">
                  <OpcInboxNeedsYouCard entry={activeItem.entry} />
                </div>
              ) : null}
            </div>
          </div>
        )
      ) : (
        <div className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto px-6 py-5">
          <div className="mx-auto max-w-3xl space-y-2.5">
            {resolvedApprovals.length === 0 ? (
              <div className="mt-12 rounded-mc-card border border-dashed border-mc-border bg-mc-surface-subtle p-6 text-center">
                <div className="text-sm font-medium text-mc-fg">
                  {t('opc.inbox.emptyResolvedTitle', 'No resolved approvals yet')}
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-mc-fg-muted">
                  {t(
                    'opc.inbox.emptyResolvedDesc',
                    'Approved and rejected items will stay recorded here.'
                  )}
                </p>
              </div>
            ) : (
              resolvedApprovals.map((record) => (
                <OpcInboxApprovalCard key={record.id} record={record} />
              ))
            )}
          </div>
        </div>
      )}
    </>
  )

  if (embedded) {
    return (
      <div data-opc-inbox-page="" className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {content}
      </div>
    )
  }

  return (
    <div data-opc-inbox-page="" className="flex min-h-0 flex-1 overflow-hidden bg-mc-app-shell p-2">
      <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-mc-canvas border border-mc-border-canvas bg-mc-page-canvas">
        {content}
      </main>
    </div>
  )
}
