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
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { users } from "./accounts";
import { appNow, unused } from "./column-types";
import { attemptEvidence, cefrLevel, masteryState, mistakeCause, mistakeStatus } from "./enums";
import { mockExams } from "./exams";
import { goals } from "./goals";
import { languageConversations } from "./language";
import { steps } from "./library";
import { items, skills } from "./skills";
import { studySessions } from "./study-sessions";

/**
 * Skills are merged, never deleted, so the skill link is Restrict: learner state moves to the
 * skill it was merged into first. `recallDays` counts days it was remembered (gold at 3).
 */
export const learnerSkills = pgTable(
  "learner_skills",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    difficulty: doublePrecision().default(0).notNull(),
    due: timestamp({ precision: 3 }),
    helpedAt: timestamp("helped_at", { precision: 3 }),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    lapses: integer().default(0).notNull(),
    lastReviewedAt: timestamp("last_reviewed_at", { precision: 3 }),
    recallDays: integer("recall_days").default(0).notNull(),
    reps: integer().default(0).notNull(),
    skillId: uuid("skill_id").notNull(),
    stability: doublePrecision().default(0).notNull(),
    state: masteryState().default("new").notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.skillId],
      foreignColumns: [skills.id],
      name: "learner_skills_skill_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "learner_skills_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("learner_skills_skill_id_idx").on(t.skillId),
    index("learner_skills_user_id_due_idx").on(t.userId, t.due),
    uniqueIndex("learner_skills_user_id_skill_id_key").on(t.userId, t.skillId),
  ],
);
export type LearnerSkill = typeof learnerSkills.$inferSelect;

/**
 * `targetLanguage` is kept on the row so language stats never read content. A mock's answers keep
 * their mock, so each question is recorded once however often it's finished. `isPlacement` marks a
 * placement question's answer as a test's, never practice, even when a session asked it.
 * `focusTestId` is the Focus test sitting (kept on the goal) or the `TestOut` sitting it was
 * answered in, so only that sitting rewards it.
 */
export const attempts = pgTable(
  "attempts",
  {
    answer: jsonb().notNull(),
    answeredAt: timestamp("answered_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull(),
    cause: mistakeCause(),
    durationMs: integer("duration_ms").notNull(),
    evidence: attemptEvidence(),
    focusTestId: uuid("focus_test_id"),
    /** Lesson origin survives deletion of the step. */
    fromLesson: boolean("from_lesson").notNull(),
    hour: smallint().notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    isCorrect: boolean("is_correct").notNull(),
    isPlacement: boolean("is_placement").default(false).notNull(),
    itemId: uuid("item_id"),
    localDate: date("local_date", { mode: "date" }).notNull(),
    mockExamId: uuid("mock_exam_id"),
    score: doublePrecision(),
    skillId: uuid("skill_id"),
    stepId: uuid("step_id"),
    studySessionId: uuid("study_session_id"),
    targetLanguage: varchar("target_language", { length: 10 }),
    userId: uuid("user_id").notNull(),
    ...unused({ weekday: smallint() }),
  },
  (t) => [
    foreignKey({ columns: [t.itemId], foreignColumns: [items.id], name: "attempts_item_id_fkey" })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.mockExamId],
      foreignColumns: [mockExams.id],
      name: "attempts_mock_exam_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.skillId],
      foreignColumns: [skills.id],
      name: "attempts_skill_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({ columns: [t.stepId], foreignColumns: [steps.id], name: "attempts_step_id_fkey" })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.studySessionId],
      foreignColumns: [studySessions.id],
      name: "attempts_study_session_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({ columns: [t.userId], foreignColumns: [users.id], name: "attempts_user_id_fkey" })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("attempts_item_id_idx").on(t.itemId),
    uniqueIndex("attempts_mock_exam_id_item_id_key").on(t.mockExamId, t.itemId),
    index("attempts_skill_id_idx").on(t.skillId),
    index("attempts_step_id_idx").on(t.stepId),
    index("attempts_study_session_id_idx").on(t.studySessionId),
    index("attempts_test_answers_user_id_skill_id_idx")
      .on(t.userId, t.skillId)
      .where(
        sql`((mock_exam_id IS NULL) AND (is_placement OR ((item_id IS NOT NULL) AND (NOT from_lesson) AND (study_session_id IS NULL))))`,
      ),
    index("attempts_user_id_answered_at_idx").on(t.userId, t.answeredAt),
    index("attempts_user_id_skill_id_idx").on(t.userId, t.skillId),
  ],
);
export type Attempt = typeof attempts.$inferSelect;

