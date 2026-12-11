// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { useRef, useState } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Button } from '@/components/ui/button'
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

function LensHostFixture({
  id,
  onSelect
}: {
  id: string
  onSelect?: (next: string) => void
}): React.JSX.Element {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const [active, setActive] = useState('a')
  const choose = (next: string): void => {
    setActive(next)
    onSelect?.(next)
  }
  return (
    <div ref={hostRef} data-opc-glass-host="" data-host-id={id} className="relative">
      <OpcGlassLens
        activeKey={active}
        hostRef={hostRef}
        orientation="horizontal"
        onSelectKey={choose}
      />
      <Button
        type="button"
        variant="ghost"
        size="xs"
        data-opc-glass-key="a"
        onClick={() => choose('a')}
      >
        {`${id}-A`}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="xs"
        data-opc-glass-key="b"
        onClick={() => choose('b')}
      >
        {`${id}-B`}
      </Button>
    </div>
  )
}

let loseContextMock = vi.fn()
let drawArraysMock = vi.fn()
let activeTexturesUsed: number[] = []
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
  drawArraysMock = vi.fn()
  activeTexturesUsed = []
  webglGetContextCalls = 0
  return vi
    .spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockImplementation((contextId: string) => {
      if (contextId === 'webgl2') {
        webglGetContextCalls += 1
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: Test-only minimal WebGL2RenderingContext stub verifying two-layer dual-texture and single-context lifecycle.
        return {
          VERTEX_SHADER: 0x8b31,
          FRAGMENT_SHADER: 0x8b30,
          COMPILE_STATUS: 0x8b81,
          LINK_STATUS: 0x8b82,
          ARRAY_BUFFER: 0x8892,
          STATIC_DRAW: 0x88e4,
          TEXTURE_2D: 0x0de1,
          TEXTURE0: 0x84c0,
          TEXTURE1: 0x84c1,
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
          UNPACK_PREMULTIPLY_ALPHA_WEBGL: 0x9241,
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
          activeTexture: (unit: number) => {
            activeTexturesUsed.push(unit)
          },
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
          drawArrays: drawArraysMock,
          getExtension: (name: string) =>
            name === 'WEBGL_lose_context' ? { loseContext: loseContextMock } : null
        } as unknown as WebGL2RenderingContext
      }
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: Minimal CanvasRenderingContext2D stub for happy-dom DOM rasterizer and lens copy verification.
      return {
        setTransform: () => {},
        clearRect: () => {},
        fillRect: () => {},
        drawImage: () => {},
        translate: () => {},
        save: () => {},
        restore: () => {},
        beginPath: () => {},
        roundRect: () => {},
        rect: () => {},
        fill: () => {},
        fillText: () => {},
        createLinearGradient: () => ({ addColorStop: () => {} }),
        fillStyle: '',
        font: '',
        textAlign: 'left',
        textBaseline: 'middle'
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

describe('OpcLiquidGlassTheme & WebGL2 two-layer optical lens', () => {
  it('switches themes, picks restrained optical presets, and uploads/clears custom wallpaper', async () => {
    const pickMock = vi.fn().mockResolvedValue({
      ok: true,
      dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      fileName: 'nordic-mist.png'
    })
    installMockPickWallpaper(pickMock)

    render(<OpcAppearancePicker />, { wrapper: TooltipProvider })

    expect(getOpcLiquidGlassState().visualTheme).toBe('minimal')

    fireEvent.click(screen.getByRole('radio', { name: /Liquid Glass/i }))
    expect(getOpcLiquidGlassState().visualTheme).toBe('liquid-glass')
    expect(screen.getByText(/Live macOS desktop wallpaper pass-through/i)).toBeDefined()

    fireEvent.click(screen.getByRole('button', { name: /Silver Mist/i }))
    expect(getOpcLiquidGlassState().backdropSource).toBe('silver-mist')

    fireEvent.click(screen.getByRole('button', { name: /Custom local wallpaper/i }))
    await waitFor(() => expect(getOpcLiquidGlassState().backdropSource).toBe('custom'))
    expect(getOpcLiquidGlassState().customWallpaper?.fileName).toBe('nordic-mist.png')

    fireEvent.click(screen.getByRole('button', { name: 'Clear custom wallpaper' }))
    expect(getOpcLiquidGlassState().customWallpaper).toBeNull()
    expect(getOpcLiquidGlassState().backdropSource).toBe('desktop-vibrancy')

    fireEvent.click(screen.getByRole('radio', { name: /Minimal/i }))
    expect(getOpcLiquidGlassState().visualTheme).toBe('minimal')
  })

  it('shares a single WebGL2 context without recompiling on switch, uploads uBack+uFront on drag, and disposes in minimal', async () => {
    installMockWebgl2Context()
    const onSelectSpy = vi.fn()

    const { container } = render(
      <>
        <LensHostFixture id="rail" onSelect={onSelectSpy} />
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

    // Provide layout boxes on the 'rail' host and test click-slide + two-layer WebGL2 upload.
    const railHost = container.querySelector('[data-host-id="rail"]')
    const btnA = railHost?.querySelector('[data-opc-glass-key="a"]')
    const btnB = railHost?.querySelector('[data-opc-glass-key="b"]')
    expect(railHost).not.toBeNull()
    expect(btnA).not.toBeNull()
    expect(btnB).not.toBeNull()
    if (
      railHost instanceof HTMLElement &&
      btnA instanceof HTMLElement &&
      btnB instanceof HTMLElement
    ) {
      vi.spyOn(railHost, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 128, 32))
      vi.spyOn(btnA, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 60, 32))
      vi.spyOn(btnB, 'getBoundingClientRect').mockReturnValue(new DOMRect(68, 0, 60, 32))
      fireEvent.click(btnB)
      await waitFor(() => expect(onSelectSpy).toHaveBeenCalledWith('b'))
      fireEvent.click(btnA)
      await waitFor(() => expect(onSelectSpy).toHaveBeenCalledWith('a'))
    }
    expect(webglGetContextCalls).toBe(1)
    expect(loseContextMock).not.toHaveBeenCalled()
    expect(drawArraysMock).toHaveBeenCalled()
    expect(activeTexturesUsed).toContain(0x84c0)
    expect(activeTexturesUsed).toContain(0x84c1)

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

  it('enforces top-layer OpcGlassLens refraction, 3-layer separation, reduced-transparency fallback, and zero blur in code/terminal', () => {
    expect(liquidGlassCss).toContain('backdrop-filter: blur(28px) saturate(145%);')
    expect(liquidGlassCss).toContain('z-index: 30;')
    expect(liquidGlassCss).toContain('@media (prefers-reduced-transparency: reduce)')
    expect(liquidGlassCss).toContain('[data-reduce-effects]')
    expect(liquidGlassCss).toContain('.xterm')
    expect(liquidGlassCss).toContain('.monaco-editor')
    expect(liquidGlassCss).toContain('.monaco-diff-editor')
    expect(liquidGlassCss).toContain('backdrop-filter: none !important;')
  })
})
