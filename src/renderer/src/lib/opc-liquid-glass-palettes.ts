export type OpcVisualTheme = 'minimal' | 'liquid-glass'

export type OpcGlassWallpaperPresetId =
  | 'aurora-violet'
  | 'sunset-coral'
  | 'emerald-forest'
  | 'midnight-ocean'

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

export const DEFAULT_OPC_GLASS_PRESET: OpcGlassWallpaperPresetId = 'aurora-violet'

export const OPC_GLASS_WALLPAPER_PRESETS: readonly OpcGlassWallpaperPreset[] = [
  {
    id: 'aurora-violet',
    labelKey: 'opc.appearance.presetAuroraViolet',
    defaultLabel: 'Aurora Violet',
    swatchCss:
      'linear-gradient(135deg in oklab, oklch(0.62 0.24 275), oklch(0.70 0.22 320), oklch(0.76 0.17 205))',
    lightGradientCss: [
      'radial-gradient(62% 58% at 14% 16%, oklch(0.76 0.21 268 / 0.88), transparent 72%)',
      'radial-gradient(54% 52% at 86% 18%, oklch(0.78 0.21 326 / 0.84), transparent 70%)',
      'radial-gradient(64% 56% at 72% 86%, oklch(0.81 0.16 202 / 0.82), transparent 74%)',
      'radial-gradient(52% 48% at 22% 84%, oklch(0.79 0.19 294 / 0.78), transparent 72%)',
      'linear-gradient(135deg in oklab, oklch(0.86 0.11 262), oklch(0.84 0.13 305), oklch(0.88 0.09 214))'
    ].join(', '),
    darkGradientCss: [
      'radial-gradient(64% 58% at 14% 16%, oklch(0.45 0.23 272 / 0.92), transparent 72%)',
      'radial-gradient(56% 52% at 86% 18%, oklch(0.44 0.24 328 / 0.86), transparent 70%)',
      'radial-gradient(64% 58% at 74% 86%, oklch(0.42 0.18 208 / 0.86), transparent 74%)',
      'radial-gradient(52% 48% at 20% 82%, oklch(0.38 0.22 292 / 0.82), transparent 72%)',
      'linear-gradient(135deg in oklab, oklch(0.19 0.09 272), oklch(0.22 0.11 304), oklch(0.18 0.08 228))'
    ].join(', '),
    lensTintRgb: {
      light: [
        [0.49, 0.56, 0.99],
        [0.88, 0.52, 0.96],
        [0.44, 0.84, 0.96]
      ],
      dark: [
        [0.34, 0.36, 0.88],
        [0.64, 0.26, 0.76],
        [0.16, 0.52, 0.76]
      ]
    }
  },
  {
    id: 'sunset-coral',
    labelKey: 'opc.appearance.presetSunsetCoral',
    defaultLabel: 'Sunset Coral',
    swatchCss:
      'linear-gradient(135deg in oklab, oklch(0.68 0.23 26), oklch(0.75 0.21 56), oklch(0.72 0.22 342))',
    lightGradientCss: [
      'radial-gradient(60% 56% at 16% 18%, oklch(0.78 0.21 28 / 0.88), transparent 72%)',
      'radial-gradient(56% 54% at 84% 22%, oklch(0.84 0.18 66 / 0.86), transparent 70%)',
      'radial-gradient(62% 56% at 74% 84%, oklch(0.76 0.21 344 / 0.84), transparent 74%)',
      'radial-gradient(52% 48% at 20% 82%, oklch(0.81 0.18 46 / 0.78), transparent 72%)',
      'linear-gradient(135deg in oklab, oklch(0.88 0.11 32), oklch(0.86 0.12 58), oklch(0.85 0.12 348))'
    ].join(', '),
    darkGradientCss: [
      'radial-gradient(62% 56% at 16% 18%, oklch(0.48 0.22 26 / 0.92), transparent 72%)',
      'radial-gradient(56% 54% at 84% 22%, oklch(0.49 0.19 54 / 0.84), transparent 70%)',
      'radial-gradient(62% 56% at 74% 84%, oklch(0.44 0.23 340 / 0.88), transparent 74%)',
      'radial-gradient(52% 48% at 20% 82%, oklch(0.42 0.21 16 / 0.82), transparent 72%)',
      'linear-gradient(135deg in oklab, oklch(0.22 0.09 24), oklch(0.24 0.10 48), oklch(0.20 0.09 342))'
    ].join(', '),
    lensTintRgb: {
      light: [
        [0.98, 0.56, 0.45],
        [0.99, 0.74, 0.42],
        [0.93, 0.5, 0.75]
      ],
      dark: [
        [0.82, 0.3, 0.26],
        [0.78, 0.46, 0.18],
        [0.68, 0.22, 0.48]
      ]
    }
  },
  {
    id: 'emerald-forest',
    labelKey: 'opc.appearance.presetEmeraldForest',
    defaultLabel: 'Emerald Forest',
    swatchCss:
      'linear-gradient(135deg in oklab, oklch(0.68 0.20 156), oklch(0.74 0.16 186), oklch(0.79 0.17 128))',
    lightGradientCss: [
      'radial-gradient(60% 56% at 16% 18%, oklch(0.78 0.19 156 / 0.88), transparent 72%)',
      'radial-gradient(56% 54% at 84% 20%, oklch(0.81 0.15 190 / 0.85), transparent 70%)',
      'radial-gradient(62% 56% at 72% 84%, oklch(0.85 0.16 132 / 0.80), transparent 74%)',
      'radial-gradient(52% 48% at 22% 82%, oklch(0.79 0.17 168 / 0.78), transparent 72%)',
      'linear-gradient(135deg in oklab, oklch(0.87 0.10 158), oklch(0.88 0.09 184), oklch(0.89 0.09 138))'
    ].join(', '),
    darkGradientCss: [
      'radial-gradient(62% 56% at 16% 18%, oklch(0.45 0.19 156 / 0.90), transparent 72%)',
      'radial-gradient(56% 54% at 84% 20%, oklch(0.46 0.16 188 / 0.86), transparent 70%)',
      'radial-gradient(62% 56% at 72% 84%, oklch(0.43 0.17 136 / 0.82), transparent 74%)',
      'radial-gradient(52% 48% at 22% 82%, oklch(0.39 0.16 172 / 0.84), transparent 72%)',
      'linear-gradient(135deg in oklab, oklch(0.19 0.08 158), oklch(0.21 0.08 184), oklch(0.18 0.07 142))'
    ].join(', '),
    lensTintRgb: {
      light: [
        [0.34, 0.84, 0.59],
        [0.36, 0.82, 0.86],
        [0.64, 0.87, 0.45]
      ],
      dark: [
        [0.14, 0.56, 0.4],
        [0.14, 0.54, 0.62],
        [0.28, 0.54, 0.24]
      ]
    }
  },
  {
    id: 'midnight-ocean',
    labelKey: 'opc.appearance.presetMidnightOcean',
    defaultLabel: 'Midnight Ocean',
    swatchCss:
      'linear-gradient(135deg in oklab, oklch(0.58 0.22 252), oklch(0.72 0.17 208), oklch(0.64 0.20 278))',
    lightGradientCss: [
      'radial-gradient(62% 56% at 14% 16%, oklch(0.75 0.20 250 / 0.88), transparent 72%)',
      'radial-gradient(56% 52% at 84% 20%, oklch(0.81 0.16 202 / 0.86), transparent 70%)',
      'radial-gradient(62% 56% at 74% 84%, oklch(0.77 0.18 268 / 0.82), transparent 74%)',
      'radial-gradient(52% 48% at 20% 84%, oklch(0.80 0.17 222 / 0.80), transparent 72%)',
      'linear-gradient(135deg in oklab, oklch(0.85 0.11 246), oklch(0.87 0.10 212), oklch(0.86 0.10 264))'
    ].join(', '),
    darkGradientCss: [
      'radial-gradient(62% 56% at 14% 16%, oklch(0.41 0.22 252 / 0.92), transparent 72%)',
      'radial-gradient(56% 52% at 84% 20%, oklch(0.46 0.18 204 / 0.88), transparent 70%)',
      'radial-gradient(62% 56% at 74% 84%, oklch(0.39 0.21 272 / 0.86), transparent 74%)',
      'radial-gradient(52% 48% at 20% 84%, oklch(0.42 0.17 224 / 0.84), transparent 72%)',
      'linear-gradient(135deg in oklab, oklch(0.17 0.08 250), oklch(0.20 0.09 216), oklch(0.16 0.08 268))'
    ].join(', '),
    lensTintRgb: {
      light: [
        [0.42, 0.64, 0.98],
        [0.36, 0.84, 0.94],
        [0.54, 0.56, 0.97]
      ],
      dark: [
        [0.18, 0.4, 0.84],
        [0.14, 0.56, 0.72],
        [0.28, 0.28, 0.74]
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
