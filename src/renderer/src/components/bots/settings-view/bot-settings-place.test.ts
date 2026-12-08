import { describe, expect, it } from 'vitest'
import { resolveBotSettingsPlace } from './bot-settings-place'

describe('resolveBotSettingsPlace', () => {
  it('routes legacy soul, memory, and memory-history targets into the unified identity workbench', () => {
    expect(resolveBotSettingsPlace('bot-1', 'identity')).toEqual({
      botId: 'bot-1',
      page: 'identity'
    })
    expect(resolveBotSettingsPlace('bot-1', 'soul')).toEqual({
      botId: 'bot-1',
      page: 'identity',
      identityFile: 'soul'
    })
    expect(resolveBotSettingsPlace('bot-1', 'memory')).toEqual({
      botId: 'bot-1',
      page: 'identity',
      identityFile: 'memory'
    })
    expect(resolveBotSettingsPlace('bot-1', 'memory-history')).toEqual({
      botId: 'bot-1',
      page: 'identity',
      identityFile: 'memory',
      memoryTab: 'history'
    })
  })

  it('preserves unrelated pages and root settings places', () => {
    expect(resolveBotSettingsPlace('bot-1', 'tools')).toEqual({
      botId: 'bot-1',
      page: 'tools'
    })
    expect(resolveBotSettingsPlace('bot-1', undefined)).toEqual({
      botId: 'bot-1',
      page: null
    })
  })
})
