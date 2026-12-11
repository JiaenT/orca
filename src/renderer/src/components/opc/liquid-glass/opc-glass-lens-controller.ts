import { measureHostOptions, type MeasuredLensOption } from './opc-glass-dom-raster'
import {
  clearHostLensOverlay,
  createInitialLensState,
  paintControllerFrame,
  snapLensStateToBox,
  stepControllerSprings
} from './opc-glass-lens-painter'
import { findNearestLensOption } from './opc-glass-lens-physics'
import { acquireOpcGlassRenderer } from './opc-glass-lens-webgl'

const HOLD_DELAY_MS = 105
const DRAG_THRESHOLD_PX = 4

export type OpcGlassLensController = {
  syncTarget: (nextKey: string) => void
  dispose: () => void
}

function resolveOption(
  options: readonly MeasuredLensOption[],
  activeKey: string
): MeasuredLensOption | null {
  return options.find((opt) => opt.key === activeKey) ?? null
}

export function createOpcGlassLensController({
  host,
  canvas,
  orientation,
  reduceMotion,
  initialKey,
  getSelectCallback
}: {
  host: HTMLElement
  canvas: HTMLCanvasElement
  orientation: 'horizontal' | 'vertical'
  reduceMotion: boolean
  initialKey: string
  getSelectCallback: () => ((key: string) => void) | undefined
}): OpcGlassLensController {
  const renderer = acquireOpcGlassRenderer()
  const backCanvas = document.createElement('canvas')
  const frontCanvas = document.createElement('canvas')
  const s = createInitialLensState()

  let currentKey = initialKey
  let rafId: number | null = null
  let holdTimer: number | null = null
  let lastTime = performance.now()
  let options = measureHostOptions(host)
  let targetBox = resolveOption(options, currentKey)
  let rasterDirty = true
  let suppressNextClick = false

  const clearOverlay = (): void => clearHostLensOverlay(host, canvas)

  const clearHoldTimer = (): void => {
    if (holdTimer !== null) {
      window.clearTimeout(holdTimer)
      holdTimer = null
    }
  }

  const drawCurrentFrame = (visible: boolean): void => {
    const box = targetBox
    if (!box || !renderer.ready) {
      return
    }
    if (!visible && s.clearMix.x < 0.02 && !s.pointerDown) {
      clearOverlay()
      return
    }
    paintControllerFrame({
      host,
      canvas,
      backCanvas,
      frontCanvas,
      box,
      s,
      currentKey,
      rasterDirty,
      onRasterized: () => {
        rasterDirty = false
      },
      onAsyncAssetLoad: () => {
        rasterDirty = true
        schedule()
      }
    })
  }

  const tick = (now: number): void => {
    rafId = null
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000))
    lastTime = now
    const box = targetBox
    if (!box) {
      clearOverlay()
      return
    }
    if (!s.initialized || reduceMotion) {
      snapLensStateToBox(s, box)
      clearOverlay()
      return
    }

    const { moving, open } = stepControllerSprings({ s, box, options, orientation, dt })
    drawCurrentFrame(moving || open)
    if (moving) {
      rafId = window.requestAnimationFrame(tick)
    } else if (!open) {
      clearOverlay()
    }
  }

  const schedule = (): void => {
    if (rafId === null) {
      lastTime = performance.now()
      rafId = window.requestAnimationFrame(tick)
    }
  }

  const syncTarget = (nextKey: string): void => {
    currentKey = nextKey
    options = measureHostOptions(host)
    targetBox = resolveOption(options, nextKey)
    rasterDirty = true
    if (!targetBox) {
      clearOverlay()
      return
    }
    const keyChanged = s.prevKey !== '' && s.prevKey !== nextKey
    s.prevKey = nextKey
    if (!s.initialized || reduceMotion) {
      snapLensStateToBox(s, targetBox)
      clearOverlay()
    } else if (keyChanged || s.dragging || s.pointerDown) {
      s.clearMix = { x: Math.max(s.clearMix.x, 0.88), v: s.clearMix.v }
      drawCurrentFrame(true)
      schedule()
    }
  }

  const toLocal = (event: PointerEvent): { x: number; y: number } => {
    const rect = host.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }

  const onWindowMove = (event: PointerEvent): void => {
    if (event.pointerId !== s.finger) {
      return
    }
    const pos = toLocal(event)
    s.pointerX = pos.x
    s.pointerY = pos.y
    s.pointerInside = true
    const delta =
      orientation === 'horizontal' ? Math.abs(pos.x - s.downX) : Math.abs(pos.y - s.downY)
    if (delta > DRAG_THRESHOLD_PX) {
      clearHoldTimer()
      s.dragging = true
      rasterDirty = true
    }
    schedule()
  }

  const onWindowUp = (event: PointerEvent): void => {
    if (event.pointerId !== s.finger) {
      return
    }
    const wasDragging = s.dragging
    s.finger = -1
    s.pointerDown = false
    s.dragging = false
    clearHoldTimer()
    window.removeEventListener('pointermove', onWindowMove)
    window.removeEventListener('pointerup', onWindowUp)
    window.removeEventListener('pointercancel', onWindowUp)

    if (wasDragging && event.type === 'pointerup') {
      suppressNextClick = true
      window.setTimeout(() => {
        suppressNextClick = false
      }, 60)
      const near = findNearestLensOption(s.x.x, s.y.x, options)
      if (near && near.key !== currentKey) {
        targetBox = near
        const cb = getSelectCallback()
        if (cb) {
          cb(near.key)
        } else {
          near.el.click()
        }
      }
    }
    schedule()
  }

  const onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0 || s.finger !== -1 || reduceMotion) {
      return
    }
    const targetEl =
      event.target instanceof Element ? event.target.closest('[data-opc-glass-key]') : null
    if (!targetEl) {
      return
    }
    options = measureHostOptions(host)
    const pos = toLocal(event)
    s.finger = event.pointerId
    s.pointerDown = true
    s.pointerInside = true
    s.pointerX = pos.x
    s.pointerY = pos.y
    s.downX = pos.x
    s.downY = pos.y
    s.dragging = false
    rasterDirty = true
    if (targetEl.getAttribute('data-opc-glass-key') === currentKey) {
      schedule()
    } else {
      holdTimer = window.setTimeout(() => {
        holdTimer = null
        if (s.pointerDown) {
          s.dragging = true
          schedule()
        }
      }, HOLD_DELAY_MS)
    }
    window.addEventListener('pointermove', onWindowMove)
    window.addEventListener('pointerup', onWindowUp)
    window.addEventListener('pointercancel', onWindowUp)
  }

  const onHostMove = (event: PointerEvent): void => {
    const pos = toLocal(event)
    s.pointerX = pos.x
    s.pointerY = pos.y
    s.pointerInside = true
    if (s.pointerDown || s.dragging) {
      schedule()
    }
  }

  const onHostLeave = (): void => {
    s.pointerInside = false
  }

  const onCaptureClick = (event: MouseEvent): void => {
    if (suppressNextClick) {
      suppressNextClick = false
      event.preventDefault()
      event.stopPropagation()
    }
  }

  syncTarget(initialKey)
  host.addEventListener('pointerdown', onPointerDown)
  host.addEventListener('pointermove', onHostMove)
  host.addEventListener('pointerleave', onHostLeave)
  host.addEventListener('click', onCaptureClick, { capture: true })

  const resizeObserver =
    typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          options = measureHostOptions(host)
          targetBox = resolveOption(options, currentKey)
          rasterDirty = true
          if (targetBox && s.initialized && !s.dragging) {
            schedule()
          }
        })
      : null
  resizeObserver?.observe(host)

  return {
    syncTarget,
    dispose: () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId)
      }
      if (holdTimer !== null) {
        window.clearTimeout(holdTimer)
      }
      resizeObserver?.disconnect()
      host.removeEventListener('pointerdown', onPointerDown)
      host.removeEventListener('pointermove', onHostMove)
      host.removeEventListener('pointerleave', onHostLeave)
      host.removeEventListener('click', onCaptureClick, { capture: true })
      window.removeEventListener('pointermove', onWindowMove)
      window.removeEventListener('pointerup', onWindowUp)
      window.removeEventListener('pointercancel', onWindowUp)
      clearOverlay()
      renderer.release()
    }
  }
}
