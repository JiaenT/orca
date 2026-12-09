import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { callBotGroupRpc } from '@/lib/bot-group-rpc'
import { openBotGroup } from '@/lib/bot-group-catalog'
import { refreshBotGroups } from '@/lib/bot-group-list'
import { callBotRpc } from '@/lib/bot-hosts'
import type { Bot } from '../../../../shared/bot-types'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import {
  BOT_GROUP_NAME_MAX_LENGTH,
  type botGroupMissing,
  botGroupNameSuggestion
} from '../../../../shared/bots/bot-group-pick'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import { sliceAtCodeUnitLimit } from '../../../../shared/text/surrogate-safe-text-slice'
import { botErrorText } from './bot-presentation'
import { remoteRoster } from './bot-group-members-dialog-roster'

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

export async function saveBotGroupDialog(params: {
  group: BotGroup | undefined
  name: string
  picked: readonly Bot[]
  allBots: readonly Bot[]
  order: readonly string[]
  canMix: boolean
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
  const remoteBots =
    canMix && host.hostId === LOCAL_EXECUTION_HOST_ID
      ? remoteRoster(order, allBots, group)
      : undefined
  const roster = {
    name: name.trim(),
    botIds: local.map((bot) => bot.id),
    ...(spans && remoteBots ? { remoteBots } : {}),
    projectRepoIds,
    autoRelayCap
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
