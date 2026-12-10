import { useMemo, useSyncExternalStore } from 'react'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type { BotApprovalRecord, BotInboxNeedsYouItem } from '../../../shared/bots/bot-group'
import { LOCAL_EXECUTION_HOST_ID } from '../../../shared/execution-host/execution-host'
import type { OpcIssue } from '../../../shared/opc'
import { reuseEqualJson } from '../../../shared/reuse-equal-json'
import { refreshBotGroups } from './bot-group-list'
import { botHostTarget } from './bot-hosts'
import { onBotsChanged } from './bots-changed-window-event'

export type OpcInboxSnapshot = {
  approvals: readonly BotApprovalRecord[]
  pendingApprovalsCount: number
  needsYouItems: readonly BotInboxNeedsYouItem[]
  needsYouCount: number
  needsHumanIssues: readonly OpcIssue[]
  needsHumanIssuesCount: number
  loaded: boolean
  loading: boolean
}

const EMPTY_APPROVALS: readonly BotApprovalRecord[] = []
const EMPTY_NEEDS_YOU: readonly BotInboxNeedsYouItem[] = []
const EMPTY_ISSUES: readonly OpcIssue[] = []

const EMPTY_SNAPSHOT: OpcInboxSnapshot = {
  approvals: EMPTY_APPROVALS,
  pendingApprovalsCount: 0,
  needsYouItems: EMPTY_NEEDS_YOU,
  needsYouCount: 0,
  needsHumanIssues: EMPTY_ISSUES,
  needsHumanIssuesCount: 0,
  loaded: false,
  loading: false
}

let snapshot: OpcInboxSnapshot = EMPTY_SNAPSHOT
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

function setSnapshot(next: OpcInboxSnapshot): void {
  if (
    snapshot.loaded === next.loaded &&
    snapshot.loading === next.loading &&
    snapshot.pendingApprovalsCount === next.pendingApprovalsCount &&
    snapshot.needsYouCount === next.needsYouCount &&
    snapshot.needsHumanIssuesCount === next.needsHumanIssuesCount &&
    snapshot.approvals === next.approvals &&
    snapshot.needsYouItems === next.needsYouItems &&
    snapshot.needsHumanIssues === next.needsHumanIssues
  ) {
    return
  }
  snapshot = next
  emit()
}

export async function refreshOpcInbox(): Promise<void> {
  if (inflight) {
    return inflight
  }
  const seq = ++requestSeq
  setSnapshot({ ...snapshot, loading: true })
  inflight = Promise.all([
    callRuntimeRpc<{ approvals: BotApprovalRecord[]; pendingCount: number }>(
      botHostTarget(LOCAL_EXECUTION_HOST_ID),
      'bots.approvals.list',
      { status: 'all', limit: 200 }
    ),
    callRuntimeRpc<{ items: BotInboxNeedsYouItem[]; totalCount: number }>(
      botHostTarget(LOCAL_EXECUTION_HOST_ID),
      'bots.inbox.needsYou',
      { limit: 100 }
    ),
    callRuntimeRpc<{ issues: OpcIssue[]; needsHumanCount: number }>(
      botHostTarget(LOCAL_EXECUTION_HOST_ID),
      'opc.issues.list',
      { needsHumanOnly: true }
    ).catch(() => ({ issues: [] as OpcIssue[], needsHumanCount: 0 }))
  ])
    .then(([approvalsRes, needsRes, issuesRes]) => {
      if (seq !== requestSeq) {
        return
      }
      const nextApprovals = reuseEqualJson(snapshot.approvals, approvalsRes.approvals)
      const nextNeedsYou = reuseEqualJson(snapshot.needsYouItems, needsRes.items)
      const needsHumanList = (issuesRes.issues ?? []).filter((entry) => entry.needsHuman)
      const nextNeedsHumanIssues = reuseEqualJson(snapshot.needsHumanIssues, needsHumanList)
      setSnapshot({
        approvals: nextApprovals,
        pendingApprovalsCount: approvalsRes.pendingCount,
        needsYouItems: nextNeedsYou,
        needsYouCount: needsRes.totalCount,
        needsHumanIssues: nextNeedsHumanIssues,
        needsHumanIssuesCount: issuesRes.needsHumanCount,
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

export async function resolveOpcApproval(
  approvalId: string,
  decision: 'approve' | 'reject',
  note?: string
): Promise<BotApprovalRecord> {
  const { approval } = await callRuntimeRpc<{ approval: BotApprovalRecord }>(
    botHostTarget(LOCAL_EXECUTION_HOST_ID),
    'bots.approvals.resolve',
    {
      approvalId,
      decision,
      ...(note?.trim() ? { note: note.trim() } : {})
    }
  )
  await refreshOpcInbox()
  if (
    decision === 'approve' &&
    (approval.kind === 'add_group_members' || approval.kind === 'create_group_task')
  ) {
    await refreshBotGroups()
  }
  return approval
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  if (watchers++ === 0) {
    stopListening = onBotsChanged(
      () => {
        void refreshOpcInbox()
      },
      LOCAL_EXECUTION_HOST_ID,
      { kinds: ['approvals', 'items', 'bot', 'opcIssues'] }
    )
    void refreshOpcInbox()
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
const readSnapshot = (): OpcInboxSnapshot => snapshot
const readEmptySnapshot = (): OpcInboxSnapshot => EMPTY_SNAPSHOT

export function useOpcInboxSnapshot(enabled = true): OpcInboxSnapshot {
  return useSyncExternalStore(
    enabled ? subscribe : subscribeToNothing,
    enabled ? readSnapshot : readEmptySnapshot,
    enabled ? readSnapshot : readEmptySnapshot
  )
}

export function useOpcInboxBadgeCount(enabled = true): number {
  const current = useOpcInboxSnapshot(enabled)
  return enabled
    ? current.pendingApprovalsCount + current.needsYouCount + current.needsHumanIssuesCount
    : 0
}

export function useGroupPendingApprovals(
  groupId: string | undefined,
  enabled = true
): readonly BotApprovalRecord[] {
  const current = useOpcInboxSnapshot(enabled && Boolean(groupId))
  return useMemo(() => {
    if (!groupId || !enabled) {
      return EMPTY_APPROVALS
    }
    return current.approvals.filter(
      (entry) => entry.status === 'pending' && entry.groupId === groupId
    )
  }, [current.approvals, enabled, groupId])
}
