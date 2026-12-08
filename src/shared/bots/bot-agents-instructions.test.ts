import { describe, expect, it } from 'vitest'
import {
  BOT_AGENTS_CUSTOM_END,
  BOT_AGENTS_CUSTOM_START,
  buildBotAgentsSystemHeader,
  extractBotCustomAgentsInstructions,
  isSafeBotMemoryTopicFilename,
  mergeBotAgentsSystemUpdate,
  normalizeBotMemoryTopicFilename,
  renderBotAgentsFile,
  splitBotAgentsFile,
  updateBotAgentsCustomInstructions
} from './bot-agents-instructions'

describe('bot AGENTS.md partitioning', () => {
  it('renders markers and extracts custom instructions cleanly', () => {
    const header = buildBotAgentsSystemHeader('Chief')
    const rendered = renderBotAgentsFile(
      header,
      '\n- Never merge without tests.\r\n- Keep PRs small.\n'
    )

    expect(rendered).toContain(BOT_AGENTS_CUSTOM_START)
    expect(rendered).toContain(BOT_AGENTS_CUSTOM_END)
    expect(extractBotCustomAgentsInstructions(rendered)).toBe(
      '- Never merge without tests.\n- Keep PRs small.'
    )

    const split = splitBotAgentsFile(rendered)
    expect(split.hasMarkers).toBe(true)
    expect(split.system).toBe(header)
    expect(split.custom).toBe('- Never merge without tests.\n- Keep PRs small.')
  })

  it('preserves custom instructions when Orca updates the system header', () => {
    const oldFile = renderBotAgentsFile(
      buildBotAgentsSystemHeader('OldName'),
      '- Always run vitest before reporting.'
    )
    const nextFile = mergeBotAgentsSystemUpdate(oldFile, buildBotAgentsSystemHeader('NewName'))

    expect(nextFile).toContain('# NewName')
    expect(nextFile).toContain('You are NewName')
    expect(extractBotCustomAgentsInstructions(nextFile)).toBe(
      '- Always run vitest before reporting.'
    )
  })

  it('updates custom instructions without touching an existing system header', () => {
    const customHeader = '# CustomSystem\nKeep this system text.'
    const existing = renderBotAgentsFile(customHeader, '- old rule')
    const updated = updateBotAgentsCustomInstructions(
      existing,
      buildBotAgentsSystemHeader('Fallback'),
      '- new rule'
    )

    expect(splitBotAgentsFile(updated).system).toBe(customHeader)
    expect(extractBotCustomAgentsInstructions(updated)).toBe('- new rule')
  })

  it('uses fallback system header when an older file lacked markers', () => {
    const legacy = 'Old un-marked file content\n'
    const updated = updateBotAgentsCustomInstructions(
      legacy,
      buildBotAgentsSystemHeader('Scout'),
      '- custom rule'
    )

    expect(updated).toContain('You are Scout')
    expect(extractBotCustomAgentsInstructions(updated)).toBe('- custom rule')
  })
})

describe('memory topic filename safety', () => {
  it('accepts valid filenames and normalizes common inputs', () => {
    expect(normalizeBotMemoryTopicFilename('api-rules')).toBe('api-rules.md')
    expect(normalizeBotMemoryTopicFilename('  Architecture.MD  ')).toBe('architecture.md')
    expect(normalizeBotMemoryTopicFilename('team norms')).toBe('team-norms.md')
    expect(normalizeBotMemoryTopicFilename('--release_v2--')).toBe('release_v2.md')
    expect(isSafeBotMemoryTopicFilename('api-rules.md')).toBe(true)
  })

  it('rejects path traversal, archive.md, control chars, and invalid names', () => {
    expect(normalizeBotMemoryTopicFilename('../SOUL.md')).toBeNull()
    expect(normalizeBotMemoryTopicFilename('memory/foo.md')).toBeNull()
    expect(normalizeBotMemoryTopicFilename('sub\\file.md')).toBeNull()
    expect(normalizeBotMemoryTopicFilename('archive')).toBeNull()
    expect(normalizeBotMemoryTopicFilename('archive.md')).toBeNull()
    expect(normalizeBotMemoryTopicFilename('')).toBeNull()
    expect(normalizeBotMemoryTopicFilename('   ')).toBeNull()
    expect(normalizeBotMemoryTopicFilename('.hidden')).toBeNull()
    expect(normalizeBotMemoryTopicFilename('bad\x00name')).toBeNull()
    expect(isSafeBotMemoryTopicFilename('archive.md')).toBe(false)
    expect(isSafeBotMemoryTopicFilename('../MEMORY.md')).toBe(false)
  })
})
