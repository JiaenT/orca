import { useState } from 'react'
import { Palette } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { useOpcLiquidGlassState } from '@/lib/opc-liquid-glass-store'
import { OpcAppearancePicker } from './OpcAppearancePicker'

export function OpcRailAppearancePopover({ expanded }: { expanded: boolean }): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const [tooltipOpen, setTooltipOpen] = useState(false)
  const glassState = useOpcLiquidGlassState()
  const isLiquidGlass = glassState.visualTheme === 'liquid-glass'
  const label = t('opc.appearance.railTrigger', 'Visual theme')

  const triggerButton = (
    <Button
      type="button"
      variant={isLiquidGlass ? 'rail-active' : 'ghost-muted'}
      size={expanded ? 'sm' : 'icon-sm'}
      aria-label={label}
      data-opc-rail-appearance-trigger=""
      className={expanded ? 'w-full justify-start' : 'relative'}
    >
      <Palette className="size-4 shrink-0" aria-hidden />
      {expanded ? <span className="min-w-0 flex-1 truncate text-left">{label}</span> : null}
    </Button>
  )

  return (
    <Popover open={open} onOpenChange={setOpen}>
      {expanded ? (
        <PopoverTrigger asChild>{triggerButton}</PopoverTrigger>
      ) : (
        <Tooltip open={open ? false : tooltipOpen} onOpenChange={setTooltipOpen}>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>{triggerButton}</PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent side="right" sideOffset={8}>
            {label}
          </TooltipContent>
        </Tooltip>
      )}
      <PopoverContent side="right" align="end" sideOffset={10}>
        <div className="flex w-72 flex-col gap-2.5 p-3">
          <div className="flex flex-col gap-0.5">
            <span className="text-xs font-semibold text-foreground">{label}</span>
            <span className="text-2xs text-muted-foreground">
              {t(
                'opc.appearance.description',
                'Switch between Minimal and Liquid Glass optical window translucency, macOS desktop pass-through, or custom wallpaper.'
              )}
            </span>
          </div>
          <OpcAppearancePicker />
        </div>
      </PopoverContent>
    </Popover>
  )
}
