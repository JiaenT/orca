import { Inbox } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { useBotsEnabled } from '@/lib/bot-catalog'
import { useGroupPendingApprovals } from '@/lib/opc-inbox-store'
import { useAppStore } from '@/store/index'
import type { BotGroup } from '../../../../../shared/bots/bot-group'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import { OpcInboxApprovalCard } from '../../opc/OpcInboxApprovalCard'

export function BotGroupApprovalsSection({ group }: { group: BotGroup }): React.JSX.Element | null {
  const t = useTranslate()
  const botsEnabled = useBotsEnabled()
  const isLocalGroup = group.hostId === LOCAL_EXECUTION_HOST_ID
  const pendingApprovals = useGroupPendingApprovals(group.id, botsEnabled && isLocalGroup)

  if (!isLocalGroup || pendingApprovals.length === 0) {
    return null
  }

  return (
    <section className="space-y-2 rounded-md border border-border/60 bg-background/45 px-2 py-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <h3 className="text-xs font-medium text-foreground">
            {t('bots.groups.projectRoom.pendingApprovalsHeading', 'Pending Approvals')}
          </h3>
          <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
            {pendingApprovals.length}
          </span>
        </div>
        <Button
          type="button"
          variant="ghost-muted"
          size="xs"
          onClick={() => useAppStore.getState().openInboxPage()}
        >
          <Inbox className="size-3" aria-hidden />
          <span>{t('opc.rail.inbox', 'Inbox')}</span>
        </Button>
      </div>
      <div className="space-y-2">
        {pendingApprovals.map((record) => (
          <OpcInboxApprovalCard key={record.id} record={record} compact />
        ))}
      </div>
    </section>
  )
}
