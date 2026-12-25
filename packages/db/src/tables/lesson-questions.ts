import { sql } from "drizzle-orm";
import {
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
import {
  lessonQuestionContextKind,
  lessonQuestionStatus,
  lessonScreenSuggestion,
  teachingChangeStatus,
  tutorFigureStatus,
  tutorThreadKind,
} from "./enums";
import { mockExams } from "./exams";
import { goals, planChanges } from "./goals";
import { languageConversations } from "./language";
import { learnerSayings } from "./learner-sayings";
import { chapters, lessons, steps } from "./library";
import { items } from "./skills";

/** Goals can have several plan threads. Other subjects have one thread per learner. */
export const lessonQuestionThreads = pgTable(
  "lesson_question_threads",
  {
    chapterId: uuid("chapter_id"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    goalId: uuid("goal_id"),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    itemId: uuid("item_id"),
    kind: tutorThreadKind().default("lesson").notNull(),
    /** A finished call: its result is what the learner asks about. */
    languageConversationId: uuid("language_conversation_id"),
    libraryLessonId: uuid("library_lesson_id"),
    mockExamId: uuid("mock_exam_id"),
    subjectGoalId: uuid("subject_goal_id"),
    /** Stable within its goal's syllabus. */
    subjectKey: text("subject_key"),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.chapterId],
      foreignColumns: [chapters.id],
      name: "lesson_question_threads_chapter_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.goalId],
      foreignColumns: [goals.id],
      name: "lesson_question_threads_goal_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.itemId],
      foreignColumns: [items.id],
      name: "lesson_question_threads_item_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.languageConversationId],
      foreignColumns: [languageConversations.id],
      name: "lesson_question_threads_language_conversation_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.libraryLessonId],
      foreignColumns: [lessons.id],
      name: "lesson_question_threads_library_lesson_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.mockExamId],
      foreignColumns: [mockExams.id],
      name: "lesson_question_threads_mock_exam_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.subjectGoalId],
      foreignColumns: [goals.id],
      name: "lesson_question_threads_subject_goal_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "lesson_question_threads_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("lesson_question_threads_chapter_id_idx").on(t.chapterId),
    index("lesson_question_threads_goal_id_idx").on(t.goalId),
    index("lesson_question_threads_item_id_idx").on(t.itemId),
    index("lesson_question_threads_language_conversation_id_idx").on(t.languageConversationId),
    index("lesson_question_threads_library_lesson_id_idx").on(t.libraryLessonId),
    index("lesson_question_threads_mock_exam_id_idx").on(t.mockExamId),
    index("lesson_question_threads_subject_goal_id_idx").on(t.subjectGoalId),
    uniqueIndex("lesson_question_threads_user_id_chapter_id_key").on(t.userId, t.chapterId),
    index("lesson_question_threads_user_id_goal_id_updated_at_id_idx").on(
      t.userId,
      t.goalId,
      t.updatedAt,
      t.id,
    ),
    uniqueIndex("lesson_question_threads_user_id_item_id_key").on(t.userId, t.itemId),
    uniqueIndex("lesson_question_threads_user_id_language_conversation_id_key").on(
      t.userId,
      t.languageConversationId,
    ),
    uniqueIndex("lesson_question_threads_user_id_library_lesson_id_key").on(
      t.userId,
      t.libraryLessonId,
    ),
    uniqueIndex("lesson_question_threads_user_id_mock_exam_id_key").on(t.userId, t.mockExamId),
    uniqueIndex("lesson_question_threads_user_id_subject_goal_id_subject_key_key").on(
      t.userId,
      t.subjectGoalId,
      t.subjectKey,
    ),
  ],
);
export type LessonQuestionThread = typeof lessonQuestionThreads.$inferSelect;

export const lessonQuestions = pgTable(
  "lesson_questions",
  {
    answer: text(),
    contextKind: lessonQuestionContextKind("context_kind").notNull(),
    contextSnapshot: jsonb("context_snapshot").notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    finishReason: text("finish_reason"),
    generatedAt: timestamp("generated_at", { precision: 3 }),
    generationRevision: integer("generation_revision").default(0).notNull(),
    /**
     * The answer acts on this goal alone, even after the learner opens another. Null on questions
     * asked before it was saved.
     */
    goalId: uuid("goal_id"),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    libraryStepId: uuid("library_step_id"),
    model: text(),
    planChangeId: uuid("plan_change_id"),
    promptVersion: text("prompt_version"),
    provider: text(),
    question: text().notNull(),
    requestFingerprint: text("request_fingerprint").notNull(),
    requestId: uuid("request_id").notNull(),
    requestedModel: text("requested_model"),
    runId: text("run_id"),
    sharedAnswerId: uuid("shared_answer_id"),
    status: lessonQuestionStatus().default("pending").notNull(),
    stepNumber: integer("step_number"),
    suggestion: lessonScreenSuggestion(),
    threadId: uuid("thread_id").notNull(),
    toolOffer: jsonb("tool_offer"),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.goalId],
      foreignColumns: [goals.id],
      name: "lesson_questions_goal_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.libraryStepId],
      foreignColumns: [steps.id],
      name: "lesson_questions_library_step_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.planChangeId],
      foreignColumns: [planChanges.id],
      name: "lesson_questions_plan_change_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.sharedAnswerId],
      foreignColumns: [tutorSharedAnswers.id],
      name: "lesson_questions_shared_answer_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.threadId],
      foreignColumns: [lessonQuestionThreads.id],
      name: "lesson_questions_thread_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("lesson_questions_created_at_idx").on(t.createdAt),
    index("lesson_questions_goal_id_idx").on(t.goalId),
    index("lesson_questions_library_step_id_idx").on(t.libraryStepId),
    index("lesson_questions_plan_change_id_idx").on(t.planChangeId),
    index("lesson_questions_shared_answer_id_idx").on(t.sharedAnswerId),
    index("lesson_questions_thread_id_created_at_idx").on(t.threadId, t.createdAt),
    uniqueIndex("lesson_questions_thread_id_request_id_key").on(t.threadId, t.requestId),
  ],
);
export type LessonQuestion = typeof lessonQuestions.$inferSelect;

