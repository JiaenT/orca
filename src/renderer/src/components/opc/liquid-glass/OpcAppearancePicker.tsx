import { useRef, useState } from 'react'
import { ImagePlus, Sparkles, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import {
  OPC_GLASS_WALLPAPER_PRESETS,
  type OpcGlassWallpaperPresetId,
  type OpcVisualTheme
} from '@/lib/opc-liquid-glass-palettes'
import {
  compressWallpaperDataUrl,
  selectOpcGlassPreset,
  setOpcGlassCustomWallpaper,
  setOpcVisualTheme,
  useOpcLiquidGlassState
} from '@/lib/opc-liquid-glass-store'
import { OpcGlassLens } from './OpcGlassLens'

function isOpcVisualTheme(value: string): value is OpcVisualTheme {
  return value === 'minimal' || value === 'liquid-glass'
}

function presetLabel(id: OpcGlassWallpaperPresetId, t: Translate): string {
  switch (id) {
    case 'desktop-vibrancy':
      return t('opc.appearance.presetDesktopVibrancy', 'Desktop Vibrancy')
    case 'silver-mist':
      return t('opc.appearance.presetSilverMist', 'Silver Mist')
    case 'deep-obsidian':
      return t('opc.appearance.presetDeepObsidian', 'Deep Obsidian')
    case 'soft-daylight':
      return t('opc.appearance.presetSoftDaylight', 'Soft Daylight')
  }
}

export function OpcAppearancePicker(): React.JSX.Element {
  const t = useTranslate()
  const state = useOpcLiquidGlassState()
  const capsuleHostRef = useRef<HTMLDivElement | null>(null)
  const [picking, setPicking] = useState(false)

  const handleThemeChange = (value: string): void => {
    if (isOpcVisualTheme(value)) {
      setOpcVisualTheme(value)
    }
  }

  const handlePickWallpaper = async (): Promise<void> => {
    if (picking) {
      return
    }
    setPicking(true)
    try {
      const picked = await window.api.shell.pickWallpaperImage()
      if (!picked) {
        return
      }
      if (!picked.ok) {
        toast.error(
          picked.reason === 'too-large'
            ? t(
                'opc.appearance.wallpaperTooLarge',
                'Selected wallpaper image is too large (max 20 MB).'
              )
            : t('opc.appearance.wallpaperUnsupported', 'Unsupported wallpaper image format.')
        )
        return
      }
      const compressed = await compressWallpaperDataUrl(picked.dataUrl)
      setOpcGlassCustomWallpaper({ dataUrl: compressed, fileName: picked.fileName })
    } finally {
      setPicking(false)
    }
  }

  const isLiquidGlass = state.visualTheme === 'liquid-glass'
  const isCustomActive = isLiquidGlass && state.backdropSource === 'custom' && state.customWallpaper
  const isVibrancyActive = isLiquidGlass && state.backdropSource === 'desktop-vibrancy'

  return (
    <div className="flex flex-col gap-3">
      <div ref={capsuleHostRef} data-opc-glass-host="" className="relative">
        <ToggleGroup
          type="single"
          variant="segmented-card"
          value={state.visualTheme}
          onValueChange={handleThemeChange}
          aria-label={t('opc.appearance.modeSwitchAria', 'Visual style mode')}
        >
          <ToggleGroupItem value="minimal" data-opc-glass-key="minimal">
            <span>{t('opc.appearance.modeMinimal', 'Minimal')}</span>
          </ToggleGroupItem>
          <ToggleGroupItem value="liquid-glass" data-opc-glass-key="liquid-glass">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="size-3.5 shrink-0" aria-hidden />
              <span>{t('opc.appearance.modeLiquidGlass', 'Liquid Glass')}</span>
            </span>
          </ToggleGroupItem>
        </ToggleGroup>
        <OpcGlassLens
          activeKey={state.visualTheme}
          hostRef={capsuleHostRef}
          orientation="horizontal"
          onSelectKey={handleThemeChange}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label variant="settings">
          {t('opc.appearance.presetsLabel', 'Optical backdrop presets')}
        </Label>
        <div className="grid grid-cols-2 gap-1.5">
          {OPC_GLASS_WALLPAPER_PRESETS.map((preset) => {
            const active = isLiquidGlass && state.backdropSource === preset.id
            return (
              <Button
                key={preset.id}
                type="button"
                variant={active ? 'outline-strong' : 'outline'}
                size="sm"
                className="w-full justify-start"
                data-opc-glass-preset={preset.id}
                aria-pressed={active}
                onClick={() => selectOpcGlassPreset(preset.id)}
              >
                <span
                  aria-hidden
                  className="size-3.5 shrink-0 rounded-full border border-border"
                  style={{ background: preset.swatchCss }}
                />
                <span className="min-w-0 flex-1 truncate text-left text-xs">
                  {presetLabel(preset.id, t)}
                </span>
              </Button>
            )
          })}
        </div>
        {isVibrancyActive ? (
          <p className="text-[11px] leading-snug text-muted-foreground">
            {t(
              'opc.appearance.vibrancyHint',
              'Live macOS desktop wallpaper pass-through with optical glass refraction.'
            )}
          </p>
        ) : null}
      </div>

      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          variant={isCustomActive ? 'outline-strong' : 'outline'}
          size="sm"
          className="min-w-0 flex-1 justify-start"
          disabled={picking}
          data-opc-pick-wallpaper=""
          onClick={() => void handlePickWallpaper()}
        >
          <ImagePlus className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          <span className="min-w-0 flex-1 truncate text-left text-xs">
            {state.customWallpaper
              ? state.customWallpaper.fileName
              : t('opc.appearance.customWallpaper', 'Custom local wallpaper…')}
          </span>
        </Button>
        {state.customWallpaper ? (
          <Button
            type="button"
            variant="ghost-muted"
            size="icon-xs"
            data-opc-clear-wallpaper=""
            aria-label={t('opc.appearance.clearCustomWallpaper', 'Clear custom wallpaper')}
            title={t('opc.appearance.clearCustomWallpaper', 'Clear custom wallpaper')}
            onClick={() => setOpcGlassCustomWallpaper(null)}
          >
            <X aria-hidden />
          </Button>
        ) : null}
      </div>
    </div>
  )
}