export const mistakePracticeRounds = pgTable(
  "mistake_practice_rounds",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    endedAt: timestamp("ended_at", { precision: 3 }),
    id: uuid().notNull(),
    localDate: date("local_date", { mode: "date" }).notNull(),
    mistakeIds: uuid("mistake_ids").array().notNull().default([]),
    scope: text().notNull(),
    seenLessonIds: uuid("seen_lesson_ids").array().notNull().default([]),
    steps: jsonb().default([]).notNull(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.id], name: "mistake_practice_rounds_pkey" }),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "mistake_practice_rounds_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("mistake_practice_one_open")
      .on(t.userId, t.scope)
      .where(sql`(ended_at IS NULL)`),
  ],
);
export type MistakePracticeRound = typeof mistakePracticeRounds.$inferSelect;

/** `snapshot` keeps the question and answer as text, so the entry outlives content changes. */
export const mistakes = pgTable(
  "mistakes",
  {
    attemptId: uuid("attempt_id"),
    cause: mistakeCause(),
    /** The call it was said in; the call's goal is the mistake's, which has no skill. */
    conversationId: uuid("conversation_id"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    fixedAt: timestamp("fixed_at", { precision: 3 }),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    itemId: uuid("item_id"),
    /** The last time the learner got it wrong; practice brings it back from the next local day. */
    missedAt: timestamp("missed_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    skillId: uuid("skill_id"),
    snapshot: jsonb().notNull(),
    status: mistakeStatus().default("open").notNull(),
    stepId: uuid("step_id"),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.attemptId],
      foreignColumns: [attempts.id],
      name: "mistakes_attempt_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.conversationId],
      foreignColumns: [languageConversations.id],
      name: "mistakes_conversation_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({ columns: [t.itemId], foreignColumns: [items.id], name: "mistakes_item_id_fkey" })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.skillId],
      foreignColumns: [skills.id],
      name: "mistakes_skill_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({ columns: [t.stepId], foreignColumns: [steps.id], name: "mistakes_step_id_fkey" })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({ columns: [t.userId], foreignColumns: [users.id], name: "mistakes_user_id_fkey" })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("mistakes_attempt_id_idx").on(t.attemptId),
    index("mistakes_conversation_id_idx").on(t.conversationId),
    index("mistakes_item_id_idx").on(t.itemId),
    index("mistakes_skill_id_idx").on(t.skillId),
    index("mistakes_step_id_idx").on(t.stepId),
    index("mistakes_user_id_status_created_at_idx").on(t.userId, t.status, t.createdAt),
  ],
);
export type Mistake = typeof mistakes.$inferSelect;

/**
 * Says some work is in progress under `key` (a test's submission, a model grade, an essay grade), so
 * the same request sent twice at once runs it once. Taking it is one insert; finishing or failing
 * deletes it; one older than the work ever takes was left by a crash and can be taken again. The
 * table keeps its first user's name, test-out.
 */
export const workClaims = pgTable(
  "test_out_claims",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    key: text().primaryKey(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "test_out_claims_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("test_out_claims_user_id_idx").on(t.userId),
  ],
);
export type WorkClaim = typeof workClaims.$inferSelect;

/**
 * One sitting of a test-out: the questions picked for a chapter's topics (`chapterId`) or for a
 * language level's (`level`), exactly one of the two. Its answers are attempts whose `focusTestId`
 * is its id, saved one at a time; finishing sets `finishedAt` and records the `testOut` learning
 * event whose `testOutId` is its id. `questions` is `[{ id, skillId }]` in the order asked, empty
 * while they're being written.
 */
export const testOuts = pgTable(
  "test_outs",
  {
    /** A plain id, so the sitting outlives the chapter. */
    chapterId: uuid("chapter_id"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    finishedAt: timestamp("finished_at", { precision: 3 }),
    goalId: uuid("goal_id").notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    level: cefrLevel(),
    questions: jsonb().default([]).notNull(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({ columns: [t.goalId], foreignColumns: [goals.id], name: "test_outs_goal_id_fkey" })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({ columns: [t.userId], foreignColumns: [users.id], name: "test_outs_user_id_fkey" })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("test_outs_goal_id_finished_at_idx").on(t.goalId, t.finishedAt),
    index("test_outs_user_id_idx").on(t.userId),
  ],
);
export type TestOut = typeof testOuts.$inferSelect;
