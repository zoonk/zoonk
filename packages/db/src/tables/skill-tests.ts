import { sql } from "drizzle-orm";
import {
  boolean,
  foreignKey,
  index,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { users } from "./accounts";
import { certificateKind, courseLevel } from "./enums";
import { languageConversations } from "./language";

export type HeardCall = {
  /** Pieces in the order they came, timed from the call's start. */
  speech: { endMs: number; speaker: "character" | "learner"; startMs: number; text: string }[];
  /**
   * What our own line saw: it's on the call, the call is over, or the line failed while the call went
   * on, which is ours and never something its app can cause.
   */
  state: "closed" | "joined" | "lost";
};

export const skillTests = pgTable(
  "skill_tests",
  {
    asked: smallint().notNull(),
    conversationId: uuid("conversation_id"),
    courseId: uuid("course_id"),
    courseLevel: courseLevel("course_level"),
    dueAt: timestamp("due_at", { precision: 3 }).notNull(),
    finishedAt: timestamp("finished_at", { precision: 3 }),
    /**
     * What our server heard of the test's own calls, by connection. It's here because a call's row
     * outlives its learner's account.
     */
    heard: jsonb().$type<Record<string, HeardCall>>().default({}).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    key: text().notNull(),
    kind: certificateKind().notNull(),
    language: varchar({ length: 10 }).notNull(),
    level: varchar({ length: 2 }),
    minutes: smallint().notNull(),
    passed: boolean(),
    /** Set while the clock is stopped for something of ours that failed: what's left runs from here to `dueAt`. */
    pausedAt: timestamp("paused_at", { precision: 3 }),
    profileSkillId: uuid("profile_skill_id"),
    questions: jsonb().$type<{ id: string; skillId: string }[]>().notNull(),
    right: smallint(),
    startedAt: timestamp("started_at", { precision: 3 }).notNull(),
    targetLanguage: varchar("target_language", { length: 10 }),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "skill_tests_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.conversationId],
      foreignColumns: [languageConversations.id],
      name: "skill_tests_conversation_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    uniqueIndex("skill_tests_open_key")
      .on(t.userId, t.kind, t.key)
      .where(sql`finished_at IS NULL`),
    uniqueIndex("skill_tests_conversation_id_key").on(t.conversationId),
    index("skill_tests_history_idx").on(t.userId, t.kind, t.key, t.startedAt),
  ],
);
export type SkillTest = typeof skillTests.$inferSelect;
