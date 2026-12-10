// Bot items on this host (bot-items.sqlite, next to bot-work.sqlite): one row of current state per
// item and an append-only event log, each write one transaction with any mail it owes. The status machine and who may write which field are enforced inside those transactions.
import SyncDatabase from '../sqlite/sync-database'
import { AGENT_SESSION_ATTACHMENTS_DIR_NAME } from '../../shared/agent-session/agent-session-attachments'
import { hardenSqliteDatabaseFiles } from '../sqlite/harden-database-files'
import { BotItemError } from './bot-item-error'
import { ensureKeptWaitingAsks } from './bot-item-waiting-ask-keep'
import { migrateBotItems } from './bot-items-schema'
import { BotItemsOwner } from './bot-items-owner'
import {
  BotPrWatchTables,
  type BotPrWatchArmInput,
  type BotPrWatchSyncScope
} from './bot-pr-watch-tables'
import type { BotPrWatchPatch } from './bot-pr-watch-triggers'
import { ownerCommentAttachmentBody } from './bot-item-comment-attachment-body'
import { agentSessionAttachmentReferences } from '../native-chat/agent-session-attachments/agent-session-attachment-references'
import { eventRecordOf } from './bot-items-rows'
import { BotItemNeedsYouCounts } from './bot-item-needs-you-counts'
import {
  assertBotItemAddable,
  assertBotItemLinkRoom,
  assertBotItemText,
  linkWords,
  uniqueBotItemLinks,
  type BotItemAddInput,
  type BotItemLinkInput,
  type BotItemOwnerActor,
  type BotItemWriteOutcome
} from './bot-items-input'
import type { BotItemListQuery } from './bot-items-reads'

export { BotItemError }

const OWED_ATTACHMENT_COMMENTS = `mail = 'owed' AND kind = 'commented'
  AND json_extract(actor, '$.kind') = 'owner'
  AND (json_array_length(data, '$.images') > 0
    OR instr(lower(json_extract(data, '$.text')), '${AGENT_SESSION_ATTACHMENTS_DIR_NAME}') > 0)`

export class BotItemsStore extends BotItemsOwner {
  private readonly needsYouCounts = new BotItemNeedsYouCounts(this.db)
  private readonly prWatches = new BotPrWatchTables(this.db, this.readOnly, (write) =>
    this.transaction(write)
  )

  /** The file lives in the profile folder, which exists before any runtime reads it. */
  static open(path: string): BotItemsStore {
    const db = new SyncDatabase(path)
    db.pragma('journal_mode = WAL')
    db.pragma('busy_timeout = 5000')
    const access = migrateBotItems(db)
    if (access === 'current') {
      ensureKeptWaitingAsks(db)
      db.exec(`CREATE INDEX IF NOT EXISTS idx_item_events_comment_request
        ON item_events(item_uid, json_extract(data, '$.requestId'))
        WHERE kind = 'commented' AND json_extract(data, '$.requestId') IS NOT NULL;
        CREATE INDEX IF NOT EXISTS idx_item_events_owed_attachment_comments
        ON item_events(id) WHERE ${OWED_ATTACHMENT_COMMENTS};
        CREATE INDEX IF NOT EXISTS idx_item_events_status_at
        ON item_events(item_uid, created_at) WHERE kind = 'status';
        CREATE INDEX IF NOT EXISTS idx_items_owner_chat
        ON items(owner_bot_id, chat_id)`)
    }
    if (path !== ':memory:') {
      hardenSqliteDatabaseFiles(path)
    }
    return new BotItemsStore(db, access === 'read-only', access === 'current')
  }

  /** Visible Needs you counts and newest non-owner events, plus the next time to refresh. */
  needsYou(
    botIds: readonly string[],
    now: number,
    legacyDays?: Readonly<Record<string, number | null>>,
    people: Pick<BotItemListQuery, 'actsForAccounts'> = { actsForAccounts: null }
  ) {
    return this.needsYouCounts.read(botIds, now, legacyDays, people)
  }

  /** Accepted uploads stay with the outbox until mail has custody, even when the first chat is deleted. */
  owedCommentAttachmentUploads(root: string): string[] {
    const uploads = new Set<string>()
    const rows = this.db
      .prepare(`SELECT * FROM item_events WHERE ${OWED_ATTACHMENT_COMMENTS} ORDER BY id`)
      .iterate()
    for (const row of rows) {
      const body = ownerCommentAttachmentBody(eventRecordOf(row))
      if (body) {
        for (const id of agentSessionAttachmentReferences(root, body)) {
          uploads.add(id)
        }
      }
    }
    return [...uploads]
  }

