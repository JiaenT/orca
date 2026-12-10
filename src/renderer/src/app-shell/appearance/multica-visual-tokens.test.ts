import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const mainCss = readFileSync(
  fileURLToPath(new URL('../../assets/main.css', import.meta.url)),
  'utf8'
)

function extractBlock(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`)
  expect(start).toBeGreaterThan(-1)
  let depth = 0
  let openIndex = -1
  for (let i = start; i < css.length; i += 1) {
    if (css[i] === '{') {
      if (depth === 0) {
        openIndex = i
      }
      depth += 1
    } else if (css[i] === '}') {
      depth -= 1
      if (depth === 0 && openIndex !== -1) {
        return css.slice(openIndex + 1, i)
      }
    }
  }
  throw new Error(`Unclosed CSS block for ${selector}`)
}

function tokenValue(block: string, token: string): string | null {
  const match = block.match(new RegExp(`${token}:\\s*([^;]+);`))
  return match ? match[1].replace(/\s+/g, ' ').trim() : null
}

describe('Phase 7.1 Multica / Linear OKLCH tokens and inset app shell', () => {
  const lightRoot = extractBlock(mainCss, ':root')
  const darkRoot = extractBlock(mainCss, '.dark')

  it('defines all Light Mode OKLCH --mc-* tokens in :root', () => {
    const expectedLight: Record<string, string> = {
      '--mc-app-shell': 'oklch(0.958 0.004 260)',
      '--mc-page-canvas': 'oklch(0.996 0.001 260)',
      '--mc-surface': 'oklch(1 0 0)',
      '--mc-surface-raised': 'oklch(1 0 0)',
      '--mc-surface-subtle': 'oklch(0.976 0.003 260)',
      '--mc-surface-hover': 'oklch(0.968 0.004 260)',
      '--mc-surface-selected': 'oklch(0.945 0.008 262)',
      '--mc-term-bg': 'oklch(0.165 0.008 260)',
      '--mc-border': 'oklch(0.2 0.01 260 / 0.085)',
      '--mc-border-strong': 'oklch(0.2 0.01 260 / 0.15)',
      '--mc-border-canvas': 'oklch(0.2 0.01 260 / 0.1)',
      '--mc-fg': 'oklch(0.185 0.012 260)',
      '--mc-fg-secondary': 'oklch(0.415 0.012 260)',
      '--mc-fg-muted': 'oklch(0.565 0.012 260)',
      '--mc-accent': 'oklch(0.545 0.185 268)',
      '--mc-accent-soft': 'oklch(0.545 0.185 268 / 0.1)',
      '--mc-amber': 'oklch(0.645 0.155 68)',
      '--mc-amber-soft': 'oklch(0.765 0.155 78 / 0.16)',
      '--mc-purple': 'oklch(0.555 0.175 298)',
      '--mc-purple-soft': 'oklch(0.555 0.175 298 / 0.11)',
      '--mc-green': 'oklch(0.555 0.155 152)',
      '--mc-green-soft': 'oklch(0.655 0.155 152 / 0.13)',
      '--mc-red': 'oklch(0.565 0.195 24)',
      '--mc-red-soft': 'oklch(0.565 0.195 24 / 0.1)',
      '--mc-radius-canvas': '10px',
      '--mc-radius-card': '8px',
      '--mc-radius-sm': '6px'
    }

    for (const [token, value] of Object.entries(expectedLight)) {
      expect(tokenValue(lightRoot, token), token).toBe(value)
    }
    expect(tokenValue(lightRoot, '--mc-shadow-card')).toBeTruthy()
    expect(tokenValue(lightRoot, '--mc-shadow-raised')).toBeTruthy()
  })

  it('defines all Dark Mode OKLCH --mc-* tokens in .dark', () => {
    const expectedDark: Record<string, string> = {
      '--mc-app-shell': 'oklch(0.145 0.006 260)',
      '--mc-page-canvas': 'oklch(0.172 0.007 260)',
      '--mc-surface': 'oklch(0.205 0.008 260)',
      '--mc-surface-raised': 'oklch(0.232 0.009 260)',
      '--mc-surface-subtle': 'oklch(0.188 0.007 260)',
      '--mc-surface-hover': 'oklch(0.245 0.01 260)',
      '--mc-surface-selected': 'oklch(0.268 0.014 260)',
      '--mc-term-bg': 'oklch(0.125 0.006 260)',
      '--mc-border': 'oklch(1 0 0 / 0.075)',
      '--mc-border-strong': 'oklch(1 0 0 / 0.13)',
      '--mc-border-canvas': 'oklch(1 0 0 / 0.085)',
      '--mc-fg': 'oklch(0.945 0.004 260)',
      '--mc-fg-secondary': 'oklch(0.755 0.008 260)',
      '--mc-fg-muted': 'oklch(0.575 0.009 260)',
      '--mc-accent': 'oklch(0.675 0.165 268)',
      '--mc-accent-soft': 'oklch(0.675 0.165 268 / 0.14)',
      '--mc-amber': 'oklch(0.795 0.145 78)',
      '--mc-amber-soft': 'oklch(0.795 0.145 78 / 0.13)',
      '--mc-purple': 'oklch(0.715 0.155 298)',
      '--mc-purple-soft': 'oklch(0.715 0.155 298 / 0.14)',
      '--mc-green': 'oklch(0.745 0.145 152)',
      '--mc-green-soft': 'oklch(0.745 0.145 152 / 0.13)',
      '--mc-red': 'oklch(0.675 0.185 24)',
      '--mc-red-soft': 'oklch(0.675 0.185 24 / 0.14)'
    }

    for (const [token, value] of Object.entries(expectedDark)) {
      expect(tokenValue(darkRoot, token), token).toBe(value)
    }
    expect(tokenValue(darkRoot, '--mc-shadow-card')).toBeTruthy()
    expect(tokenValue(darkRoot, '--mc-shadow-raised')).toBeTruthy()
  })

  it('maps core Orca surface and sidebar tokens onto --mc-* in both light and dark modes', () => {
    const mappedTokens: Record<string, string> = {
      '--background': 'var(--mc-page-canvas)',
      '--foreground': 'var(--mc-fg)',
      '--card': 'var(--mc-surface)',
      '--popover': 'var(--mc-surface-raised)',
      '--secondary': 'var(--mc-surface-subtle)',
      '--muted': 'var(--mc-surface-subtle)',
      '--muted-foreground': 'var(--mc-fg-muted)',
      '--accent': 'var(--mc-surface-hover)',
      '--border': 'var(--mc-border)',
      '--worktree-sidebar': 'var(--mc-app-shell)',
      '--sidebar': 'var(--mc-app-shell)',
      '--sidebar-accent': 'var(--mc-surface-selected)'
    }

    for (const [token, value] of Object.entries(mappedTokens)) {
      expect(tokenValue(lightRoot, token), `light ${token}`).toBe(value)
      expect(tokenValue(darkRoot, token), `dark ${token}`).toBe(value)
    }
  })

  it('configures Inset App Shell geometry and Inter / PingFang SC / JetBrains Mono typography', () => {
    expect(tokenValue(lightRoot, '--shell-card-inset')).toBe('8px')
    expect(tokenValue(lightRoot, '--shell-card-radius')).toBe('var(--mc-radius-canvas)')
    expect(tokenValue(lightRoot, '--mc-font-sans')).toContain("'Inter'")
    expect(tokenValue(lightRoot, '--mc-font-sans')).toContain("'PingFang SC'")
    expect(tokenValue(lightRoot, '--mc-font-mono')).toContain("'JetBrains Mono'")
    expect(mainCss).toContain("font-feature-settings: 'cv02', 'cv03', 'cv04', 'cv11';")

    const shellContentRule = extractBlock(
      mainCss,
      '[data-shell-card] [data-workspace-shell-content]'
    )
    expect(shellContentRule).toContain('overflow: hidden;')
    expect(shellContentRule).toContain('border: 1px solid var(--mc-border-canvas);')
    expect(shellContentRule).toContain('border-radius: var(--shell-card-radius);')
  })
})
