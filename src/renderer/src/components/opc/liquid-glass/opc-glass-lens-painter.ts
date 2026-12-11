import {
  OPC_GLASS_PAD_BOTTOM,
  OPC_GLASS_PAD_TOP,
  OPC_GLASS_PAD_X,
  rasterizeOpcGlassHost,
  type MeasuredLensOption
} from './opc-glass-dom-raster'
import {
  clampPointerInsideOptions,
  findNearestLensOption,
  GLASS_DRAG_SPRING,
  GLASS_LIGHT_SPRING,
  GLASS_PRESS_SPRING,
  GLASS_SWELL_X_SPRING,
  GLASS_SWELL_Y_SPRING,
  GLASS_TRAVEL_SPRING,
  stepGlassSpring,
  type GlassSpring
} from './opc-glass-lens-physics'
import { renderOpcGlassLensFrame } from './opc-glass-lens-webgl'

export type LensSpringState = {
  x: GlassSpring
  y: GlassSpring
  hw: GlassSpring
  hh: GlassSpring
  r: GlassSpring
  swellX: GlassSpring
  swellY: GlassSpring
  clearMix: GlassSpring
  glow: GlassSpring
  initialized: boolean
  prevKey: string
  pointerX: number
  pointerY: number
  pointerInside: boolean
  pointerDown: boolean
  dragging: boolean
  finger: number
  downX: number
  downY: number
}

export function createInitialLensState(): LensSpringState {
  return {
    x: { x: 0, v: 0 },
    y: { x: 0, v: 0 },
    hw: { x: 20, v: 0 },
    hh: { x: 14, v: 0 },
    r: { x: 8, v: 0 },
    swellX: { x: 1, v: 0 },
    swellY: { x: 1, v: 0 },
    clearMix: { x: 0, v: 0 },
    glow: { x: 0, v: 0 },
    initialized: false,
    prevKey: '',
    pointerX: 0,
    pointerY: 0,
    pointerInside: false,
    pointerDown: false,
    dragging: false,
    finger: -1,
    downX: 0,
    downY: 0
  }
}

export function snapLensStateToBox(s: LensSpringState, box: MeasuredLensOption): void {
  s.x = { x: box.cx, v: 0 }
  s.y = { x: box.cy, v: 0 }
  s.hw = { x: box.hw, v: 0 }
  s.hh = { x: box.hh, v: 0 }
  s.r = { x: box.radius, v: 0 }
  s.swellX = { x: 1, v: 0 }
  s.swellY = { x: 1, v: 0 }
  s.clearMix = { x: 0, v: 0 }
  s.initialized = true
}

export function stepControllerSprings({
  s,
  box,
  options,
  orientation,
  dt
}: {
  s: LensSpringState
  box: MeasuredLensOption
  options: readonly MeasuredLensOption[]
  orientation: 'horizontal' | 'vertical'
  dt: number
}): { moving: boolean; open: boolean } {
  let aimX = box.cx
  let aimY = box.cy
  let aimHw = box.hw
  let aimHh = box.hh
  let aimR = box.radius
  if (s.dragging) {
    const clamped = clampPointerInsideOptions(s.pointerX, s.pointerY, options)
    aimX = clamped.cx
    aimY = clamped.cy
    const near = findNearestLensOption(aimX, aimY, options)
    if (near) {
      aimHw = near.hw
      aimHh = near.hh
      aimR = near.radius
    }
  }

  const traveling = Math.hypot(s.x.x - aimX, s.y.x - aimY) > 0.6 || Math.hypot(s.x.v, s.y.v) > 8
  const open = s.pointerDown || s.dragging || traveling
  const posSpring = s.dragging ? GLASS_DRAG_SPRING : GLASS_TRAVEL_SPRING
  const swellW = open ? (orientation === 'horizontal' ? 1.12 : 1.07) : 1
  const swellH = open ? (orientation === 'horizontal' ? 1.32 : 1.18) : 1

  const mX = stepGlassSpring(s.x, aimX, posSpring, dt)
  const mY = stepGlassSpring(s.y, aimY, posSpring, dt)
  const mHw = stepGlassSpring(s.hw, aimHw, GLASS_TRAVEL_SPRING, dt)
  const mHh = stepGlassSpring(s.hh, aimHh, GLASS_TRAVEL_SPRING, dt)
  const mR = stepGlassSpring(s.r, aimR, GLASS_TRAVEL_SPRING, dt)
  const mSx = stepGlassSpring(s.swellX, swellW, GLASS_SWELL_X_SPRING, dt)
  const mSy = stepGlassSpring(s.swellY, swellH, GLASS_SWELL_Y_SPRING, dt)
  const mCl = stepGlassSpring(s.clearMix, open ? 1 : 0, GLASS_PRESS_SPRING, dt)
  const mGl = stepGlassSpring(s.glow, open ? 1 : s.pointerInside ? 0.45 : 0, GLASS_LIGHT_SPRING, dt)
  return {
    moving: mX || mY || mHw || mHh || mR || mSx || mSy || mCl || mGl,
    open
  }
}

