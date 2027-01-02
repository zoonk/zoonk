import { sql } from "drizzle-orm";
import {
  date,
  foreignKey,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { users } from "./accounts";
import { appNow } from "./column-types";
import { courses } from "./courses";
import { certificateKind, courseLevel } from "./enums";
import { goals } from "./goals";

/**
 * Titles and numbers are snapshots, so a certificate reads the same after its course changes or
 * goes away. `key` awards each once: "<courseId>:<level>" for a course level, the goal for a plan
 * certified whole, "<language>:<level>" for a language level. Every learner earns the row; only
 * `issuedAt` makes it a certificate they can show. A school's own people have theirs from the school:
 * `key` is then the course, and it stays checkable after the school leaves.
 */
export const certificates = pgTable.withRLS(
  "certificates",
  {
    /** The public verification id, short enough to type from paper. */
    code: varchar({ length: 12 }).notNull(),
    /** The learner's local day, fixed when it was earned. */
    completedOn: date("completed_on", { mode: "date" }),
    completedAt: timestamp("completed_at", { precision: 3 }),
    testedAt: timestamp("tested_at", { precision: 3 }),
    courseId: uuid("course_id"),
    /** The course level it certifies; null for a plan certified whole and for language levels. */
    courseLevel: courseLevel("course_level"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    details: jsonb().default({}).notNull(),
    goalId: uuid("goal_id"),
    holderId: uuid("holder_id"),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    /** Set once the learner has Plus, and kept after it ends; null while it's locked. */
    issuedAt: timestamp("issued_at", { precision: 3 }),
    /** The school or town that gave it, and who has it there. Plain ids. */
    issuerId: uuid("issuer_id"),
    /** The school's name that day. */
    issuerName: text("issuer_name"),
    key: text().notNull(),
    kind: certificateKind().notNull(),
    /** The learner's language: the certificate's own words are written in it. */
    language: varchar({ length: 10 }).notNull(),
    /** The CEFR level, for a language level. */
    level: varchar({ length: 2 }),
    /**
     * The most anyone with the code may read of who a school gave it to: initials alone for a child. The whole
     * name is only in the school's records.
     */
    publicName: text("public_name"),
    shownAt: timestamp("shown_at", { precision: 3 }),
    targetLanguage: varchar("target_language", { length: 10 }),
    /** A course's title; null for language kinds, which are named from `targetLanguage`. */
    title: text(),
    /** Null for one a school gave. */
    userId: uuid("user_id"),
  },
  (t) => [
    foreignKey({
      columns: [t.courseId],
      foreignColumns: [courses.id],
      name: "certificates_course_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.goalId],
      foreignColumns: [goals.id],
      name: "certificates_goal_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "certificates_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("certificates_code_key").on(t.code),
    index("certificates_course_id_idx").on(t.courseId),
    index("certificates_goal_id_idx").on(t.goalId),
    uniqueIndex("certificates_holder_id_kind_key_key").on(t.holderId, t.kind, t.key),
    index("certificates_issuer_id_idx").on(t.issuerId),
    uniqueIndex("certificates_user_id_kind_key_key").on(t.userId, t.kind, t.key),
  ],
);
export type Certificate = typeof certificates.$inferSelect;
