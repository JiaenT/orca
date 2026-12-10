import { BotAvatar } from '@/components/bots/BotAvatar'
import { cn } from '@/lib/class-names'
import type { Bot } from '../../../../../shared/bot-types'
import { OPC_ISSUE_OWNER_ID, type OpcIssuePriority } from '../../../../../shared/opc'
import { OPC_PRIORITY_LABELS, type OpcAgentRuntimeState } from './opc-task-presentation'

export function OpcPriorityIcon({
  priority,
  className
}: {
  priority: OpcIssuePriority
  className?: string
}): React.JSX.Element {
  const bar1 = priority === 'high' ? 'var(--mc-amber)' : 'var(--mc-fg-muted)'
  const bar2 =
    priority === 'high'
      ? 'var(--mc-amber)'
      : priority === 'medium'
        ? 'var(--mc-fg-secondary)'
        : 'var(--mc-border-strong)'
  const bar3 = priority === 'high' ? 'var(--mc-amber)' : 'var(--mc-border-strong)'

  return (
    <svg
      width={13}
      height={13}
      viewBox="0 0 14 14"
      fill="none"
      className={cn('shrink-0', className)}
      role="img"
      aria-label={OPC_PRIORITY_LABELS[priority]}
      data-opc-priority-icon={priority}
    >
      <rect x="2" y="8" width="2.2" height="4" rx="0.7" fill={bar1} />
      <rect x="5.8" y="5.2" width="2.2" height="6.8" rx="0.7" fill={bar2} />
      <rect x="9.6" y="2.4" width="2.2" height="9.6" rx="0.7" fill={bar3} />
    </svg>
  )
}

export function OpcAssigneeAvatar({
  assigneeId,
  assigneeType,
  bot,
  runtimeState = 'idle',
  showDot = true
}: {
  assigneeId: string
  assigneeType: 'agent' | 'human'
  bot?: Bot
  runtimeState?: OpcAgentRuntimeState
  showDot?: boolean
}): React.JSX.Element {
  const isOwner = assigneeType === 'human' || assigneeId === OPC_ISSUE_OWNER_ID

  const dotClass =
    runtimeState === 'running'
      ? 'bg-mc-accent'
      : runtimeState === 'needs'
        ? 'bg-mc-amber'
        : 'bg-mc-fg-muted'

  if (isOwner || !bot) {
    const label = isOwner ? '我 (Owner)' : assigneeId
    const short = isOwner ? 'ME' : assigneeId.slice(0, 2).toUpperCase()
    return (
      <span
        title={label}
        className="relative inline-flex size-[18px] shrink-0 items-center justify-center rounded-[5px] border border-mc-border bg-mc-surface-subtle font-mono text-[9.5px] font-semibold text-mc-fg-secondary"
      >
        {short}
      </span>
    )
  }

  return (
    <span className="relative inline-flex shrink-0" title={bot.name}>
      <BotAvatar bot={bot} className="size-[18px] rounded-[5px] text-[9.5px]" />
      {showDot ? (
        <span
          aria-hidden
          data-opc-agent-dot={runtimeState}
          className={cn(
            'absolute -right-0.5 -bottom-0.5 size-[7px] rounded-full border border-mc-app-shell',
            dotClass
          )}
        />
      ) : null}
    </span>
  )
}
