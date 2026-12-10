import { cn } from '@/lib/class-names'
import type { BotItemStatus } from '../../../../shared/bots/bot-items'

export type OpcGroupTaskStatusKind = 'backlog' | 'todo' | 'in_progress' | 'in_review'
export type OpcStatusIconKind = BotItemStatus | OpcGroupTaskStatusKind

export function OpcStatusIcon({
  status,
  size = 14,
  className,
  label
}: {
  status: OpcStatusIconKind
  size?: number
  className?: string
  label?: string
}): React.JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      data-opc-status-icon={status}
      className={cn('shrink-0', className)}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {status === 'planned' || status === 'backlog' ? (
        <circle
          cx="8"
          cy="8"
          r="5.6"
          stroke="var(--mc-fg-muted)"
          strokeWidth="1.4"
          strokeDasharray="2.1 2.1"
        />
      ) : null}

      {status === 'todo' ? (
        <circle cx="8" cy="8" r="5.6" stroke="var(--mc-fg-secondary)" strokeWidth="1.4" />
      ) : null}

      {status === 'working' || status === 'in_progress' ? (
        <>
          <circle cx="8" cy="8" r="5.6" stroke="var(--mc-amber)" strokeWidth="1.4" />
          <path d="M8 4.4A3.6 3.6 0 1 1 4.4 8H8V4.4Z" fill="var(--mc-amber)" />
        </>
      ) : null}

      {status === 'needs_you' ? (
        <>
          <circle cx="8" cy="8" r="5.6" stroke="var(--mc-red)" strokeWidth="1.4" />
          <circle cx="8" cy="8" r="2.4" fill="var(--mc-red)" />
        </>
      ) : null}

      {status === 'waiting' ? (
        <>
          <circle cx="8" cy="8" r="5.6" stroke="var(--mc-fg-muted)" strokeWidth="1.4" />
          <path d="M4.4 8a3.6 3.6 0 0 0 7.2 0Z" fill="var(--mc-fg-muted)" />
        </>
      ) : null}

      {status === 'in_review' ? (
        <>
          <circle cx="8" cy="8" r="5.6" stroke="var(--mc-green)" strokeWidth="1.4" />
          <circle cx="8" cy="8" r="2.4" fill="var(--mc-green)" />
        </>
      ) : null}

      {status === 'done' ? (
        <>
          <circle cx="8" cy="8" r="6" fill="var(--mc-green)" />
          <path
            d="M5.4 8.1l1.8 1.8 3.5-3.6"
            stroke="var(--mc-on-solid)"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : null}

      {status === 'canceled' ? (
        <>
          <circle cx="8" cy="8" r="5.6" stroke="var(--mc-fg-muted)" strokeWidth="1.4" />
          <path
            d="M5 11 11 5"
            stroke="var(--mc-fg-muted)"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </>
      ) : null}
    </svg>
  )
}
