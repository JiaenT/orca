import { describe, expect, it } from 'vitest'
import {
  allowedManagerOptions,
  buildBotOrgForest,
  buildBotOrgInstructionsSection,
  directReportsOf,
  hasConfiguredBotOrg,
  validateBotReportsTo,
  type BotOrgFields
} from './bot-org'

const BOTS: BotOrgFields[] = [
  { id: 'ceo', name: 'Alice', title: 'CEO', isLead: true },
  { id: 'pm', name: 'Bob', title: 'Product Manager', reportsTo: 'ceo' },
  { id: 'eng1', name: 'Charlie', title: 'Engineer', reportsTo: 'pm' },
  { id: 'eng2', name: 'Dana', title: 'Designer', reportsTo: 'pm' },
  { id: 'free', name: 'Eve' }
]

describe('bot-org shared helpers', () => {
  it('validates reportsTo against self, missing, and cycle chains', () => {
    expect(validateBotReportsTo('ceo', null, BOTS)).toEqual({ ok: true })
    expect(validateBotReportsTo('free', 'ceo', BOTS)).toEqual({ ok: true })
    expect(validateBotReportsTo('ceo', 'ceo', BOTS)).toEqual({ ok: false, reason: 'self' })
    expect(validateBotReportsTo('ceo', 'missing', BOTS)).toEqual({
      ok: false,
      reason: 'not_found'
    })
    // 2-node direct cycle: ceo -> pm when pm -> ceo
    expect(validateBotReportsTo('ceo', 'pm', BOTS)).toEqual({ ok: false, reason: 'cycle' })
    // 3-node transitive cycle: ceo -> eng1 when eng1 -> pm -> ceo
    expect(validateBotReportsTo('ceo', 'eng1', BOTS)).toEqual({ ok: false, reason: 'cycle' })
  })

  it('filters allowedManagerOptions to exclude self and descendants', () => {
    expect(allowedManagerOptions('pm', BOTS).map((b) => b.id)).toEqual(['ceo', 'free'])
    expect(allowedManagerOptions('ceo', BOTS).map((b) => b.id)).toEqual(['free'])
    expect(allowedManagerOptions('eng1', BOTS).map((b) => b.id)).toEqual([
      'ceo',
      'pm',
      'eng2',
      'free'
    ])
  })

  it('builds org forest with leads sorted first and unarranged bots separated', () => {
    const forest = buildBotOrgForest(BOTS)
    expect(forest.arrangedRoots).toHaveLength(1)
    expect(forest.arrangedRoots[0]!.bot.id).toBe('ceo')
    expect(forest.arrangedRoots[0]!.children.map((c) => c.bot.id)).toEqual(['pm'])
    expect(forest.arrangedRoots[0]!.children[0]!.children.map((c) => c.bot.id)).toEqual([
      'eng1',
      'eng2'
    ])
    expect(forest.unarranged.map((b) => b.id)).toEqual(['free'])
    expect(hasConfiguredBotOrg(BOTS)).toBe(true)
    expect(hasConfiguredBotOrg([{ isLead: false }])).toBe(false)
    expect(directReportsOf('pm', BOTS).map((b) => b.id)).toEqual(['eng1', 'eng2'])
  })

  it('safely handles pre-existing corrupt cycles in buildBotOrgForest', () => {
    const corrupt: BotOrgFields[] = [
      { id: 'a', name: 'A', reportsTo: 'b' },
      { id: 'b', name: 'B', reportsTo: 'a' }
    ]
    const forest = buildBotOrgForest(corrupt)
    expect(forest.arrangedRoots).toHaveLength(0)
    expect(forest.unarranged.map((b) => b.id)).toEqual(['a', 'b'])
  })

  it('builds AGENTS/session org instructions and omits when unconfigured', () => {
    expect(buildBotOrgInstructionsSection({ id: 'free', name: 'Eve' }, BOTS)).toBeNull()

    const pmSection = buildBotOrgInstructionsSection(BOTS[1]!, BOTS, 'orca')
    expect(pmSection).toContain('## Organization & Reporting')
    expect(pmSection).toContain('- Role: Product Manager')
    expect(pmSection).toContain('- Reports to: Alice (CEO)')
    expect(pmSection).toContain('  - Charlie (Engineer)')
    expect(pmSection).toContain('  - Dana (Designer)')
    expect(pmSection).toContain('orca orchestration send --to bot:<name> --type handoff')
    expect(pmSection).toContain('Delegation policy: `direct_reports`')

    const confirmSection = buildBotOrgInstructionsSection(
      { ...BOTS[1]!, delegationPolicy: 'ask_before_delegate' },
      BOTS
    )
    expect(confirmSection).toContain('ask_before_delegate')

    const disabledSection = buildBotOrgInstructionsSection(
      { ...BOTS[1]!, delegationPolicy: 'disabled' },
      BOTS
    )
    expect(disabledSection).toContain('`disabled`')
  })
})
