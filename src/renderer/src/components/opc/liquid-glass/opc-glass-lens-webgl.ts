import type { OpcGlassRgb } from '@/lib/opc-liquid-glass-palettes'
import {
  OPC_GLASS_FRAGMENT_SHADER,
  OPC_GLASS_QUAD,
  OPC_GLASS_UNIFORM_NAMES,
  OPC_GLASS_VERTEX_SHADER
} from './opc-glass-lens-shader'

export type OpcGlassLensFrameParams = {
  width: number
  height: number
  dpr: number
  dark: boolean
  tintRgb: readonly [OpcGlassRgb, OpcGlassRgb, OpcGlassRgb]
  lensCenterX: number
  lensCenterY: number
  lensHalfW: number
  lensHalfH: number
  lensRadius: number
  stretchX: number
  stretchY: number
  refract: number
  lightDirX: number
  lightDirY: number
  lightMix: number
  pointerGlow: number
  pointerRelX: number
  pointerRelY: number
  travelFrostMix: number
}

type SharedWebglState = {
  canvas: HTMLCanvasElement
  gl: WebGL2RenderingContext
  program: WebGLProgram
  buffer: WebGLBuffer
  backTex: WebGLTexture
  bgCanvas: HTMLCanvasElement
  bgCtx: CanvasRenderingContext2D
  u: Record<string, WebGLUniformLocation | null>
}

let sharedRenderer: SharedWebglState | null = null
let mountedLensCount = 0

function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const shader = gl.createShader(type)
  if (!shader) {
    return null
  }
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader)
    return null
  }
  return shader
}

function createSharedRenderer(): SharedWebglState | null {
  if (typeof document === 'undefined') {
    return null
  }
  const canvas = document.createElement('canvas')
  let gl: WebGL2RenderingContext | null = null
  try {
    gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false })
  } catch {
    return null
  }
  if (!gl) {
    return null
  }
  const vert = compileShader(gl, gl.VERTEX_SHADER, OPC_GLASS_VERTEX_SHADER)
  const frag = compileShader(gl, gl.FRAGMENT_SHADER, OPC_GLASS_FRAGMENT_SHADER)
  const program = vert && frag ? gl.createProgram() : null
  if (!vert || !frag || !program) {
    if (vert) {
      gl.deleteShader(vert)
    }
    if (frag) {
      gl.deleteShader(frag)
    }
    return null
  }
  gl.attachShader(program, vert)
  gl.attachShader(program, frag)
  gl.linkProgram(program)
  gl.deleteShader(vert)
  gl.deleteShader(frag)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program)
    return null
  }

  const buffer = gl.createBuffer()
  const backTex = gl.createTexture()
  const bgCanvas = document.createElement('canvas')
  let bgCtx: CanvasRenderingContext2D | null = null
  try {
    bgCtx = bgCanvas.getContext('2d')
  } catch {
    bgCtx = null
  }
  if (!buffer || !backTex || !bgCtx) {
    if (buffer) {
      gl.deleteBuffer(buffer)
    }
    if (backTex) {
      gl.deleteTexture(backTex)
    }
    gl.deleteProgram(program)
    return null
  }

  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, OPC_GLASS_QUAD, gl.STATIC_DRAW)
  const aPos = gl.getAttribLocation(program, 'aPos')
  const aUv = gl.getAttribLocation(program, 'aUv')
  if (aPos >= 0) {
    gl.enableVertexAttribArray(aPos)
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 16, 0)
  }
  if (aUv >= 0) {
    gl.enableVertexAttribArray(aUv)
    gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 16, 8)
  }

  const u: Record<string, WebGLUniformLocation | null> = {}
  for (const name of OPC_GLASS_UNIFORM_NAMES) {
    u[name] = gl.getUniformLocation(program, name)
  }

  return { canvas, gl, program, buffer, backTex, bgCanvas, bgCtx, u }
}

function destroySharedRenderer(): void {
  if (!sharedRenderer) {
    return
  }
  const { gl, program, buffer, backTex } = sharedRenderer
  gl.deleteTexture(backTex)
  gl.deleteBuffer(buffer)
  gl.deleteProgram(program)
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  sharedRenderer = null
}

export function getActiveOpcGlassWebglContextCount(): number {
  return sharedRenderer ? 1 : 0
}

export function getMountedOpcGlassLensCount(): number {
  return mountedLensCount
}

export function acquireOpcGlassRenderer(): {
  ready: boolean
  release: () => void
} {
  mountedLensCount += 1
  if (!sharedRenderer) {
    sharedRenderer = createSharedRenderer()
  }
  let released = false
  return {
    ready: sharedRenderer !== null,
    release: () => {
      if (released) {
        return
      }
      released = true
      mountedLensCount = Math.max(0, mountedLensCount - 1)
      if (mountedLensCount === 0) {
        destroySharedRenderer()
      }
    }
  }
}

function rgbCss(rgb: OpcGlassRgb, alpha: number): string {
  return `rgba(${Math.round(rgb[0] * 255)}, ${Math.round(rgb[1] * 255)}, ${Math.round(rgb[2] * 255)}, ${alpha})`
}

