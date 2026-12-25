import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./accounts";
import { appNow } from "./column-types";
import { usageKind } from "./enums";

/**
 * Lessons count at first start or explicit map preparation; automatic preparation is uncounted. `targetId` is a plain
 * id, so usage survives content changes. `seconds` is a live call's time: the most it may run when
 * it connects, then how long it ran once it ends; 0 for every other use.
 */
export const usageRecords = pgTable(
  "usage_records",
  {
    costMicros: integer("cost_micros").default(0).notNull(),
    /** A started lesson, registered upload or saved result of a multi-step assist. */
    countedAt: timestamp("counted_at", { precision: 3 }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /** An unregistered file holds an upload until its signed token expires. */
    expiresAt: timestamp("expires_at", { precision: 3 }),
    generated: boolean().default(false).notNull(),
    guestSpendMicros: integer("guest_spend_micros"),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    kind: usageKind().notNull(),
    /** No result. The attempt still counts toward spend, never toward the learner's allowance. */
    releasedAt: timestamp("released_at", { precision: 3 }),
    seconds: integer().default(0).notNull(),
    /** Signatures issued or in flight for the same file. A failed signing gives up only its own hold. */
    signings: integer(),
    /** The company that paid, so the use never counts against the learner's own allowance. A plain id. */
    sponsorOrganizationId: uuid("sponsor_organization_id"),
    targetId: uuid("target_id").notNull(),
    /** Only the answer attempt that took a message may return it. */
    tutorRevision: integer("tutor_revision"),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "usage_records_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("usage_records_target_id_kind_idx").on(t.targetId, t.kind),
    index("usage_records_user_id_created_at_idx").on(t.userId, t.createdAt),
    index("usage_records_user_id_kind_counted_at_idx").on(t.userId, t.kind, t.countedAt),
    uniqueIndex("usage_records_user_id_kind_target_id_key").on(t.userId, t.kind, t.targetId),
  ],
);
export type UsageRecord = typeof usageRecords.$inferSelect;

/** All guests share one daily ceiling, however many there are. Accounts never take from it. */
export const guestSpendDays = pgTable("guest_spend_days", {
  day: date({ mode: "date" }).primaryKey(),
  spentMicros: integer("spent_micros").default(0).notNull(),
});
export type GuestSpendDay = typeof guestSpendDays.$inferSelect;

/**
 * A model grade claimed before it runs; notebook answers also retain their result for retries.
 * `questionId` is the step's or item's plain id.
 */
export const modelGrades = pgTable(
  "model_grades",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    questionId: uuid("question_id").notNull(),
    result: jsonb(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "model_grades_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("model_grades_user_id_question_id_created_at_idx").on(
      t.userId,
      t.questionId,
      t.createdAt,
    ),
  ],
);
export type ModelGrade = typeof modelGrades.$inferSelect;

/** The guest prompt budget charge committed for a durable workflow run. */
export const writingPromptSpends = pgTable("writing_prompt_spend", {
  count: integer().notNull(),
  runId: text("run_id").primaryKey(),
});
export type WritingPromptSpend = typeof writingPromptSpends.$inferSelect;
