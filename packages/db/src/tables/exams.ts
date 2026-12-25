import { sql } from "drizzle-orm";
import {
  boolean,
  date,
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
} from "drizzle-orm/pg-core";
import { users } from "./accounts";
import { appNow } from "./column-types";
import { mockExamStatus } from "./enums";
import { goals } from "./goals";
import { items } from "./skills";
import { examBlueprints } from "./sources";
import { studySessionBlocks } from "./study-sessions";

/**
 * `conditions` fixes each section's questions and minutes when the mock starts. `result` keeps
 * numbers and title snapshots, so it survives content changes. `listeningPlays` counts plays by
 * item set id (`{ "<setId>": 1 }`), so another tab or device can't play past the exam's limit.
 * `finishedAt` is the hand-in's instant, which every later step credits. `verdicts` keeps each
 * sat question's grade (`{ "<itemId>": { "credit": 1, "isCorrect": true } }`) from the hand-in, so
 * the review and the recorded answers never grade it again.
 */
export const mockExams = pgTable(
  "mock_exams",
  {
    blockId: uuid("block_id"),
    conditions: jsonb().notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    examBlueprintId: uuid("exam_blueprint_id"),
    finishedAt: timestamp("finished_at", { precision: 3 }),
    goalId: uuid("goal_id"),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    listeningPlays: jsonb("listening_plays").default({}).notNull(),
    result: jsonb(),
    sectionIndex: smallint("section_index").default(0).notNull(),
    sectionStartedAt: timestamp("section_started_at", { precision: 3 }).notNull(),
    startedAt: timestamp("started_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    status: mockExamStatus().default("active").notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    userId: uuid("user_id").notNull(),
    verdicts: jsonb(),
  },
  (t) => [
    foreignKey({
      columns: [t.blockId],
      foreignColumns: [studySessionBlocks.id],
      name: "mock_exams_block_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.examBlueprintId],
      foreignColumns: [examBlueprints.id],
      name: "mock_exams_exam_blueprint_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({ columns: [t.goalId], foreignColumns: [goals.id], name: "mock_exams_goal_id_fkey" })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({ columns: [t.userId], foreignColumns: [users.id], name: "mock_exams_user_id_fkey" })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("mock_exams_block_id_key").on(t.blockId),
    index("mock_exams_exam_blueprint_id_idx").on(t.examBlueprintId),
    index("mock_exams_goal_id_idx").on(t.goalId),
    index("mock_exams_user_id_goal_id_finished_at_idx").on(t.userId, t.goalId, t.finishedAt),
  ],
);
export type MockExam = typeof mockExams.$inferSelect;

/**
 * A null pick is a blank answer. `itemId` is a plain id: the graded answer becomes an `Attempt` at
 * the end. `changes` counts changed answers in a section that limits them, like the GMAT's.
 */
export const mockExamAnswers = pgTable(
  "mock_exam_answers",
  {
    answer: jsonb(),
    changes: smallint().default(0).notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    durationMs: integer("duration_ms").default(0).notNull(),
    editOrder: integer("edit_order"),
    editWriter: uuid("edit_writer"),
    flagged: boolean().default(false).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    itemId: uuid("item_id").notNull(),
    mockExamId: uuid("mock_exam_id").notNull(),
    revision: uuid(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.mockExamId],
      foreignColumns: [mockExams.id],
      name: "mock_exam_answers_mock_exam_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("mock_exam_answers_mock_exam_id_item_id_key").on(t.mockExamId, t.itemId),
  ],
);
export type MockExamAnswer = typeof mockExamAnswers.$inferSelect;

/** The exam's name is a snapshot, so the row stays readable without its blueprint. */
export const examResults = pgTable(
  "exam_results",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    estimateHigh: doublePrecision("estimate_high"),
    /** On the result's scale; null when no estimate was shown. */
    estimateLow: doublePrecision("estimate_low"),
    examBlueprintId: uuid("exam_blueprint_id"),
    examDate: date("exam_date", { mode: "date" }),
    examName: text("exam_name").notNull(),
    goalId: uuid("goal_id"),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    maxScore: doublePrecision("max_score"),
    mocksTaken: smallint("mocks_taken").default(0).notNull(),
    passed: boolean(),
    reportedAt: timestamp("reported_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull(),
    /** "irt" for item response theory scales like ENEM's, "percent" or "points" (with `maxScore`). */
    scale: text(),
    /** Null when the learner only says pass or fail. */
    score: doublePrecision(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.examBlueprintId],
      foreignColumns: [examBlueprints.id],
      name: "exam_results_exam_blueprint_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.goalId],
      foreignColumns: [goals.id],
      name: "exam_results_goal_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "exam_results_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("exam_results_exam_blueprint_id_reported_at_idx").on(t.examBlueprintId, t.reportedAt),
    uniqueIndex("exam_results_goal_id_key").on(t.goalId),
    index("exam_results_user_id_idx").on(t.userId),
  ],
);
export type ExamResult = typeof examResults.$inferSelect;

export const writingAdmissions = pgTable(
  "writing_admissions",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    extra: boolean().notNull(),
    id: uuid().primaryKey(),
    itemIds: uuid("item_ids").array().notNull().default([]),
    localDate: date("local_date", { mode: "date" }).notNull(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "writing_admissions_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("writing_admissions_user_id_local_date_extra_idx").on(t.userId, t.localDate, t.extra),
  ],
);
export type WritingAdmission = typeof writingAdmissions.$inferSelect;

export const mockItemUses = pgTable(
  "mock_item_uses",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    itemId: uuid("item_id"),
    mockExamId: uuid("mock_exam_id").notNull(),
    section: smallint().notNull(),
    spentAt: timestamp("spent_at", { precision: 3 }),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.itemId],
      foreignColumns: [items.id],
      name: "mock_item_uses_item_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.mockExamId],
      foreignColumns: [mockExams.id],
      name: "mock_item_uses_mock_exam_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "mock_item_uses_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("mock_item_uses_item_id_idx").on(t.itemId),
    index("mock_item_uses_mock_exam_id_section_idx").on(t.mockExamId, t.section),
    uniqueIndex("mock_item_uses_user_id_item_id_key").on(t.userId, t.itemId),
  ],
);
export type MockItemUse = typeof mockItemUses.$inferSelect;
