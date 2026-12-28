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

export const skillTests = pgTable(
  "skill_tests",
  {
    asked: smallint().notNull(),
    conversationId: uuid("conversation_id"),
    courseId: uuid("course_id"),
    courseLevel: courseLevel("course_level"),
    /** Null once the clock stopped for something of ours that failed: only the test's last part ends it. */
    dueAt: timestamp("due_at", { precision: 3 }),
    finishedAt: timestamp("finished_at", { precision: 3 }),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    key: text().notNull(),
    kind: certificateKind().notNull(),
    language: varchar({ length: 10 }).notNull(),
    level: varchar({ length: 2 }),
    minutes: smallint().notNull(),
    passed: boolean(),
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
