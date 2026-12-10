// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { useRef } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import {
  getOpcLiquidGlassState,
  resetOpcLiquidGlassStoreForTests,
  setOpcVisualTheme
} from '@/lib/opc-liquid-glass-store'
import { OpcAppearancePicker } from './OpcAppearancePicker'
import { OpcGlassLens } from './OpcGlassLens'
import {
  getActiveOpcGlassWebglContextCount,
  getMountedOpcGlassLensCount
} from './opc-glass-lens-webgl'

const liquidGlassCss = readFileSync(
  resolve(process.cwd(), 'src/renderer/src/assets/opc-liquid-glass.css'),
  'utf8'
)

function LensHostFixture({ id }: { id: string }): React.JSX.Element {
  const hostRef = useRef<HTMLDivElement | null>(null)
  return (
    <div ref={hostRef} data-opc-glass-host="" className="relative">
      <OpcGlassLens activeKey="a" hostRef={hostRef} orientation="horizontal" />
      <span data-opc-glass-key="a">{id}</span>
    </div>
  )
}

let loseContextMock = vi.fn()
let webglGetContextCalls = 0
let savedWindowApiDescriptor: PropertyDescriptor | undefined

function installMockPickWallpaper(pickMock: ReturnType<typeof vi.fn>): void {
  const existingApi = 'api' in window ? window.api : undefined
  const existingShell =
    existingApi && typeof existingApi === 'object' && 'shell' in existingApi
      ? existingApi.shell
      : {}
  Object.defineProperty(window, 'api', {
    configurable: true,
    writable: true,
    value: {
      ...(existingApi && typeof existingApi === 'object' ? existingApi : {}),
      shell: {
        ...(existingShell && typeof existingShell === 'object' ? existingShell : {}),
        pickWallpaperImage: pickMock
      }
    }
  })
}

function installMockWebgl2Context(): ReturnType<typeof vi.spyOn> {
  loseContextMock = vi.fn()
  webglGetContextCalls = 0
  return vi
    .spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockImplementation((contextId: string) => {
      if (contextId === 'webgl2') {
        webglGetContextCalls += 1
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: Test-only minimal WebGL2RenderingContext stub verifying single-context lifecycle.
        return {
          VERTEX_SHADER: 0x8b31,
          FRAGMENT_SHADER: 0x8b30,
          COMPILE_STATUS: 0x8b81,
          LINK_STATUS: 0x8b82,
          ARRAY_BUFFER: 0x8892,
          STATIC_DRAW: 0x88e4,
          TEXTURE_2D: 0x0de1,
          TEXTURE0: 0x84c0,
          RGBA: 0x1908,
          UNSIGNED_BYTE: 0x1401,
          LINEAR: 0x2601,
          LINEAR_MIPMAP_LINEAR: 0x2703,
          CLAMP_TO_EDGE: 0x812f,
          TEXTURE_WRAP_S: 0x2802,
          TEXTURE_WRAP_T: 0x2803,
          TEXTURE_MIN_FILTER: 0x2801,
          TEXTURE_MAG_FILTER: 0x2800,
          UNPACK_FLIP_Y_WEBGL: 0x9240,
          FLOAT: 0x1406,
          TRIANGLES: 0x0004,
          COLOR_BUFFER_BIT: 0x4000,
          createShader: () => ({}),
          shaderSource: () => {},
          compileShader: () => {},
          getShaderParameter: () => true,
          deleteShader: () => {},
          createProgram: () => ({}),
          attachShader: () => {},
          linkProgram: () => {},
          getProgramParameter: () => true,
          deleteProgram: () => {},
          createBuffer: () => ({}),
          bindBuffer: () => {},
          bufferData: () => {},
          deleteBuffer: () => {},
          createTexture: () => ({}),
          activeTexture: () => {},
          bindTexture: () => {},
          pixelStorei: () => {},
          texImage2D: () => {},
          texParameteri: () => {},
          generateMipmap: () => {},
          deleteTexture: () => {},
          getAttribLocation: () => 0,
          enableVertexAttribArray: () => {},
          vertexAttribPointer: () => {},
          getUniformLocation: () => ({}),
          viewport: () => {},
          useProgram: () => {},
          uniform1i: () => {},
          uniform1f: () => {},
          uniform2f: () => {},
          uniform3fv: () => {},
          uniform4f: () => {},
          clearColor: () => {},
          clear: () => {},
          drawArrays: () => {},
          getExtension: (name: string) =>
            name === 'WEBGL_lose_context' ? { loseContext: loseContextMock } : null
        } as unknown as WebGL2RenderingContext
      }
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: Minimal CanvasRenderingContext2D stub for happy-dom lens copy verification.
      return {
        setTransform: () => {},
        clearRect: () => {},
        fillRect: () => {},
        drawImage: () => {},
        createLinearGradient: () => ({ addColorStop: () => {} }),
        fillStyle: ''
      } as unknown as CanvasRenderingContext2D
    })
}

