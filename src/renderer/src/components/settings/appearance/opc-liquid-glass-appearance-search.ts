import { createLocalizedCatalog } from '@/i18n/localized-catalog'
import { translate } from '@/i18n/i18n'
import type { SettingsSearchEntry } from '../search/settings-search'

export const getOpcLiquidGlassAppearanceEntries = createLocalizedCatalog(
  (): SettingsSearchEntry[] => [
    {
      title: translate('opc.appearance.title', 'Visual style'),
      description: translate(
        'opc.appearance.description',
        'Switch between Minimal and Liquid Glass wallpaper frame with aurora backdrops.'
      ),
      keywords: [
        'liquid glass',
        'minimal',
        'wallpaper',
        'aurora',
        'backdrop',
        'frosted',
        '液态玻璃',
        '纯净极简',
        '壁纸',
        '极光'
      ]
    }
  ]
)
