import { useSyncExternalStore } from 'react'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { readCachedRuntimeEnvironmentCapability } from '@/runtime/rpc/compatibility/runtime-compatibility-cache'
import { runtimeTargetEnvironmentId } from '@/runtime/rpc/targets/runtime-client-target'
import { BOTS_ITEM_CANCEL_NO_REASON_CAPABILITY } from '../../../shared/bot-runtime-capabilities'
import { botItemStatusFields } from '../../../shared/bots/bot-item-status-fields'
import type { BotItem, BotItemStatus } from '../../../shared/bots/bot-items'
import type { BotItemBoardEntry, BotItemBoardResult } from '../../../shared/bots/bot-items-board'
import { LOCAL_EXECUTION_HOST_ID } from '../../../shared/execution-host/execution-host'
import { reuseEqualJson } from '../../../shared/reuse-equal-json'
import type { BotItemsOwnerAddParams } from '../../../shared/rpc-contract/bots-items-params'
import { botHostTarget, botTarget, callBotRpc, type BotRef } from './bot-hosts'
import { onBotsChanged } from './bots-changed-window-event'
import { refreshOpcInbox } from './opc-inbox-store'

export type OpcBotItemsBoardSnapshot = {
  entries: readonly BotItemBoardEntry[]
  loaded: boolean
  loading: boolean
}

const EMPTY_ENTRIES: readonly BotItemBoardEntry[] = []

const EMPTY_SNAPSHOT: OpcBotItemsBoardSnapshot = {
  entries: EMPTY_ENTRIES,
  loaded: false,
  loading: false
}

let snapshot: OpcBotItemsBoardSnapshot = EMPTY_SNAPSHOT
let watchers = 0
let stopListening: (() => void) | null = null
let inflight: Promise<void> | null = null
let requestSeq = 0
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) {
    listener()
  }
}

function setSnapshot(next: OpcBotItemsBoardSnapshot): void {
  if (
    snapshot.loaded === next.loaded &&
    snapshot.loading === next.loading &&
    snapshot.entries === next.entries
  ) {
    return
  }
  snapshot = next
  emit()
}

export async function refreshOpcBotItemsBoard(): Promise<void> {
  if (inflight) {
    return inflight
  }
  const seq = ++requestSeq
  setSnapshot({ ...snapshot, loading: true })
  inflight = callRuntimeRpc<BotItemBoardResult>(
    botHostTarget(LOCAL_EXECUTION_HOST_ID),
    'bots.items.owner.board',
    { closedLimit: 40 }
  )
    .then((res) => {
      if (seq !== requestSeq) {
        return
      }
      const nextEntries = reuseEqualJson(snapshot.entries, res.entries)
      setSnapshot({
        entries: nextEntries,
        loaded: true,
        loading: false
      })
    })
    .catch(() => {
      if (seq === requestSeq) {
        setSnapshot({ ...snapshot, loading: false })
      }
    })
    .finally(() => {
      inflight = null
    })
  return inflight
}

export async function createOwnerBotItem(input: BotItemsOwnerAddParams): Promise<BotItem> {
  const { item } = await callRuntimeRpc<{ item: BotItem }>(
    botHostTarget(LOCAL_EXECUTION_HOST_ID),
    'bots.items.owner.add',
    input
  )
  await Promise.all([refreshOpcBotItemsBoard(), refreshOpcInbox()])
  return item
}

export async function moveOwnerBotItemStatus(
  bot: BotRef,
  uid: string,
  status: BotItemStatus,
  note?: string
): Promise<void> {
  const environmentId = runtimeTargetEnvironmentId(botTarget(bot))
  const cancelTakesNoReason =
    environmentId === null ||
    readCachedRuntimeEnvironmentCapability(environmentId, BOTS_ITEM_CANCEL_NO_REASON_CAPABILITY) ===
      true
  await callBotRpc(bot, 'bots.items.owner.status', {
    botId: bot.id,
    items: [uid],
    ...botItemStatusFields(status, note, cancelTakesNoReason)
  })
  await Promise.all([refreshOpcBotItemsBoard(), refreshOpcInbox()])
}

export async function reassignOwnerBotItem(
  bot: BotRef,
  uid: string,
  assignee: { kind: 'bot'; botId: string } | { kind: 'owner' }
): Promise<void> {
  await callBotRpc(bot, 'bots.items.owner.reassign', {
    botId: bot.id,
    item: uid,
    assignee
  })
  await Promise.all([refreshOpcBotItemsBoard(), refreshOpcInbox()])
}

export async function commentOwnerBotItem(
  bot: BotRef,
  uid: string,
  text: string,
  questionId?: string
): Promise<void> {
  await callBotRpc(bot, 'bots.items.owner.comment', {
    botId: bot.id,
    item: uid,
    text,
    ...(questionId ? { questionId } : {})
  })
  await Promise.all([refreshOpcBotItemsBoard(), refreshOpcInbox()])
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  if (watchers++ === 0) {
    stopListening = onBotsChanged(
      () => {
        void refreshOpcBotItemsBoard()
      },
      LOCAL_EXECUTION_HOST_ID,
      { kinds: ['items', 'workers', 'bot', 'groups'] }
    )
    void refreshOpcBotItemsBoard()
  }
  return () => {
    listeners.delete(listener)
    if (--watchers === 0) {
      stopListening?.()
      stopListening = null
    }
  }
}

const subscribeToNothing = (): (() => void) => () => {}
const readSnapshot = (): OpcBotItemsBoardSnapshot => snapshot
const readEmptySnapshot = (): OpcBotItemsBoardSnapshot => EMPTY_SNAPSHOT

export function useOpcBotItemsBoard(enabled = true): OpcBotItemsBoardSnapshot {
  return useSyncExternalStore(
    enabled ? subscribe : subscribeToNothing,
    enabled ? readSnapshot : readEmptySnapshot,
    enabled ? readSnapshot : readEmptySnapshot
  )
}
