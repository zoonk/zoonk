import { sql } from "drizzle-orm";
import {
  date,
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
} from "drizzle-orm/pg-core";
import { users } from "./accounts";
import { appNow } from "./column-types";
import { studyBlockKind, studyBlockStatus } from "./enums";
import { goals } from "./goals";
import { lessons } from "./library";

/** One activity record per goal and learner-local day. Better Auth owns `Session`. */
export const studySessions = pgTable(
  "study_sessions",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    goalId: uuid("goal_id"),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    localDate: date("local_date", { mode: "date" }).notNull(),
    /** Empty until the day's missions are picked. */
    missions: jsonb().default({}).notNull(),
    /** The goal's one Review of this local day, claimed when it's started or skipped. */
    reviewClaimedAt: timestamp("review_claimed_at", { precision: 3 }),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.goalId],
      foreignColumns: [goals.id],
      name: "study_sessions_goal_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "study_sessions_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("study_sessions_goal_id_idx").on(t.goalId),
    uniqueIndex("study_sessions_user_id_goal_id_local_date_key").on(
      t.userId,
      t.goalId,
      t.localDate,
    ),
    index("study_sessions_user_id_local_date_idx").on(t.userId, t.localDate),
  ],
);
export type StudySession = typeof studySessions.$inferSelect;

/** `payload` holds what the block needs (items, capsule skills) as plain ids. */
export const studySessionBlocks = pgTable(
  "study_session_blocks",
  {
    /** Brain Power the block earned, so session totals never read content or the ledger's JSON. */
    brainPower: integer("brain_power").default(0).notNull(),
    canDo: text("can_do"),
    completedAt: timestamp("completed_at", { precision: 3 }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    estimatedMinutes: smallint("estimated_minutes"),
    /**
     * The learner-local date it was finished on, which can be later than its session's `localDate`.
     * Null until the block is completed; a trigger refuses a completed block without it at commit.
     */
    finishedOn: date("finished_on", { mode: "date" }),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    kind: studyBlockKind().notNull(),
    lessonId: uuid("lesson_id"),
    /** A stage's Mistakes stop: the plan and the stage it was started or skipped for, claimed once. */
    mistakesPlanId: uuid("mistakes_plan_id"),
    mistakesStage: smallint("mistakes_stage"),
    payload: jsonb().default({}).notNull(),
    position: smallint().notNull(),
    sessionId: uuid("session_id").notNull(),
    startedAt: timestamp("started_at", { precision: 3 }),
    status: studyBlockStatus().default("active").notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.lessonId],
      foreignColumns: [lessons.id],
      name: "study_session_blocks_lesson_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.sessionId],
      foreignColumns: [studySessions.id],
      name: "study_session_blocks_session_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("study_session_blocks_lesson_id_idx").on(t.lessonId),
    uniqueIndex("study_session_blocks_mistakes_plan_id_mistakes_stage_key").on(
      t.mistakesPlanId,
      t.mistakesStage,
    ),
    uniqueIndex("study_session_blocks_session_id_position_key").on(t.sessionId, t.position),
  ],
);
export type StudySessionBlock = typeof studySessionBlocks.$inferSelect;
