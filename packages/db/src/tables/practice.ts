import { sql } from "drizzle-orm";
import {
  boolean,
  doublePrecision,
  foreignKey,
  index,
  integer,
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
import { appNow } from "./column-types";
import { practiceChannel, practiceEnding, practiceSide } from "./enums";

/** Where somebody is in one lesson of something given, or of a course they opened by themselves. */
export const teamsOwnParts = pgTable(
  "teams_own_parts",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    doneAt: timestamp("done_at", { precision: 3 }),
    /** Whether the course helped, on its last part. The company sees a step for five people or more. */
    helped: boolean(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    /** The last lesson of a course with a mark. */
    isCheck: boolean("is_check").default(false).notNull(),
    /** It isn't needed to finish, such as a lesson about what a practice showed. */
    isOptional: boolean("is_optional").default(false).notNull(),
    /** What they read it in, fixed at the start. */
    language: varchar({ length: 10 }).notNull(),
    lastSeenAt: timestamp("last_seen_at", { precision: 3 }),
    /** A plain id, and the version they started, which stays playable while it's pinned. */
    lessonId: uuid("lesson_id").notNull(),
    lessonVersion: integer("lesson_version"),
    organizationId: uuid("organization_id").notNull(),
    /**
     * The furthest screen, what they revealed there and what they wrote and haven't sent, so any device opens on
     * it: core's `LessonPlace`. Null before the second screen.
     */
    place: jsonb(),
    position: smallint().notNull(),
    /** Counted by our server between two signs of life, for a law that fixes the time. */
    seconds: integer().default(0).notNull(),
    /** How they had logged in on the device that finished it. Null: not known. */
    signedInWith: text("signed_in_with"),
    /** The exact words they were shown, for the proof. */
    textHash: text("text_hash"),
    trainingId: uuid("training_id").notNull(),
    /** Of a check. The company never sees it. */
    tries: smallint().default(0).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    userId: uuid("user_id").notNull(),
    /** A plain id. Null when nobody gave it: the company isn't told. */
    workId: uuid("work_id"),
  },
  (t) => [
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "teams_own_parts_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("teams_own_parts_alone_key")
      .on(t.userId, t.organizationId, t.trainingId, t.position)
      .where(sql`(work_id IS NULL)`),
    index("teams_own_parts_lesson_id_lesson_version_idx").on(t.lessonId, t.lessonVersion),
    index("teams_own_parts_organization_id_idx").on(t.organizationId),
    index("teams_own_parts_work_id_idx").on(t.workId),
    uniqueIndex("teams_own_parts_work_key")
      .on(t.userId, t.workId, t.position)
      .where(sql`(work_id IS NOT NULL)`),
  ],
);
export type TeamsOwnPart = typeof teamsOwnParts.$inferSelect;

/** One answer in a lesson something given or opened alone. */
export const teamsOwnAnswers = pgTable(
  "teams_own_answers",
  {
    answer: jsonb().notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /** Made by the device, so sending it twice saves it once. */
    id: uuid().primaryKey(),
    /** It came back in Today on a later day, after they missed it. */
    isReturn: boolean("is_return").default(false).notNull(),
    organizationId: uuid("organization_id").notNull(),
    partId: uuid("part_id").notNull(),
    /** From 0 to 1. Null when nothing could mark it, so it counts as answered. */
    score: doublePrecision(),
    /** The screen it answers. A plain id. */
    stepId: uuid("step_id").notNull(),
    /** Which try of a check it belongs to, from 1. */
    try: smallint().default(1).notNull(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.partId],
      foreignColumns: [teamsOwnParts.id],
      name: "teams_own_answers_part_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "teams_own_answers_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("teams_own_answers_organization_id_idx").on(t.organizationId),
    index("teams_own_answers_part_id_step_id_idx").on(t.partId, t.stepId),
    index("teams_own_answers_user_id_organization_id_created_at_idx").on(
      t.userId,
      t.organizationId,
      t.createdAt,
    ),
  ],
);
export type TeamsOwnAnswer = typeof teamsOwnAnswers.$inferSelect;

/** One practice. A visitor's carries the id of Zoonk's own company. */
export const practiceRuns = pgTable(
  "practice_runs",
  {
    channel: practiceChannel().notNull(),
    /** The one it goes back into. */
    copiedFromId: uuid("copied_from_id"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    endedAt: timestamp("ended_at", { precision: 3 }),
    ending: practiceEnding(),
    /** The money set aside for it. Null with a colleague, or while it's free. */
    holdId: uuid("hold_id"),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    /** Where it is now, as core's rules moved it. The model never decides it. */
    mood: smallint().default(0).notNull(),
    organizationId: uuid("organization_id").notNull(),
    /** The page about the other person as it was, with this time's secret and limit. */
    page: jsonb().notNull(),
    /** The marks with their own words, the moment it turned and the one thing to try. */
    result: jsonb(),
    /** How they had logged in on the device they said their last line on. Null: not known. */
    signedInWith: text("signed_in_with"),
    /** A plain id. Null for one of their own, which nobody at the company can tell exists. */
    situationId: uuid("situation_id"),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    userId: uuid("user_id").notNull(),
    /** A plain id: what it was given with. Null when they picked it. */
    workId: uuid("work_id"),
  },
  (t) => [
    foreignKey({
      columns: [t.copiedFromId],
      foreignColumns: [t.id],
      name: "practice_runs_copied_from_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "practice_runs_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("practice_runs_copied_from_id_idx").on(t.copiedFromId),
    index("practice_runs_open_idx")
      .on(t.createdAt)
      .where(sql`(ended_at IS NULL)`),
    index("practice_runs_organization_id_idx").on(t.organizationId),
    index("practice_runs_situation_id_idx").on(t.situationId),
    index("practice_runs_user_id_organization_id_created_at_idx").on(
      t.userId,
      t.organizationId,
      t.createdAt,
    ),
    index("practice_runs_work_id_idx").on(t.workId),
  ],
);
export type PracticeRun = typeof practiceRuns.$inferSelect;

/** One line of a practice. It goes after 30 days. */
export const practiceLines = pgTable(
  "practice_lines",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    /** "I didn't say that": it counts for nothing. */
    isDropped: boolean("is_dropped").default(false).notNull(),
    /** What the person did in it, such as asked, offered or promised, each with the words that show it. */
    marks: jsonb(),
    /** After it, so a practice can go on from any line. */
    mood: smallint().notNull(),
    organizationId: uuid("organization_id").notNull(),
    position: smallint().notNull(),
    /** Made by the device, so a line sent twice is heard once. Null for the other side's. */
    requestId: uuid("request_id"),
    runId: uuid("run_id").notNull(),
    side: practiceSide().notNull(),
    userId: uuid("user_id").notNull(),
    words: text().notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.runId],
      foreignColumns: [practiceRuns.id],
      name: "practice_lines_run_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "practice_lines_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("practice_lines_created_at_idx").on(t.createdAt),
    index("practice_lines_organization_id_idx").on(t.organizationId),
    uniqueIndex("practice_lines_run_id_position_key").on(t.runId, t.position),
    uniqueIndex("practice_lines_run_id_request_id_key").on(t.runId, t.requestId),
    index("practice_lines_user_id_organization_id_idx").on(t.userId, t.organizationId),
  ],
);
export type PracticeLine = typeof practiceLines.$inferSelect;

/** A lesson of something given or open that somebody kept for later. The company never knows. */
export const teamsSavedLessons = pgTable(
  "teams_saved_lessons",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    lessonId: uuid("lesson_id").notNull(),
    organizationId: uuid("organization_id").notNull(),
    /** Plain ids. Whether they may open it is asked of what they have there, every time. */
    trainingId: uuid("training_id").notNull(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "teams_saved_lessons_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("teams_saved_lessons_key").on(t.userId, t.organizationId, t.trainingId, t.lessonId),
    index("teams_saved_lessons_organization_id_idx").on(t.organizationId),
  ],
);
export type TeamsSavedLesson = typeof teamsSavedLessons.$inferSelect;
