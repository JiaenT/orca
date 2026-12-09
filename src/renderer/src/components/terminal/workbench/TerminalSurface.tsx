import { Suspense, useState } from 'react'
import { lazyWithRetry as lazy } from '@/app-shell/startup/lazy-with-retry'
import { useAppStore } from '@/store'
import { useRepoById } from '@/store/repos/use-repository-catalog'
import { useWorktreeById } from '@/store/workspaces/selection/use-selected-worktree'
import { isFloatingWorkspaceId } from '../../../../../shared/workspace/identity/floating-workspace-worktree'
import { isPersonWorkspaceKey } from '../../../../../shared/workspace/identity/person-workspace-key'
import { parseWorkspaceKey } from '../../../../../shared/workspace/identity/workspace-scope'
import { isGitRepoKind } from '../../../../../shared/repository/repo-kind'
import EditorAutosaveController from '../../editor/autosave/EditorAutosaveController'
import { useAnyBrowserGuestNeedsPaint } from '../../browser-pane/host-guest/retention/browser-guest-paint-retention'
import { OpcWorktreeWorkbenchShell } from '../../opc/worktree-workbench/OpcWorktreeWorkbenchShell'
import { TerminalTitlebarTabs } from './TerminalTitlebarTabs'
import { TerminalSplitWorkspaceSurfaces } from './TerminalSplitWorkspaceSurfaces'
import { TerminalWorkspaceDialogs } from './TerminalWorkspaceDialogs'
import { WslHostStoppedWorkspaceNotice } from '../../wsl-host-stopped/WslHostStoppedWorkspaceNotice'
import type { TerminalController } from './use-terminal-controller'

const TerminalLegacyWorkspaceSurface = lazy(() =>
  import('./TerminalLegacyWorkspaceSurface').then((module) => ({
    default: module.TerminalLegacyWorkspaceSurface
  }))
)

export function TerminalSurface({
  controller,
  collapsedSidebarHeaderWidth = 0,
  rightSidebarOpen = false
}: {
  controller: TerminalController
  collapsedSidebarHeaderWidth?: number
  rightSidebarOpen?: boolean
}): React.JSX.Element {
  const { renderedActiveWorktreeId } = controller
  const activeWorktree = useWorktreeById(renderedActiveWorktreeId)
  const activeRepo = useRepoById(activeWorktree?.repoId ?? null)
  const opcWorktreeMode = useAppStore((s) =>
    renderedActiveWorktreeId
      ? (s.opcWorktreeModeByWorktree[renderedActiveWorktreeId] ?? 'activity')
      : 'activity'
  )
  const setOpcWorktreeMode = useAppStore((s) => s.setOpcWorktreeMode)

  const isOpcGitWorktree =
    controller.activeView === 'terminal' &&
    renderedActiveWorktreeId !== null &&
    !isFloatingWorkspaceId(renderedActiveWorktreeId) &&
    parseWorkspaceKey(renderedActiveWorktreeId)?.type !== 'folder' &&
    !isPersonWorkspaceKey(renderedActiveWorktreeId) &&
    activeWorktree !== null &&
    activeRepo !== null &&
    isGitRepoKind(activeRepo)

  const retainBrowserGuestPaint = useAnyBrowserGuestNeedsPaint(!renderedActiveWorktreeId)
  const legacyLayoutFree =
    !controller.effectiveActiveLayout && !controller.anyMountedWorktreeHasLayout
  // Latch on the first layout-free active workspace: afterwards the legacy surface stays mounted
  // through a null active workspace, so background terminals and retained browser guests survive
  // deselection exactly as the always-rendered surface did.
  const legacyActiveNow = Boolean(renderedActiveWorktreeId) && legacyLayoutFree
  const [legacyEverActive, setLegacyEverActive] = useState(false)
  if (legacyActiveNow && !legacyEverActive) {
    setLegacyEverActive(true)
  }

  const terminalSurfaceBody = (
    <>
      {!isOpcGitWorktree || opcWorktreeMode === 'terminal' ? (
        <TerminalTitlebarTabs controller={controller} />
      ) : null}
      <TerminalSplitWorkspaceSurfaces controller={controller} />
      {(legacyEverActive || legacyActiveNow) && legacyLayoutFree ? (
        <Suspense fallback={null}>
          <TerminalLegacyWorkspaceSurface controller={controller} />
        </Suspense>
      ) : null}
      <WslHostStoppedWorkspaceNotice worktreeId={renderedActiveWorktreeId} />
    </>
  )

  return (
    <div
      // The workbench already removes hidden content from flow; only keep this ancestor paintable.
      className={`relative flex flex-col flex-1 min-w-0 min-h-0 overflow-hidden${
        renderedActiveWorktreeId
          ? ''
          : retainBrowserGuestPaint
            ? ' opacity-0 pointer-events-none'
            : ' hidden'
      }`}
      data-rendered-active-worktree-id={renderedActiveWorktreeId ?? undefined}
    >
      <EditorAutosaveController />
      {isOpcGitWorktree && activeWorktree && activeRepo ? (
        <OpcWorktreeWorkbenchShell
          worktree={activeWorktree}
          repo={activeRepo}
          mode={opcWorktreeMode}
          collapsedSidebarHeaderWidth={collapsedSidebarHeaderWidth}
          rightSidebarOpen={rightSidebarOpen}
          onModeChange={(next) => setOpcWorktreeMode(activeWorktree.id, next)}
          terminalContent={terminalSurfaceBody}
        />
      ) : (
        terminalSurfaceBody
      )}
      <TerminalWorkspaceDialogs controller={controller} />
    </div>
  )
}
