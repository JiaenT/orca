import { useEffect, useRef, type RefObject } from 'react'
import { useReduceVisualEffects } from '@/hooks/theme/use-reduce-visual-effects'
import { usePrefersReducedMotion } from '@/hooks/theme/usePrefersReducedMotion'
import { useOpcLiquidGlassState } from '@/lib/opc-liquid-glass-store'
import { useAppStore } from '@/store'
import {
  createOpcGlassLensController,
  type OpcGlassLensController
} from './opc-glass-lens-controller'

function OpcGlassLensCanvas({
  activeKey,
  hostRef,
  orientation,
  onSelectKey
}: {
  activeKey: string
  hostRef: RefObject<HTMLElement | null>
  orientation: 'horizontal' | 'vertical'
  onSelectKey?: (key: string) => void
}): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const reduceMotion = usePrefersReducedMotion()
  const activeKeyRef = useRef(activeKey)
  activeKeyRef.current = activeKey
  const onSelectKeyRef = useRef(onSelectKey)
  onSelectKeyRef.current = onSelectKey
  const controllerRef = useRef<OpcGlassLensController | null>(null)

  useEffect(() => {
    const host = hostRef.current
    const canvas = canvasRef.current
    if (!host || !canvas) {
      return
    }
    const controller = createOpcGlassLensController({
      host,
      canvas,
      orientation,
      reduceMotion,
      initialKey: activeKeyRef.current,
      getSelectCallback: () => onSelectKeyRef.current
    })
    controllerRef.current = controller
    return () => {
      controllerRef.current = null
      controller.dispose()
    }
  }, [hostRef, orientation, reduceMotion])

  useEffect(() => {
    controllerRef.current?.syncTarget(activeKey)
  }, [activeKey])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-opc-glass-lens=""
      className="pointer-events-none"
    />
  )
}

export function OpcGlassLens({
  activeKey,
  hostRef,
  orientation = 'horizontal',
  onSelectKey
}: {
  activeKey: string
  hostRef: RefObject<HTMLElement | null>
  orientation?: 'horizontal' | 'vertical'
  onSelectKey?: (key: string) => void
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
      onSelectKey={onSelectKey}
    />
  )
}
