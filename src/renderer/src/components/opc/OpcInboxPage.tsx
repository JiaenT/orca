import { ArrowLeft, Inbox } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { RailPage } from '@/components/rail-page/RailPage'
import { RailPageBand } from '@/components/rail-page/RailPageHeader'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store/index'

export default function OpcInboxPage(): React.JSX.Element {
  const t = useTranslate()
  const closeInboxPage = useAppStore((s) => s.closeInboxPage)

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
        </div>
      </RailPageBand>
      <div className="scrollbar-sleek flex-1 overflow-auto p-6">
        <div className="mx-auto mt-16 max-w-md rounded-xl border border-dashed border-border bg-card p-6 text-center">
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
      </div>
    </RailPage>
  )
}
