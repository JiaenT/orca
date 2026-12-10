// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useAppStore } from '@/store/index'
import {
  getOpcLiquidGlassState,
  resetOpcLiquidGlassStoreForTests
} from '@/lib/opc-liquid-glass-store'
import { OpcPrimaryRail } from './OpcPrimaryRail'

const initialStore = useAppStore.getState()

beforeEach(() => {
  useAppStore.setState(initialStore, true)
  resetOpcLiquidGlassStoreForTests()
})

afterEach(() => {
  cleanup()
  useAppStore.setState(initialStore, true)
  resetOpcLiquidGlassStoreForTests()
})

describe('OpcPrimaryRail', () => {
  it('renders 4 primary navigation entries without a duplicate Inbox tab and attaches badge to Tasks', () => {
    const { container } = render(<OpcPrimaryRail inboxCount={3} />)

    expect(screen.queryByRole('button', { name: 'Inbox' })).toBeNull()

    const primaryGroup = container.querySelector('[data-opc-primary-rail] > div:first-child')
    const primaryButtons = primaryGroup?.querySelectorAll('button') ?? []
    expect([...primaryButtons].map((btn) => btn.getAttribute('aria-label'))).toEqual([
      'Tasks',
      'Messages',
      'Org Chart',
      'Code'
    ])

    const tasksButton = screen.getByRole('button', { name: 'Tasks' })
    expect(tasksButton.textContent).toContain('3')

    const nav = container.querySelector('[data-opc-primary-rail]')
    expect(nav?.className).not.toContain('border-r')
    expect(nav?.className).not.toContain('after:bg-worktree-sidebar-border')

    fireEvent.click(tasksButton)
    expect(useAppStore.getState().activeView).toBe('opc-tasks')
    expect(useAppStore.getState().opcTasksSection).toBe('tasks')

    cleanup()
    const withList = render(<OpcPrimaryRail listVisible />)
    expect(withList.container.querySelector('[data-opc-primary-rail]')?.className).toContain(
      'after:bg-worktree-sidebar-border'
    )
  })

  it('opens the bottom Appearance popover and toggles Liquid Glass theme', () => {
    render(<OpcPrimaryRail />)

    expect(getOpcLiquidGlassState().visualTheme).toBe('minimal')
    fireEvent.click(screen.getByRole('button', { name: 'Visual theme' }))

    const liquidOption = screen.getByRole('radio', { name: /Liquid Glass/i })
    fireEvent.click(liquidOption)
    expect(getOpcLiquidGlassState().visualTheme).toBe('liquid-glass')
  })
})
