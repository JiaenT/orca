import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createBotMemoryHistory } from './bot-memory-history'
import { createBotMemoryRecord } from './bot-memory-record'
import { createBotTurnContext } from './bot-turn-context'
import { HELD_BOT_RULES } from './bot-turn-rules.test-fixture'

const FOLDER = '/home/me/.orca/bots/scout'
const MEMORY_PATH = join(FOLDER, 'MEMORY.md')

function createHarness(initialMemory: string) {
  const files = new Map([[MEMORY_PATH, initialMemory]])
  const fs = {
    readText: async (path: string) => files.get(path) ?? null,
    replaceText: async (path: string, expected: string, text: string) => {
      if (files.get(path) !== expected) {
        return false
      }
      files.set(path, text)
      return true
    },
    writeText: async (path: string, text: string, options?: { exclusive?: boolean }) => {
      if (options?.exclusive && files.has(path)) {
        return false
      }
      files.set(path, text)
      return true
    }
  }
  const stored = new Map<string, string>()
  const history = createBotMemoryHistory(
    {
      read: async (botId) => stored.get(botId) ?? null,
      write: async (botId, text) => {
        void (text === null ? stored.delete(botId) : stored.set(botId, text))
      },
      bots: async () => [...stored.keys()]
    },
    () => Date.UTC(2026, 11, 8)
  )
  const record = createBotMemoryRecord(fs, history)
  const context = createBotTurnContext(fs, undefined, undefined, undefined, record)
  context.launched(
    'chat-1',
    'bot-1',
    FOLDER,
    { soul: 'Be direct.', memory: initialMemory },
    true,
    HELD_BOT_RULES
  )
  return {
    read: () => files.get(MEMORY_PATH) ?? '',
    writeRawExternal: (text: string) => files.set(MEMORY_PATH, text),
    record,
    context
  }
}

describe('bots.memory.replace synchronization', () => {
  it('writes raw Markdown, logs history, rejects stale expectedContent, and keeps deleted facts forgotten across turn ends', async () => {
    const initial = ['# Memory', '', '- 2026-12-01 Fact one', '- 2026-12-02 Fact two', ''].join(
      '\n'
    )
    const harness = createHarness(initial)

    await expect(
      harness.record.replace('bot-1', FOLDER, '# Memory\n', { kind: 'owner' }, 'stale')
    ).rejects.toThrow('changed on disk')

    const next = ['# Memory', '', '- 2026-12-01 Fact one', '- 2026-12-08 Fact three', ''].join('\n')
    const result = await harness.record.replace('bot-1', FOLDER, next, { kind: 'owner' }, initial)

    expect(result.changed).toBe(true)
    expect(harness.read()).toBe(next)

    const rows = await harness.record.history('bot-1')
    expect(rows.length).toBeGreaterThan(0)
    expect(rows[0]!.change.added.some((entry) => entry.line.includes('Fact three'))).toBe(true)
    expect(rows[0]!.change.removed.some((entry) => entry.line.includes('Fact two'))).toBe(true)

    // Turn start followed by a no-op turn end must NOT resurrect deleted "Fact two".
    await harness.context.plan('chat-1', {
      kind: 'message',
      role: 'user',
      blocks: [{ type: 'text', text: 'hi' }]
    })
    harness.context.turnEnded?.(
      'chat-1',
      'turn-1',
      async () => ({ items: [], openerIds: new Map() }),
      async () => {}
    )
    await harness.record.after('bot-1', async () => undefined)

    expect(harness.read()).not.toContain('Fact two')
    expect(harness.read()).toContain('Fact three')
  })
})
