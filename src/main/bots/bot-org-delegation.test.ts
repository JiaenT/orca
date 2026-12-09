import { join } from 'node:path'
import { describe, expect, it, onTestFinished } from 'vitest'
import { renderBotAgentsFile } from '../../shared/bots/bot-agents-instructions'
import { buildBotOrgInstructionsSection } from '../../shared/bots/bot-org'
import type { Bot } from '../../shared/bot-types'
import { LOCAL_EXECUTION_HOST_ID } from '../../shared/execution-host/execution-host'
import { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import { botAgentsSystemSection, generatedBotHomeFiles, writeBotHome } from './bot-home'
import { listRecentBotDelegations } from './bot-org-sync'
import { botRequestRefusal } from './bot-request-policy'
import { createBotTurnContext } from './bot-turn-context'
import { HELD_BOT_RULES, TAKEN } from './bot-turn-rules.test-fixture'

function makeBot(partial: Partial<Bot> & { id: string; name: string }): Bot {
  return {
    hostId: LOCAL_EXECUTION_HOST_ID,
    folder: partial.id,
    folderWorkspaceId: `fw-${partial.id}`,
    agent: 'claude',
    avatar: null,
    paused: false,
    notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
    members: [],
    slack: null,
    linear: null,
    github: null,
    chatSessionId: null,
    createdAt: 1,
    updatedAt: 1,
    ...partial
  }
}

describe('bot-org delegation, home sync & turn hot-reload', () => {
  it('enforces delegation policy on handoffs while keeping question/status and unconfigured orgs open', () => {
    const lead = makeBot({ id: 'lead', name: 'Lead', isLead: true })
    const manager = makeBot({ id: 'mgr', name: 'Manager', reportsTo: 'lead' })
    const engineer = makeBot({ id: 'eng', name: 'Engineer', reportsTo: 'mgr' })
    const peer = makeBot({ id: 'peer', name: 'Peer', reportsTo: 'lead' })
    const allBots = [lead, manager, engineer, peer]

    // Direct report allowed under direct_reports policy.
    expect(
      botRequestRefusal({
        enabled: true,
        target: engineer,
        senderBotId: manager.id,
        senderBot: manager,
        allBots,
        toOtherChat: true,
        type: 'handoff'
      })
    ).toBeNull()

    // Non-direct report refused outside shared group.
    const outOfLine = botRequestRefusal({
      enabled: true,
      target: peer,
      senderBotId: manager.id,
      senderBot: manager,
      allBots,
      toOtherChat: true,
      type: 'handoff',
      inGroup: false
    })
    expect(outOfLine?.code).toBe('bot_delegation_policy')
    expect(outOfLine?.message).toContain('Engineer')

    // Peer collaboration inside a shared project group remains permitted.
    expect(
      botRequestRefusal({
        enabled: true,
        target: peer,
        senderBotId: manager.id,
        senderBot: manager,
        allBots,
        toOtherChat: true,
        type: 'handoff',
        inGroup: true
      })
    ).toBeNull()

    // Questions and status messages remain unrestricted across teams.
    expect(
      botRequestRefusal({
        enabled: true,
        target: peer,
        senderBotId: manager.id,
        senderBot: manager,
        allBots,
        toOtherChat: true,
        type: 'question'
      })
    ).toBeNull()

    // Explicit disabled & ask_before_delegate policies block handoffs even to direct reports.
    expect(
      botRequestRefusal({
        enabled: true,
        target: engineer,
        senderBotId: manager.id,
        senderBot: { ...manager, delegationPolicy: 'disabled' },
        allBots,
        toOtherChat: true,
        type: 'handoff'
      })?.code
    ).toBe('bot_delegation_policy')

    expect(
      botRequestRefusal({
        enabled: true,
        target: engineer,
        senderBotId: manager.id,
        senderBot: { ...manager, delegationPolicy: 'ask_before_delegate' },
        allBots,
        toOtherChat: true,
        type: 'handoff',
        inGroup: true
      })?.code
    ).toBe('bot_delegation_policy')

    // Backward compatibility: unconfigured hierarchy allows normal handoffs.
    const flatA = makeBot({ id: 'a', name: 'FlatA' })
    const flatB = makeBot({ id: 'b', name: 'FlatB' })
    expect(
      botRequestRefusal({
        enabled: true,
        target: flatB,
        senderBotId: flatA.id,
        senderBot: flatA,
        allBots: [flatA, flatB],
        toOtherChat: true,
        type: 'handoff'
      })
    ).toBeNull()
  })

  it('syncs org section into AGENTS.md and bot.json while preserving custom instructions', async () => {
    const files = new Map<string, string>()
    const folder = '/tmp/bot-home-mgr'
    const customRule = '- Always run verification tests before replying.'
    files.set(
      join(folder, 'AGENTS.md'),
      renderBotAgentsFile(botAgentsSystemSection({ name: 'Manager' }), customRule)
    )
    const fs = {
      readText: async (p: string) => files.get(p) ?? null,
      readBytes: async () => null,
      listNames: async () => [],
      statFile: async () => null,
      writeBytes: async () => {},
      replaceBytes: async () => {},
      writeText: async (p: string, text: string, options?: { exclusive?: boolean }) => {
        if (options?.exclusive && files.has(p)) {
          return false
        }
        files.set(p, text)
        return true
      },
      replaceText: async () => true,
      reserveDirectory: async () => true,
      makeDirectory: async () => {},
      removeTree: async () => {}
    }

    const lead = makeBot({ id: 'lead', name: 'Lead', title: 'CEO', isLead: true })
    const manager = makeBot({
      id: 'mgr',
      name: 'Manager',
      title: 'VP Eng',
      reportsTo: 'lead',
      delegationPolicy: 'direct_reports'
    })
    const eng = makeBot({ id: 'eng', name: 'Eng', title: 'SWE', reportsTo: 'mgr' })
    const orgSection = buildBotOrgInstructionsSection(manager, [lead, manager, eng], 'orca')

    await writeBotHome(fs, folder, manager, undefined, orgSection)

    const agentsMd = files.get(join(folder, 'AGENTS.md'))
    expect(agentsMd).toContain('## Organization & Reporting')
    expect(agentsMd).toContain('- Reports to: Lead (CEO)')
    expect(agentsMd).toContain('  - Eng (SWE)')
    expect(agentsMd).toContain(customRule)

    const botJson = JSON.parse(files.get(join(folder, 'bot.json')) ?? '{}')
    expect(botJson.title).toBe('VP Eng')
    expect(botJson.reportsTo).toBe('lead')
    expect(botJson.delegationPolicy).toBe('direct_reports')

    // Preserves existing org section when an unrelated caller runs writeBotHome(..., undefined).
    await writeBotHome(fs, folder, { ...manager, avatar: '🤖' })
    expect(files.get(join(folder, 'AGENTS.md'))).toContain('## Organization & Reporting')

    // Unconfigured bots keep identical AGENTS.md and bot.json without extra keys.
    const plain = makeBot({ id: 'plain', name: 'Plain' })
    const plainFiles = generatedBotHomeFiles(plain, null, null)
    const plainJson = JSON.parse(plainFiles.find((f) => f.path === 'bot.json')!.text)
    expect('title' in plainJson).toBe(false)
    expect('reportsTo' in plainJson).toBe(false)
    expect('delegationPolicy' in plainJson).toBe(false)

    // PMO bots materialize skills/project-management/SKILL.md and prune it when unassigned.
    let removedTreePath: string | null = null
    const pmo = makeBot({ id: 'pmo', name: 'PMO', title: 'PMO', isProjectManager: true })
    const pmoSection = buildBotOrgInstructionsSection(pmo, [pmo], 'orca')
    await writeBotHome(
      {
        ...fs,
        removeTree: async (p: string) => {
          removedTreePath = p
        }
      },
      '/tmp/bot-home-pmo',
      pmo,
      undefined,
      pmoSection
    )
    expect(files.get(join('/tmp/bot-home-pmo', 'skills/project-management/SKILL.md'))).toContain(
      '"${ORCA_CLI_COMMAND:-orca}" bot pmo brief write'
    )
    expect(files.get(join('/tmp/bot-home-pmo', 'AGENTS.md'))).toContain(
      '## Project Management (PMO)'
    )

    await writeBotHome(
      {
        ...fs,
        removeTree: async (p: string) => {
          removedTreePath = p
        }
      },
      '/tmp/bot-home-pmo',
      { ...pmo, isProjectManager: false },
      undefined,
      null
    )
    expect(removedTreePath).toContain('project-management')
  })

  it('hot-reloads org context mid-session when reporting lines change', async () => {
    let orgText: string | null = null
    const fs = {
      readText: async () => null,
      replaceText: async () => true,
      writeText: async () => true
    }
    const context = createBotTurnContext(
      fs,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      () => 'Scout',
      () => orgText
    )

    context.launched(
      'chat-1',
      'lead',
      '/tmp/lead',
      { soul: null, memory: null },
      true,
      HELD_BOT_RULES
    )
    const msg = {
      kind: 'message' as const,
      role: 'user' as const,
      blocks: [{ type: 'text' as const, text: 'hello' }]
    }

    // Initially no org configured -> no org update banner.
    expect(await context.plan('chat-1', msg)).toBeNull()

    // Assign a direct report live.
    orgText = '## Organization & Reporting\n- Direct reports:\n  - Eng (SWE)'
    const updated = await context.plan('chat-1', msg)
    expect(updated?.text).toContain('[Your organization reporting structure was updated.]')
    expect(updated?.text).toContain('  - Eng (SWE)')
    updated?.given(TAKEN)

    // Repeat turn with same org -> silent.
    expect(await context.plan('chat-1', msg)).toBeNull()

    // Clear org live -> emits cleared notice once.
    orgText = null
    const cleared = await context.plan('chat-1', msg)
    expect(cleared?.text).toContain('organization reporting structure was cleared')
  })

  it('queries recent handoff delegations and their outcomes from OrchestrationDb', () => {
    const db = new OrchestrationDb(':memory:')
    onTestFinished(() => db.close())

    const r1 = db.admitBotRequest({
      rootKey: 'root-1',
      fromBotId: 'lead',
      toBotId: 'eng',
      purpose: 'handoff',
      depth: 1,
      record: JSON.stringify({
        fromBotId: 'lead',
        fromBotName: 'Lead',
        toBotId: 'eng',
        toBotName: 'Engineer'
      }),
      message: {
        id: 'msg-1',
        from: 'orca_session_id:lead',
        to: 'orca_session_id:eng',
        subject: 'Build login API',
        type: 'handoff'
      }
    })
    const r2 = db.admitBotRequest({
      rootKey: 'root-2',
      fromBotId: 'lead',
      toBotId: 'eng',
      purpose: 'question',
      depth: 1,
      record: '{}',
      message: {
        id: 'msg-2',
        from: 'orca_session_id:lead',
        to: 'orca_session_id:eng',
        subject: 'Ignore non-handoff question',
        type: 'question'
      }
    })
    const r3 = db.admitBotRequest({
      rootKey: 'root-3',
      fromBotId: 'lead',
      toBotId: 'qa',
      purpose: 'handoff',
      depth: 1,
      record: JSON.stringify({
        fromBotId: 'lead',
        fromBotName: 'Lead',
        toBotId: 'qa',
        toBotName: 'QA'
      }),
      message: {
        id: 'msg-3',
        from: 'orca_session_id:lead',
        to: 'orca_session_id:qa',
        subject: 'Verify release build',
        type: 'handoff'
      }
    })
    expect(r1.kind).toBe('sent')
    expect(r2.kind).toBe('sent')
    expect(r3.kind).toBe('sent')

    db.recordBotRequestOutcome('msg-1', 'answered')

    const bots = [
      { id: 'lead', name: 'Alice' },
      { id: 'eng', name: 'Bob' }
    ]
    const delegations = listRecentBotDelegations(db, bots, 10)
    expect(delegations).toHaveLength(2)
    expect(delegations[0]).toMatchObject({
      messageId: 'msg-3',
      fromBotName: 'Alice',
      toBotName: 'QA',
      subject: 'Verify release build',
      status: 'in_progress'
    })
    expect(delegations[1]).toMatchObject({
      messageId: 'msg-1',
      fromBotName: 'Alice',
      toBotName: 'Bob',
      subject: 'Build login API',
      status: 'answered'
    })
  })
})
