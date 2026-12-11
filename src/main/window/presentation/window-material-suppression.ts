import type { BrowserWindow } from 'electron'
import type { WindowMaterial } from '../../../shared/app-lifecycle/windows/window-material'
import { MAC_BLUR_VIBRANCY } from './window-material-options'

const OPAQUE_WINDOW_BG_DARK = '#0a0a0a'
const OPAQUE_WINDOW_BG_LIGHT = '#ffffff'

const CLEAR = '#00000000'
const createdMaterials = new WeakMap<BrowserWindow, WindowMaterial>()
const liquidGlassVibrancyWindows = new WeakMap<BrowserWindow, boolean>()

export function rememberWindowMaterial(window: BrowserWindow, material: WindowMaterial): void {
  createdMaterials.set(window, material)
}

/** Drops macOS vibrancy while an opaque theme image covers it (#8482); `transparent` and Windows acrylic stay. */
export function setWindowMaterialSuppressed(window: BrowserWindow, suppressed: boolean): void {
  if (
    process.platform === 'darwin' &&
    createdMaterials.get(window) === 'blur' &&
    liquidGlassVibrancyWindows.get(window) !== true &&
    !window.isDestroyed()
  ) {
    window.setVibrancy(suppressed ? null : MAC_BLUR_VIBRANCY)
  }
}

/** Live toggles macOS `under-window` vibrancy for OPC Liquid Glass without requiring a restart. */
export function setLiquidGlassVibrancy(
  window: BrowserWindow,
  active: boolean,
  dark: boolean
): void {
  if (process.platform !== 'darwin' || window.isDestroyed()) {
    return
  }
  liquidGlassVibrancyWindows.set(window, active)
  if (active) {
    window.setBackgroundColor(CLEAR)
    window.setVibrancy(MAC_BLUR_VIBRANCY)
    return
  }
  const baseMaterial = createdMaterials.get(window) ?? 'off'
  if (baseMaterial === 'blur') {
    window.setBackgroundColor(CLEAR)
    window.setVibrancy(MAC_BLUR_VIBRANCY)
    return
  }
  if (baseMaterial === 'translucent') {
    window.setVibrancy(null)
    window.setBackgroundColor(CLEAR)
    return
  }
  window.setVibrancy(null)
  window.setBackgroundColor(dark ? OPAQUE_WINDOW_BG_DARK : OPAQUE_WINDOW_BG_LIGHT)
}
