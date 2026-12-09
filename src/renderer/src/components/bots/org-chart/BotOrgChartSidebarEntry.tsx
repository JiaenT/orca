import { Network } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { useAppStore } from '@/store'

export function BotOrgChartSidebarEntry({
  botCount,
  onOpen
}: {
  botCount: number
  onOpen: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const active = useAppStore((s) => s.activeView === 'org-chart')

  return (
    <button
      type="button"
      onClick={() => {
        onOpen()
        useAppStore.getState().openOrgChartPage()
      }}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'mx-1 mb-1 flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12px] font-medium tracking-tight transition-colors',
        active
          ? 'bg-worktree-sidebar-accent text-worktree-sidebar-accent-foreground'
          : 'text-worktree-sidebar-foreground/75 hover:bg-worktree-sidebar-foreground/8'
      )}
    >
      <Network className="size-3.5 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1 truncate">{t('bots.org.sidebarEntry', 'Org Chart')}</span>
      <span className="shrink-0 font-mono text-[10px] text-muted-foreground tabular-nums">
        {botCount}
      </span>
    </button>
  )
}
