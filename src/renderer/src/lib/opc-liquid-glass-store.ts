import { useEffect, useSyncExternalStore } from 'react'
import {
  DEFAULT_OPC_GLASS_PRESET,
  compressWallpaperDataUrl,
  getOpcGlassPreset,
  isOpcGlassWallpaperPresetId,
  type OpcGlassBackdropSource,
  type OpcGlassWallpaperPresetId,
  type OpcVisualTheme
} from './opc-liquid-glass-palettes'

export { compressWallpaperDataUrl }

export type OpcCustomWallpaper = {
  dataUrl: string
  fileName: string
}

export type OpcLiquidGlassState = {
  visualTheme: OpcVisualTheme
  backdropSource: OpcGlassBackdropSource
  customWallpaper: OpcCustomWallpaper | null
}

const OPC_VISUAL_THEME_KEY = 'orca.opcVisualTheme'
const OPC_GLASS_SOURCE_KEY = 'orca.opcGlassBackdropSource'
const OPC_GLASS_CUSTOM_KEY = 'orca.opcGlassCustomWallpaper'

const DEFAULT_STATE: OpcLiquidGlassState = {
  visualTheme: 'minimal',
  backdropSource: DEFAULT_OPC_GLASS_PRESET,
  customWallpaper: null
}

function readStorage(key: string): string | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null
  } catch {
    return null
  }
}

function writeStorage(key: string, value: string | null): void {
  try {
    if (typeof localStorage === 'undefined') {
      return
    }
    if (value === null) {
      localStorage.removeItem(key)
    } else {
      localStorage.setItem(key, value)
    }
  } catch {
    // Ignore storage quota or sandbox restrictions cleanly.
  }
}

function readStoredCustomWallpaper(): OpcCustomWallpaper | null {
  const raw = readStorage(OPC_GLASS_CUSTOM_KEY)
  if (!raw) {
    return null
  }
  try {
    const parsed: unknown = JSON.parse(raw)
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'dataUrl' in parsed &&
      'fileName' in parsed &&
      typeof parsed.dataUrl === 'string' &&
      parsed.dataUrl.startsWith('data:image/') &&
      typeof parsed.fileName === 'string' &&
      parsed.fileName.length > 0
    ) {
      return { dataUrl: parsed.dataUrl, fileName: parsed.fileName }
    }
  } catch {
    // Malformed cached wallpaper falls back to built-in preset.
  }
  return null
}

function readStoredState(): OpcLiquidGlassState {
  const visualTheme: OpcVisualTheme =
    readStorage(OPC_VISUAL_THEME_KEY) === 'liquid-glass' ? 'liquid-glass' : 'minimal'
  const rawSource = readStorage(OPC_GLASS_SOURCE_KEY)
  const customWallpaper = readStoredCustomWallpaper()
  let backdropSource: OpcGlassBackdropSource = DEFAULT_OPC_GLASS_PRESET
  if (rawSource === 'custom' && customWallpaper) {
    backdropSource = 'custom'
  } else if (rawSource && isOpcGlassWallpaperPresetId(rawSource)) {
    backdropSource = rawSource
  }
  return { visualTheme, backdropSource, customWallpaper }
}

let currentState: OpcLiquidGlassState = readStoredState()
const listeners = new Set<() => void>()

function emitChange(): void {
  for (const listener of listeners) {
    listener()
  }
}

