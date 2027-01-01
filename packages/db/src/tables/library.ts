import { sql } from "drizzle-orm";
import {
  boolean,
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
import { organizations, users } from "./accounts";
import { appNow } from "./column-types";
import { courses } from "./courses";
import {
  contentStage,
  courseLevel,
  generationStatus,
  libraryVisibility,
  mediaKind,
  stepKind,
} from "./enums";
import { items, skills } from "./skills";
import { sources } from "./sources";
import { sentences, words } from "./vocabulary";

/** `identityKey` is unique per language, so concurrent requests never create two copies. */
export const chapters = pgTable(
  "library_chapters",
  {
    /** Tries at writing its lessons' covers since the last that worked, claimed before each one pays. */
    coverAttempts: smallint("cover_attempts").default(0).notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    description: text().notNull(),
    generatedAt: timestamp("generated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull(),
    homeCourseId: uuid("home_course_id"),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    /** Claimed by one generation workflow at a time. */
    identityKey: text("identity_key").notNull(),
    language: varchar({ length: 10 }).notNull(),
    level: courseLevel().notNull(),
    model: text().notNull(),
    normalizedTitle: text("normalized_title").notNull(),
    objectives: text().array().notNull().default([]),
    /** The company whose course it was written for: only its courses use it. Null for Zoonk's library. */
    organizationId: uuid("organization_id"),
    /** The chapter of a company's page this one says in another language. */
    originalId: uuid("original_id"),
    outlineRunId: text("outline_run_id"),
    outlineStatus: generationStatus("outline_status").default("pending").notNull(),
    /**
     * Private content is deleted with its owner. A private row with no owner is its organization's, for
     * its members only.
     */
    ownerId: uuid("owner_id"),
    promptVersion: text("prompt_version").notNull(),
    runId: text("run_id").notNull(),
    slug: text().notNull(),
    targetLanguage: varchar("target_language", { length: 10 }),
    title: text().notNull(),
    /** `[{ name, essential }]` */
    tools: jsonb().default([]).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    visibility: libraryVisibility().default("public").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.originalId],
      foreignColumns: [t.id],
      name: "library_chapters_original_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    index("library_chapters_original_id_idx").on(t.originalId),
    foreignKey({
      columns: [t.homeCourseId],
      foreignColumns: [courses.id],
      name: "library_chapters_home_course_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "library_chapters_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.ownerId],
      foreignColumns: [users.id],
      name: "library_chapters_owner_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("library_chapters_home_course_id_slug_key").on(t.homeCourseId, t.slug),
    uniqueIndex("library_chapters_language_identity_key_key").on(t.language, t.identityKey),
    index("library_chapters_language_level_normalized_title_idx").on(
      t.language,
      t.level,
      t.normalizedTitle,
    ),
    index("library_chapters_organization_id_idx")
      .on(t.organizationId)
      .where(sql`(organization_id IS NOT NULL)`),
    index("library_chapters_owner_id_idx").on(t.ownerId),
    index("library_chapters_search_idx").using(
      "gin",
      sql`library_search_vector((language)::text, (ARRAY[title, normalized_title, description] || objectives))`,
    ),
  ],
);
export type Chapter = typeof chapters.$inferSelect;

/**
 * The company pages picked for a course that answers for it, the most useful first, since a help
 * center has more than its writers can read. Whoever studies the course still decides which are read.
 */
export const chapterSources = pgTable(
  "chapter_sources",
  {
    chapterId: uuid("chapter_id").notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    position: integer().notNull(),
    sourceId: uuid("source_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.chapterId, t.sourceId], name: "chapter_sources_pkey" }),
    foreignKey({
      columns: [t.chapterId],
      foreignColumns: [chapters.id],
      name: "chapter_sources_chapter_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.sourceId],
      foreignColumns: [sources.id],
      name: "chapter_sources_source_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("chapter_sources_source_id_idx").on(t.sourceId),
  ],
);
export type ChapterSource = typeof chapterSources.$inferSelect;

export const courseChapters = pgTable(
  "course_chapters",
  {
    /** Kept when the exam's active skill graph changes. */
    area: text(),
    chapterId: uuid("chapter_id").notNull(),
    courseId: uuid("course_id").notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    level: courseLevel().notNull(),
    position: integer().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.courseId, t.chapterId], name: "course_chapters_pkey" }),
    foreignKey({
      columns: [t.chapterId],
      foreignColumns: [chapters.id],
      name: "course_chapters_chapter_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.courseId],
      foreignColumns: [courses.id],
      name: "course_chapters_course_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("course_chapters_chapter_id_idx").on(t.chapterId),
    uniqueIndex("course_chapters_course_id_level_position_key").on(t.courseId, t.level, t.position),
  ],
);
export type CourseChapter = typeof courseChapters.$inferSelect;

export const chapterSkills = pgTable(
  "chapter_skills",
  {
    chapterId: uuid("chapter_id").notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    skillId: uuid("skill_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.chapterId, t.skillId], name: "chapter_skills_pkey" }),
    foreignKey({
      columns: [t.chapterId],
      foreignColumns: [chapters.id],
      name: "chapter_skills_chapter_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.skillId],
      foreignColumns: [skills.id],
      name: "chapter_skills_skill_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("chapter_skills_skill_id_idx").on(t.skillId),
  ],
);
export type ChapterSkill = typeof chapterSkills.$inferSelect;

export const lessons = pgTable(
  "library_lessons",
  {
    canDo: text("can_do"),
    /** Claim held by the running content generation, so one workflow writes the steps. */
    contentRunId: text("content_run_id"),
    contentStatus: generationStatus("content_status").default("pending").notNull(),
    /** One line that makes a learner want to open it. Null until it's written: `description` shows. */
    coverLine: text("cover_line"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    description: text().notNull(),
    estimatedMinutes: smallint("estimated_minutes").notNull(),
    generatedAt: timestamp("generated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull(),
    goFurtherCourseId: uuid("go_further_course_id"),
    /** Oldest first. The next draft is told what held them back; publishing clears them. */
    heldBackDrafts: jsonb("held_back_drafts").default([]).notNull(),
    homeChapterId: uuid("home_chapter_id"),
    /** The picture on its cover. Null until it's chosen: one its drawing names shows. */
    iconId: uuid("icon_id"),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    /** Claimed by one generation workflow at a time. */
    identityKey: text("identity_key").notNull(),
    language: varchar({ length: 10 }).notNull(),
    level: courseLevel().notNull(),
    model: text().notNull(),
    normalizedTitle: text("normalized_title").notNull(),
    /** The company whose course it was written for: only its courses use it. Null for Zoonk's library. */
    organizationId: uuid("organization_id"),
    /** The lesson of a company's page this one says in another language. */
    originalId: uuid("original_id"),
    /**
     * Private content is deleted with its owner. A private row with no owner is its organization's, for
     * its members only.
     */
    ownerId: uuid("owner_id"),
    promptVersion: text("prompt_version").notNull(),
    /**
     * The signs a reading lesson teaches, picked before it's written: no other lesson of its script
     * teaches them.
     */
    readingSigns: text("reading_signs").array().notNull().default([]),
    /** They belong to the lesson, not the goal that first asked, so every reuse gets them. */
    relatedQuestions: text("related_questions").array().notNull().default([]),
    runId: text("run_id").notNull(),
    /** Runs that started writing the orders, claimed before each one pays for its model call. */
    sentenceOrdersAttempts: smallint("sentence_orders_attempts").default(0).notNull(),
    /** The name of a stage that starts with it, where its chapter takes more than one. */
    setTitle: text("set_title"),
    /** Set when the last allowed draft was held back: nothing writes it again and plans move on. */
    setAsideAt: timestamp("set_aside_at", { precision: 3 }),
    slug: text().notNull(),
    spec: jsonb(),
    specRunId: text("spec_run_id"),
    specStatus: generationStatus("spec_status").default("pending").notNull(),
    stage: contentStage(),
    /** The map of the version staged on its steps (`Step.staged`), until it replaces `summary`. */
    stagedSummary: jsonb("staged_summary"),
    /** Public on SEO pages. */
    summary: jsonb(),
    targetLanguage: varchar("target_language", { length: 10 }),
    title: text().notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    visibility: libraryVisibility().default("public").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.originalId],
      foreignColumns: [t.id],
      name: "library_lessons_original_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    index("library_lessons_original_id_idx").on(t.originalId),
    foreignKey({
      columns: [t.goFurtherCourseId],
      foreignColumns: [courses.id],
      name: "library_lessons_go_further_course_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.homeChapterId],
      foreignColumns: [chapters.id],
      name: "library_lessons_home_chapter_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.iconId],
      foreignColumns: [lessonIcons.id],
      name: "library_lessons_icon_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "library_lessons_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.ownerId],
      foreignColumns: [users.id],
      name: "library_lessons_owner_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("library_lessons_go_further_course_id_idx").on(t.goFurtherCourseId),
    uniqueIndex("library_lessons_home_chapter_id_slug_key").on(t.homeChapterId, t.slug),
    index("library_lessons_icon_id_idx")
      .on(t.iconId)
      .where(sql`(icon_id IS NOT NULL)`),
    uniqueIndex("library_lessons_language_identity_key_key").on(t.language, t.identityKey),
    index("library_lessons_language_level_normalized_title_idx").on(
      t.language,
      t.level,
      t.normalizedTitle,
    ),
    index("library_lessons_organization_id_idx")
      .on(t.organizationId)
      .where(sql`(organization_id IS NOT NULL)`),
    index("library_lessons_owner_id_idx").on(t.ownerId),
    index("library_lessons_search_idx").using(
      "gin",
      sql`library_search_vector((language)::text, ARRAY[title, normalized_title, description, can_do])`,
    ),
  ],
);
export type Lesson = typeof lessons.$inferSelect;

/**
 * A staff draft of the activities an older lesson's skills call for, kept for the plan and screens
 * it was drafted from, so drafting that lesson again replays it without model calls.
 */
export const lessonActivityDrafts = pgTable(
  "lesson_activity_drafts",
  {
    /**
     * The fingerprint of the lesson's plan and live screens (`readLessonRepairBase`), and for a
     * language lesson its words and sentences too.
     */
    base: text().notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    draft: jsonb(),
    lessonId: uuid("lesson_id").notNull(),
  },
  (t) => [primaryKey({ columns: [t.lessonId, t.base], name: "lesson_activity_drafts_pkey" })],
);
export type LessonActivityDraft = typeof lessonActivityDrafts.$inferSelect;

export const chapterLessons = pgTable(
  "chapter_lessons",
  {
    chapterId: uuid("chapter_id").notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    lessonId: uuid("lesson_id").notNull(),
    position: integer().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.chapterId, t.lessonId], name: "chapter_lessons_pkey" }),
    foreignKey({
      columns: [t.chapterId],
      foreignColumns: [chapters.id],
      name: "chapter_lessons_chapter_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.lessonId],
      foreignColumns: [lessons.id],
      name: "chapter_lessons_lesson_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("chapter_lessons_chapter_id_position_key").on(t.chapterId, t.position),
    index("chapter_lessons_lesson_id_idx").on(t.lessonId),
  ],
);
export type ChapterLesson = typeof chapterLessons.$inferSelect;

/**
 * The drawing a lesson teaches on, named by its screens' `content.drawn`. It's never changed: a fixed
 * drawing is a new row, so a learner who opened the version before keeps the one its screens were
 * written for.
 */
export const lessonDrawings = pgTable(
  "lesson_drawings",
  {
    /** Every picture it can show, as plain shapes (core's `drawingBookSchema`): all an app gets. */
    book: jsonb().notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    generatedAt: timestamp("generated_at", { precision: 3 }).notNull(),
    /** `{ [name]: lesson_icons.id }` for every icon the drawing and its screens name. */
    icons: jsonb().default({}).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    lessonId: uuid("lesson_id").notNull(),
    /** When staff last read the lesson for what to fix. A lesson written again has a new drawing, unread. */
    lookedAt: timestamp("looked_at", { precision: 3 }),
    model: text().notNull(),
    /** What each small copy of it shows (`DrawingParts`), as it was said. Null when code chose. */
    parts: jsonb(),
    /** The code that drew it. It stays on the server, for a fix or another drawing to start from. */
    program: text().notNull(),
    promptVersion: text("prompt_version").notNull(),
    runId: text("run_id").notNull(),
    /**
     * The lesson as its writer gave it (`drawnLessonSchema`), each screen tied to the drawing's own
     * states. The saved screens keep only the places those led to, so a fix starts from this.
     */
    words: jsonb().notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.lessonId],
      foreignColumns: [lessons.id],
      name: "lesson_drawings_lesson_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("lesson_drawings_lesson_id_idx").on(t.lessonId),
  ],
);
export type LessonDrawing = typeof lessonDrawings.$inferSelect;

/**
 * `content` follows core's versioned step contract (`contractVersion`). Learner rows point at
 * steps with SetNull, so regenerating a lesson never deletes anyone's progress.
 */
export const steps = pgTable(
  "library_steps",
  {
    /** Runs that ended with a line still silent; one that keeps failing isn't voiced again. */
    clipFailures: smallint("clip_failures").default(0).notNull(),
    /**
     * Set when a screen whose lines learners can hear is written, and cleared once every line has a
     * shared clip, so the daily sweep voices one whose voicing never ran or failed.
     */
    clipsOwedAt: timestamp("clips_owed_at", { precision: 3 }),
    content: jsonb().notNull(),
    contractVersion: smallint("contract_version").default(1).notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    generatedAt: timestamp("generated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    itemId: uuid("item_id"),
    kind: stepKind().notNull(),
    lessonId: uuid("lesson_id").notNull(),
    /**
     * What the tagging step found on a teaching screen (core's `savedStepMarksSchema`); null until
     * the lesson is tagged.
     */
    marks: jsonb(),
    mediaAssetId: uuid("media_asset_id"),
    model: text().notNull(),
    /**
     * What stays the same through every version of the screen: the first one's id, or the name the
     * device of whoever added it gave it. Null while its own id is that.
     */
    originId: uuid("origin_id"),
    /** Null on older links; ordinary screen edits never change it. */
    pictureAvailableAt: timestamp("picture_available_at", { precision: 3 }),
    /** Times the daily sweep drew a taken-out picture again; one that keeps failing isn't drawn again. */
    pictureRedraws: smallint("picture_redraws").default(0).notNull(),
    /**
     * Set when its picture, or an option's, failed its checks and was taken out, so nothing waits for it.
     * The daily sweep clears it to draw the picture again from a fresh plan.
     */
    pictureRemovedAt: timestamp("picture_removed_at", { precision: 3 }),
    position: integer().notNull(),
    promptVersion: text("prompt_version").notNull(),
    /** Cleanup deletes replaced screens after the seven-day lesson progress window. */
    retiredAt: timestamp("retired_at", { precision: 3 }),
    runId: text("run_id").notNull(),
    sentenceId: uuid("sentence_id"),
    skillId: uuid("skill_id"),
    /** The screen's citation, shown to learners. What its writer read is in `sources`. */
    sourceId: uuid("source_id"),
    /** Starts at 1. */
    sourcePage: smallint("source_page"),
    /** A fixed version waits unread until its marks and pictures settle, then replaces the current one. */
    staged: boolean().default(false).notNull(),
    /**
     * A staged screen's practice question as written. It joins the practice bank as the screen's
     * item when its version is published, so learners never get it before.
     */
    stagedItem: jsonb("staged_item"),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    /**
     * A problem found after publishing publishes a new version; the replaced screens stay, retired,
     * so learners finish the version they opened.
     */
    version: smallint().default(1).notNull(),
    wordId: uuid("word_id"),
  },
  (t) => [
    foreignKey({
      columns: [t.itemId],
      foreignColumns: [items.id],
      name: "library_steps_item_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.lessonId],
      foreignColumns: [lessons.id],
      name: "library_steps_lesson_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.mediaAssetId],
      foreignColumns: [mediaAssets.id],
      name: "library_steps_media_asset_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.sentenceId],
      foreignColumns: [sentences.id],
      name: "library_steps_sentence_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.skillId],
      foreignColumns: [skills.id],
      name: "library_steps_skill_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.sourceId],
      foreignColumns: [sources.id],
      name: "library_steps_source_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.wordId],
      foreignColumns: [words.id],
      name: "library_steps_word_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    index("library_steps_clips_owed_at_idx").on(t.clipsOwedAt),
    index("library_steps_item_id_idx").on(t.itemId),
    uniqueIndex("library_steps_lesson_id_version_position_key").on(
      t.lessonId,
      t.version,
      t.position,
    ),
    index("library_steps_media_asset_id_idx").on(t.mediaAssetId),
    index("library_steps_picture_removed_at_idx").on(t.pictureRemovedAt),
    index("library_steps_retired_at_idx").on(t.retiredAt),
    index("library_steps_sentence_id_idx").on(t.sentenceId),
    index("library_steps_skill_id_idx").on(t.skillId),
    index("library_steps_source_id_idx").on(t.sourceId),
    index("library_steps_word_id_idx").on(t.wordId),
  ],
);
export type Step = typeof steps.$inferSelect;

/**
 * A source the screen's writer read, at the `contentHash` it read, so a change to the source flags
 * the screens written from its earlier text. Null when the version wasn't recorded, such as a
 * screen cited before versions were.
 */
export const stepSources = pgTable(
  "library_step_sources",
  {
    contentHash: text("content_hash"),
    sourceId: uuid("source_id").notNull(),
    stepId: uuid("step_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.stepId, t.sourceId], name: "library_step_sources_pkey" }),
    foreignKey({
      columns: [t.sourceId],
      foreignColumns: [sources.id],
      name: "library_step_sources_source_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.stepId],
      foreignColumns: [steps.id],
      name: "library_step_sources_step_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("library_step_sources_source_id_idx").on(t.sourceId),
  ],
);
export type StepSource = typeof stepSources.$inferSelect;

/**
 * A law's official text or a clinical guideline's current edition a lesson is planned and written
 * from. `articles` labels the parts of the text picked for the lesson, read again from the current
 * text, so its planner, writer, reviewer and fixer read the same ones.
 */
export const lessonSources = pgTable(
  "library_lesson_sources",
  {
    /** A law's articles, picked when linked since an article keeps its number; empty for a guideline. */
    articles: text().array().notNull().default([]),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    lessonId: uuid("lesson_id").notNull(),
    /**
     * In the source's language: a law's search terms, or a guideline's passage terms that pick its
     * pages each time the lesson is read, so a revision at the same address is read by its new pages.
     */
    searchTerms: text("search_terms").array().notNull().default([]),
    sourceId: uuid("source_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.lessonId, t.sourceId], name: "library_lesson_sources_pkey" }),
    foreignKey({
      columns: [t.lessonId],
      foreignColumns: [lessons.id],
      name: "library_lesson_sources_lesson_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.sourceId],
      foreignColumns: [sources.id],
      name: "library_lesson_sources_source_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("library_lesson_sources_source_id_idx").on(t.sourceId),
  ],
);
export type LessonSource = typeof lessonSources.$inferSelect;

/** When a picture is taken out of use its row goes with it, and the option shows its description. */
export const stepOptionPictures = pgTable(
  "library_step_option_pictures",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    mediaAssetId: uuid("media_asset_id").notNull(),
    optionId: text("option_id").notNull(),
    stepId: uuid("step_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.stepId, t.optionId], name: "library_step_option_pictures_pkey" }),
    foreignKey({
      columns: [t.mediaAssetId],
      foreignColumns: [mediaAssets.id],
      name: "library_step_option_pictures_media_asset_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.stepId],
      foreignColumns: [steps.id],
      name: "library_step_option_pictures_step_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("library_step_option_pictures_media_asset_id_idx").on(t.mediaAssetId),
  ],
);
export type StepOptionPicture = typeof stepOptionPictures.$inferSelect;

/**
 * `contextKey` hashes what it was written from, so a change in those facts writes it again. `text`
 * is null when nothing the learner shared fits, so the model isn't asked again for the same facts.
 */
export const stepExampleLines = pgTable(
  "step_example_lines",
  {
    contextKey: text("context_key").notNull(),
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
    runId: text("run_id").notNull(),
    stepId: uuid("step_id").notNull(),
    text: text(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.stepId],
      foreignColumns: [steps.id],
      name: "step_example_lines_step_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "step_example_lines_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("step_example_lines_step_id_idx").on(t.stepId),
    uniqueIndex("step_example_lines_user_id_step_id_key").on(t.userId, t.stepId),
  ],
);
export type StepExampleLine = typeof stepExampleLines.$inferSelect;

/**
 * `reuseKey` makes each picture or sound once (audio keys include the language). An image with
 * labels has the labels' `language`; one without text serves every language.
 */
export const mediaAssets = pgTable(
  "media_assets",
  {
    /**
     * What the screen or question a picture was drawn for tells learners who can't see it. Its check
     * holds the picture to it, so a check started later checks it the same way.
     */
    alt: text(),
    /** Checks that failed after their retries; one whose checks keep failing isn't checked again. */
    checkFailures: integer("check_failures").default(0).notNull(),
    /**
     * Set when a drawn picture, or a clip voiced while a learner waited, is stored, and cleared once
     * its check passes it or replaces it, so the daily sweep checks one whose check never started.
     */
    checkOwedAt: timestamp("check_owed_at", { precision: 3 }),
    /** The same picture moving, for one that shows how something is done: `durationMs` long, without sound. */
    clipUrl: text("clip_url"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    durationMs: integer("duration_ms"),
    generatedAt: timestamp("generated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull(),
    height: integer(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    kind: mediaKind().notNull(),
    language: varchar({ length: 10 }),
    mimeType: text("mime_type"),
    model: text().notNull(),
    /** Only for a company's private material. */
    organizationId: uuid("organization_id"),
    /** Private assets are deleted with their owner. */
    ownerId: uuid("owner_id"),
    palette: text(),
    prompt: text(),
    promptVersion: text("prompt_version").notNull(),
    reuseKey: text("reuse_key").notNull(),
    runId: text("run_id").notNull(),
    scene: jsonb(),
    styleVersion: integer("style_version"),
    url: text().notNull(),
    visibility: libraryVisibility().default("public").notNull(),
    width: integer(),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "media_assets_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.ownerId],
      foreignColumns: [users.id],
      name: "media_assets_owner_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("media_assets_check_owed_at_idx").on(t.checkOwedAt),
    index("media_assets_organization_id_idx")
      .on(t.organizationId)
      .where(sql`(organization_id IS NOT NULL)`),
    index("media_assets_owner_id_idx").on(t.ownerId),
    uniqueIndex("media_assets_reuse_key_key").on(t.reuseKey),
  ],
);
export type MediaAsset = typeof mediaAssets.$inferSelect;

/**
 * A small drawing in the lessons' house style. Every lesson shares it, private ones included, so
 * its words are English and name a generic thing, never anything of a learner's.
 */
export const lessonIcons = pgTable(
  "lesson_icons",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    generatedAt: timestamp("generated_at", { precision: 3 }),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    model: text(),
    /** Lowercase and singular ("rubber stamp"); unique, so the library keeps one drawing per name. */
    name: text().notNull(),
    promptVersion: text("prompt_version"),
    /** The workflow run whose insert claimed the name, so a retry of its claim step still draws it. */
    runId: text("run_id").notNull(),
    /** 96 px WebP with its sticker border. */
    smallUrl: text("small_url"),
    /**
     * `running` while the one lesson that claimed the name draws it, then `completed`, or `failed`
     * when every image model refused it, so later lessons skip the name.
     */
    status: generationStatus().notNull(),
    styleVersion: smallint("style_version").notNull(),
    /**
     * Other English words for the same thing. With the name they're all the drawing is made from,
     * and the icon's text-search document.
     */
    tags: text().array().notNull().default([]),
    /** 256 px WebP with its sticker border. */
    url: text(),
  },
  (t) => [
    uniqueIndex("lesson_icons_name_key").on(t.name),
    index("lesson_icons_search_idx")
      .using("gin", sql`library_search_vector('en'::text, (ARRAY[name] || tags))`)
      .where(sql`(status = 'completed'::"GenerationStatus")`),
  ],
);
export type LessonIcon = typeof lessonIcons.$inferSelect;

/**
 * A private chapter's picture stays in its owner's private files. A picture with serious mistakes
 * is drawn again; when that fails too, `imageUrl` is null and the outline is the map.
 */
export const chapterMindMaps = pgTable(
  "chapter_mind_maps",
  {
    chapterId: uuid("chapter_id").notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    generatedAt: timestamp("generated_at", { precision: 3 }),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    /** The current picture passed its word-by-word check; cleared when a new picture is stored. */
    imageCheckedAt: timestamp("image_checked_at", { precision: 3 }),
    imageHeight: integer("image_height"),
    imageModel: text("image_model"),
    imageUrl: text("image_url"),
    imageWidth: integer("image_width"),
    language: varchar({ length: 10 }).notNull(),
    model: text(),
    promptVersion: text("prompt_version"),
    redrawAttempts: smallint("redraw_attempts").default(0).notNull(),
    redrawOwedAt: timestamp("redraw_owed_at", { precision: 3 }),
    runId: text("run_id"),
    status: generationStatus().default("pending").notNull(),
    structure: jsonb(),
    thumbnailUrl: text("thumbnail_url"),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.chapterId],
      foreignColumns: [chapters.id],
      name: "chapter_mind_maps_chapter_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("chapter_mind_maps_chapter_id_key").on(t.chapterId),
  ],
);
export type ChapterMindMap = typeof chapterMindMaps.$inferSelect;

/** First lesson versions that use reading exercises for a language without an enabled runner. */
export const codeLanguageDemands = pgTable("code_language_demand", {
  language: text().primaryKey(),
  lessons: integer().notNull(),
});
export type CodeLanguageDemand = typeof codeLanguageDemands.$inferSelect;
