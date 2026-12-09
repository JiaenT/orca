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
  collapsedSidebarHeaderWidth,
  rightSidebarOpen,
  onModeChange,
  terminalContent
}: {
  worktree: Worktree
  repo: Repo
  mode: OpcWorktreeWorkbenchMode
  collapsedSidebarHeaderWidth: number
  rightSidebarOpen: boolean
  onModeChange: (next: OpcWorktreeWorkbenchMode) => void
  terminalContent: React.ReactNode
}): React.JSX.Element {
  const groups = useBotGroups()
  const setOpcSidebarMode = useAppStore((s) => s.setOpcSidebarMode)
  const [linkDialogOpen, setLinkDialogOpen] = useState(false)

  const { snapshot, loading, refresh, changedFileCount, refreshGitStatus } =
    useOpcWorktreeWorkbench(worktree, repo)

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

  return (
    <div
      className="flex min-h-0 flex-1 flex-col overflow-hidden"
      data-opc-worktree-workbench={mode}
    >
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

      {mode === 'activity' ? (
        <OpcWorktreeActivityView
          worktree={worktree}
          snapshot={snapshot}
          loading={loading}
          onRefresh={() => void refresh()}
          onOpenGroup={handleOpenGroup}
          onOpenSession={handleOpenSession}
          onOpenLinkTask={() => setLinkDialogOpen(true)}
          onSwitchToTerminal={() => onModeChange('terminal')}
        />
      ) : null}

      {mode === 'diff' ? (
        <OpcWorktreeDiffView
          worktree={worktree}
          isVisible={true}
          onRefreshGitStatus={refreshGitStatus}
        />
      ) : null}

      <div
        className={mode === 'terminal' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}
        inert={mode !== 'terminal'}
        aria-hidden={mode !== 'terminal'}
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
