import { cn } from '@/lib/class-names'

export const OPC_ISSUE_STATUSES = ['backlog', 'todo', 'in_progress', 'in_review', 'done'] as const

export type OpcIssueStatus = (typeof OPC_ISSUE_STATUSES)[number]

export function OpcStatusIcon({
  status,
  size = 14,
  className,
  label
}: {
  status: OpcIssueStatus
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
      {status === 'backlog' ? (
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

      {status === 'in_progress' ? (
        <>
          <circle cx="8" cy="8" r="5.6" stroke="var(--mc-accent)" strokeWidth="1.4" />
          <path d="M8 4.4A3.6 3.6 0 1 1 4.4 8H8V4.4Z" fill="var(--mc-accent)" />
        </>
      ) : null}

      {status === 'in_review' ? (
        <>
          <circle cx="8" cy="8" r="5.6" stroke="var(--mc-purple)" strokeWidth="1.4" />
          <circle cx="8" cy="8" r="2.4" fill="var(--mc-purple)" />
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
    </svg>
  )
}
