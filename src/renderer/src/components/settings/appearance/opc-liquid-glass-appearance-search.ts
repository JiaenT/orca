import { createLocalizedCatalog } from '@/i18n/localized-catalog'
import { translate } from '@/i18n/i18n'
import type { SettingsSearchEntry } from '../search/settings-search'

export const getOpcLiquidGlassAppearanceEntries = createLocalizedCatalog(
  (): SettingsSearchEntry[] => [
    {
      title: translate('opc.appearance.title', 'Visual style'),
      description: translate(
        'opc.appearance.description',
        'Switch between Minimal and Liquid Glass optical window translucency, macOS desktop pass-through, or custom wallpaper.'
      ),
      keywords: [
        'liquid glass',
        'minimal',
        'wallpaper',
        'vibrancy',
        'desktop',
        'silver mist',
        'obsidian',
        'daylight',
        'frosted',
        '液态玻璃',
        '纯净极简',
        '桌面穿透',
        '冷银雾光',
        '深曜石光',
        '柔和晨光',
        '壁纸'
      ]
    }
  ]
)
