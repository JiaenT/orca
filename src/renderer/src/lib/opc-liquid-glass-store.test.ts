// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { OPC_GLASS_WALLPAPER_PRESETS } from './opc-liquid-glass-palettes'
import {
  getOpcLiquidGlassState,
  resetOpcLiquidGlassStoreForTests,
  selectOpcGlassPreset,
  setOpcGlassCustomWallpaper,
  setOpcVisualTheme,
  syncOpcLiquidGlassToDocument
} from './opc-liquid-glass-store'

beforeEach(() => {
  resetOpcLiquidGlassStoreForTests()
  syncOpcLiquidGlassToDocument(getOpcLiquidGlassState(), false)
})

afterEach(() => {
  resetOpcLiquidGlassStoreForTests()
  syncOpcLiquidGlassToDocument(getOpcLiquidGlassState(), false)
})

describe('opc-liquid-glass-store', () => {
  it('defaults to minimal with zero document wallpaper attributes or CSS variables', () => {
    const state = getOpcLiquidGlassState()
    expect(state).toEqual({
      visualTheme: 'minimal',
      backdropSource: 'aurora-violet',
      customWallpaper: null
    })
    expect(document.documentElement.dataset.opcVisualTheme).toBeUndefined()
    expect(document.documentElement.dataset.opcGlassSource).toBeUndefined()
    expect(document.documentElement.style.getPropertyValue('--opc-glass-wallpaper')).toBe('')
  })

  it('switches across all 4 aurora presets in Light and Dark mode and persists to localStorage', () => {
    for (const preset of OPC_GLASS_WALLPAPER_PRESETS) {
      selectOpcGlassPreset(preset.id)
      const current = getOpcLiquidGlassState()
      expect(current.visualTheme).toBe('liquid-glass')
      expect(current.backdropSource).toBe(preset.id)
      expect(localStorage.getItem('orca.opcVisualTheme')).toBe('liquid-glass')
      expect(localStorage.getItem('orca.opcGlassBackdropSource')).toBe(preset.id)

      syncOpcLiquidGlassToDocument(current, false)
      expect(document.documentElement.dataset.opcVisualTheme).toBe('liquid-glass')
      expect(document.documentElement.dataset.opcGlassSource).toBe(preset.id)
      expect(document.documentElement.style.getPropertyValue('--opc-glass-wallpaper')).toBe(
        preset.lightGradientCss
      )

      syncOpcLiquidGlassToDocument(current, true)
      expect(document.documentElement.style.getPropertyValue('--opc-glass-wallpaper')).toBe(
        preset.darkGradientCss
      )
    }
  })

  it('applies and clears custom local wallpaper while falling back cleanly to minimal', () => {
    setOpcGlassCustomWallpaper({
      dataUrl: 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4',
      fileName: 'aurora.webp'
    })
    const customState = getOpcLiquidGlassState()
    expect(customState.visualTheme).toBe('liquid-glass')
    expect(customState.backdropSource).toBe('custom')
    expect(customState.customWallpaper?.fileName).toBe('aurora.webp')

    syncOpcLiquidGlassToDocument(customState, false)
    expect(document.documentElement.dataset.opcGlassSource).toBe('custom')
    expect(document.documentElement.style.getPropertyValue('--opc-glass-wallpaper')).toContain(
      'data:image/webp;base64,'
    )

    setOpcGlassCustomWallpaper(null)
    const clearedState = getOpcLiquidGlassState()
    expect(clearedState.customWallpaper).toBeNull()
    expect(clearedState.backdropSource).toBe('aurora-violet')
    syncOpcLiquidGlassToDocument(clearedState, false)
    expect(document.documentElement.dataset.opcGlassSource).toBe('aurora-violet')

    setOpcVisualTheme('minimal')
    syncOpcLiquidGlassToDocument(getOpcLiquidGlassState(), false)
    expect(document.documentElement.dataset.opcVisualTheme).toBeUndefined()
    expect(document.documentElement.dataset.opcGlassSource).toBeUndefined()
    expect(document.documentElement.style.getPropertyValue('--opc-glass-wallpaper')).toBe('')
  })
})
