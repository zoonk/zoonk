import { sql } from "drizzle-orm";
import {
  boolean,
  doublePrecision,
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
import { memoryCategory, memoryFactStatus, memoryOrigin, milestoneKind } from "./enums";

/**
 * Sensitive facts are stored only when the learner explicitly asks. Deleted facts are purged 30
 * days after `deletedAt`, taking the facts they replaced.
 */
export const memoryFacts = pgTable(
  "memory_facts",
  {
    category: memoryCategory().notNull(),
    confidence: doublePrecision(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    deletedAt: timestamp("deleted_at", { precision: 3 }),
    expiresAt: timestamp("expires_at", { precision: 3 }),
    generatedAt: timestamp("generated_at", { precision: 3 }),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    lastUsedAt: timestamp("last_used_at", { precision: 3 }),
    model: text(),
    origin: memoryOrigin().notNull(),
    /** Structured profile answer, cleared when the learner rewords the fact. */
    profileAnswer: jsonb("profile_answer"),
    promptVersion: text("prompt_version"),
    runId: text("run_id"),
    sensitive: boolean().default(false).notNull(),
    sourceRef: jsonb("source_ref"),
    statement: text().notNull(),
    status: memoryFactStatus().default("active").notNull(),
    supersededById: uuid("superseded_by_id"),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.supersededById],
      foreignColumns: [t.id],
      name: "memory_facts_superseded_by_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "memory_facts_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("memory_facts_deleted_at_idx").on(t.deletedAt),
    index("memory_facts_superseded_by_id_idx").on(t.supersededById),
    index("memory_facts_user_id_category_status_idx").on(t.userId, t.category, t.status),
  ],
);
export type MemoryFact = typeof memoryFacts.$inferSelect;

/** Each is celebrated once (`shownAt`). */
export const milestones = pgTable(
  "milestones",
  {
    earnedAt: timestamp("earned_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    key: text().notNull(),
    kind: milestoneKind().notNull(),
    shownAt: timestamp("shown_at", { precision: 3 }),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({ columns: [t.userId], foreignColumns: [users.id], name: "milestones_user_id_fkey" })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("milestones_user_id_kind_key_key").on(t.userId, t.kind, t.key),
  ],
);
export type Milestone = typeof milestones.$inferSelect;
