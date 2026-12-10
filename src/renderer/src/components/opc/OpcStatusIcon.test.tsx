// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { BOT_ITEM_STATUSES } from '../../../../shared/bots/bot-items'
import { OpcStatusIcon, type OpcStatusIconKind } from './OpcStatusIcon'

afterEach(cleanup)

describe('OpcStatusIcon', () => {
  it('renders crisp 14px Multica SVGs for all 6 native BotItem statuses and group task statuses', () => {
    const expectedTokens: Record<OpcStatusIconKind, string> = {
      planned: 'var(--mc-fg-muted)',
      working: 'var(--mc-amber)',
      needs_you: 'var(--mc-red)',
      waiting: 'var(--mc-fg-muted)',
      done: 'var(--mc-green)',
      canceled: 'var(--mc-fg-muted)',
      backlog: 'var(--mc-fg-muted)',
      todo: 'var(--mc-fg-secondary)',
      in_progress: 'var(--mc-amber)',
      in_review: 'var(--mc-green)'
    }

    const allStatuses: OpcStatusIconKind[] = [
      ...BOT_ITEM_STATUSES,
      'backlog',
      'todo',
      'in_progress',
      'in_review'
    ]

    for (const status of allStatuses) {
      const { container, unmount } = render(<OpcStatusIcon status={status} />)
      const svg = container.querySelector(`svg[data-opc-status-icon="${status}"]`)
      expect(svg).not.toBeNull()
      expect(svg?.getAttribute('width')).toBe('14')
      expect(svg?.getAttribute('height')).toBe('14')
      expect(svg?.getAttribute('viewBox')).toBe('0 0 16 16')
      expect(svg?.getAttribute('aria-hidden')).toBe('true')
      expect(svg?.innerHTML).toContain(expectedTokens[status])
      unmount()
    }
  })

  it('uses distinct vector geometry for planned, working, needs_you, waiting, done, and canceled', () => {
    const planned = render(<OpcStatusIcon status="planned" />).container.querySelector('circle')
    expect(planned?.getAttribute('stroke-dasharray')).toBe('2.1 2.1')
    cleanup()

    const working = render(<OpcStatusIcon status="working" />).container
    expect(working.querySelector('circle')).not.toBeNull()
    expect(working.querySelector('path')).not.toBeNull()
    cleanup()

    const needsYou = render(<OpcStatusIcon status="needs_you" />).container
    expect(needsYou.querySelectorAll('circle')).toHaveLength(2)
    cleanup()

    const waiting = render(<OpcStatusIcon status="waiting" />).container
    expect(waiting.querySelector('path')).not.toBeNull()
    cleanup()

    const done = render(<OpcStatusIcon status="done" label="Done" />).container
    const doneSvg = done.querySelector('svg')
    expect(doneSvg?.getAttribute('role')).toBe('img')
    expect(doneSvg?.getAttribute('aria-label')).toBe('Done')
    expect(doneSvg?.getAttribute('aria-hidden')).toBeNull()
    expect(done.querySelector('path')?.getAttribute('stroke')).toBe('var(--mc-on-solid)')
  })
})
