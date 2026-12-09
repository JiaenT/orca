import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { createBot, updateBot } from '@/lib/bot-catalog'
import { callBotGroupRpc } from '@/lib/bot-group-rpc'
import { openBotGroup } from '@/lib/bot-group-catalog'
import { refreshBotGroups } from '@/lib/bot-group-list'
import { botRefKey, callBotRpc } from '@/lib/bot-hosts'
import type { Bot } from '../../../../shared/bot-types'
import {
  DEFAULT_PMO_BOT_NAME,
  DEFAULT_PMO_BOT_SEED,
  DEFAULT_PMO_TITLE,
  type BotGroup,
  type BotGroupPmoApprovalMode
} from '../../../../shared/bots/bot-group'
import {
  BOT_GROUP_NAME_MAX_LENGTH,
  botGroupMissing,
  botGroupNameSuggestion,
  botGroupPickOrder,
  botGroupUnchanged
} from '../../../../shared/bots/bot-group-pick'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import { sliceAtCodeUnitLimit } from '../../../../shared/text/surrogate-safe-text-slice'
import { botErrorText } from './bot-presentation'
import { remoteRoster } from './bot-group-members-dialog-roster'
import {
  CREATE_NEW_PMO_VALUE,
  type BotGroupPmoDraftState
} from './project-room/BotGroupPmoSettingsControl'

/** Opens a group just made; a failed open offers Retry so Create won't duplicate it. */
export function openCreatedGroup(group: BotGroup): void {
  void openBotGroup(group).catch((error: unknown) =>
    toast.error(
      translate('bots.groups.createdNotOpened', 'Created “{{name}}”, but couldn’t open it.', {
        name: group.name
      }),
      {
        id: `bot-group-open:${group.id}`,
        description: botErrorText(error),
        duration: 10000,
        action: {
          label: translate('bots.groups.retryOpen', 'Retry'),
          onClick: () => openCreatedGroup(group)
        }
      }
    )
  )
}

/** The shared suggestion, in this client's words. */
export function suggestGroupName(names: readonly string[]): string | null {
  const suggestion = botGroupNameSuggestion(names)
  if (!suggestion) {
    return null
  }
  const text =
    suggestion.key === 'suggestTwo'
      ? translate('bots.groups.suggestTwo', '{{a}} & {{b}}', suggestion.values)
      : suggestion.key === 'suggestThree'
        ? translate('bots.groups.suggestThree', '{{a}}, {{b}} & {{c}}', suggestion.values)
        : translate('bots.groups.suggestMore', '{{a}}, {{b}} & {{count}} more', suggestion.values)
  return sliceAtCodeUnitLimit(text, BOT_GROUP_NAME_MAX_LENGTH)
}

export function groupDialogMissingText(missing: ReturnType<typeof botGroupMissing>): string | null {
  return missing === 'pickTwo'
    ? translate('bots.groups.pickTwo', 'Pick 2 or more bots')
    : missing === 'pickOne'
      ? translate('bots.groups.pickOne', 'Pick a bot')
      : missing === 'nameIt'
        ? translate('bots.groups.nameIt', 'Name the group')
        : null
}

export function sameOrderedIds(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((id, index) => id === right[index])
}

export function evaluateBotGroupDialogPick(params: {
  group: BotGroup | undefined
  name: string
  savedKeys: readonly string[]
  selected: readonly string[]
  allBots: readonly Bot[]
  canMix: boolean
  pmoState: BotGroupPmoDraftState
  savedPmoChoice: string | null
  savedPmoApprovalMode: BotGroupPmoApprovalMode
  projectRepoIds: readonly string[]
  savedRepoIds: readonly string[]
  autoRelayCap: number | null
  savedAutoRelayCap: number | null
  projectBrief: string
  loadedBrief: string
}) {
  const order = botGroupPickOrder(params.savedKeys, params.selected)
  const picked = order.flatMap((key) => params.allBots.find((bot) => botRefKey(bot) === key) ?? [])
  const willAddPmo =
    params.pmoState.choice !== null &&
    (params.pmoState.choice === CREATE_NEW_PMO_VALUE ||
      !picked.some(
        (bot) => bot.id === params.pmoState.choice && bot.hostId === LOCAL_EXECUTION_HOST_ID
      ))
  const pickHosts = new Set(picked.map((bot) => bot.hostId))
  if (willAddPmo) {
    pickHosts.add(LOCAL_EXECUTION_HOST_ID)
  }
  const hostedHere = params.group
    ? params.group.hostId === LOCAL_EXECUTION_HOST_ID
    : pickHosts.size > 1
  const needsLocal =
    params.canMix && hostedHere && order.length > 0 && !pickHosts.has(LOCAL_EXECUTION_HOST_ID)
  const suggestion = params.name ? null : suggestGroupName(picked.map((bot) => bot.name))
  const missing = needsLocal
    ? params.group
      ? translate(
          'bots.groups.needsLocalBot',
          'This group needs at least one bot on this computer.'
        )
      : translate('bots.groups.pickLocalBot', 'Pick a bot on this computer')
    : groupDialogMissingText(
        botGroupMissing(
          order.length + (willAddPmo ? 1 : 0),
          params.name,
          params.group !== undefined
        )
      )
  const groupSettingsUnchanged =
    params.group !== undefined &&
    botGroupUnchanged({ name: params.group.name, botIds: params.savedKeys }, params.name, order) &&
    sameOrderedIds(params.projectRepoIds, params.savedRepoIds) &&
    params.autoRelayCap === params.savedAutoRelayCap &&
    params.pmoState.choice === params.savedPmoChoice &&
    params.pmoState.approvalMode === params.savedPmoApprovalMode
  const briefChanged = params.projectBrief !== params.loadedBrief
  return {
    order,
    picked,
    suggestion,
    missing,
    groupSettingsUnchanged,
    briefChanged,
    unchanged: params.group !== undefined && groupSettingsUnchanged && !briefChanged
  }
}

