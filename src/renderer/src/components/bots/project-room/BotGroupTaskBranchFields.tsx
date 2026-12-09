import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useTranslate } from '@/i18n/use-translate'
import { BOT_GROUP_TASK_BRANCH_MAX, type BotGroupTask } from '../../../../../shared/bots/bot-group'
import type { Repo } from '../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../shared/worktree/types'

export type TaskBranchLinkMode = 'create' | 'existing' | 'none'

function isBranchMode(value: string): value is TaskBranchLinkMode {
  return value === 'create' || value === 'existing' || value === 'none'
}

export function BotGroupTaskBranchFields({
  branchMode,
  onBranchModeChange,
  gitRepos,
  selectedRepoId,
  onRepoChange,
  branchName,
  onBranchNameChange,
  availableWorktrees,
  selectedWorktreeId,
  onWorktreeChange,
  repoNameById,
  boundTaskByWorktreeId,
  editingTaskId
}: {
  branchMode: TaskBranchLinkMode
  onBranchModeChange: (mode: TaskBranchLinkMode) => void
  gitRepos: readonly Repo[]
  selectedRepoId: string
  onRepoChange: (repoId: string) => void
  branchName: string
  onBranchNameChange: (name: string) => void
  availableWorktrees: readonly Worktree[]
  selectedWorktreeId: string
  onWorktreeChange: (worktreeId: string) => void
  repoNameById: ReadonlyMap<string, string>
  boundTaskByWorktreeId: ReadonlyMap<string, BotGroupTask>
  editingTaskId?: string
}): React.JSX.Element {
  const t = useTranslate()

  return (
    <div className="space-y-2 rounded-md border border-border/70 bg-muted/25 p-2">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <Label variant="settings">
          {t('bots.groups.tasks.fieldBranchSection', 'Git Branch & Worktree')}
        </Label>
        <ToggleGroup
          type="single"
          variant="segmented-pill"
          size="xs"
          density="compact"
          value={branchMode}
          onValueChange={(next) => {
            if (isBranchMode(next)) {
              onBranchModeChange(next)
            }
          }}
        >
          {gitRepos.length > 0 ? (
            <ToggleGroupItem value="create">
              {t('bots.groups.tasks.branchModeCreate', 'New branch')}
            </ToggleGroupItem>
          ) : null}
          {availableWorktrees.length > 0 ? (
            <ToggleGroupItem value="existing">
              {t('bots.groups.tasks.branchModeExisting', 'Link existing')}
            </ToggleGroupItem>
          ) : null}
          <ToggleGroupItem value="none">
            {t('bots.groups.tasks.branchModeNone', 'None')}
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      {branchMode === 'create' ? (
        <div className="space-y-1.5">
          {gitRepos.length > 1 ? (
            <Select value={selectedRepoId} onValueChange={onRepoChange}>
              <SelectTrigger size="xs" density="compact" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                {gitRepos.map((repo) => (
                  <SelectItem key={repo.id} value={repo.id}>
                    {repo.displayName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
          <Input
            type="text"
            variant="code"
            density="compact"
            value={branchName}
            maxLength={BOT_GROUP_TASK_BRANCH_MAX}
            onChange={(event) => onBranchNameChange(event.target.value)}
            placeholder="feat/bs-1"
          />
        </div>
      ) : null}

      {branchMode === 'existing' ? (
        <Select value={selectedWorktreeId} onValueChange={onWorktreeChange}>
          <SelectTrigger size="xs" density="compact" className="w-full">
            <SelectValue placeholder={t('bots.groups.tasks.selectWorktree', 'Select worktree…')} />
          </SelectTrigger>
          <SelectContent position="popper">
            {availableWorktrees.map((worktree) => {
              const branchLabel =
                worktree.branch.replace(/^refs\/heads\//, '') || worktree.head.slice(0, 7)
              const repoName = repoNameById.get(worktree.repoId)
              const linkedTask = boundTaskByWorktreeId.get(worktree.id)
              const suffix =
                linkedTask && linkedTask.id !== editingTaskId ? ` [${linkedTask.code}]` : ''
              return (
                <SelectItem key={worktree.id} value={worktree.id}>
                  <span className="font-mono text-xs">
                    {repoName ? `${branchLabel} · ${repoName}` : branchLabel}
                    {suffix}
                  </span>
                </SelectItem>
              )
            })}
          </SelectContent>
        </Select>
      ) : null}
    </div>
  )
}
