export type GlassSpring = {
  x: number
  v: number
}

export type GlassSpringConfig = {
  omega: number
  zeta: number
}

export const GLASS_TRAVEL_SPRING: GlassSpringConfig = { omega: 18, zeta: 0.72 }
export const GLASS_SWELL_X_SPRING: GlassSpringConfig = { omega: 17, zeta: 0.46 }
export const GLASS_SWELL_Y_SPRING: GlassSpringConfig = { omega: 13, zeta: 0.38 }
export const GLASS_LIGHT_SPRING: GlassSpringConfig = { omega: 20, zeta: 0.85 }

/** Exact analytical damped spring integrator matching Liquid Glass motion physics. */
export function stepGlassSpring(
  spring: GlassSpring,
  target: number,
  config: GlassSpringConfig,
  dt: number
): boolean {
  const { omega, zeta } = config
  const delta = spring.x - target
  if (zeta > 0.9995) {
    const b = spring.v + omega * delta
    const decay = Math.exp(-omega * dt)
    spring.x = target + (delta + b * dt) * decay
    spring.v = (spring.v - omega * b * dt) * decay
  } else {
    const wd = omega * Math.sqrt(1 - zeta * zeta)
    const b = (spring.v + zeta * omega * delta) / wd
    const decay = Math.exp(-zeta * omega * dt)
    const cos = Math.cos(wd * dt)
    const sin = Math.sin(wd * dt)
    const displaced = (delta * cos + b * sin) * decay
    spring.x = target + displaced
    spring.v = decay * wd * (b * cos - delta * sin) - zeta * omega * displaced
  }

  const settled =
    Math.abs(spring.x - target) < 5e-4 * Math.max(1, Math.abs(target)) && Math.abs(spring.v) < 0.005
  if (settled) {
    spring.x = target
    spring.v = 0
  }
  return !settled
}

export function clampGlassValue(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

export function computeLensTravelFactor(
  distanceFromTargetPx: number,
  speedPxPerSec: number,
  pressed: boolean
): number {
  const byDistance = clampGlassValue(distanceFromTargetPx / 28, 0, 1)
  const bySpeed = clampGlassValue(speedPxPerSec / 650, 0, 1)
  return pressed ? Math.max(0.65, byDistance, bySpeed) : Math.max(byDistance, bySpeed)
}
