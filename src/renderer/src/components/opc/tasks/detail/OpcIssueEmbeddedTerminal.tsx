import { useEffect, useLayoutEffect, useState } from 'react'
import { ArrowUpRight, GitBranch, Terminal as TerminalIcon } from 'lucide-react'
import {
  setActivityTerminalPortals,
  type ActivityTerminalPortalTarget
} from '@/components/activity/terminal-portal/activity-terminal-portal'
import { openWorktreeInTerminal } from '@/components/bots/project-room/use-bot-group-tasks'
import { requestBackgroundTerminalWorktreeMount } from '@/components/terminal/workspace-mounting/background-terminal-worktree-mount'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useAppStore } from '@/store/index'
import type { Worktree } from '../../../../../../shared/worktree/types'

const EMPTY_TABS: readonly { id: string }[] = []

function resolvePrimaryPaneKey(tabId: string): string {
  return `${tabId}:0`
}

/**
 * Embedded Worktree PTY host for Issue Detail's `终端` tab.
 * Projects the live PTY from Orca's background `TerminalWorkbenchContainer` via
 * `setActivityTerminalPortals` so switching tabs or returning to Board/List/Inbox
 * never destroys or kills the running terminal process.
 */
export function OpcIssueEmbeddedTerminal({
  worktree,
  isVisible
}: {
  worktree: Worktree
  isVisible: boolean
}): React.JSX.Element {
  const [portalHostEl, setPortalHostEl] = useState<HTMLDivElement | null>(null)
  const tabs = useAppStore((s) => s.tabsByWorktree[worktree.id] ?? EMPTY_TABS)
  const activeTabId = useAppStore((s) => s.activeTabIdByWorktree[worktree.id] ?? null)
  const targetTabId =
    (activeTabId && tabs.some((tab) => tab.id === activeTabId) ? activeTabId : tabs[0]?.id) ?? null

  useEffect(() => {
    if (!isVisible) {
      return
    }
    const state = useAppStore.getState()
    const existingTabs = state.tabsByWorktree[worktree.id] ?? []
    let tabId = existingTabs[0]?.id
    if (!tabId && typeof state.createTab === 'function') {
      const created = state.createTab(worktree.id)
      tabId = created?.id
    }
    if (tabId) {
      requestBackgroundTerminalWorktreeMount({ worktreeId: worktree.id, tabIds: [tabId] })
    } else {
      requestBackgroundTerminalWorktreeMount({ worktreeId: worktree.id })
    }
  }, [isVisible, worktree.id])

  useLayoutEffect(() => {
    if (!isVisible || !portalHostEl || !targetTabId) {
      return
    }
    const descriptor: ActivityTerminalPortalTarget = {
      slotId: `opc-issue-detail:${worktree.id}`,
      requestToken: `opc-issue-detail:${worktree.id}:${targetTabId}`,
      target: portalHostEl,
      worktreeId: worktree.id,
      tabId: targetTabId,
      paneKey: resolvePrimaryPaneKey(targetTabId),
      active: true
    }
    setActivityTerminalPortals([descriptor])
    return () => {
      setActivityTerminalPortals([])
    }
  }, [isVisible, portalHostEl, targetTabId, worktree.id])

  const displayBranch = worktree.branch.replace(/^refs\/heads\//, '') || worktree.displayName

  return (
    <div
      data-opc-embedded-terminal={worktree.id}
      className="flex min-h-0 flex-1 flex-col overflow-hidden bg-mc-page-canvas"
    >
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-mc-border bg-mc-surface-subtle px-4 py-2">
        <div className="flex min-w-0 items-center gap-2 text-xs text-mc-fg-muted">
          <TerminalIcon className="size-3.5 shrink-0 text-mc-fg-secondary" aria-hidden />
          <span className="truncate">本地 Worktree PTY（切换 Tab / 返回列表后台保活）</span>
          {displayBranch ? (
            <Badge variant="mcMonoChip">
              <GitBranch className="size-2.5 shrink-0" aria-hidden />
              <span className="truncate">{displayBranch}</span>
            </Badge>
          ) : null}
        </div>
        <Button
          type="button"
          variant="outline"
          size="xs"
          onClick={() => openWorktreeInTerminal(worktree.id)}
        >
          <span>在独立工作区打开</span>
          <ArrowUpRight className="size-3" aria-hidden />
        </Button>
      </div>

      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-mc-term-bg">
        <div
          ref={setPortalHostEl}
          data-opc-embedded-terminal-portal={worktree.id}
          className="relative flex min-h-0 flex-1"
        />
        {!targetTabId ? (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1.5 px-6 text-center font-mono text-xs text-mc-fg-muted">
            <span className="text-mc-fg-secondary">{worktree.path || displayBranch}</span>
            <span>正在挂载 Worktree 后台终端会话…</span>
          </div>
        ) : null}
      </div>
    </div>
  )
}
