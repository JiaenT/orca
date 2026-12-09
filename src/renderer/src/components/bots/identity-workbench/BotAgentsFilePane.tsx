import { useMemo, useState } from 'react'
import { Check, ChevronDown, ExternalLink, Loader2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Textarea } from '@/components/ui/textarea'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useConfirmationDialog } from '@/components/dismiss/confirmation/confirmation-dialog-context'
import { useBotSettingsLeaveGuard } from '@/components/bots/settings-view/bot-settings-leave-guard'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { Bot } from '../../../../../shared/bot-types'
import {
  buildBotAgentsSystemHeader,
  splitBotAgentsFile,
  updateBotAgentsCustomInstructions
} from '../../../../../shared/bots/bot-agents-instructions'
import type { BotOpcRoleTemplate } from '../../../../../shared/bots/bot-opc-role-templates'
import { openBotHomeFileTab } from '../../settings/bots/bot-home-file-open'
import type { BotHome } from '../../settings/bots/bot-home-files'
import { BotFileChangedNotice } from '../../settings/bots/BotFileChangedNotice'
import { useBotHomeFile } from '../../settings/bots/use-bot-home-file'
import { useSaveOnClose } from '../../settings/bots/use-save-on-close'
import { BotRoleTemplateMenu, CopyContentButton } from './BotIdentityToolbarControls'

