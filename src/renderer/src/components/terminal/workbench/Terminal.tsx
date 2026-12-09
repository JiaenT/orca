import React from 'react'
import { TerminalSurface } from './TerminalSurface'
import { useTerminalController } from './use-terminal-controller'

function Terminal({
  collapsedSidebarHeaderWidth = 0,
  rightSidebarOpen = false
}: {
  collapsedSidebarHeaderWidth?: number
  rightSidebarOpen?: boolean
}): React.JSX.Element | null {
  return (
    <TerminalSurface
      controller={useTerminalController()}
      collapsedSidebarHeaderWidth={collapsedSidebarHeaderWidth}
      rightSidebarOpen={rightSidebarOpen}
    />
  )
}

export default React.memo(Terminal)