/**
 * Written without any learner's memory or conversation, for the tutor's own suggestions only, so
 * no learner's words are ever in it.
 */
export const tutorSharedAnswers = pgTable(
  "tutor_shared_answers",
  {
    answer: text().notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    generatedAt: timestamp("generated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    model: text().notNull(),
    promptVersion: text("prompt_version").notNull(),
    question: text().notNull(),
    runId: text("run_id").notNull(),
    stepId: uuid("step_id").notNull(),
    suggestion: lessonScreenSuggestion().notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.stepId],
      foreignColumns: [steps.id],
      name: "tutor_shared_answers_step_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("tutor_shared_answers_step_id_suggestion_key").on(t.stepId, t.suggestion),
  ],
);
export type TutorSharedAnswer = typeof tutorSharedAnswers.$inferSelect;

/** Progress outlives the conversation. Its plain id also prevents replaying a deleted chat. */
export const tutorQuestionActivities = pgTable(
  "tutor_question_activity",
  {
    askedAt: timestamp("asked_at", { precision: 3 }).notNull(),
    conversationId: uuid("conversation_id"),
    goalId: uuid("goal_id"),
    questionId: uuid("question_id").primaryKey(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.goalId],
      foreignColumns: [goals.id],
      name: "tutor_question_activity_goal_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "tutor_question_activity_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("tutor_question_activity_conversation_id_idx").on(t.conversationId),
    index("tutor_question_activity_goal_id_asked_at_idx").on(t.goalId, t.askedAt),
    index("tutor_question_activity_user_id_asked_at_idx").on(t.userId, t.askedAt),
  ],
);
export type TutorQuestionActivity = typeof tutorQuestionActivities.$inferSelect;

/** One checked drawing per versioned screen and form, independent of who requested it. */
export const tutorFigures = pgTable(
  "tutor_figures",
  {
    /** A validated figure, table or worked example. */
    content: jsonb(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    form: text().notNull(),
    generatedAt: timestamp("generated_at", { precision: 3 }),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    model: text(),
    promptVersion: text("prompt_version"),
    runId: text("run_id"),
    status: tutorFigureStatus().default("drawing").notNull(),
    stepId: uuid("step_id").notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.stepId],
      foreignColumns: [steps.id],
      name: "tutor_figures_step_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("tutor_figures_step_id_form_key").on(t.stepId, t.form),
  ],
);
export type TutorFigure = typeof tutorFigures.$inferSelect;

/**
 * The teaching part of a buddy's change card: a sentence of the learner's to keep as a saying, so
 * the goal's lens changes their lessons. Applied only by the learner's tap, undone on its own.
 */
export const teachingChanges = pgTable(
  "teaching_changes",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    decidedAt: timestamp("decided_at", { precision: 3 }),
    figureId: uuid("figure_id"),
    form: text().notNull(),
    goalId: uuid("goal_id").notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    questionId: uuid("question_id").notNull(),
    sayingId: uuid("saying_id"),
    status: teachingChangeStatus().default("proposed").notNull(),
    /** The learner's sentence exactly as they wrote it in the question. */
    text: text().notNull(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.figureId],
      foreignColumns: [tutorFigures.id],
      name: "teaching_changes_figure_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.goalId],
      foreignColumns: [goals.id],
      name: "teaching_changes_goal_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.questionId],
      foreignColumns: [lessonQuestions.id],
      name: "teaching_changes_question_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.sayingId],
      foreignColumns: [learnerSayings.id],
      name: "teaching_changes_saying_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "teaching_changes_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("teaching_changes_figure_id_idx").on(t.figureId),
    index("teaching_changes_goal_id_idx").on(t.goalId),
    uniqueIndex("teaching_changes_question_id_key").on(t.questionId),
    index("teaching_changes_saying_id_idx").on(t.sayingId),
    index("teaching_changes_user_id_idx").on(t.userId),
  ],
);
export type TeachingChange = typeof teachingChanges.$inferSelect;