export function BotAgentsFilePane({ bot, home }: { bot: Bot; home: BotHome }): React.JSX.Element {
  const t = useTranslate()
  const confirm = useConfirmationDialog()
  const file = useBotHomeFile(home, 'AGENTS.md')
  const [edited, setEdited] = useState<{ disk: string; custom: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [view, setView] = useState<'custom' | 'full'>('custom')
  const [systemOpen, setSystemOpen] = useState(false)

  const disk = file.disk ?? ''
  const parsed = useMemo(() => splitBotAgentsFile(disk), [disk])
  const fallbackSystem = useMemo(() => buildBotAgentsSystemHeader(bot.name), [bot.name])
  const systemSection = parsed.system || fallbackSystem
  const draft = edited ? edited.custom : parsed.custom
  const dirty = edited !== null && edited.custom !== parsed.custom
  const changedOnDisk = edited !== null && edited.disk !== disk && dirty

  const commitCustom = async (nextCustom: string, baselineDisk = disk): Promise<boolean> => {
    const fullNext = updateBotAgentsCustomInstructions(baselineDisk, fallbackSystem, nextCustom)
    if (fullNext === baselineDisk) {
      setEdited(null)
      return true
    }
    setSaving(true)
    const result = await file.write(fullNext, baselineDisk)
    setSaving(false)
    if (result === 'saved') {
      setEdited(null)
      return true
    }
    return false
  }

  useSaveOnClose(
    dirty && !changedOnDisk && file.disk !== null ? () => void commitCustom(draft, disk) : null
  )

  useBotSettingsLeaveGuard(
    changedOnDisk
      ? async () => {
          let theirs = false
          const mine = await confirm({
            title: t('settings.bots.fileChangedOnDisk', '{{file}} changed on disk.', {
              file: 'AGENTS.md'
            }),
            description: t(
              'bots.identity.agentsConflictDescription',
              'Keep your custom instructions or use what is currently on disk before leaving.'
            ),
            confirmLabel: t('settings.bots.keepMine', 'Keep mine'),
            cancelLabel: t('settings.bots.useTheirs', 'Use theirs'),
            onCancelClicked: () => {
              theirs = true
            }
          })
          if (mine) {
            return commitCustom(draft, disk)
          }
          if (theirs) {
            setEdited(null)
          }
          return theirs
        }
      : null
  )

  const applyTemplate = async (template: BotOpcRoleTemplate): Promise<void> => {
    if (draft.trim()) {
      const ok = await confirm({
        title: t('bots.identity.replaceAgentsConfirm', 'Replace custom instructions?'),
        description: t(
          'bots.identity.replaceAgentsConfirmDetail',
          'Applies the {{role}} rules into the custom section of the system instructions.',
          { role: template.label }
        ),
        confirmLabel: t('bots.identity.apply', 'Apply'),
        cancelLabel: t('common.cancel', 'Cancel')
      })
      if (!ok) {
        return
      }
    }
    await commitCustom(template.customAgents, disk)
  }

  if (file.disk === null) {
    return (
      <div className="flex min-h-[360px] items-center justify-center gap-2 rounded-[10px] border border-border/70 text-xs text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        {t('bots.settingsView.reading', 'Reading {{file}}…', { file: 'AGENTS.md' })}
      </div>
    )
  }

  const openAsFileLabel = t('bots.settingsView.openAsFile', 'Open as file')
  const previewFull = updateBotAgentsCustomInstructions(disk, fallbackSystem, draft)

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2.5">
      {changedOnDisk ? (
        <BotFileChangedNotice
          fileName="AGENTS.md"
          actions={
            <>
              <Button
                type="button"
                size="xs"
                variant="outline"
                disabled={saving}
                onClick={() => setEdited(null)}
              >
                {t('settings.bots.useTheirs', 'Use theirs')}
              </Button>
              <Button
                type="button"
                size="xs"
                variant="outline"
                disabled={saving}
                onClick={() => void commitCustom(draft, disk)}
              >
                {t('settings.bots.keepMine', 'Keep mine')}
              </Button>
            </>
          }
        />
      ) : null}

      <div className="flex min-h-[420px] flex-1 flex-col overflow-hidden rounded-[10px] border border-border bg-background">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 px-3 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="text-xs font-semibold text-foreground" title="AGENTS.md">
              {t('bots.identity.systemFileLabel', 'System')}
            </span>
            <span className="font-mono text-2xs text-muted-foreground/75">AGENTS.md</span>
            <Badge variant="compactOutline">
              {t('bots.identity.systemAndCustom', 'System + Custom')}
            </Badge>
            <span className="inline-flex items-center gap-1 text-2xs text-muted-foreground">
              {saving ? (
                <>
                  <Loader2 className="size-3 animate-spin" />
                  {t('settings.bots.saving', 'Saving…')}
                </>
              ) : dirty ? (
                t('settings.bots.unsaved', 'Unsaved')
              ) : (
                <>
                  <Check className="size-3" />
                  {t('settings.bots.saved', 'Saved')}
                </>
              )}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <BotRoleTemplateMenu disabled={saving} onSelect={(tpl) => void applyTemplate(tpl)} />
            <div className="inline-flex h-7 items-center rounded-md bg-foreground/[0.06] p-0.5 text-2xs">
              <button
                type="button"
                onClick={() => setView('custom')}
                className={cn(
                  'h-6 rounded-[5px] px-2 font-medium transition-colors',
                  view === 'custom'
                    ? 'bg-background text-foreground shadow-xs dark:bg-foreground/[0.14]'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {t('bots.identity.customTab', 'Custom')}
              </button>
              <button
                type="button"
                onClick={() => setView('full')}
                className={cn(
                  'h-6 rounded-[5px] px-2 font-medium transition-colors',
                  view === 'full'
                    ? 'bg-background text-foreground shadow-xs dark:bg-foreground/[0.14]'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {t('bots.identity.fullFileTab', 'Full file')}
              </button>
            </div>
            {dirty ? (
              <Button
                type="button"
                size="xs"
                disabled={saving}
                onClick={() => void commitCustom(draft, disk)}
              >
                {t('common.save', 'Save')}
              </Button>
            ) : null}
            <CopyContentButton
              text={view === 'full' ? previewFull : draft}
              label={t('bots.identity.copyContent', 'Copy')}
            />
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="muted-field-icon"
                  size="icon-xs"
                  aria-label={openAsFileLabel}
                  onClick={() => openBotHomeFileTab(bot, home, 'AGENTS.md')}
                >
                  <ExternalLink className="size-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="top" sideOffset={4}>
                {openAsFileLabel}
              </TooltipContent>
            </Tooltip>
          </div>
        </div>

        {view === 'custom' ? (
          <div className="flex min-h-0 flex-1 flex-col gap-3 p-3.5">
            <div className="rounded-md border border-border/60 bg-foreground/[0.025]">
              <Collapsible open={systemOpen} onOpenChange={setSystemOpen}>
                <CollapsibleTrigger variant="summary">
                  <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium">
                    <ChevronDown
                      className={cn(
                        'size-3.5 shrink-0 transition-transform',
                        systemOpen && 'rotate-180'
                      )}
                      aria-hidden
                    />
                    <span>
                      {t('bots.identity.orcaSystemHeader', 'Orca System Header (Auto-synced)')}
                    </span>
                  </span>
                  <Badge variant="compactMuted" className="ml-auto shrink-0">
                    {t('bots.identity.managedByOrca', 'Managed by Orca')}
                  </Badge>
                </CollapsibleTrigger>
                <CollapsibleContent animation="fade">
                  <div className="px-2.5 pb-2.5">
                    <pre className="whitespace-pre-wrap font-mono text-2xs leading-5 text-muted-foreground">
                      {systemSection}
                    </pre>
                  </div>
                </CollapsibleContent>
              </Collapsible>
            </div>

            <div className="flex min-h-0 flex-1 flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-foreground">
                  {t('bots.identity.customInstructionsTitle', 'Custom Instructions')}
                </span>
                <Badge variant="compactOutline">
                  {t('bots.identity.managedByYou', 'Managed by you')}
                </Badge>
              </div>
              <Textarea
                variant="code"
                value={draft}
                rows={12}
                aria-label={t('bots.identity.customInstructionsTitle', 'Custom Instructions')}
                placeholder={t(
                  'bots.identity.customInstructionsPlaceholder',
                  'Add standing rules, project constraints, or workflow instructions. Orca preserves everything here and syncs updates on the next turn.'
                )}
                className="min-h-56 flex-1"
                onChange={(event) =>
                  setEdited((prev) => ({ disk: prev?.disk ?? disk, custom: event.target.value }))
                }
                onKeyDown={(event) => {
                  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
                    event.preventDefault()
                    void commitCustom(draft, disk)
                  }
                }}
                onBlur={() => {
                  if (dirty && !changedOnDisk && !saving) {
                    void commitCustom(draft, disk)
                  }
                }}
              />
            </div>
          </div>
        ) : (
          <pre className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto p-4 font-mono text-xs leading-5 whitespace-pre-wrap text-foreground/85">
            {previewFull}
          </pre>
        )}
      </div>
    </div>
  )
}
