import { useEffect, useRef, type RefObject } from 'react'
import { usePrefersReducedMotion } from '@/hooks/theme/usePrefersReducedMotion'
import { useReduceVisualEffects } from '@/hooks/theme/use-reduce-visual-effects'
import { getOpcGlassPreset } from '@/lib/opc-liquid-glass-palettes'
import { useOpcLiquidGlassState } from '@/lib/opc-liquid-glass-store'
import { useAppStore } from '@/store'
import {
  computeLensTravelFactor,
  GLASS_LIGHT_SPRING,
  GLASS_SWELL_X_SPRING,
  GLASS_SWELL_Y_SPRING,
  GLASS_TRAVEL_SPRING,
  stepGlassSpring,
  type GlassSpring
} from './opc-glass-lens-physics'
import { acquireOpcGlassRenderer, renderOpcGlassLensFrame } from './opc-glass-lens-webgl'

type MeasuredBox = {
  cx: number
  cy: number
  hw: number
  hh: number
  radius: number
  hostW: number
  hostH: number
}

function measureActiveBox(host: HTMLElement, activeKey: string): MeasuredBox | null {
  if (!activeKey) {
    return null
  }
  let target: HTMLElement | null = null
  for (const candidate of host.querySelectorAll<HTMLElement>('[data-opc-glass-key]')) {
    if (candidate.getAttribute('data-opc-glass-key') === activeKey) {
      target = candidate
      break
    }
  }
  if (!target) {
    return null
  }
  const hostRect = host.getBoundingClientRect()
  const rect = target.getBoundingClientRect()
  if (hostRect.width < 2 || hostRect.height < 2 || rect.width < 2 || rect.height < 2) {
    return null
  }
  const parsedRadius = Number.parseFloat(getComputedStyle(target).borderTopLeftRadius || '8')
  const hw = rect.width / 2
  const hh = rect.height / 2
  const radius = Number.isFinite(parsedRadius) ? Math.min(parsedRadius, hw, hh) : Math.min(8, hh)
  return {
    cx: rect.left - hostRect.left + hw,
    cy: rect.top - hostRect.top + hh,
    hw,
    hh,
    radius,
    hostW: hostRect.width,
    hostH: hostRect.height
  }
}

