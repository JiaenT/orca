import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, GitBranch, Network, RefreshCw } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { useBotHomeWorkspaces, useBots } from '@/lib/bot-catalog'
import { useBotGroups } from '@/lib/bot-group-list'
import { callBotRpc } from '@/lib/bot-hosts'
import { useAppStore } from '@/store'
import { cn } from '@/lib/class-names'
import { RailPage } from '@/components/rail-page/RailPage'
import { RailPageBand, RailPageCount } from '@/components/rail-page/RailPageHeader'
import { BotOrgCard } from './BotOrgCard'
import { BotOrgDelegationFeed } from './BotOrgDelegationFeed'
import { BotOrgTreeBranch } from './BotOrgTreeBranch'
import type { BotDelegationSummary } from '../../../../../shared/bot-types'
import { buildBotOrgForest, hasConfiguredBotOrg } from '../../../../../shared/bots/bot-org'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import { folderWorkspaceKey } from '../../../../../shared/workspace/identity/workspace-scope'

function isDelegationsResponse(value: unknown): value is { delegations: BotDelegationSummary[] } {
  return (
    typeof value === 'object' &&
    value !== null &&
    'delegations' in value &&
    Array.isArray(value.delegations)
  )
}

export default function BotOrgChartPage(): React.JSX.Element {
  const t = useTranslate()
  const closeOrgChartPage = useAppStore((s) => s.closeOrgChartPage)
  const bots = useBots()
  const groups = useBotGroups()
  const homes = useBotHomeWorkspaces(bots, groups)

  const homeByBotId = useMemo(() => {
    const byWorkspaceKey = new Map(homes.map((home) => [folderWorkspaceKey(home.id), home]))
    const map = new Map<string, (typeof homes)[number]>()
    for (const bot of bots) {
      const home = byWorkspaceKey.get(folderWorkspaceKey(bot.folderWorkspaceId))
      if (home) {
        map.set(bot.id, home)
      }
    }
    return map
  }, [bots, homes])

  const { arrangedRoots, unarranged } = useMemo(() => buildBotOrgForest(bots), [bots])
  const hasOrg = hasConfiguredBotOrg(bots)

  const [showFeed, setShowFeed] = useState(false)
  const [delegations, setDelegations] = useState<BotDelegationSummary[]>([])
  const [loadingFeed, setLoadingFeed] = useState(false)
  const [feedError, setFeedError] = useState<string | null>(null)

  const loadDelegations = useCallback(async () => {
    setLoadingFeed(true)
    setFeedError(null)
    try {
      const result: unknown = await callBotRpc(
        { hostId: LOCAL_EXECUTION_HOST_ID },
        'bots.delegations.recent',
        { limit: 25 }
      )
      if (isDelegationsResponse(result)) {
        setDelegations(result.delegations)
      }
    } catch (error) {
      setFeedError(error instanceof Error ? error.message : String(error))
    } finally {
      setLoadingFeed(false)
    }
  }, [])

  useEffect(() => {
    void loadDelegations()
  }, [loadDelegations])

  const arrangedCount = bots.length - unarranged.length

  return (
    <RailPage>
      <RailPageBand>
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <button
            type="button"
            onClick={closeOrgChartPage}
            aria-label={t('bots.org.back', 'Back')}
            title={t('bots.org.back', 'Back')}
            className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden />
          </button>
          <Network className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <h1 className="min-w-0 truncate text-[15px] font-semibold tracking-tight">
            {t('bots.org.pageTitle', 'Org Chart')}
          </h1>
          <RailPageCount value={bots.length} />
          <span className="min-w-0 truncate text-xs text-muted-foreground">
            {hasOrg
              ? t('bots.org.summaryCounts', '{{arranged}} arranged · {{unarranged}} unassigned', {
                  arranged: arrangedCount,
                  unarranged: unarranged.length
                })
              : t(
                  'bots.org.summaryEmpty',
                  'Star a team lead or assign reporting lines on each card'
                )}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => void loadDelegations()}
            disabled={loadingFeed}
            aria-label={t('bots.org.refreshDelegations', 'Refresh delegation activity')}
            title={t('bots.org.refreshDelegations', 'Refresh delegation activity')}
            className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-50"
          >
            <RefreshCw className={cn('size-3.5', loadingFeed && 'animate-spin')} aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => setShowFeed((open) => !open)}
            className={cn(
              'inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors',
              showFeed
                ? 'border-border bg-accent text-foreground'
                : 'border-border bg-background text-muted-foreground hover:bg-accent hover:text-foreground'
            )}
          >
            <GitBranch className="size-3.5" aria-hidden />
            <span>{t('bots.org.delegationsButton', 'Delegations')}</span>
            {delegations.length > 0 ? (
              <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                {delegations.length}
              </span>
            ) : null}
          </button>
        </div>
      </RailPageBand>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div className="scrollbar-sleek flex-1 overflow-auto bg-muted/20 p-6">
          {bots.length === 0 ? (
            <div className="mx-auto mt-16 max-w-md rounded-xl border border-dashed border-border bg-card p-6 text-center">
              <div className="text-sm font-medium text-foreground">
                {t('bots.org.noBotsTitle', 'No Agents yet')}
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                {t(
                  'bots.org.noBotsDesc',
                  'Create Agents from the sidebar to organize reporting lines, leads, and task delegation.'
                )}
              </p>
            </div>
          ) : (
            <div className="mx-auto flex min-w-max max-w-6xl flex-col gap-10">
              {!hasOrg ? (
                <div className="mx-auto max-w-xl rounded-lg border border-border bg-card px-4 py-2.5 text-center text-xs text-muted-foreground">
                  {t(
                    'bots.org.guidanceBanner',
                    'Tip: Star a team lead and configure “Reports to” on each card. Reporting lines automatically sync to Agent system instructions and task handoffs.'
                  )}
                </div>
              ) : null}

              {arrangedRoots.length > 0 ? (
                <section className="flex flex-wrap items-start justify-center gap-10 pb-2">
                  {arrangedRoots.map((root) => (
                    <BotOrgTreeBranch
                      key={root.bot.id}
                      node={root}
                      allBots={bots}
                      homeByBotId={homeByBotId}
                    />
                  ))}
                </section>
              ) : null}

              {unarranged.length > 0 ? (
                <section
                  className={cn(
                    'flex flex-col items-center gap-4',
                    arrangedRoots.length > 0 && 'border-t border-border/70 pt-8'
                  )}
                >
                  {arrangedRoots.length > 0 ? (
                    <div className="text-xs font-medium text-muted-foreground">
                      {t('bots.org.unassignedHeading', 'Unassigned')}
                    </div>
                  ) : null}
                  <div className="flex flex-wrap items-start justify-center gap-5">
                    {unarranged.map((bot) => (
                      <BotOrgCard
                        key={bot.id}
                        bot={bot}
                        allBots={bots}
                        home={homeByBotId.get(bot.id)}
                      />
                    ))}
                  </div>
                </section>
              ) : null}
            </div>
          )}
        </div>

        {showFeed ? (
          <BotOrgDelegationFeed delegations={delegations} loading={loadingFeed} error={feedError} />
        ) : null}
      </div>
    </RailPage>
  )
}
