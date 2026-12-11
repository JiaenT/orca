export type MeasuredLensOption = {
  key: string
  el: HTMLElement
  cx: number
  cy: number
  hw: number
  hh: number
  radius: number
  pill: boolean
}

export const OPC_GLASS_PAD_X = 16
export const OPC_GLASS_PAD_TOP = 16
export const OPC_GLASS_PAD_BOTTOM = 22

const SVG_CACHE_CAP = 96
const svgImageCache = new Map<string, HTMLImageElement | null>()

function resolveSvgImage(
  svg: SVGSVGElement,
  inkColor: string,
  onLoad?: () => void
): HTMLImageElement | null {
  if (typeof XMLSerializer === 'undefined' || typeof Image === 'undefined') {
    return null
  }
  const clone = svg.cloneNode(true)
  if (!(clone instanceof SVGElement)) {
    return null
  }
  const rect = svg.getBoundingClientRect()
  if (rect.width > 0 && rect.height > 0) {
    clone.setAttribute('width', String(rect.width))
    clone.setAttribute('height', String(rect.height))
  }
  clone.setAttribute('color', inkColor)
  let xml = new XMLSerializer().serializeToString(clone)
  if (!xml.includes('xmlns=')) {
    xml = xml.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')
  }
  xml = xml.replace(/currentColor/gi, inkColor)
  const key = `${inkColor}|${xml}`
  if (svgImageCache.has(key)) {
    return svgImageCache.get(key) ?? null
  }
  if (svgImageCache.size >= SVG_CACHE_CAP) {
    const oldest = svgImageCache.keys().next().value
    if (oldest !== undefined) {
      svgImageCache.delete(oldest)
    }
  }
  const img = new Image()
  svgImageCache.set(key, img)
  img.onload = () => onLoad?.()
  img.onerror = () => {
    svgImageCache.set(key, null)
  }
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`
  return img
}

function drawRoundedSurface(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string
): void {
  ctx.save()
  ctx.beginPath()
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r)
  } else {
    ctx.rect(x, y, w, h)
  }
  ctx.fillStyle = fill
  ctx.fill()
  ctx.restore()
}

function isHiddenNode(el: Element): boolean {
  if (el.hasAttribute('data-opc-glass-lens')) {
    return true
  }
  const style = getComputedStyle(el)
  return style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0'
}

export function measureHostOptions(host: HTMLElement): MeasuredLensOption[] {
  const hostRect = host.getBoundingClientRect()
  if (hostRect.width < 2 || hostRect.height < 2) {
    return []
  }
  const items: MeasuredLensOption[] = []
  for (const el of host.querySelectorAll<HTMLElement>('[data-opc-glass-key]')) {
    const key = el.getAttribute('data-opc-glass-key')
    if (!key) {
      continue
    }
    const rect = el.getBoundingClientRect()
    if (rect.width < 2 || rect.height < 2) {
      continue
    }
    const hw = rect.width / 2
    const hh = rect.height / 2
    const rawRadius = getComputedStyle(el).borderTopLeftRadius || ''
    const parsedRadius = Number.parseFloat(rawRadius)
    const pill =
      rawRadius.includes('%') || (Number.isFinite(parsedRadius) && parsedRadius >= hh * 0.9)
    const radius = pill
      ? Math.min(hw, hh)
      : Number.isFinite(parsedRadius)
        ? Math.min(parsedRadius, hw, hh)
        : Math.min(8, hw, hh)
    items.push({
      key,
      el,
      cx: rect.left - hostRect.left + hw,
      cy: rect.top - hostRect.top + hh,
      hw,
      hh,
      radius,
      pill
    })
  }
  return items
}

export function rasterizeOpcGlassHost({
  host,
  backCanvas,
  frontCanvas,
  hostWidth,
  hostHeight,
  canvasWidth,
  canvasHeight,
  scale,
  dark,
  activeKey,
  onAsyncAssetLoad
}: {
  host: HTMLElement
  backCanvas: HTMLCanvasElement
  frontCanvas: HTMLCanvasElement
  hostWidth: number
  hostHeight: number
  canvasWidth: number
  canvasHeight: number
  scale: number
  dark: boolean
  activeKey: string
  onAsyncAssetLoad?: () => void
}): void {
  const devW = Math.max(2, Math.round(canvasWidth * scale))
  const devH = Math.max(2, Math.round(canvasHeight * scale))
  if (backCanvas.width !== devW || backCanvas.height !== devH) {
    backCanvas.width = devW
    backCanvas.height = devH
  }
  if (frontCanvas.width !== devW || frontCanvas.height !== devH) {
    frontCanvas.width = devW
    frontCanvas.height = devH
  }

  let backCtx: CanvasRenderingContext2D | null = null
  let frontCtx: CanvasRenderingContext2D | null = null
  try {
    backCtx = backCanvas.getContext('2d')
    frontCtx = frontCanvas.getContext('2d')
  } catch {
    return
  }
  if (!backCtx || !frontCtx) {
    return
  }

  for (const ctx of [backCtx, frontCtx]) {
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    ctx.clearRect(0, 0, canvasWidth, canvasHeight)
    ctx.translate(OPC_GLASS_PAD_X, OPC_GLASS_PAD_TOP)
  }

  const hostRect = host.getBoundingClientRect()
  const trackFill = dark ? '#252830' : '#eaedf2'
  const trackRadius = Math.min(hostHeight / 2, 14)
  drawRoundedSurface(backCtx, 0, 0, hostWidth, hostHeight, trackRadius, trackFill)

  const backInk = dark ? 'rgba(235, 240, 248, 0.88)' : 'rgba(18, 22, 32, 0.82)'
  const frontInk = dark ? 'rgba(255, 255, 255, 0.98)' : 'rgba(10, 14, 22, 0.96)'
  const range = typeof document.createRange === 'function' ? document.createRange() : null
  const lang = host.closest('[lang]')?.getAttribute('lang') || undefined

  const paintNode = (node: Node, isActiveOption: boolean): void => {
    if (node instanceof Element) {
      if (isHiddenNode(node)) {
        return
      }
      if (node instanceof SVGSVGElement) {
        const rect = node.getBoundingClientRect()
        if (rect.width >= 2 && rect.height >= 2) {
          const x = rect.left - hostRect.left
          const y = rect.top - hostRect.top
          const backImg = resolveSvgImage(node, backInk, onAsyncAssetLoad)
          if (backImg && backImg.complete && backImg.naturalWidth > 0) {
            backCtx.drawImage(backImg, x, y, rect.width, rect.height)
          }
          if (isActiveOption) {
            const frontImg = resolveSvgImage(node, frontInk, onAsyncAssetLoad)
            if (frontImg && frontImg.complete && frontImg.naturalWidth > 0) {
              frontCtx.drawImage(frontImg, x, y, rect.width, rect.height)
            }
          }
        }
        return
      }
      for (const child of node.childNodes) {
        paintNode(child, isActiveOption)
      }
      return
    }

    if (node.nodeType !== Node.TEXT_NODE || !range) {
      return
    }
    const raw = node.nodeValue ?? ''
    if (!raw.trim()) {
      return
    }
    const parent = node.parentElement
    if (!parent) {
      return
    }
    const st = getComputedStyle(parent)
    if (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0') {
      return
    }
    range.selectNodeContents(node)
    const rect = range.getBoundingClientRect()
    if (rect.width < 0.5 || rect.height < 0.5) {
      return
    }
    const text =
      st.textTransform === 'uppercase'
        ? raw.toLocaleUpperCase(lang)
        : st.textTransform === 'lowercase'
          ? raw.toLocaleLowerCase(lang)
          : raw
    const font = `${st.fontStyle || 'normal'} ${st.fontWeight || '500'} ${st.fontSize || '12px'} ${st.fontFamily || 'sans-serif'}`
    const x = rect.left - hostRect.left
    const midY = rect.top - hostRect.top + rect.height / 2

    const targets: readonly [CanvasRenderingContext2D, string][] = isActiveOption
      ? [
          [backCtx, backInk],
          [frontCtx, frontInk]
        ]
      : [[backCtx, backInk]]
    for (const [ctx, color] of targets) {
      ctx.font = font
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = color
      ctx.fillText(text, x, midY)
    }
  }

  for (const option of host.querySelectorAll<HTMLElement>('[data-opc-glass-key]')) {
    const key = option.getAttribute('data-opc-glass-key') ?? ''
    const isActive = key === activeKey
    for (const child of option.childNodes) {
      paintNode(child, isActive)
    }
  }
}
