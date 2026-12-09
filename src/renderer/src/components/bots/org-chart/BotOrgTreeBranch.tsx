import type { Bot } from '../../../../../shared/bot-types'
import type { BotOrgNode } from '../../../../../shared/bots/bot-org'
import type { FolderWorkspace } from '../../../../../shared/folder-workspaces/folder-workspace-types'
import { BotOrgCard } from './BotOrgCard'

export function BotOrgTreeBranch({
  node,
  allBots,
  homeByBotId
}: {
  node: BotOrgNode<Bot>
  allBots: readonly Bot[]
  homeByBotId: ReadonlyMap<string, FolderWorkspace>
}): React.JSX.Element {
  const { bot, children } = node
  return (
    <div className="flex flex-col items-center">
      <BotOrgCard bot={bot} allBots={allBots} home={homeByBotId.get(bot.id)} />
      {children.length > 0 ? (
        <>
          <div className="h-6 w-px bg-border" aria-hidden />
          <div className="flex items-start justify-center">
            {children.map((child, index) => {
              const isFirst = index === 0
              const isLast = index === children.length - 1
              return (
                <div key={child.bot.id} className="relative flex flex-col items-center px-3">
                  {children.length > 1 ? (
                    <div
                      aria-hidden
                      className={
                        isFirst
                          ? 'pointer-events-none absolute top-0 left-1/2 right-0 h-px bg-border'
                          : isLast
                            ? 'pointer-events-none absolute top-0 left-0 right-1/2 h-px bg-border'
                            : 'pointer-events-none absolute top-0 inset-x-0 h-px bg-border'
                      }
                    />
                  ) : null}
                  <div className="h-6 w-px bg-border" aria-hidden />
                  <BotOrgTreeBranch node={child} allBots={allBots} homeByBotId={homeByBotId} />
                </div>
              )
            })}
          </div>
        </>
      ) : null}
    </div>
  )
}
