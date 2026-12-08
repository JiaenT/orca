import { useState } from 'react'
import { Check, Copy, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import {
  BOT_OPC_ROLE_TEMPLATES,
  type BotOpcRoleTemplate
} from '../../../../../shared/bots/bot-opc-role-templates'

export function CopyContentButton({
  text,
  label
}: {
  text: string
  label: string
}): React.JSX.Element {
  const t = useTranslate()
  const [copied, setCopied] = useState(false)
  const onCopy = (): void => {
    window.api.ui.writeClipboardText(text)
    setCopied(true)
    toast.success(t('bots.identity.copied', 'Copied to clipboard'))
    window.setTimeout(() => setCopied(false), 1500)
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="muted-field-icon"
          size="icon-xs"
          aria-label={label}
          onClick={onCopy}
        >
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

export function BotRoleTemplateMenu({
  onSelect,
  disabled
}: {
  onSelect: (template: BotOpcRoleTemplate) => void
  disabled?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="xs" disabled={disabled}>
          <Sparkles className="size-3" />
          {t('bots.identity.roleTemplate', 'Role template')}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel>
          {t('bots.identity.chooseRoleTemplate', 'Apply OPC role preset')}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {BOT_OPC_ROLE_TEMPLATES.map((template) => (
          <DropdownMenuItem key={template.id} onSelect={() => onSelect(template)}>
            <div className="flex flex-col items-start gap-0.5 py-0.5">
              <span className="text-xs font-medium text-foreground">{template.label}</span>
              <span className="line-clamp-2 text-2xs leading-4 text-muted-foreground">
                {template.summary}
              </span>
            </div>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
