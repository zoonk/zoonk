import {
  boolean,
  date,
  doublePrecision,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { items } from "./skills";
import { examBlueprints } from "./sources";

export const anonymousFirstAnswers = pgTable(
  "anonymous_first_answers",
  {
    id: uuid().defaultRandom().primaryKey(),
    isCorrect: boolean("is_correct").notNull(),
    itemId: uuid("item_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.itemId],
      foreignColumns: [items.id],
      name: "anonymous_first_answers_item_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("anonymous_first_answers_item_id_idx").on(t.itemId),
  ],
);
export type AnonymousFirstAnswer = typeof anonymousFirstAnswers.$inferSelect;

/**
 * `mockKey` groups one mock's answers and `learnerKey` one learner's mocks, both random, so the
 * pace still counts mocks and learners.
 */
export const anonymousMockAnswers = pgTable(
  "anonymous_mock_answers",
  {
    durationMs: integer("duration_ms").notNull(),
    examBlueprintId: uuid("exam_blueprint_id").notNull(),
    finishedOn: date("finished_on", { mode: "date" }).notNull(),
    id: uuid().defaultRandom().primaryKey(),
    learnerKey: uuid("learner_key").notNull(),
    mockKey: uuid("mock_key").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.examBlueprintId],
      foreignColumns: [examBlueprints.id],
      name: "anonymous_mock_answers_exam_blueprint_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("anonymous_mock_answers_exam_blueprint_id_finished_on_idx").on(
      t.examBlueprintId,
      t.finishedOn,
    ),
    index("anonymous_mock_answers_mock_key_idx").on(t.mockKey),
  ],
);
export type AnonymousMockAnswer = typeof anonymousMockAnswers.$inferSelect;

/**
 * One level test's answers, kept from its first answer so the daily check sees abandoned tests too.
 * `questions` holds each answered question as asked, since a check can remove it from the bank.
 */
export const anonymousLevelTests = pgTable(
  "anonymous_level_tests",
  {
    answers: jsonb().notNull(),
    bankRunId: text("bank_run_id").notNull(),
    id: uuid().primaryKey(),
    language: varchar({ length: 10 }).notNull(),
    questions: jsonb().notNull(),
    startScore: doublePrecision("start_score").notNull(),
    targetLanguage: varchar("target_language", { length: 10 }).notNull(),
  },
  (t) => [
    index("anonymous_level_tests_language_target_language_bank_run_id_idx").on(
      t.language,
      t.targetLanguage,
      t.bankRunId,
    ),
  ],
);
export type AnonymousLevelTest = typeof anonymousLevelTests.$inferSelect;

export const anonymousExamResults = pgTable(
  "anonymous_exam_results",
  {
    estimateHigh: doublePrecision("estimate_high").notNull(),
    estimateLow: doublePrecision("estimate_low").notNull(),
    examBlueprintId: uuid("exam_blueprint_id").notNull(),
    id: uuid().defaultRandom().primaryKey(),
    maxScore: doublePrecision("max_score"),
    reportedOn: date("reported_on", { mode: "date" }).notNull(),
    scale: text().notNull(),
    score: doublePrecision().notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.examBlueprintId],
      foreignColumns: [examBlueprints.id],
      name: "anonymous_exam_results_exam_blueprint_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("anonymous_exam_results_exam_blueprint_id_reported_on_idx").on(
      t.examBlueprintId,
      t.reportedOn,
    ),
  ],
);
export type AnonymousExamResult = typeof anonymousExamResults.$inferSelect;