function uniquePmoName(bots: readonly Bot[]): string {
  const used = new Set(bots.map((bot) => bot.name.toLowerCase()))
  if (!used.has(DEFAULT_PMO_BOT_NAME.toLowerCase())) {
    return DEFAULT_PMO_BOT_NAME
  }
  for (let index = 2; index < 100; index += 1) {
    const candidate = `${DEFAULT_PMO_BOT_NAME} ${index}`
    if (!used.has(candidate.toLowerCase())) {
      return candidate
    }
  }
  return `${DEFAULT_PMO_BOT_NAME} ${Date.now()}`
}

export function useGroupDialogBriefState(group: BotGroup | undefined) {
  const [loadedBrief, setLoadedBrief] = useState('')
  const [projectBrief, setProjectBrief] = useState('')
  const briefDirtyRef = useRef(false)
  const groupId = group?.id
  const groupHostId = group?.hostId
  useEffect(() => {
    if (!groupId || !groupHostId) {
      return
    }
    let cancelled = false
    void callBotRpc<{ content: string }>({ hostId: groupHostId }, 'bots.groups.brief.read', {
      groupId
    })
      .then((res) => {
        if (!cancelled) {
          setLoadedBrief(res.content)
          setProjectBrief((current) => (briefDirtyRef.current ? current : res.content))
        }
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [groupId, groupHostId])
  return {
    loadedBrief,
    projectBrief,
    onChangeProjectBrief: (value: string) => {
      briefDirtyRef.current = true
      setProjectBrief(value)
    }
  }
}

export async function saveBotGroupDialog(params: {
  group: BotGroup | undefined
  name: string
  picked: readonly Bot[]
  allBots: readonly Bot[]
  order: readonly string[]
  canMix: boolean
  pmoChoice: string | null
  pmoApprovalMode: BotGroupPmoApprovalMode
  projectRepoIds: readonly string[]
  autoRelayCap: number | null
  projectBrief: string
  groupSettingsUnchanged: boolean
  briefChanged: boolean
  onClose: () => void
}): Promise<void> {
  const {
    group,
    name,
    picked,
    allBots,
    order,
    canMix,
    pmoChoice,
    pmoApprovalMode,
    projectRepoIds,
    autoRelayCap,
    projectBrief,
    groupSettingsUnchanged,
    briefChanged,
    onClose
  } = params
  const pickHosts = new Set(picked.map((bot) => bot.hostId))
  const spans = pickHosts.size > 1 || (group?.remoteMembers?.length ?? 0) > 0
  const host = group ?? (spans ? { hostId: LOCAL_EXECUTION_HOST_ID } : picked[0])
  const local = picked.filter((bot) => bot.hostId === host.hostId)
  let resolvedPmoBotId: string | null = null
  if (host.hostId === LOCAL_EXECUTION_HOST_ID && pmoChoice) {
    if (pmoChoice === CREATE_NEW_PMO_VALUE) {
      const created = await createBot(LOCAL_EXECUTION_HOST_ID, {
        name: uniquePmoName(allBots),
        title: DEFAULT_PMO_TITLE,
        isProjectManager: true,
        agent: picked[0]?.agent ?? 'claude',
        seed: DEFAULT_PMO_BOT_SEED
      })
      resolvedPmoBotId = created.id
    } else {
      const existing = allBots.find(
        (candidate) => candidate.id === pmoChoice && candidate.hostId === LOCAL_EXECUTION_HOST_ID
      )
      if (existing) {
        if (!existing.isProjectManager) {
          await updateBot(existing, { isProjectManager: true })
        }
        resolvedPmoBotId = existing.id
      }
    }
  }
  const localBotIds = local.map((bot) => bot.id)
  if (resolvedPmoBotId && !localBotIds.includes(resolvedPmoBotId)) {
    localBotIds.push(resolvedPmoBotId)
  }
  const remoteBots =
    canMix && host.hostId === LOCAL_EXECUTION_HOST_ID
      ? remoteRoster(order, allBots, group)
      : undefined
  const roster = {
    name: name.trim(),
    botIds: localBotIds,
    ...(spans && remoteBots ? { remoteBots } : {}),
    projectRepoIds,
    autoRelayCap,
    pmoBotId: resolvedPmoBotId,
    pmoApprovalMode: resolvedPmoBotId ? pmoApprovalMode : null
  }
  if (!group) {
    const { group: saved } = await callBotGroupRpc<{ group: BotGroup }>(
      host,
      'bots.groups.create',
      {
        ...roster,
        ...(projectBrief.trim() ? { projectBrief } : {})
      }
    )
    await refreshBotGroups()
    onClose()
    openCreatedGroup(saved)
    return
  }
  if (!groupSettingsUnchanged) {
    await callBotGroupRpc<{ group: BotGroup }>(group, 'bots.groups.update', {
      groupId: group.id,
      revision: group.revision,
      ...roster
    })
  }
  if (briefChanged) {
    await callBotRpc(group, 'bots.groups.brief.write', {
      groupId: group.id,
      content: projectBrief
    })
  }
  await refreshBotGroups()
  onClose()
}
