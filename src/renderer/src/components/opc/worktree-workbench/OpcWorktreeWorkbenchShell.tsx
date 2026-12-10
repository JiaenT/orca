import { useCallback, useEffect, useState } from 'react'
import { SYNC_FIT_PANES_EVENT } from '@/constants/terminal'
import { openDesktopStructuredSession } from '@/lib/agent-session/open/activate-ai-vault-structured-session'
import { openBotGroup } from '@/lib/bot-group-catalog'
import { useBotGroups } from '@/lib/bot-group-list'
import { useAppStore } from '@/store'
import type { OpcWorktreeWorkbenchMode } from '@/store/slices/ui/ui-slice-contract-core'
import type { BotWorktreeAgentSession } from '../../../../../shared/bots/bot-worktree-workbench'
import type { Repo } from '../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../shared/worktree/types'
import { OpcWorktreeActivityView } from './OpcWorktreeActivityView'
import { OpcWorktreeDiffView } from './OpcWorktreeDiffView'
import { OpcWorktreeHeader } from './OpcWorktreeHeader'
import { OpcWorktreeLinkTaskDialog } from './OpcWorktreeLinkTaskDialog'
import { useOpcWorktreeWorkbench } from './use-opc-worktree-workbench'

export function OpcWorktreeWorkbenchShell({
  worktree,
  repo,
  mode,
  collapsedSidebarHeaderWidth = 0,
  rightSidebarOpen = false,
  onModeChange,
  terminalContent,
  hideHeader = false,
  hideDirectiveBar = false,
  diffHeaderSlot,
  keepTabsMounted = false,
  onChangedFileCountChange
}: {
  worktree: Worktree
  repo: Repo
  mode: OpcWorktreeWorkbenchMode
  collapsedSidebarHeaderWidth?: number
  rightSidebarOpen?: boolean
  onModeChange: (next: OpcWorktreeWorkbenchMode) => void
  terminalContent: React.ReactNode
  /** Suppress outer Worktree header when embedded inside Issue Detail's 4-tab shell. */
  hideHeader?: boolean
  /** Suppress duplicate bottom directive bar when parent provides a unified comment composer. */
  hideDirectiveBar?: boolean
  /** Optional header strip rendered above the Diff viewer (e.g. Human Gate approval CTA). */
  diffHeaderSlot?: React.ReactNode
  /** Lazily mount and retain visited activity/diff panes via CSS hidden so tab switches never tear down state. */
  keepTabsMounted?: boolean
  onChangedFileCountChange?: (count: number) => void
}): React.JSX.Element {
  const groups = useBotGroups()
  const setOpcSidebarMode = useAppStore((s) => s.setOpcSidebarMode)
  const [linkDialogOpen, setLinkDialogOpen] = useState(false)
  const [visitedActivity, setVisitedActivity] = useState(mode === 'activity')
  const [visitedDiff, setVisitedDiff] = useState(mode === 'diff')

  if (mode === 'activity' && !visitedActivity) {
    setVisitedActivity(true)
  }
  if (mode === 'diff' && !visitedDiff) {
    setVisitedDiff(true)
  }

  const { snapshot, loading, refresh, changedFileCount, refreshGitStatus } =
    useOpcWorktreeWorkbench(worktree, repo)

  useEffect(() => {
    onChangedFileCountChange?.(changedFileCount)
  }, [changedFileCount, onChangedFileCountChange])

  useEffect(() => {
    if (mode !== 'terminal') {
      return
    }
    const raf = window.requestAnimationFrame(() => {
      window.dispatchEvent(new CustomEvent(SYNC_FIT_PANES_EVENT))
    })
    return () => window.cancelAnimationFrame(raf)
  }, [mode, worktree.id])

  const handleOpenGroup = useCallback(
    (groupId: string) => {
      const target = groups.find((entry) => entry.id === groupId)
      if (!target) {
        return
      }
      setOpcSidebarMode('messages')
      void openBotGroup(target)
    },
    [groups, setOpcSidebarMode]
  )

  const handleOpenSession = useCallback(
    (session: BotWorktreeAgentSession) => {
      if (session.workspaceId === worktree.id) {
        onModeChange('terminal')
      }
      void openDesktopStructuredSession({
        kind: 'history',
        structuredSession: { sessionId: session.sessionId, workspaceId: session.workspaceId },
        agent: session.provider
      })
    },
    [onModeChange, worktree.id]
  )

  const renderActivity = keepTabsMounted
    ? visitedActivity || mode === 'activity'
    : mode === 'activity'
  const renderDiff = keepTabsMounted ? visitedDiff || mode === 'diff' : mode === 'diff'

  return (
    <div
      className="flex min-h-0 flex-1 flex-col overflow-hidden"
      data-opc-worktree-workbench={mode}
      data-opc-worktree-id={worktree.id}
    >
      {hideHeader ? null : (
        <OpcWorktreeHeader
          worktree={worktree}
          repo={repo}
          collapsedSidebarHeaderWidth={collapsedSidebarHeaderWidth}
          rightSidebarOpen={rightSidebarOpen}
          mode={mode}
          snapshot={snapshot}
          changedFileCount={changedFileCount}
          onModeChange={onModeChange}
          onOpenLinkTask={() => setLinkDialogOpen(true)}
          onOpenGroup={handleOpenGroup}
        />
      )}

      {renderActivity ? (
        <div
          className={mode === 'activity' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}
          inert={mode !== 'activity'}
          aria-hidden={mode !== 'activity'}
          data-opc-workbench-pane="activity"
        >
          <OpcWorktreeActivityView
            worktree={worktree}
            snapshot={snapshot}
            loading={loading}
            onRefresh={() => void refresh()}
            onOpenGroup={handleOpenGroup}
            onOpenSession={handleOpenSession}
            onOpenLinkTask={() => setLinkDialogOpen(true)}
            onSwitchToTerminal={() => onModeChange('terminal')}
            hideDirectiveBar={hideDirectiveBar}
          />
        </div>
      ) : null}

      {renderDiff ? (
        <div
          className={mode === 'diff' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}
          inert={mode !== 'diff'}
          aria-hidden={mode !== 'diff'}
          data-opc-workbench-pane="diff"
        >
          {diffHeaderSlot}
          <OpcWorktreeDiffView
            worktree={worktree}
            isVisible={mode === 'diff'}
            onRefreshGitStatus={refreshGitStatus}
          />
        </div>
      ) : null}

      <div
        className={mode === 'terminal' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}
        inert={mode !== 'terminal'}
        aria-hidden={mode !== 'terminal'}
        data-opc-workbench-pane="terminal"
      >
        {terminalContent}
      </div>

      <OpcWorktreeLinkTaskDialog
        open={linkDialogOpen}
        onOpenChange={setLinkDialogOpen}
        worktree={worktree}
        candidateGroups={snapshot.candidateGroups}
        onLinked={() => void refresh()}
      />
    </div>
  )
}
