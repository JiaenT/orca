import type { MeasuredLensOption } from './opc-glass-dom-raster'

export type GlassSpring = {
  x: number
  v: number
}

export type GlassSpringSpec = {
  stiffness: number
  damping: number
}

export const GLASS_TRAVEL_SPRING: GlassSpringSpec = {
  stiffness: 340,
  damping: 28
}

export const GLASS_DRAG_SPRING: GlassSpringSpec = {
  stiffness: 900,
  damping: 46
}

export const GLASS_SWELL_X_SPRING: GlassSpringSpec = {
  stiffness: 380,
  damping: 22
}

export const GLASS_SWELL_Y_SPRING: GlassSpringSpec = {
  stiffness: 330,
  damping: 19
}

export const GLASS_LIGHT_SPRING: GlassSpringSpec = {
  stiffness: 320,
  damping: 28
}

export const GLASS_PRESS_SPRING: GlassSpringSpec = {
  stiffness: 300,
  damping: 22
}

const FIXED_SUBSTEP = 1 / 240
const SETTLE_EPSILON = 0.004
const VELOCITY_EPSILON = 0.03

/**
 * Semi-implicit Euler spring integrator with sub-stepping so fast transitions stay
 * unconditionally stable and responsive at 60-120 Hz.
 * Returns `true` when still animating toward target, `false` once settled.
 */
export function stepGlassSpring(
  spring: GlassSpring,
  target: number,
  spec: GlassSpringSpec,
  dtSeconds: number
): boolean {
  const clampedDt = Math.min(0.05, Math.max(0.001, dtSeconds))
  const steps = Math.max(1, Math.ceil(clampedDt / FIXED_SUBSTEP))
  const h = clampedDt / steps

  for (let i = 0; i < steps; i += 1) {
    const accel = (target - spring.x) * spec.stiffness - spring.v * spec.damping
    spring.v += accel * h
    spring.x += spring.v * h
  }

  if (Math.abs(target - spring.x) < SETTLE_EPSILON && Math.abs(spring.v) < VELOCITY_EPSILON) {
    spring.x = target
    spring.v = 0
    return false
  }
  return true
}

export function computeLensTravelFactor(
  distanceFromTarget: number,
  velocity: number,
  pressed: boolean
): number {
  const distFactor = Math.min(1, distanceFromTarget / 24)
  const speedFactor = Math.min(1, Math.abs(velocity) / 420)
  return Math.max(pressed ? 1 : 0, distFactor, speedFactor)
}

export function clampPointerInsideOptions(
  x: number,
  y: number,
  options: readonly MeasuredLensOption[]
): { cx: number; cy: number } {
  if (options.length === 0) {
    return { cx: x, cy: y }
  }
  let minX = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  for (const item of options) {
    minX = Math.min(minX, item.cx)
    maxX = Math.max(maxX, item.cx)
    minY = Math.min(minY, item.cy)
    maxY = Math.max(maxY, item.cy)
  }
  return {
    cx: Math.max(minX, Math.min(maxX, x)),
    cy: Math.max(minY, Math.min(maxY, y))
  }
}

export function findNearestLensOption(
  x: number,
  y: number,
  options: readonly MeasuredLensOption[]
): MeasuredLensOption | null {
  let best: MeasuredLensOption | null = null
  let bestDist = Number.POSITIVE_INFINITY
  for (const item of options) {
    const d = Math.hypot(item.cx - x, item.cy - y)
    if (d < bestDist) {
      bestDist = d
      best = item
    }
  }
  return best
}
