import { sql } from "drizzle-orm";
import {
  boolean,
  foreignKey,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./accounts";
import { appNow } from "./column-types";
import { contentFixStatus, contentFixUnit } from "./enums";
import { feedback } from "./feedback";

/**
 * A reviewed change to content. Staff propose changes to shared Library content from the CLI, and a
 * staff person approves them in Admin with a passkey. A company's team changes its own content by
 * hand, or approves with a passkey what its AI proposed. Approving applies `changes` only while every field still
 * holds its `before`. Content ids are plain columns, so the record outlives what it changed. A
 * passkey approves the selected fixes of one batch together; each then applies on its own.
 */
export const contentFixes = pgTable(
  "content_fixes",
  {
    /** The WebAuthn challenge the approval's assertion must sign, cleared once an approval uses it. */
    approvalChallenge: text("approval_challenge"),
    approvalExpiresAt: timestamp("approval_expires_at", { precision: 3 }),
    /** The fixes proposed together, reviewed and approved on one page. */
    batchId: uuid("batch_id").notNull(),
    /** Core's `contentFixChangesSchema`: each row's fields with their `before` and `after`. */
    changes: jsonb().notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /**
     * When it applied, went stale, was rejected or was withdrawn; an approved fix waiting to apply
     * has none.
     */
    decidedAt: timestamp("decided_at", { precision: 3 }),
    deciderId: uuid("decider_id"),
    /** Core's `contentFixEffectsSchema`: what applying it does besides its changes. */
    effects: jsonb().notNull(),
    feedbackId: uuid("feedback_id"),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    media: jsonb().notNull(),
    /** Set until all proposal media is ready. */
    mediaOwedAt: timestamp("voice_owed_at", { precision: 3 }),
    /**
     * A company's AI tool asked for media the company would pay for, and nobody on its team has said
     * yes to making it. Nothing is made, held or billed until then.
     */
    mediaUnconfirmed: boolean("media_unconfirmed").default(false).notNull(),
    /**
     * The company whose content it changes, for its team to review. Null for Zoonk's staff. A plain
     * id, since losing it would hand the company's fix to staff.
     */
    organizationId: uuid("organization_id"),
    proposerClientId: text("proposer_client_id").notNull(),
    proposerId: uuid("proposer_id"),
    reason: text().notNull(),
    /**
     * What someone else had changed first and stayed out of that request, by the names it sent, so an
     * answer that got lost says the same again.
     */
    requestKept: text("request_kept").array().notNull().default([]),
    /**
     * The key a company's request came with, held by one fix of its batch, so the same request sent
     * again finds that batch.
     */
    requestKey: text("request_key"),
    revertsId: uuid("reverts_id"),
    /** Why approving found the content no longer as the fix described it. */
    staleReason: text("stale_reason"),
    status: contentFixStatus().default("proposed").notNull(),
    unit: contentFixUnit().notNull(),
    unitId: uuid("unit_id").notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.deciderId],
      foreignColumns: [users.id],
      name: "content_fixes_decider_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.feedbackId],
      foreignColumns: [feedback.id],
      name: "content_fixes_feedback_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.proposerId],
      foreignColumns: [users.id],
      name: "content_fixes_proposer_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.revertsId],
      foreignColumns: [t.id],
      name: "content_fixes_reverts_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    index("content_fixes_batch_id_idx").on(t.batchId),
    index("content_fixes_decider_id_idx").on(t.deciderId),
    index("content_fixes_feedback_id_idx").on(t.feedbackId),
    uniqueIndex("content_fixes_organization_id_request_key_key").on(t.organizationId, t.requestKey),
    index("content_fixes_organization_id_status_created_at_idx")
      .on(t.organizationId, t.status, t.createdAt)
      .where(sql`(organization_id IS NOT NULL)`),
    index("content_fixes_proposer_id_idx").on(t.proposerId),
    index("content_fixes_reverts_id_idx").on(t.revertsId),
    index("content_fixes_status_created_at_idx").on(t.status, t.createdAt),
    index("content_fixes_status_decided_at_idx").on(t.status, t.decidedAt),
    index("content_fixes_unit_unit_id_idx").on(t.unit, t.unitId),
  ],
);
export type ContentFix = typeof contentFixes.$inferSelect;
