export type OpcVisualTheme = 'minimal' | 'liquid-glass'

export type OpcGlassWallpaperPresetId =
  | 'desktop-vibrancy'
  | 'silver-mist'
  | 'deep-obsidian'
  | 'soft-daylight'

export type OpcGlassBackdropSource = OpcGlassWallpaperPresetId | 'custom'

export type OpcGlassRgb = readonly [number, number, number]

export type OpcGlassWallpaperPreset = {
  id: OpcGlassWallpaperPresetId
  labelKey: string
  defaultLabel: string
  swatchCss: string
  lightGradientCss: string
  darkGradientCss: string
  lensTintRgb: {
    light: readonly [OpcGlassRgb, OpcGlassRgb, OpcGlassRgb]
    dark: readonly [OpcGlassRgb, OpcGlassRgb, OpcGlassRgb]
  }
}

export const DEFAULT_OPC_GLASS_PRESET: OpcGlassWallpaperPresetId = 'desktop-vibrancy'

export const OPC_GLASS_WALLPAPER_PRESETS: readonly OpcGlassWallpaperPreset[] = [
  {
    id: 'desktop-vibrancy',
    labelKey: 'opc.appearance.presetDesktopVibrancy',
    defaultLabel: 'Desktop Vibrancy',
    swatchCss:
      'linear-gradient(135deg in oklab, oklch(0.96 0.005 245), oklch(0.84 0.01 240), oklch(0.92 0.006 260))',
    lightGradientCss: [
      'radial-gradient(85% 65% at 14% 10%, oklch(0.985 0.004 245 / 0.92), transparent 72%)',
      'radial-gradient(75% 60% at 88% 84%, oklch(0.92 0.011 238 / 0.85), transparent 74%)',
      'linear-gradient(145deg in oklab, oklch(0.96 0.005 250), oklch(0.915 0.009 242), oklch(0.945 0.005 262))'
    ].join(', '),
    darkGradientCss: [
      'radial-gradient(82% 62% at 16% 12%, oklch(0.24 0.01 245 / 0.88), transparent 72%)',
      'radial-gradient(72% 58% at 86% 84%, oklch(0.18 0.012 238 / 0.86), transparent 74%)',
      'linear-gradient(145deg in oklab, oklch(0.165 0.006 250), oklch(0.13 0.008 242), oklch(0.155 0.006 262))'
    ].join(', '),
    lensTintRgb: {
      light: [
        [0.94, 0.96, 0.98],
        [0.98, 0.99, 1],
        [0.9, 0.93, 0.96]
      ],
      dark: [
        [0.2, 0.22, 0.26],
        [0.26, 0.29, 0.34],
        [0.16, 0.18, 0.22]
      ]
    }
  },
  {
    id: 'silver-mist',
    labelKey: 'opc.appearance.presetSilverMist',
    defaultLabel: 'Silver Mist',
    swatchCss:
      'linear-gradient(135deg in oklab, oklch(0.97 0.004 250), oklch(0.89 0.011 236), oklch(0.94 0.005 260))',
    lightGradientCss: [
      'radial-gradient(74% 58% at 18% 14%, oklch(0.98 0.004 248 / 0.92), transparent 72%)',
      'radial-gradient(64% 54% at 86% 78%, oklch(0.9 0.013 232 / 0.88), transparent 74%)',
      'linear-gradient(138deg in oklab, oklch(0.955 0.006 252), oklch(0.92 0.009 236), oklch(0.945 0.005 258))'
    ].join(', '),
    darkGradientCss: [
      'radial-gradient(72% 58% at 18% 14%, oklch(0.24 0.009 246 / 0.9), transparent 72%)',
      'radial-gradient(64% 54% at 86% 78%, oklch(0.19 0.012 232 / 0.86), transparent 74%)',
      'linear-gradient(138deg in oklab, oklch(0.17 0.007 248), oklch(0.14 0.009 236), oklch(0.16 0.006 258))'
    ].join(', '),
    lensTintRgb: {
      light: [
        [0.95, 0.97, 0.99],
        [0.99, 0.995, 1],
        [0.91, 0.94, 0.97]
      ],
      dark: [
        [0.21, 0.24, 0.28],
        [0.27, 0.3, 0.35],
        [0.17, 0.19, 0.23]
      ]
    }
  },
  {
    id: 'deep-obsidian',
    labelKey: 'opc.appearance.presetDeepObsidian',
    defaultLabel: 'Deep Obsidian',
    swatchCss:
      'linear-gradient(135deg in oklab, oklch(0.26 0.008 255), oklch(0.16 0.009 245), oklch(0.32 0.006 265))',
    lightGradientCss: [
      'radial-gradient(70% 56% at 16% 14%, oklch(0.92 0.006 255 / 0.9), transparent 72%)',
      'radial-gradient(64% 56% at 84% 82%, oklch(0.84 0.009 245 / 0.86), transparent 74%)',
      'linear-gradient(142deg in oklab, oklch(0.89 0.006 255), oklch(0.855 0.008 248), oklch(0.88 0.006 260))'
    ].join(', '),
    darkGradientCss: [
      'radial-gradient(72% 58% at 16% 12%, oklch(0.22 0.008 255 / 0.88), transparent 70%)',
      'radial-gradient(66% 56% at 84% 84%, oklch(0.165 0.01 245 / 0.88), transparent 74%)',
      'linear-gradient(142deg in oklab, oklch(0.14 0.006 255), oklch(0.115 0.007 248), oklch(0.135 0.006 260))'
    ].join(', '),
    lensTintRgb: {
      light: [
        [0.89, 0.91, 0.94],
        [0.95, 0.96, 0.98],
        [0.86, 0.88, 0.92]
      ],
      dark: [
        [0.18, 0.2, 0.24],
        [0.24, 0.26, 0.3],
        [0.14, 0.16, 0.19]
      ]
    }
  },
  {
    id: 'soft-daylight',
    labelKey: 'opc.appearance.presetSoftDaylight',
    defaultLabel: 'Soft Daylight',
    swatchCss:
      'linear-gradient(135deg in oklab, oklch(0.97 0.008 82), oklch(0.92 0.011 72), oklch(0.95 0.007 95))',
    lightGradientCss: [
      'radial-gradient(74% 60% at 18% 12%, oklch(0.985 0.007 82 / 0.94), transparent 72%)',
      'radial-gradient(66% 56% at 86% 82%, oklch(0.935 0.012 72 / 0.86), transparent 74%)',
      'linear-gradient(140deg in oklab, oklch(0.965 0.007 82), oklch(0.94 0.01 74), oklch(0.955 0.006 90))'
    ].join(', '),
    darkGradientCss: [
      'radial-gradient(74% 60% at 18% 14%, oklch(0.245 0.009 76 / 0.9), transparent 72%)',
      'radial-gradient(66% 56% at 84% 84%, oklch(0.19 0.011 66 / 0.86), transparent 74%)',
      'linear-gradient(140deg in oklab, oklch(0.18 0.007 76), oklch(0.15 0.008 68), oklch(0.17 0.006 84))'
    ].join(', '),
    lensTintRgb: {
      light: [
        [0.98, 0.97, 0.95],
        [0.99, 0.99, 0.98],
        [0.95, 0.94, 0.91]
      ],
      dark: [
        [0.24, 0.23, 0.21],
        [0.29, 0.28, 0.26],
        [0.19, 0.18, 0.17]
      ]
    }
  }
]

