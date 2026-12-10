import { DEFAULT_APP_FONT_FAMILY } from '../../../../shared/app-lifecycle/appearance/app-font-family'
import { fontFamilyListBuilder } from '../../../../shared/styles/font-family-list'

const APP_FONT_FALLBACKS = [
  'Inter',
  DEFAULT_APP_FONT_FAMILY,
  '-apple-system',
  'BlinkMacSystemFont',
  'PingFang SC',
  'Hiragino Sans GB',
  'Segoe UI',
  'sans-serif'
] as const

const buildRawAppFontFamily = fontFamilyListBuilder(APP_FONT_FALLBACKS)

export function buildAppFontFamily(fontFamily: string | null | undefined): string {
  const trimmed = fontFamily?.trim()
  // Default profile stores bundled Geist; keep Inter first with bundled Geist as offline fallback.
  if (!trimmed || trimmed.toLowerCase() === DEFAULT_APP_FONT_FAMILY.toLowerCase()) {
    return buildRawAppFontFamily('')
  }
  return buildRawAppFontFamily(trimmed)
}