function OpcGlassLensCanvas({
  activeKey,
  hostRef,
  orientation,
  backdropSource
}: {
  activeKey: string
  hostRef: RefObject<HTMLElement | null>
  orientation: 'horizontal' | 'vertical'
  backdropSource: string
}): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const reduceMotion = usePrefersReducedMotion()

  const springsRef = useRef<{
    x: GlassSpring
    y: GlassSpring
    hw: GlassSpring
    hh: GlassSpring
    swellX: GlassSpring
    swellY: GlassSpring
    glow: GlassSpring
    initialized: boolean
    pointerX: number
    pointerY: number
    pointerInside: boolean
    pointerDown: boolean
  }>({
    x: { x: 0, v: 0 },
    y: { x: 0, v: 0 },
    hw: { x: 20, v: 0 },
    hh: { x: 14, v: 0 },
    swellX: { x: 1, v: 0 },
    swellY: { x: 1, v: 0 },
    glow: { x: 0, v: 0 },
    initialized: false,
    pointerX: 0,
    pointerY: 0,
    pointerInside: false,
    pointerDown: false
  })

  useEffect(() => {
    const host = hostRef.current
    const canvas = canvasRef.current
    if (!host || !canvas) {
      return
    }

    const renderer = acquireOpcGlassRenderer()
    if (renderer.ready) {
      host.dataset.opcGlassReady = 'true'
    }

    let rafId: number | null = null
    let lastTime = performance.now()
    let targetBox: MeasuredBox | null = measureActiveBox(host, activeKey)

    const syncTargetInstant = (box: MeasuredBox): void => {
      const s = springsRef.current
      s.x = { x: box.cx, v: 0 }
      s.y = { x: box.cy, v: 0 }
      s.hw = { x: box.hw, v: 0 }
      s.hh = { x: box.hh, v: 0 }
      s.swellX = { x: 1, v: 0 }
      s.swellY = { x: 1, v: 0 }
      s.initialized = true
    }

    const paintFrame = (): void => {
      const box = targetBox
      if (!box || !renderer.ready) {
        return
      }
      const s = springsRef.current
      const dark = document.documentElement.classList.contains('dark')
      const preset = getOpcGlassPreset(backdropSource === 'custom' ? null : backdropSource)
      const relX = s.pointerInside ? s.pointerX - s.x.x : 0
      const relY = s.pointerInside ? s.pointerY - s.y.x : -box.hh * 0.6
      const dirMag = Math.hypot(relX, relY) || 1
      const distFromTarget = Math.hypot(s.x.x - box.cx, s.y.x - box.cy)
      const speed = Math.hypot(s.x.v, s.y.v)
      const travelMix = computeLensTravelFactor(distFromTarget, speed, s.pointerDown)

      renderOpcGlassLensFrame(canvas, {
        width: box.hostW,
        height: box.hostH,
        dpr: window.devicePixelRatio || 1,
        dark,
        tintRgb: dark ? preset.lensTintRgb.dark : preset.lensTintRgb.light,
        lensCenterX: s.x.x,
        lensCenterY: s.y.x,
        lensHalfW: Math.max(4, s.hw.x),
        lensHalfH: Math.max(4, s.hh.x),
        lensRadius: box.radius,
        stretchX: s.swellX.x,
        stretchY: s.swellY.x,
        refract: 5 + travelMix * 9,
        lightDirX: relX / dirMag,
        lightDirY: relY / dirMag,
        lightMix: s.pointerInside ? 1 : 0,
        pointerGlow: s.glow.x * 0.14,
        pointerRelX: relX,
        pointerRelY: relY,
        travelFrostMix: 0.72 - travelMix * 0.48
      })
    }

    const tick = (now: number): void => {
      rafId = null
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000))
      lastTime = now

      const box = targetBox
      if (!box) {
        return
      }
      const s = springsRef.current
      if (!s.initialized || reduceMotion) {
        syncTargetInstant(box)
        paintFrame()
        return
      }

      const speed = Math.hypot(s.x.v, s.y.v)
      const dist = Math.hypot(s.x.x - box.cx, s.y.x - box.cy)
      const travelFactor = computeLensTravelFactor(dist, speed, s.pointerDown)
      const swellTargetW =
        orientation === 'horizontal' ? 1 + 0.12 * travelFactor : 1 + 0.08 * travelFactor
      const swellTargetH = 1 + 0.28 * travelFactor
      const glowTarget = s.pointerDown ? 1 : s.pointerInside ? 0.5 : 0

      const moving =
        stepGlassSpring(s.x, box.cx, GLASS_TRAVEL_SPRING, dt) ||
        stepGlassSpring(s.y, box.cy, GLASS_TRAVEL_SPRING, dt) ||
        stepGlassSpring(s.hw, box.hw, GLASS_TRAVEL_SPRING, dt) ||
        stepGlassSpring(s.hh, box.hh, GLASS_TRAVEL_SPRING, dt) ||
        stepGlassSpring(s.swellX, swellTargetW, GLASS_SWELL_X_SPRING, dt) ||
        stepGlassSpring(s.swellY, swellTargetH, GLASS_SWELL_Y_SPRING, dt) ||
        stepGlassSpring(s.glow, glowTarget, GLASS_LIGHT_SPRING, dt)

      paintFrame()
      if (moving) {
        rafId = window.requestAnimationFrame(tick)
      }
    }

    const schedule = (): void => {
      if (rafId === null) {
        lastTime = performance.now()
        rafId = window.requestAnimationFrame(tick)
      }
    }

    if (targetBox) {
      if (!springsRef.current.initialized || reduceMotion) {
        syncTargetInstant(targetBox)
      }
      paintFrame()
      schedule()
    }

    const updatePointer = (event: PointerEvent, inside: boolean, down?: boolean): void => {
      const rect = host.getBoundingClientRect()
      springsRef.current.pointerX = event.clientX - rect.left
      springsRef.current.pointerY = event.clientY - rect.top
      springsRef.current.pointerInside = inside
      if (down !== undefined) {
        springsRef.current.pointerDown = down
      }
      schedule()
    }

    const onPointerMove = (event: PointerEvent): void => updatePointer(event, true)
    const onPointerDown = (event: PointerEvent): void => updatePointer(event, true, true)
    const onPointerUp = (event: PointerEvent): void => updatePointer(event, true, false)
    const onPointerLeave = (): void => {
      springsRef.current.pointerInside = false
      springsRef.current.pointerDown = false
      schedule()
    }

    host.addEventListener('pointermove', onPointerMove)
    host.addEventListener('pointerdown', onPointerDown)
    host.addEventListener('pointerup', onPointerUp)
    host.addEventListener('pointerleave', onPointerLeave)

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            targetBox = measureActiveBox(host, activeKey)
            if (targetBox) {
              schedule()
            }
          })
        : null
    resizeObserver?.observe(host)

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId)
      }
      resizeObserver?.disconnect()
      host.removeEventListener('pointermove', onPointerMove)
      host.removeEventListener('pointerdown', onPointerDown)
      host.removeEventListener('pointerup', onPointerUp)
      host.removeEventListener('pointerleave', onPointerLeave)
      delete host.dataset.opcGlassReady
      renderer.release()
    }
  }, [activeKey, backdropSource, hostRef, orientation, reduceMotion])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-opc-glass-lens=""
      className="pointer-events-none absolute inset-0 size-full"
    />
  )
}

export function OpcGlassLens({
  activeKey,
  hostRef,
  orientation = 'horizontal'
}: {
  activeKey: string
  hostRef: RefObject<HTMLElement | null>
  orientation?: 'horizontal' | 'vertical'
}): React.JSX.Element | null {
  const glassState = useOpcLiquidGlassState()
  const reduceSetting = useAppStore((s) => s.settings?.reduceVisualEffects)
  const reduceEffects = useReduceVisualEffects(reduceSetting)

  if (glassState.visualTheme !== 'liquid-glass' || reduceEffects) {
    return null
  }

  return (
    <OpcGlassLensCanvas
      activeKey={activeKey}
      hostRef={hostRef}
      orientation={orientation}
      backdropSource={glassState.backdropSource}
    />
  )
}
