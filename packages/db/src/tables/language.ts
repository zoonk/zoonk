import { sql } from "drizzle-orm";
import {
  boolean,
  char,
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
import { appNow } from "./column-types";
import {
  languageConversationKind,
  languageConversationStatus,
  languageSkill,
  mistakePatternKind,
  spokenTakeLabel,
  spokenTakeSurface,
} from "./enums";
import { goals } from "./goals";
import { chapters } from "./library";
import { memoryFacts } from "./memory";
import { studySessionBlocks } from "./study-sessions";
import { sentences, words } from "./vocabulary";

/**
 * Half steps from A1 (0) to C2 (5). `startScore` is where the level test or the learner's own
 * answer put them, and a full evidence window moves the level half a step at most.
 */
export const languageSkillLevels = pgTable(
  "language_skill_levels",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    language: varchar({ length: 10 }).notNull(),
    livingPlanWindow: jsonb("living_plan_window"),
    /**
     * The first time evidence raised the score; never cleared. A level test leaves a raised skill
     * alone.
     */
    raisedAt: timestamp("raised_at", { precision: 3 }),
    score: doublePrecision().notNull(),
    skill: languageSkill().notNull(),
    startScore: doublePrecision("start_score").notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    userId: uuid("user_id").notNull(),
    /** A window can't lift the level more than half a step above it. */
    windowCeiling: doublePrecision("window_ceiling"),
    windowCorrect: integer("window_correct").default(0).notNull(),
    windowTotal: integer("window_total").default(0).notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "language_skill_levels_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("language_skill_levels_user_id_language_skill_key").on(
      t.userId,
      t.language,
      t.skill,
    ),
  ],
);
export type LanguageSkillLevel = typeof languageSkillLevels.$inferSelect;

