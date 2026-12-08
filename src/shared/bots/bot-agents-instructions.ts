import { BOT_MEMORY_ARCHIVE } from './bot-memory-archive'

export const BOT_AGENTS_CUSTOM_START = '<!-- ORCA:CUSTOM_INSTRUCTIONS_START -->'
export const BOT_AGENTS_CUSTOM_END = '<!-- ORCA:CUSTOM_INSTRUCTIONS_END -->'

/** Builds Orca's auto-maintained header above the custom instructions markers in AGENTS.md. */
export function buildBotAgentsSystemHeader(
  botName: string,
  shellQuoting = "write an apostrophe as `'\\''`"
): string {
  return [
    `# ${botName}`,
    '',
    `You are ${botName}, a bot that runs in Orca. This folder is your home.`,
    '',
    '- SOUL.md says who you are and how you work. Change it only when your owner asks.',
    '- MEMORY.md is your memory: one line per fact, details in memory/<topic>.md.',
    `- Keep it current: date new lines, never store secrets. Remove or replace a line with \`orca bot memory forget --fact '<its words>'\` (single quotes, so the shell runs nothing in them; ${shellQuoting}); a line taken out any other way is put back.`,
    '',
    `Orca updates this system header, CLAUDE.md and bot.json; custom instructions between the markers below are preserved.`
  ].join('\n')
}

const TOPIC_FILENAME_RE = /^[a-z0-9][a-z0-9_-]{0,59}\.md$/

function normalizeEol(text: string | null | undefined): string {
  return (text ?? '').replace(/\r\n/g, '\n')
}

/** Extracts user-managed custom instructions from between Orca's marker comments in AGENTS.md. */
export function extractBotCustomAgentsInstructions(agentsMd: string | null | undefined): string {
  const normalized = normalizeEol(agentsMd)
  const startIdx = normalized.indexOf(BOT_AGENTS_CUSTOM_START)
  if (startIdx === -1) {
    return ''
  }
  const bodyStart = startIdx + BOT_AGENTS_CUSTOM_START.length
  const endIdx = normalized.indexOf(BOT_AGENTS_CUSTOM_END, bodyStart)
  if (endIdx === -1) {
    return ''
  }
  return normalized.slice(bodyStart, endIdx).trim()
}

/** Splits AGENTS.md into Orca's managed header (`system`) and the owner's custom block (`custom`). */
export function splitBotAgentsFile(agentsMd: string | null | undefined): {
  system: string
  custom: string
  hasMarkers: boolean
} {
  const normalized = normalizeEol(agentsMd)
  const startIdx = normalized.indexOf(BOT_AGENTS_CUSTOM_START)
  if (startIdx === -1) {
    return { system: normalized.trimEnd(), custom: '', hasMarkers: false }
  }
  const bodyStart = startIdx + BOT_AGENTS_CUSTOM_START.length
  const endIdx = normalized.indexOf(BOT_AGENTS_CUSTOM_END, bodyStart)
  if (endIdx === -1) {
    return { system: normalized.trimEnd(), custom: '', hasMarkers: false }
  }
  return {
    system: normalized.slice(0, startIdx).trimEnd(),
    custom: normalized.slice(bodyStart, endIdx).trim(),
    hasMarkers: true
  }
}

/** Formats AGENTS.md with the Orca system header above and owner custom instructions inside markers. */
export function renderBotAgentsFile(systemSection: string, customInstructions: string): string {
  const system = normalizeEol(systemSection).trimEnd()
  const custom = normalizeEol(customInstructions).trim()
  return [
    system,
    '',
    BOT_AGENTS_CUSTOM_START,
    ...(custom ? [custom] : []),
    BOT_AGENTS_CUSTOM_END,
    ''
  ].join('\n')
}

/** Updates Orca's system header in AGENTS.md while preserving any existing custom instructions block. */
export function mergeBotAgentsSystemUpdate(
  existingAgentsMd: string | null | undefined,
  nextSystemSection: string
): string {
  return renderBotAgentsFile(
    nextSystemSection,
    extractBotCustomAgentsInstructions(existingAgentsMd)
  )
}

/** Updates only the owner custom instructions block, preserving the existing system section. */
export function updateBotAgentsCustomInstructions(
  existingAgentsMd: string | null | undefined,
  fallbackSystemSection: string,
  nextCustomInstructions: string
): string {
  const { system, hasMarkers } = splitBotAgentsFile(existingAgentsMd)
  const nextSystem = hasMarkers && system ? system : fallbackSystemSection
  return renderBotAgentsFile(nextSystem, nextCustomInstructions)
}

/** True when `name` is an ordinary Markdown topic filename under memory/ (excluding archive.md). */
export function isSafeBotMemoryTopicFilename(name: string): boolean {
  return name !== BOT_MEMORY_ARCHIVE && TOPIC_FILENAME_RE.test(name)
}

/** Normalizes user input (e.g. `api rules`) into a safe `memory/<topic>.md` filename, or null. */
export function normalizeBotMemoryTopicFilename(input: string): string | null {
  const trimmed = input.trim().toLowerCase()
  if (!trimmed || trimmed.length > 64) {
    return null
  }
  if (
    trimmed.includes('..') ||
    trimmed.includes('/') ||
    trimmed.includes('\\') ||
    /\p{Cc}/u.test(trimmed)
  ) {
    return null
  }
  const base = trimmed.endsWith('.md') ? trimmed.slice(0, -3) : trimmed
  const cleaned = base.replace(/\s+/g, '-').replace(/^-+|-+$/g, '')
  const candidate = `${cleaned}.md`
  return isSafeBotMemoryTopicFilename(candidate) ? candidate : null
}
