import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { botAgentsSystemSection } from './bot-home'
import { createBotMemoryRecord } from './bot-memory-record'
import { readBotPreamble } from './bot-preamble'
import { createBotTurnContext } from './bot-turn-context'
import { HELD_BOT_RULES } from './bot-turn-rules.test-fixture'
import { renderBotAgentsFile } from '../../shared/bots/bot-agents-instructions'
import { botContextNoteOf } from '../../shared/bots/bot-context-note'

const FOLDER = '/home/me/.orca/bots/ceo'
const AGENTS_PATH = join(FOLDER, 'AGENTS.md')
const SOUL_PATH = join(FOLDER, 'SOUL.md')
const MEMORY_PATH = join(FOLDER, 'MEMORY.md')

describe('AGENTS.md custom instructions preamble & hot reload', () => {
  it('injects custom AGENTS.md instructions into preamble and pushes edits on next turn', async () => {
    const files = new Map<string, string>([
      [
        AGENTS_PATH,
        renderBotAgentsFile(botAgentsSystemSection({ name: 'CEO' }), '- Initial custom rule')
      ],
      [SOUL_PATH, '# CEO\n\nLead the company.'],
      [MEMORY_PATH, '# Memory\n']
    ])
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

    let capturedFiles: Awaited<ReturnType<typeof readBotPreamble>> | null = null
    let launchedFiles: {
      soul: string | null
      memory: string | null
      agentsCustom?: string | null
    } = {
      soul: null,
      memory: null
    }
    capturedFiles = await readBotPreamble(
      fs,
      { name: 'CEO', agent: 'claude' },
      FOLDER,
      (homeFiles) => {
        launchedFiles = homeFiles
      }
    )

    expect(capturedFiles).toContain('## Custom Instructions (AGENTS.md)')
    expect(capturedFiles).toContain('- Initial custom rule')

    const record = createBotMemoryRecord(fs)
    const context = createBotTurnContext(fs, undefined, undefined, undefined, record)
    context.launched('chat-1', 'bot-ceo', FOLDER, launchedFiles, true, HELD_BOT_RULES)

    // No changes yet -> no update notice needed.
    const unchanged = await context.plan('chat-1', {
      kind: 'message',
      role: 'user',
      blocks: [{ type: 'text', text: 'hello' }]
    })
    expect(unchanged).toBeNull()

    // Owner updates AGENTS.md custom instructions outside the running chat.
    files.set(
      AGENTS_PATH,
      renderBotAgentsFile(
        botAgentsSystemSection({ name: 'CEO' }),
        '- Updated rule: escalate budget risks.'
      )
    )

    const updatedTurn = await context.plan('chat-1', {
      kind: 'message',
      role: 'user',
      blocks: [{ type: 'text', text: 'status?' }]
    })
    expect(updatedTurn?.text).toContain('Your AGENTS.md custom instructions were updated')
    expect(updatedTurn?.text).toContain('- Updated rule: escalate budget risks.')
    expect(updatedTurn?.note ? botContextNoteOf(updatedTurn.note)?.changed : null).toEqual([
      'instructions'
    ])
  })
})
