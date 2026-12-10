import { useState } from 'react'
import { ArrowLeft, Inbox } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { RailPage } from '@/components/rail-page/RailPage'
import {
  RailPageBand,
  RailPageCount,
  RailPageRefreshButton
} from '@/components/rail-page/RailPageHeader'
import { useTranslate } from '@/i18n/use-translate'
import { useBotsEnabled } from '@/lib/bot-catalog'
import { refreshOpcInbox, useOpcInboxSnapshot } from '@/lib/opc-inbox-store'
import { useAppStore } from '@/store/index'
import { OpcInboxApprovalCard } from './OpcInboxApprovalCard'
import { OpcInboxNeedsYouCard } from './OpcInboxNeedsYouCard'

type InboxTab = 'pending' | 'resolved'

function isInboxTab(value: string): value is InboxTab {
  return value === 'pending' || value === 'resolved'
}

export default function OpcInboxPage(): React.JSX.Element {
  const t = useTranslate()
  const botsEnabled = useBotsEnabled()
  const closeInboxPage = useAppStore((s) => s.closeInboxPage)
  const snapshot = useOpcInboxSnapshot(botsEnabled)
  const [tab, setTab] = useState<InboxTab>('pending')

  const pendingApprovals = snapshot.approvals.filter((entry) => entry.status === 'pending')
  const resolvedApprovals = snapshot.approvals.filter((entry) => entry.status !== 'pending')
  const totalPending = snapshot.pendingApprovalsCount + snapshot.needsYouCount

  return (
    <RailPage>
      <RailPageBand>
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <Button
            type="button"
            variant="ghost-muted"
            size="icon-toolbar"
            onClick={closeInboxPage}
            aria-label={t('bots.org.back', 'Back')}
            title={t('bots.org.back', 'Back')}
          >
            <ArrowLeft aria-hidden />
          </Button>
          <Inbox className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <h1 className="min-w-0 truncate text-[15px] font-semibold tracking-tight">
            {t('opc.inbox.pageTitle', 'Inbox')}
          </h1>
          <RailPageCount value={totalPending} />
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <ToggleGroup
            type="single"
            variant="segmented-pill"
            size="xs"
            value={tab}
            onValueChange={(next) => {
              if (isInboxTab(next)) {
                setTab(next)
              }
            }}
          >
            <ToggleGroupItem value="pending">
              {t('opc.inbox.tabPending', 'Pending ({{count}})', { count: totalPending })}
            </ToggleGroupItem>
            <ToggleGroupItem value="resolved">
              {t('opc.inbox.tabResolved', 'Resolved ({{count}})', {
                count: resolvedApprovals.length
              })}
            </ToggleGroupItem>
          </ToggleGroup>
          <RailPageRefreshButton
            label={t('opc.inbox.refresh', 'Refresh inbox')}
            busy={snapshot.loading}
            onRefresh={() => void refreshOpcInbox()}
          />
        </div>
      </RailPageBand>

      <div className="scrollbar-sleek flex-1 overflow-auto p-6">
        <div className="mx-auto max-w-3xl space-y-6">
          {tab === 'pending' ? (
            totalPending === 0 ? (
              <div className="mt-12 rounded-mc-card border border-dashed border-border bg-mc-surface-subtle p-6 text-center">
                <div className="text-sm font-medium text-foreground">
                  {t('opc.inbox.emptyPendingTitle', 'All caught up')}
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                  {t(
                    'opc.inbox.emptyPendingDesc',
                    'Pending PMO approvals and Agent questions will appear here.'
                  )}
                </p>
              </div>
            ) : (
              <>
                {pendingApprovals.length > 0 ? (
                  <section className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {t('opc.inbox.sectionApprovals', 'Approvals')}
                      </h2>
                      <span className="font-mono text-xs tabular-nums text-muted-foreground">
                        {pendingApprovals.length}
                      </span>
                    </div>
                    <div className="space-y-2.5">
                      {pendingApprovals.map((record) => (
                        <OpcInboxApprovalCard key={record.id} record={record} />
                      ))}
                    </div>
                  </section>
                ) : null}

                {snapshot.needsYouItems.length > 0 ? (
                  <section className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {t('opc.inbox.sectionNeedsYou', 'Agent Needs you')}
                      </h2>
                      <span className="font-mono text-xs tabular-nums text-muted-foreground">
                        {snapshot.needsYouItems.length}
                      </span>
                    </div>
                    <div className="space-y-2.5">
                      {snapshot.needsYouItems.map((entry) => (
                        <OpcInboxNeedsYouCard
                          key={`${entry.hostId}:${entry.botId}:${entry.item.uid}`}
                          entry={entry}
                        />
                      ))}
                    </div>
                  </section>
                ) : null}
              </>
            )
          ) : resolvedApprovals.length === 0 ? (
            <div className="mt-12 rounded-mc-card border border-dashed border-border bg-mc-surface-subtle p-6 text-center">
              <div className="text-sm font-medium text-foreground">
                {t('opc.inbox.emptyResolvedTitle', 'No resolved approvals yet')}
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                {t(
                  'opc.inbox.emptyResolvedDesc',
                  'Approved and rejected items will stay recorded here.'
                )}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {resolvedApprovals.map((record) => (
                <OpcInboxApprovalCard key={record.id} record={record} />
              ))}
            </div>
          )}
        </div>
      </div>
    </RailPage>
  )
}