/** A plain id with the word's text, so the count of words known survives content changes. */
export const learnerWords = pgTable(
  "learner_words",
  {
    /** Null for a word learned before words had a schedule and never recalled since. */
    dueOn: date("due_on", { mode: "date" }),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    language: varchar({ length: 10 }).notNull(),
    learnedAt: timestamp("learned_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /**
     * The learner's last local day they had to come up with it, right or wrong; null until then.
     */
    recalledOn: date("recalled_on", { mode: "date" }),
    /** How far along `WORD_INTERVAL_DAYS` it is. */
    stage: smallint().default(0).notNull(),
    text: text().notNull(),
    userId: uuid("user_id").notNull(),
    wordId: uuid("word_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "learner_words_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("learner_words_user_id_language_learned_at_idx").on(t.userId, t.language, t.learnedAt),
    uniqueIndex("learner_words_user_id_word_id_key").on(t.userId, t.wordId),
  ],
);
export type LearnerWord = typeof learnerWords.$inferSelect;

/**
 * `stage` climbs waits of 1, 3, then 7 days with each right answer; a miss starts over, and a
 * right answer on the last rung leaves the reviews (`dueAt` null). The learner says the word inside
 * `sentence`, the one they missed it in; a review without one isn't due.
 */
export const pronunciationReviews = pgTable(
  "pronunciation_reviews",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    dueAt: timestamp("due_at", { precision: 3 }),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    language: varchar({ length: 10 }).notNull(),
    lastReviewedAt: timestamp("last_reviewed_at", { precision: 3 }),
    sentenceId: uuid("sentence_id"),
    stage: smallint().default(0).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    userId: uuid("user_id").notNull(),
    userLanguage: varchar("user_language", { length: 10 }).notNull(),
    wordId: uuid("word_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.sentenceId],
      foreignColumns: [sentences.id],
      name: "pronunciation_reviews_sentence_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "pronunciation_reviews_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.wordId],
      foreignColumns: [words.id],
      name: "pronunciation_reviews_word_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("pronunciation_reviews_sentence_id_idx").on(t.sentenceId),
    index("pronunciation_reviews_user_id_language_due_at_idx").on(t.userId, t.language, t.dueAt),
    uniqueIndex("pronunciation_reviews_user_id_word_id_key").on(t.userId, t.wordId),
    index("pronunciation_reviews_word_id_idx").on(t.wordId),
  ],
);
export type PronunciationReview = typeof pronunciationReviews.$inferSelect;

/**
 * Audio and full transcripts are never stored here. Feedback can quote the learner's phrases.
 * The tasks of one exam speaking paper share a sectionId.
 */
export const languageConversations = pgTable(
  "language_conversations",
  {
    /** Null for a speaking mock. */
    chapterId: uuid("chapter_id"),
    checkedConnectionId: uuid("checked_connection_id"),
    /**
     * How many turns of `checkedConnectionId`'s transcript its live goal checks have read; each reads
     * only newer ones. A new connection counts from its first turn: a call that starts over, or a
     * client that reloaded, sends fewer turns than the connection before.
     */
    checkedTurns: smallint("checked_turns").default(0).notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    endedAt: timestamp("ended_at", { precision: 3 }),
    feedback: jsonb(),
    generatedAt: timestamp("generated_at", { precision: 3 }),
    goalId: uuid("goal_id"),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    kind: languageConversationKind().notNull(),
    /** The learner's language. */
    language: varchar({ length: 10 }).notNull(),
    /** The CEFR band the character speaks at. */
    level: varchar({ length: 3 }).notNull(),
    liveModel: text("live_model"),
    /** The fact the character may bring up; only practice calls get one. */
    memoryFactId: uuid("memory_fact_id"),
    minutes: smallint().notNull(),
    model: text(),
    /** Live goal checks so far; a call gets a few per minute of it. */
    objectiveChecks: smallint("objective_checks").default(0).notNull(),
    objectivesMet: text("objectives_met").array().notNull().default([]),
    promptVersion: text("prompt_version"),
    /** Once set, the call takes no new connections. */
    reviewRunId: text("review_run_id"),
    runId: text("run_id"),
    scenario: jsonb().notNull(),
    sectionId: uuid("section_id"),
    spoke: boolean().default(false).notNull(),
    spokenSeconds: integer("spoken_seconds").default(0).notNull(),
    startedAt: timestamp("started_at", { precision: 3 }),
    status: languageConversationStatus().default("ready").notNull(),
    studyBlockId: uuid("study_block_id"),
    targetLanguage: varchar("target_language", { length: 10 }).notNull(),
    /** The goal's country when the call was created: its variety, kept on reconnect. */
    targetRegion: varchar("target_region", { length: 2 }),
    titleSnapshot: text("title_snapshot").notNull(),
    unitEvidence: boolean("unit_evidence").default(false).notNull(),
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
      name: "language_conversations_chapter_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.goalId],
      foreignColumns: [goals.id],
      name: "language_conversations_goal_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.memoryFactId],
      foreignColumns: [memoryFacts.id],
      name: "language_conversations_memory_fact_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.studyBlockId],
      foreignColumns: [studySessionBlocks.id],
      name: "language_conversations_study_block_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "language_conversations_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("language_conversations_chapter_id_idx").on(t.chapterId),
    index("language_conversations_goal_id_idx").on(t.goalId),
    index("language_conversations_memory_fact_id_idx").on(t.memoryFactId),
    index("language_conversations_section_id_idx").on(t.sectionId),
    uniqueIndex("language_conversations_study_block_id_key").on(t.studyBlockId),
    index("language_conversations_user_id_created_at_idx").on(t.userId, t.createdAt),
  ],
);
export type LanguageConversation = typeof languageConversations.$inferSelect;

export const learnerCallScenarios = pgTable(
  "learner_call_scenarios",
  {
    content: jsonb(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    generatedAt: timestamp("generated_at", { precision: 3 }),
    goalId: uuid("goal_id").notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    level: varchar({ length: 3 }).notNull(),
    model: text(),
    promptVersion: text("prompt_version"),
    runId: text("run_id"),
    scenarioId: uuid("scenario_id").notNull(),
    situation: text().notNull(),
    targetRegion: varchar("target_region", { length: 2 }),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.goalId],
      foreignColumns: [goals.id],
      name: "learner_call_scenarios_goal_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "learner_call_scenarios_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("learner_call_scenarios_goal_id_created_at_idx").on(t.goalId, t.createdAt),
    uniqueIndex("learner_call_scenarios_user_id_goal_id_scenario_id_key").on(
      t.userId,
      t.goalId,
      t.scenarioId,
    ),
  ],
);
export type LearnerCallScenario = typeof learnerCallScenarios.$inferSelect;

export const conversationScenarios = pgTable(
  "conversation_scenarios",
  {
    chapterId: uuid("chapter_id").notNull(),
    content: jsonb().notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    generatedAt: timestamp("generated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    level: varchar({ length: 3 }).notNull(),
    model: text().notNull(),
    promptVersion: text("prompt_version").notNull(),
    runId: text("run_id").notNull(),
    /**
     * The country the call is set in when a learner's goal names one lessons don't teach; empty for
     * the language's own country, which every other learner of the unit shares.
     */
    targetRegion: varchar("target_region", { length: 2 }).default("").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.chapterId],
      foreignColumns: [chapters.id],
      name: "conversation_scenarios_chapter_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("conversation_scenarios_chapter_id_level_target_region_key").on(
      t.chapterId,
      t.level,
      t.targetRegion,
    ),
  ],
);
export type ConversationScenario = typeof conversationScenarios.$inferSelect;

