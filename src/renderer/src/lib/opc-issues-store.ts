import { useSyncExternalStore } from 'react'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { LOCAL_EXECUTION_HOST_ID } from '../../../shared/execution-host/execution-host'
import type {
  OpcIssue,
  OpcIssueAddCommentInput,
  OpcIssueAgentReportInput,
  OpcIssueCreateInput,
  OpcIssueDiffPreview,
  OpcIssueUpdateInput
} from '../../../shared/opc'
import { reuseEqualJson } from '../../../shared/reuse-equal-json'
import { botHostTarget } from './bot-hosts'
import { onBotsChanged } from './bots-changed-window-event'

export type OpcIssuesSnapshot = {
  issues: readonly OpcIssue[]
  nextSeq: number
  needsHumanCount: number
  loaded: boolean
  loading: boolean
}

export type OpcIssueMutationResponse = {
  issue: OpcIssue
  issues: OpcIssue[]
  nextSeq: number
  needsHumanCount: number
  gateCoerced: boolean
  dispatched: boolean
  dispatchError?: string
}

const EMPTY_ISSUES: readonly OpcIssue[] = []
const EMPTY_SNAPSHOT: OpcIssuesSnapshot = {
  issues: EMPTY_ISSUES,
  nextSeq: 1,
  needsHumanCount: 0,
  loaded: false,
  loading: false
}

let snapshot: OpcIssuesSnapshot = EMPTY_SNAPSHOT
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

function setSnapshot(next: OpcIssuesSnapshot): void {
  if (
    snapshot.loaded === next.loaded &&
    snapshot.loading === next.loading &&
    snapshot.nextSeq === next.nextSeq &&
    snapshot.needsHumanCount === next.needsHumanCount &&
    snapshot.issues === next.issues
  ) {
    return
  }
  snapshot = next
  emit()
}

function applyListResult(res: {
  issues: OpcIssue[]
  nextSeq: number
  needsHumanCount: number
}): void {
  setSnapshot({
    issues: reuseEqualJson(snapshot.issues, res.issues),
    nextSeq: res.nextSeq,
    needsHumanCount: res.needsHumanCount,
    loaded: true,
    loading: false
  })
}

export async function refreshOpcIssues(): Promise<void> {
  if (inflight) {
    return inflight
  }
  const seq = ++requestSeq
  setSnapshot({ ...snapshot, loading: true })
  inflight = callRuntimeRpc<{
    issues: OpcIssue[]
    nextSeq: number
    needsHumanCount: number
  }>(botHostTarget(LOCAL_EXECUTION_HOST_ID), 'opc.issues.list', {})
    .then((res) => {
      if (seq !== requestSeq) {
        return
      }
      applyListResult(res)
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

export async function createOpcIssue(
  input: OpcIssueCreateInput
): Promise<OpcIssueMutationResponse> {
  const res = await callRuntimeRpc<OpcIssueMutationResponse>(
    botHostTarget(LOCAL_EXECUTION_HOST_ID),
    'opc.issues.create',
    input
  )
  applyListResult(res)
  return res
}

export async function updateOpcIssue(
  input: OpcIssueUpdateInput
): Promise<OpcIssueMutationResponse> {
  const res = await callRuntimeRpc<OpcIssueMutationResponse>(
    botHostTarget(LOCAL_EXECUTION_HOST_ID),
    'opc.issues.update',
    input
  )
  applyListResult(res)
  return res
}

export async function addOpcIssueComment(
  input: OpcIssueAddCommentInput
): Promise<OpcIssueMutationResponse> {
  const res = await callRuntimeRpc<OpcIssueMutationResponse>(
    botHostTarget(LOCAL_EXECUTION_HOST_ID),
    'opc.issues.addComment',
    input
  )
  applyListResult(res)
  return res
}

export async function fetchOpcIssueDiffPreview(
  issueId: string,
  maxLines?: number
): Promise<OpcIssueDiffPreview> {
  return callRuntimeRpc<OpcIssueDiffPreview>(
    botHostTarget(LOCAL_EXECUTION_HOST_ID),
    'opc.issues.getDiffPreview',
    { issueId, ...(maxLines !== undefined ? { maxLines } : {}) }
  )
}

export async function deleteOpcIssueById(issueId: string): Promise<boolean> {
  const res = await callRuntimeRpc<{
    deleted: boolean
    issues: OpcIssue[]
    nextSeq: number
    needsHumanCount: number
  }>(botHostTarget(LOCAL_EXECUTION_HOST_ID), 'opc.issues.delete', { issueId })
  applyListResult(res)
  return res.deleted
}

export async function reportOpcIssueOutcome(
  input: OpcIssueAgentReportInput
): Promise<OpcIssueMutationResponse> {
  const res = await callRuntimeRpc<OpcIssueMutationResponse>(
    botHostTarget(LOCAL_EXECUTION_HOST_ID),
    'opc.issues.report',
    input
  )
  applyListResult(res)
  return res
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  if (watchers++ === 0) {
    stopListening = onBotsChanged(
      () => {
        void refreshOpcIssues()
      },
      LOCAL_EXECUTION_HOST_ID,
      { kinds: ['opcIssues', 'groups', 'approvals', 'bot'] }
    )
    void refreshOpcIssues()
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
const readSnapshot = (): OpcIssuesSnapshot => snapshot
const readEmptySnapshot = (): OpcIssuesSnapshot => EMPTY_SNAPSHOT

export function useOpcIssuesSnapshot(enabled = true): OpcIssuesSnapshot {
  return useSyncExternalStore(
    enabled ? subscribe : subscribeToNothing,
    enabled ? readSnapshot : readEmptySnapshot,
    enabled ? readSnapshot : readEmptySnapshot
  )
}