beforeEach(() => {
  resetOpcLiquidGlassStoreForTests()
  savedWindowApiDescriptor = Object.getOwnPropertyDescriptor(window, 'api')
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  resetOpcLiquidGlassStoreForTests()
  if (savedWindowApiDescriptor) {
    Object.defineProperty(window, 'api', savedWindowApiDescriptor)
  } else {
    Reflect.deleteProperty(window, 'api')
  }
})

describe('OpcLiquidGlassTheme & WebGL2 lens budget', () => {
  it('switches themes, picks aurora presets, and uploads/clears custom wallpaper without raw controls', async () => {
    const pickMock = vi.fn().mockResolvedValue({
      ok: true,
      dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      fileName: 'sunset-lake.png'
    })
    installMockPickWallpaper(pickMock)

    render(<OpcAppearancePicker />, { wrapper: TooltipProvider })

    expect(getOpcLiquidGlassState().visualTheme).toBe('minimal')

    fireEvent.click(screen.getByRole('radio', { name: /Liquid Glass/i }))
    expect(getOpcLiquidGlassState().visualTheme).toBe('liquid-glass')

    fireEvent.click(screen.getByRole('button', { name: /Sunset Coral/i }))
    expect(getOpcLiquidGlassState().backdropSource).toBe('sunset-coral')

    fireEvent.click(screen.getByRole('button', { name: /Custom local wallpaper/i }))
    await waitFor(() => expect(getOpcLiquidGlassState().backdropSource).toBe('custom'))
    expect(getOpcLiquidGlassState().customWallpaper?.fileName).toBe('sunset-lake.png')

    fireEvent.click(screen.getByRole('button', { name: 'Clear custom wallpaper' }))
    expect(getOpcLiquidGlassState().customWallpaper).toBeNull()
    expect(getOpcLiquidGlassState().backdropSource).toBe('aurora-violet')

    fireEvent.click(screen.getByRole('radio', { name: /Minimal/i }))
    expect(getOpcLiquidGlassState().visualTheme).toBe('minimal')
  })

  it('shares a single WebGL2 context across up to 3 focal lenses and disposes it when switching to minimal', async () => {
    installMockWebgl2Context()

    const { container } = render(
      <>
        <LensHostFixture id="rail" />
        <LensHostFixture id="header" />
        <LensHostFixture id="picker" />
      </>
    )

    expect(getMountedOpcGlassLensCount()).toBe(0)
    expect(getActiveOpcGlassWebglContextCount()).toBe(0)
    expect(container.querySelectorAll('[data-opc-glass-lens]').length).toBe(0)

    act(() => {
      setOpcVisualTheme('liquid-glass')
    })

    await waitFor(() => {
      expect(getMountedOpcGlassLensCount()).toBe(3)
      expect(getActiveOpcGlassWebglContextCount()).toBe(1)
      expect(webglGetContextCalls).toBe(1)
      expect(container.querySelectorAll('[data-opc-glass-lens]').length).toBe(3)
    })

    act(() => {
      setOpcVisualTheme('minimal')
    })

    await waitFor(() => {
      expect(getMountedOpcGlassLensCount()).toBe(0)
      expect(getActiveOpcGlassWebglContextCount()).toBe(0)
      expect(loseContextMock).toHaveBeenCalledTimes(1)
      expect(container.querySelectorAll('[data-opc-glass-lens]').length).toBe(0)
    })
  })

  it('enforces 3-layer separation: L1 backdrop-filter, reduced-transparency fallback, and zero blur in L2/terminal/diff', () => {
    expect(liquidGlassCss).toContain('backdrop-filter: blur(28px) saturate(185%);')
    expect(liquidGlassCss).toContain('@media (prefers-reduced-transparency: reduce)')
    expect(liquidGlassCss).toContain('[data-reduce-effects]')
    expect(liquidGlassCss).toContain('.xterm')
    expect(liquidGlassCss).toContain('.monaco-editor')
    expect(liquidGlassCss).toContain('.monaco-diff-editor')
    expect(liquidGlassCss).toContain('backdrop-filter: none !important;')
  })
})