export const languageLevelTests = pgTable(
  "language_level_tests",
  {
    /** Runs that ended with a passage still silent; a bank that failed three owes no more tries. */
    audioFailures: integer("audio_failures").default(0).notNull(),
    /**
     * Set when a write adds listening passages and cleared once every one has a clip. The daily
     * sweep voices the banks that still owe audio.
     */
    audioOwedAt: timestamp("audio_owed_at", { precision: 3 }),
    /**
     * Set when its questions' check starts, so it runs once. Null on a bank stored before questions
     * were checked, which the daily sweep checks.
     */
    checkedAt: timestamp("checked_at", { precision: 3 }),
    content: jsonb().notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    generatedAt: timestamp("generated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    /** The learner's language. */
    language: varchar({ length: 10 }).notNull(),
    model: text().notNull(),
    promptVersion: text("prompt_version").notNull(),
    runId: text("run_id").notNull(),
    targetLanguage: varchar("target_language", { length: 10 }).notNull(),
  },
  (t) => [
    uniqueIndex("language_level_tests_language_target_language_key").on(
      t.language,
      t.targetLanguage,
    ),
  ],
);
export type LanguageLevelTest = typeof languageLevelTests.$inferSelect;

/**
 * `mistakeIds` are plain ids of the notebook entries that show it, so a pattern outlives them; a
 * missed question of its own joins them.
 */
export const mistakePatterns = pgTable(
  "mistake_patterns",
  {
    content: jsonb().notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    generatedAt: timestamp("generated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    kind: mistakePatternKind().notNull(),
    /** The language learned. */
    language: varchar({ length: 10 }).notNull(),
    mistakeIds: text("mistake_ids").array().notNull().default([]),
    model: text().notNull(),
    promptVersion: text("prompt_version").notNull(),
    runId: text("run_id").notNull(),
    title: text().notNull(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "mistake_patterns_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("mistake_patterns_user_id_language_created_at_idx").on(t.userId, t.language, t.createdAt),
  ],
);
export type MistakePattern = typeof mistakePatterns.$inferSelect;

/**
 * A spoken take heard as wrong, held before it counts so the learner can say they said it right.
 * A pending take (no `disputedAt`) counts at the learner's next step, in the write that deletes
 * it; a disputed one never counts. The id is the recording's, which becomes the attempt's id when
 * it counts. `context` is what counting it needs, checked by core per surface. The audio is kept
 * only when the learner sends it after disputing, and a disputed take is deleted with its
 * recording 90 days after the dispute.
 */
export const spokenTakes = pgTable(
  "spoken_takes",
  {
    /** SHA-256 of the graded bytes, hex: only those bytes can be sent as its recording. */
    audioSha256: char("audio_sha256", { length: 64 }).notNull(),
    context: jsonb().notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    disputedAt: timestamp("disputed_at", { precision: 3 }),
    flaggedWords: text("flagged_words").array().notNull().default([]),
    /** The word a pronunciation review practiced inside `targetText`. */
    focusWord: text("focus_word"),
    id: uuid().primaryKey(),
    label: spokenTakeLabel(),
    labeledAt: timestamp("labeled_at", { precision: 3 }),
    labeledById: uuid("labeled_by_id"),
    language: varchar({ length: 10 }).notNull(),
    /** A lesson take's lesson, as a plain id. */
    lessonId: uuid("lesson_id"),
    mediaType: varchar("media_type", { length: 64 }).notNull(),
    /** A notebook replay's day block, as a plain id. */
    practiceBlockId: uuid("practice_block_id"),
    /** The step, notebook mistake or pronunciation review the take answered, as a plain id. */
    questionId: uuid("question_id").notNull(),
    /**
     * Where the recording is written, set with `sharedAt`: a guest's take moved to their account
     * still points at the file the guest sent, even when saving `recordingUrl` failed.
     */
    recordingPath: text("recording_path"),
    recordingUrl: text("recording_url"),
    /** A pronunciation review's round, as the client named it. */
    roundId: uuid("round_id"),
    /** Set when the learner agreed to send the recording, before it's stored, so the cap counts it. */
    sharedAt: timestamp("shared_at", { precision: 3 }),
    surface: spokenTakeSurface().notNull(),
    targetText: text("target_text").notNull(),
    /** What the grader heard, as the learner saw it. */
    transcript: text().notNull(),
    unscoredWords: text("unscored_words").array().notNull().default([]),
    userId: uuid("user_id").notNull(),
    userLanguage: varchar("user_language", { length: 10 }).notNull(),
    words: jsonb().notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.labeledById],
      foreignColumns: [users.id],
      name: "spoken_takes_labeled_by_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "spoken_takes_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("spoken_takes_disputed_at_created_at_idx").on(t.disputedAt, t.createdAt),
    index("spoken_takes_labeled_by_id_idx").on(t.labeledById),
    index("spoken_takes_user_id_surface_idx").on(t.userId, t.surface),
  ],
);
export type SpokenTake = typeof spokenTakes.$inferSelect;

/** A meaning can recur in several lessons. A change of translation starts a separate schedule. */
export const wordMeaningReviews = pgTable(
  "word_meaning_reviews",
  {
    dueOn: date("due_on", { mode: "date" }).notNull(),
    lastReviewedAt: timestamp("last_reviewed_at", { precision: 3 }).notNull(),
    meaning: text().notNull(),
    stage: smallint().notNull(),
    userId: uuid("user_id").notNull(),
    userLanguage: varchar("user_language", { length: 10 }).notNull(),
    wordId: uuid("word_id").notNull(),
  },
  (t) => [
    primaryKey({
      columns: [t.userId, t.wordId, t.userLanguage, t.meaning],
      name: "word_meaning_reviews_pkey",
    }),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "word_meaning_reviews_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("word_meaning_reviews_word_id_idx").on(t.wordId),
  ],
);
export type WordMeaningReview = typeof wordMeaningReviews.$inferSelect;