  prWatchByPr = (prSubject: string) => this.prWatches.byPr(prSubject)
  prWatchArm = (input: BotPrWatchArmInput) => this.prWatches.arm(input)
  prWatchUpdate = (botId: string, prSubject: string, patch: BotPrWatchPatch) =>
    this.prWatches.update(botId, prSubject, patch)
  prWatchMarkTerminal = (
    prSubject: string,
    reason: 'merged' | 'closed',
    eventKey: string | null,
    now = Date.now()
  ) => this.prWatches.markTerminal(prSubject, reason, eventKey, now)
  prWatchSync = (scope: BotPrWatchSyncScope, now = Date.now()) => this.prWatches.sync(scope, now)
  prWatchForgetBot = (botId: string) => this.prWatches.forgetBot(botId)

  /** Creates a native item on a bot's list as the human owner without altering table schemas. */
  ownerAdd(
    input: BotItemAddInput,
    actor: BotItemOwnerActor,
    wake = false,
    now = Date.now()
  ): BotItemWriteOutcome {
    const links = uniqueBotItemLinks(input.links)
    assertBotItemAddable({ ...input, links })
    return this.transaction(() => this.insertItem({ ...input, links }, actor, now, wake))
  }

  /** Edits native item text fields and/or attaches new links as the human owner. */
  ownerEdit(
    uid: string,
    changes: {
      title?: string
      description?: string | null
      doneMeans?: string | null
      links?: readonly BotItemLinkInput[]
    },
    actor: BotItemOwnerActor,
    now = Date.now()
  ): BotItemWriteOutcome {
    if (changes.title !== undefined) {
      assertBotItemText('title', changes.title)
      if (!changes.title.trim()) {
        throw new BotItemError('invalid_argument', 'An item needs a title.')
      }
    }
    if (typeof changes.description === 'string') {
      assertBotItemText('description', changes.description)
    }
    if (typeof changes.doneMeans === 'string') {
      assertBotItemText('doneMeans', changes.doneMeans)
    }
    return this.transaction(() => {
      const item = this.requireItem(uid)
      const fields: Partial<
        Record<'title' | 'description' | 'doneMeans', { from: string | null; to: string | null }>
      > = {}
      const candidates = {
        title: changes.title?.trim(),
        description:
          changes.description === undefined
            ? undefined
            : changes.description === null || changes.description === ''
              ? null
              : changes.description,
        doneMeans:
          changes.doneMeans === undefined
            ? undefined
            : changes.doneMeans === null || changes.doneMeans === ''
              ? null
              : changes.doneMeans
      }
      for (const field of ['title', 'description', 'doneMeans'] as const) {
        const nextVal = candidates[field]
        if (nextVal !== undefined && nextVal !== item[field]) {
          fields[field] = { from: item[field], to: nextVal }
        }
      }
      let eventId: number | null = null
      if (Object.keys(fields).length > 0) {
        const nextTitle = fields.title ? fields.title.to : item.title
        const nextDesc = fields.description ? fields.description.to : item.description
        const nextDoneMeans = fields.doneMeans ? fields.doneMeans.to : item.doneMeans
        this.db
          .prepare('UPDATE items SET title = ?, description = ?, done_means = ? WHERE uid = ?')
          .run(nextTitle ?? item.title, nextDesc, nextDoneMeans, item.uid)
        eventId = this.appendEvent(uid, 'edited', actor, { fields }, true, now)
      }
      if (changes.links && changes.links.length > 0) {
        const existing = this.links(uid)
        const existingKeys = new Set(existing.map(linkWords))
        const fresh = uniqueBotItemLinks(changes.links).filter(
          (entry) => !existingKeys.has(linkWords(entry))
        )
        if (fresh.length > 0) {
          assertBotItemLinkRoom(existing.length, fresh.length)
          const linkEventId = this.appendEvent(
            uid,
            'linked',
            actor,
            { links: fresh.map(linkWords) },
            true,
            now
          )
          this.insertLinks(uid, fresh, linkEventId)
          eventId = linkEventId
        }
      }
      return eventId === null ? { uid, eventId: null, unchanged: true } : { uid, eventId }
    })
  }

  shrinkMemory(): void {
    if (!this.db.isTransaction) {
      try {
        this.db.pragma('shrink_memory')
      } catch {
        // Best-effort release of idle SQLite page cache.
      }
    }
  }
}
