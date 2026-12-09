import { Check, FolderGit2 } from 'lucide-react'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import {
  BOT_GROUP_AUTO_RELAY_CAP_OPTIONS,
  BOT_GROUP_PROJECT_BRIEF_MAX_CHARS
} from '../../../../../shared/bots/bot-group'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'

export function BotGroupProjectSettingsSection({
  projectRepoIds,
  onChangeRepoIds,
  autoRelayCap,
  onChangeAutoRelayCap,
  projectBrief,
  onChangeProjectBrief,
  disabled
}: {
  projectRepoIds: readonly string[]
  onChangeRepoIds: (repoIds: string[]) => void
  autoRelayCap: number | null
  onChangeAutoRelayCap: (cap: number | null) => void
  projectBrief: string
  onChangeProjectBrief: (brief: string) => void
  disabled: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const repos = useAppStore((state) => state.repos)
  const localRepos = repos.filter(
    (repo) =>
      !repo.hiddenAt &&
      !repo.connectionId &&
      (!repo.executionHostId || repo.executionHostId === LOCAL_EXECUTION_HOST_ID)
  )

  const toggleRepo = (repoId: string): void => {
    const next = projectRepoIds.includes(repoId)
      ? projectRepoIds.filter((id) => id !== repoId)
      : [...projectRepoIds, repoId]
    onChangeRepoIds(next)
  }

  return (
    <div className="space-y-3 border-t border-border/70 pt-3">
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <Label>
            {t('bots.groups.projectRoom.boundReposLabel', 'Bound project repositories')}
          </Label>
          <span className="text-[11px] text-muted-foreground">
            {projectRepoIds.length > 0
              ? t('bots.groups.projectRoom.boundReposCount', '{{count}} bound', {
                  count: projectRepoIds.length
                })
              : t('bots.groups.projectRoom.regularGroupHint', 'Optional')}
          </span>
        </div>
        {localRepos.length > 0 ? (
          <div className="scrollbar-sleek max-h-28 space-y-1 overflow-y-auto rounded-md border border-border/70 bg-background/40 p-1">
            {localRepos.map((repo) => {
              const checked = projectRepoIds.includes(repo.id)
              return (
                <button
                  key={repo.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => toggleRepo(repo.id)}
                  className={`flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs transition-colors ${
                    checked
                      ? 'bg-accent text-foreground'
                      : 'text-muted-foreground hover:bg-accent/50'
                  }`}
                >
                  <FolderGit2 className="size-3.5 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{repo.displayName}</span>
                  {checked ? <Check className="size-3.5 shrink-0 text-primary" /> : null}
                </button>
              )
            })}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            {t(
              'bots.groups.projectRoom.noReposRegistered',
              'No local repositories registered yet.'
            )}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label>{t('bots.groups.projectRoom.autoRelayCapLabel', 'Auto-relay round cap')}</Label>
        <div className="grid grid-cols-4 gap-1 rounded-md border border-border/70 bg-background/40 p-1">
          {BOT_GROUP_AUTO_RELAY_CAP_OPTIONS.map((option) => {
            const active = autoRelayCap === option
            const label =
              option === null
                ? t('bots.groups.projectRoom.capUnlimited', 'Unlimited')
                : t('bots.groups.projectRoom.capRounds', '{{count}} rounds', { count: option })
            return (
              <button
                key={String(option)}
                type="button"
                disabled={disabled}
                onClick={() => onChangeAutoRelayCap(option)}
                className={`rounded px-2 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="bot-group-project-brief">
            {t('bots.groups.projectRoom.briefFieldLabel', 'Project brief')}
          </Label>
          <span className="font-mono text-[11px] text-muted-foreground">PROJECT.md</span>
        </div>
        <div className="rounded-md border border-input bg-background/60 p-2">
          <Textarea
            id="bot-group-project-brief"
            variant="composite"
            rows={4}
            maxLength={BOT_GROUP_PROJECT_BRIEF_MAX_CHARS}
            disabled={disabled}
            value={projectBrief}
            placeholder={t(
              'bots.groups.projectRoom.briefPlaceholder',
              'Goals, constraints, and team roles (auto-injected into room turns)…'
            )}
            onChange={(event) => onChangeProjectBrief(event.target.value)}
          />
        </div>
      </div>
    </div>
  )
}
