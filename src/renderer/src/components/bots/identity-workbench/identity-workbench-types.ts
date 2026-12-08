export type BotIdentityFileSelection =
  | { kind: 'agents' }
  | { kind: 'soul' }
  | { kind: 'memory' }
  | { kind: 'topic'; fileName: string }

export function botIdentityFileKey(selection: BotIdentityFileSelection): string {
  return selection.kind === 'topic' ? `topic:${selection.fileName}` : selection.kind
}
