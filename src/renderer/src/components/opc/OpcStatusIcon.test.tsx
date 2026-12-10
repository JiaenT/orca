// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { OPC_ISSUE_STATUSES, OpcStatusIcon } from './OpcStatusIcon'

afterEach(cleanup)

describe('OpcStatusIcon', () => {
  it('renders crisp 14px Linear-style SVGs for all 5 canonical statuses', () => {
    const expectedTokens: Record<(typeof OPC_ISSUE_STATUSES)[number], string> = {
      backlog: 'var(--mc-fg-muted)',
      todo: 'var(--mc-fg-secondary)',
      in_progress: 'var(--mc-accent)',
      in_review: 'var(--mc-purple)',
      done: 'var(--mc-green)'
    }

    for (const status of OPC_ISSUE_STATUSES) {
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

  it('uses distinct vector geometry for backlog, in_progress, in_review, and done', () => {
    const backlog = render(<OpcStatusIcon status="backlog" />).container.querySelector('circle')
    expect(backlog?.getAttribute('stroke-dasharray')).toBe('2.1 2.1')
    cleanup()

    const inProgress = render(<OpcStatusIcon status="in_progress" />).container
    expect(inProgress.querySelector('circle')).not.toBeNull()
    expect(inProgress.querySelector('path')).not.toBeNull()
    cleanup()

    const inReview = render(<OpcStatusIcon status="in_review" />).container
    expect(inReview.querySelectorAll('circle')).toHaveLength(2)
    cleanup()

    const done = render(<OpcStatusIcon status="done" label="Done" />).container
    const doneSvg = done.querySelector('svg')
    expect(doneSvg?.getAttribute('role')).toBe('img')
    expect(doneSvg?.getAttribute('aria-label')).toBe('Done')
    expect(doneSvg?.getAttribute('aria-hidden')).toBeNull()
    expect(done.querySelector('path')?.getAttribute('stroke')).toBe('var(--mc-on-solid)')
  })
})
