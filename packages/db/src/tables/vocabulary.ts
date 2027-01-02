import { sql } from "drizzle-orm";
import {
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { organizations } from "./accounts";
import { appNow } from "./column-types";
import { lessons } from "./library";

/** A spelling with one reading. Existing words and context-free tiles keep the empty key. */
export const words = pgTable(
  "words",
  {
    /** Runs in which every voice's clip was unusable; automatic voicing stops at 3. */
    audioFailures: integer("audio_failures").default(0).notNull(),
    audioGeneratedAt: timestamp("audio_generated_at", { precision: 3 }),
    audioModel: text("audio_model"),
    audioPromptVersion: text("audio_prompt_version"),
    audioRunId: text("audio_run_id"),
    audioUrl: text("audio_url"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    generatedAt: timestamp("generated_at", { precision: 3 }),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    meaning: text(),
    model: text(),
    organizationId: uuid("organization_id").notNull(),
    promptVersion: text("prompt_version"),
    readingKey: text("reading_key").default("").notNull(),
    readingLanguage: varchar("reading_language", { length: 10 }),
    romanization: text(),
    runId: text("run_id"),
    targetLanguage: varchar("target_language", { length: 10 }).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    word: text().notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "words_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("words_organization_id_target_language_word_reading_key_key").on(
      t.organizationId,
      t.targetLanguage,
      t.word,
      t.readingKey,
    ),
  ],
);
export type Word = typeof words.$inferSelect;

/** A guide for a reader language and the default tip outside a lesson. */
export const wordPronunciations = pgTable(
  "word_pronunciations",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    generatedAt: timestamp("generated_at", { precision: 3 }),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    model: text(),
    promptVersion: text("prompt_version"),
    pronunciation: text().notNull(),
    runId: text("run_id"),
    tip: text(),
    userLanguage: varchar("user_language", { length: 10 }).notNull(),
    wordId: uuid("word_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.wordId],
      foreignColumns: [words.id],
      name: "word_pronunciations_word_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("word_pronunciations_word_id_user_language_key").on(t.wordId, t.userLanguage),
  ],
);
export type WordPronunciation = typeof wordPronunciations.$inferSelect;

/**
 * A line with one reading. It keeps the empty key unless it holds a word taught with several, when
 * each way of reading the line is a row with its own clip.
 */
export const sentences = pgTable(
  "sentences",
  {
    /** Runs in which every voice's clip was unusable; automatic voicing stops at 3. */
    audioFailures: integer("audio_failures").default(0).notNull(),
    audioGeneratedAt: timestamp("audio_generated_at", { precision: 3 }),
    audioModel: text("audio_model"),
    audioPromptVersion: text("audio_prompt_version"),
    audioRunId: text("audio_run_id"),
    audioUrl: text("audio_url"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    generatedAt: timestamp("generated_at", { precision: 3 }),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    model: text(),
    organizationId: uuid("organization_id").notNull(),
    promptVersion: text("prompt_version"),
    readingKey: text("reading_key").default("").notNull(),
    romanization: text(),
    runId: text("run_id"),
    sentence: text().notNull(),
    targetLanguage: varchar("target_language", { length: 10 }).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "sentences_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("sentences_organization_id_target_language_sentence_reading_key_key").on(
      t.organizationId,
      t.targetLanguage,
      t.sentence,
      t.readingKey,
    ),
  ],
);
export type Sentence = typeof sentences.$inferSelect;

/**
 * The translation, distractors and note belong to the lesson, because meaning depends on the
 * situation ("banco" is a bank in one lesson and a bench in another).
 */
export const lessonWords = pgTable(
  "lesson_words",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    distractors: text().array().notNull().default([]),
    generatedAt: timestamp("generated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull(),
    lessonId: uuid("lesson_id").notNull(),
    model: text().notNull(),
    note: text(),
    position: smallint().notNull(),
    promptVersion: text("prompt_version").notNull(),
    pronunciation: text(),
    pronunciationTip: text("pronunciation_tip"),
    runId: text("run_id").notNull(),
    translation: text().notNull(),
    wordId: uuid("word_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.lessonId, t.wordId], name: "lesson_words_pkey" }),
    foreignKey({
      columns: [t.lessonId],
      foreignColumns: [lessons.id],
      name: "lesson_words_lesson_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.wordId],
      foreignColumns: [words.id],
      name: "lesson_words_word_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("lesson_words_word_id_idx").on(t.wordId),
  ],
);
export type LessonWord = typeof lessonWords.$inferSelect;

export const lessonSentences = pgTable(
  "lesson_sentences",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    distractors: text().array().notNull().default([]),
    explanation: text().notNull(),
    generatedAt: timestamp("generated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull(),
    lessonId: uuid("lesson_id").notNull(),
    model: text().notNull(),
    /** The default also marks sentences saved by a writer deployed before order generation. */
    ordersOwedAt: timestamp("orders_owed_at", { precision: 3 }).defaultNow().$defaultFn(appNow),
    otherSentenceOrders: text("other_sentence_orders").array().notNull().default([]),
    otherTranslationOrders: text("other_translation_orders").array().notNull().default([]),
    position: smallint().notNull(),
    promptVersion: text("prompt_version").notNull(),
    runId: text("run_id").notNull(),
    sentenceId: uuid("sentence_id").notNull(),
    translation: text().notNull(),
    translationDistractors: text("translation_distractors").array().notNull().default([]),
  },
  (t) => [
    primaryKey({ columns: [t.lessonId, t.sentenceId], name: "lesson_sentences_pkey" }),
    foreignKey({
      columns: [t.lessonId],
      foreignColumns: [lessons.id],
      name: "lesson_sentences_lesson_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.sentenceId],
      foreignColumns: [sentences.id],
      name: "lesson_sentences_sentence_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("lesson_sentences_orders_owed_at_lesson_id_idx").on(t.ordersOwedAt, t.lessonId),
    index("lesson_sentences_sentence_id_idx").on(t.sentenceId),
  ],
);
export type LessonSentence = typeof lessonSentences.$inferSelect;