const PRESET_BY_ID = new Map<string, OpcGlassWallpaperPreset>(
  OPC_GLASS_WALLPAPER_PRESETS.map((preset) => [preset.id, preset])
)

export function isOpcGlassWallpaperPresetId(value: string): value is OpcGlassWallpaperPresetId {
  return PRESET_BY_ID.has(value)
}

export function getOpcGlassPreset(id: string | null | undefined): OpcGlassWallpaperPreset {
  return (id ? PRESET_BY_ID.get(id) : undefined) ?? OPC_GLASS_WALLPAPER_PRESETS[0]
}

export async function compressWallpaperDataUrl(
  dataUrl: string,
  maxDimension = 2560
): Promise<string> {
  if (typeof Image === 'undefined' || typeof document === 'undefined') {
    return dataUrl
  }
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      const width = img.naturalWidth || img.width
      const height = img.naturalHeight || img.height
      if (!width || !height) {
        resolve(dataUrl)
        return
      }
      const scale = Math.min(1, maxDimension / Math.max(width, height))
      const targetW = Math.max(1, Math.round(width * scale))
      const targetH = Math.max(1, Math.round(height * scale))
      const canvas = document.createElement('canvas')
      canvas.width = targetW
      canvas.height = targetH
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        resolve(dataUrl)
        return
      }
      ctx.drawImage(img, 0, 0, targetW, targetH)
      try {
        const webp = canvas.toDataURL('image/webp', 0.86)
        if (webp.startsWith('data:image/webp')) {
          resolve(webp)
          return
        }
        const jpeg = canvas.toDataURL('image/jpeg', 0.88)
        resolve(jpeg.startsWith('data:image/jpeg') ? jpeg : dataUrl)
      } catch {
        resolve(dataUrl)
      }
    }
    img.onerror = () => resolve(dataUrl)
    img.src = dataUrl
  })
}
