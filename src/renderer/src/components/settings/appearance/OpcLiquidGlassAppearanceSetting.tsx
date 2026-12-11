import type React from 'react'
import { OpcAppearancePicker } from '@/components/opc/liquid-glass/OpcAppearancePicker'
import { useTranslate } from '@/i18n/use-translate'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import { getOpcLiquidGlassAppearanceEntries } from './opc-liquid-glass-appearance-search'

export function OpcLiquidGlassAppearanceSetting({
  forceVisible = false
}: {
  forceVisible?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const entry = getOpcLiquidGlassAppearanceEntries()[0]

  return (
    <SearchableSetting
      title={entry.title}
      description={entry.description}
      keywords={entry.keywords}
      className="space-y-3 py-4"
      forceVisible={forceVisible}
    >
      <div className="space-y-1">
        <div className="text-sm font-medium text-foreground">
          {t('opc.appearance.title', 'Visual style')}
        </div>
        <p className="text-xs text-muted-foreground">
          {t(
            'opc.appearance.description',
            'Switch between Minimal and Liquid Glass optical window translucency, macOS desktop pass-through, or custom wallpaper.'
          )}
        </p>
      </div>
      <OpcAppearancePicker />
    </SearchableSetting>
  )
}