export function clearHostLensOverlay(host: HTMLElement, canvas: HTMLCanvasElement): void {
  delete host.dataset.opcGlassMoving
  delete host.dataset.opcGlassTraveling
  try {
    canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height)
  } catch {
    // Ignore headless canvas restrictions cleanly.
  }
}

export function paintControllerFrame({
  host,
  canvas,
  backCanvas,
  frontCanvas,
  box,
  s,
  currentKey,
  rasterDirty,
  onRasterized,
  onAsyncAssetLoad
}: {
  host: HTMLElement
  canvas: HTMLCanvasElement
  backCanvas: HTMLCanvasElement
  frontCanvas: HTMLCanvasElement
  box: MeasuredLensOption
  s: LensSpringState
  currentKey: string
  rasterDirty: boolean
  onRasterized: () => void
  onAsyncAssetLoad: () => void
}): void {
  const hostW = Math.max(2, host.offsetWidth || Math.round(host.getBoundingClientRect().width))
  const hostH = Math.max(2, host.offsetHeight || Math.round(host.getBoundingClientRect().height))
  const canvasW = hostW + OPC_GLASS_PAD_X * 2
  const canvasH = hostH + OPC_GLASS_PAD_TOP + OPC_GLASS_PAD_BOTTOM
  canvas.style.left = `-${OPC_GLASS_PAD_X}px`
  canvas.style.top = `-${OPC_GLASS_PAD_TOP}px`
  canvas.style.width = `${canvasW}px`
  canvas.style.height = `${canvasH}px`

  const dpr = window.devicePixelRatio || 1
  const scale = Math.max(1, Math.min(dpr, 2))
  const dark = document.documentElement.classList.contains('dark')
  if (rasterDirty) {
    onRasterized()
    rasterizeOpcGlassHost({
      host,
      backCanvas,
      frontCanvas,
      hostWidth: hostW,
      hostHeight: hostH,
      canvasWidth: canvasW,
      canvasHeight: canvasH,
      scale,
      dark,
      activeKey: currentKey,
      onAsyncAssetLoad
    })
  }

  const clear = Math.max(0, Math.min(1, s.clearMix.x))
  const relX = s.pointerInside ? s.pointerX - s.x.x : 0
  const relY = s.pointerInside ? s.pointerY - s.y.x : -box.hh * 0.65
  const dirMag = Math.hypot(relX, relY) || 1
  host.dataset.opcGlassMoving = 'true'
  if (clear > 0.25) {
    host.dataset.opcGlassTraveling = 'true'
  } else {
    delete host.dataset.opcGlassTraveling
  }

  renderOpcGlassLensFrame(canvas, {
    width: canvasW,
    height: canvasH,
    dpr,
    dark,
    backCanvas,
    frontCanvas,
    lensCenterX: OPC_GLASS_PAD_X + s.x.x,
    lensCenterY: OPC_GLASS_PAD_TOP + s.y.x,
    lensHalfW: Math.max(4, s.hw.x),
    lensHalfH: Math.max(4, s.hh.x),
    lensRadius: Math.min(s.r.x * Math.max(s.swellX.x, s.swellY.x), s.hw.x, s.hh.x),
    stretchX: s.swellX.x,
    stretchY: s.swellY.x,
    refract: (2 + 16 * clear) * clear,
    mag: 0.14 * clear,
    disp: 0.44 * clear,
    lightDirX: relX / dirMag,
    lightDirY: relY / dirMag,
    lightMix: s.pointerInside ? 1 : 0,
    pointerGlow: s.glow.x * 0.12,
    pointerRelX: relX,
    pointerRelY: relY,
    travelFrostMix: (1 - clear) * 0.72,
    fgHide: 1,
    shadowOpacity: (dark ? 0.24 : 0.09) * clear,
    shadowSoftness: 8 * (0.65 + 0.35 * clear),
    shadowOffset: 2.5 * (0.5 + 0.5 * clear)
  })
}
