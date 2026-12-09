import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { Bot } from '../../../../../shared/bot-types'
import {
  BOT_GROUP_TASK_STATUSES,
  type BotGroupTaskStatus
} from '../../../../../shared/bots/bot-group'

export const TASK_UNASSIGNED_VALUE = '__unassigned__'

function statusLabel(t: Translate, status: BotGroupTaskStatus): string {
  switch (status) {
    case 'in_progress':
      return t('bots.groups.tasks.statusInProgress', 'In Progress')
    case 'in_review':
      return t('bots.groups.tasks.statusInReview', 'In Review')
    case 'done':
      return t('bots.groups.tasks.statusDone', 'Done')
    case 'todo':
      return t('bots.groups.tasks.statusTodo', 'Todo')
  }
}

function statusDotClass(status: BotGroupTaskStatus): string {
  if (status === 'in_progress') {
    return 'bg-workspace-status-progress'
  }
  if (status === 'in_review') {
    return 'bg-status-warning-foreground'
  }
  if (status === 'done') {
    return 'bg-muted-foreground/50'
  }
  return 'bg-foreground/45'
}

export function TaskStatusSelect({
  value,
  disabled,
  ariaLabel,
  className,
  onValueChange
}: {
  value: BotGroupTaskStatus
  disabled?: boolean
  ariaLabel?: string
  className?: string
  onValueChange: (status: BotGroupTaskStatus) => void
}): React.JSX.Element {
  const t = useTranslate()

  return (
    <Select
      value={value}
      disabled={disabled}
      onValueChange={(next) => {
        const matched = BOT_GROUP_TASK_STATUSES.find((item) => item === next)
        if (matched) {
          onValueChange(matched)
        }
      }}
    >
      <SelectTrigger
        size="xs"
        density="compact"
        aria-label={ariaLabel ?? t('bots.groups.tasks.fieldStatus', 'Status')}
        className={className}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper">
        {BOT_GROUP_TASK_STATUSES.map((item) => (
          <SelectItem key={item} value={item}>
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden
                className={cn('size-1.5 shrink-0 rounded-full', statusDotClass(item))}
              />
              <span>{statusLabel(t, item)}</span>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function TaskAssigneeSelect({
  value,
  memberBots,
  disabled,
  showRoleTitle = false,
  ariaLabel,
  className,
  onValueChange
}: {
  value: string
  memberBots: readonly Bot[]
  disabled?: boolean
  showRoleTitle?: boolean
  ariaLabel?: string
  className?: string
  onValueChange: (botId: string) => void
}): React.JSX.Element {
  const t = useTranslate()

  return (
    <Select
      value={value || TASK_UNASSIGNED_VALUE}
      disabled={disabled}
      onValueChange={(next) => onValueChange(next === TASK_UNASSIGNED_VALUE ? '' : next)}
    >
      <SelectTrigger
        size="xs"
        density="compact"
        aria-label={ariaLabel ?? t('bots.groups.tasks.fieldAssignee', 'Assignee')}
        className={className}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper">
        <SelectItem value={TASK_UNASSIGNED_VALUE}>
          {t('bots.groups.tasks.unassigned', 'Unassigned')}
        </SelectItem>
        {memberBots.map((bot) => (
          <SelectItem key={bot.id} value={bot.id}>
            {showRoleTitle && bot.title ? `${bot.name} (${bot.title})` : bot.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
