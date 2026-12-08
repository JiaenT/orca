// @vitest-environment happy-dom
import { StrictMode } from 'react'
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import {
  readBotSettingsPlace,
  setBotSettingsPlace,
  useResetBotSettingsPageOnUnmount
} from './bot-settings-place'

function Host({ botId }: { botId: string }): null {
  useResetBotSettingsPageOnUnmount(botId)
  return null
}

describe('useResetBotSettingsPageOnUnmount', () => {
  afterEach(() => {
    cleanup()
    setBotSettingsPlace('page', null)
  })

  it('preserves deep-linked target across StrictMode remount and resets on real unmount', async () => {
    setBotSettingsPlace('page', { botId: 'bot-1', page: 'identity' })
    const view = render(
      <StrictMode>
        <Host botId="bot-1" />
      </StrictMode>
    )

    await Promise.resolve()
    expect(readBotSettingsPlace('page')).toEqual({ botId: 'bot-1', page: 'identity' })

    view.unmount()
    await Promise.resolve()
    expect(readBotSettingsPlace('page')).toBeNull()
  })

  it('does not overwrite a newer navigation target set during unmount', async () => {
    const firstTarget = { botId: 'bot-1', page: 'identity' as const }
    setBotSettingsPlace('page', firstTarget)
    const view = render(<Host botId="bot-1" />)

    const nextTarget = { botId: 'bot-2', page: 'identity' as const }
    view.unmount()
    setBotSettingsPlace('page', nextTarget)
    await Promise.resolve()

    expect(readBotSettingsPlace('page')).toEqual(nextTarget)
  })
})