function commitState(next: OpcLiquidGlassState): void {
  currentState = next
  writeStorage(OPC_VISUAL_THEME_KEY, next.visualTheme)
  writeStorage(OPC_GLASS_SOURCE_KEY, next.backdropSource)
  writeStorage(
    OPC_GLASS_CUSTOM_KEY,
    next.customWallpaper ? JSON.stringify(next.customWallpaper) : null
  )
  emitChange()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getOpcLiquidGlassState(): OpcLiquidGlassState {
  return currentState
}

export function useOpcLiquidGlassState(): OpcLiquidGlassState {
  return useSyncExternalStore(subscribe, getOpcLiquidGlassState, getOpcLiquidGlassState)
}

export function setOpcVisualTheme(visualTheme: OpcVisualTheme): void {
  if (currentState.visualTheme === visualTheme) {
    return
  }
  commitState({ ...currentState, visualTheme })
}

export function selectOpcGlassPreset(presetId: OpcGlassWallpaperPresetId): void {
  commitState({
    ...currentState,
    visualTheme: 'liquid-glass',
    backdropSource: presetId
  })
}

export function setOpcGlassCustomWallpaper(customWallpaper: OpcCustomWallpaper | null): void {
  if (!customWallpaper) {
    commitState({
      ...currentState,
      customWallpaper: null,
      backdropSource:
        currentState.backdropSource === 'custom'
          ? DEFAULT_OPC_GLASS_PRESET
          : currentState.backdropSource
    })
    return
  }
  commitState({
    visualTheme: 'liquid-glass',
    backdropSource: 'custom',
    customWallpaper
  })
}

export function resetOpcLiquidGlassStoreForTests(): void {
  currentState = DEFAULT_STATE
  lastVibrancySent = null
  writeStorage(OPC_VISUAL_THEME_KEY, null)
  writeStorage(OPC_GLASS_SOURCE_KEY, null)
  writeStorage(OPC_GLASS_CUSTOM_KEY, null)
  emitChange()
}

let lastVibrancySent: string | null = null

export function isNativeMacDesktopVibrancyAvailable(): boolean {
  if (typeof window === 'undefined') {
    return false
  }
  try {
    return (
      window.api?.platform?.get?.()?.platform === 'darwin' &&
      typeof window.api?.app?.setLiquidGlassVibrancy === 'function'
    )
  } catch {
    return false
  }
}

function syncNativeMacVibrancy(active: boolean, dark: boolean): void {
  if (!isNativeMacDesktopVibrancyAvailable()) {
    return
  }
  const key = `${String(active)}:${String(dark)}`
  if (lastVibrancySent === key) {
    return
  }
  const setVibrancy = window.api?.app?.setLiquidGlassVibrancy
  if (typeof setVibrancy !== 'function') {
    return
  }
  lastVibrancySent = key
  void setVibrancy(active, dark).catch(() => {
    if (lastVibrancySent === key) {
      lastVibrancySent = null
    }
  })
}

export function syncOpcLiquidGlassToDocument(
  state: OpcLiquidGlassState,
  dark: boolean,
  root: HTMLElement = document.documentElement
): void {
  if (state.visualTheme !== 'liquid-glass') {
    delete root.dataset.opcVisualTheme
    delete root.dataset.opcGlassSource
    delete root.dataset.opcDesktopVibrancy
    root.style.removeProperty('--opc-glass-wallpaper')
    syncNativeMacVibrancy(false, dark)
    return
  }

  const effectiveSource: OpcGlassBackdropSource =
    state.backdropSource === 'custom' && state.customWallpaper?.dataUrl
      ? 'custom'
      : state.backdropSource === 'custom'
        ? DEFAULT_OPC_GLASS_PRESET
        : state.backdropSource

  root.dataset.opcVisualTheme = 'liquid-glass'
  root.dataset.opcGlassSource = effectiveSource

  if (effectiveSource === 'desktop-vibrancy' && isNativeMacDesktopVibrancyAvailable()) {
    root.dataset.opcDesktopVibrancy = 'true'
    root.style.removeProperty('--opc-glass-wallpaper')
    syncNativeMacVibrancy(true, dark)
    return
  }

  delete root.dataset.opcDesktopVibrancy
  syncNativeMacVibrancy(false, dark)

  if (effectiveSource === 'custom' && state.customWallpaper) {
    root.style.setProperty(
      '--opc-glass-wallpaper',
      `url(${JSON.stringify(state.customWallpaper.dataUrl)})`
    )
    return
  }

  const preset = getOpcGlassPreset(effectiveSource)
  root.style.setProperty(
    '--opc-glass-wallpaper',
    dark ? preset.darkGradientCss : preset.lightGradientCss
  )
}

export function useOpcLiquidGlassDocumentSync(dark: boolean): void {
  const state = useOpcLiquidGlassState()
  useEffect(() => {
    syncOpcLiquidGlassToDocument(state, dark)
  }, [state, dark])
}