export function renderOpcGlassLensFrame(
  targetCanvas: HTMLCanvasElement,
  params: OpcGlassLensFrameParams
): void {
  const renderer = sharedRenderer
  if (!renderer || params.width < 2 || params.height < 2) {
    return
  }
  const { gl, program, backTex, bgCanvas, bgCtx, u } = renderer
  const scale = Math.max(1, Math.min(params.dpr, 2))
  const devW = Math.max(2, Math.round(params.width * scale))
  const devH = Math.max(2, Math.round(params.height * scale))

  if (renderer.canvas.width !== devW || renderer.canvas.height !== devH) {
    renderer.canvas.width = devW
    renderer.canvas.height = devH
  }
  if (bgCanvas.width !== devW || bgCanvas.height !== devH) {
    bgCanvas.width = devW
    bgCanvas.height = devH
  }
  if (targetCanvas.width !== devW || targetCanvas.height !== devH) {
    targetCanvas.width = devW
    targetCanvas.height = devH
  }

  let targetCtx: CanvasRenderingContext2D | null = null
  try {
    targetCtx = targetCanvas.getContext('2d')
  } catch {
    return
  }
  if (!targetCtx) {
    return
  }

  const [c0, c1, c2] = params.tintRgb
  bgCtx.setTransform(scale, 0, 0, scale, 0, 0)
  bgCtx.clearRect(0, 0, params.width, params.height)
  const grad = bgCtx.createLinearGradient(0, 0, params.width, params.height)
  grad.addColorStop(0, rgbCss(c0, params.dark ? 0.56 : 0.42))
  grad.addColorStop(0.5, rgbCss(c1, params.dark ? 0.52 : 0.38))
  grad.addColorStop(1, rgbCss(c2, params.dark ? 0.56 : 0.42))
  bgCtx.fillStyle = grad
  bgCtx.fillRect(0, 0, params.width, params.height)

  gl.viewport(0, 0, devW, devH)
  gl.useProgram(program)
  gl.activeTexture(gl.TEXTURE0)
  gl.bindTexture(gl.TEXTURE_2D, backTex)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bgCanvas)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.generateMipmap(gl.TEXTURE_2D)

  gl.uniform1i(u.uBack, 0)
  gl.uniform2f(u.uSize, params.width, params.height)
  gl.uniform1f(u.uUnit, 1)
  gl.uniform2f(u.uCenter, params.lensCenterX, params.lensCenterY)
  gl.uniform2f(u.uStretch, params.stretchX, params.stretchY)
  gl.uniform2f(u.uHalf, params.lensHalfW, params.lensHalfH)
  gl.uniform1f(u.uRadius, params.lensRadius)
  gl.uniform1f(u.uBevel, Math.min(14, Math.min(params.lensHalfW, params.lensHalfH) * 0.72))
  gl.uniform1f(u.uRefract, params.refract)
  gl.uniform2f(u.uShift, 0, 0)
  gl.uniform1f(u.uMag, 0.06)
  gl.uniform1f(u.uDisp, 0.22)
  gl.uniform1f(u.uBlurC, 0.35)
  gl.uniform1f(u.uBlurE, 1.8)
  gl.uniform1f(u.uBlurShift, 0.2)
  gl.uniform3fv(u.uSurface, params.dark ? [0.16, 0.17, 0.2] : [0.95, 0.96, 0.98])
  gl.uniform1f(u.uTopRefl, 0.38)
  gl.uniform3fv(u.uFrostCenter, params.dark ? [0.24, 0.26, 0.34] : [0.99, 0.99, 1])
  gl.uniform3fv(u.uFrostEdge, params.dark ? [0.18, 0.2, 0.28] : [0.91, 0.93, 0.98])
  gl.uniform1f(u.uFrost, params.travelFrostMix)
  gl.uniform1f(u.uInner, params.dark ? 0.16 : 0.1)
  gl.uniform2f(u.uLightDir, params.lightDirX, params.lightDirY)
  gl.uniform1f(u.uLightMix, params.lightMix)
  gl.uniform1f(u.uDevicePx, 1 / scale)
  gl.uniform1f(u.uRim, params.dark ? 0.65 : 0.72)
  gl.uniform1f(u.uCaustic, 0.12)
  gl.uniform4f(
    u.uLight,
    params.pointerRelX,
    params.pointerRelY,
    Math.max(params.lensHalfW * 1.4, 28),
    params.pointerGlow
  )
  gl.uniform1f(u.uLensOn, 1)
  gl.uniform1f(u.uShSoft, 10)
  gl.uniform1f(u.uShOff, 3)
  gl.uniform1f(u.uShOp, params.dark ? 0.42 : 0.22)

  gl.clearColor(0, 0, 0, 0)
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.drawArrays(gl.TRIANGLES, 0, 6)

  targetCtx.setTransform(1, 0, 0, 1, 0, 0)
  targetCtx.clearRect(0, 0, devW, devH)
  targetCtx.drawImage(renderer.canvas, 0, 0)
}
