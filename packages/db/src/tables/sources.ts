import { sql } from "drizzle-orm";
import {
  boolean,
  check,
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
import { organizations, users } from "./accounts";
import { appNow, unused } from "./column-types";
import { courses } from "./courses";
import {
  contentReviewStatus,
  courseWeightsStatus,
  learnerSourceOrigin,
  libraryVisibility,
  sourceKind,
  sourceLookupKind,
  sourceReadState,
  targetCutoffStatus,
} from "./enums";
import { goals } from "./goals";
import { lessons } from "./library";
import { items } from "./skills";

/**
 * When `validUntil` passes, the source is fetched again and a model runs only if `contentHash`
 * changed. Private uploads are deleted with their owner.
 */
export const sources = pgTable(
  "sources",
  {
    blobUrl: text("blob_url"),
    contentHash: text("content_hash").notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    extractedText: text("extracted_text"),
    fetchedAt: timestamp("fetched_at", { precision: 3 }).notNull(),
    /** Stored from extractedText so status and material filters can skip the full transcript. */
    hasReadableText: boolean("has_readable_text")
      .notNull()
      .generatedAlwaysAs(
        sql`COALESCE((regexp_replace((extracted_text COLLATE pg_unicode_fast), '\\[illegible\\]'::text, ''::text, 'gi'::text) ~ '[[:alnum:]]'::text), false)`,
      ),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    identityKey: text("identity_key").notNull(),
    kind: sourceKind().notNull(),
    language: varchar({ length: 10 }).notNull(),
    mimeType: text("mime_type"),
    nextCheckAt: timestamp("next_check_at", { precision: 3 }),
    /**
     * Notice runs that failed after their retries since the page last changed; a change whose notice
     * keeps failing isn't tried again until the page changes.
     */
    noticeFailures: integer("notice_failures").default(0).notNull(),
    /**
     * The company whose own document it's a page of: only that company's content reads it, and only
     * its members when it's private.
     */
    organizationId: uuid("organization_id"),
    ownerId: uuid("owner_id"),
    publisher: text(),
    readState: sourceReadState("read_state"),
    /**
     * The `SOURCE_READ_VERSION` that turned the page into `extractedText`. A text read the older way
     * differs only in how it was read, so saving it read the new way tells learners nothing changed.
     */
    readVersion: integer("read_version").default(0).notNull(),
    /**
     * The newer edition of the same document that replaced this one: lessons and practice sets
     * built on it are flagged and rewritten from the successor, and it's no longer checked.
     */
    replacedById: uuid("replaced_by_id"),
    /** Whether past questions may be quoted, with the terms that say so. */
    reusePolicy: jsonb("reuse_policy"),
    structure: jsonb(),
    title: text().notNull(),
    /**
     * The latest move that added to `unnoticedChanges`: content written after it was written from the
     * current text.
     */
    unnoticedChangedAt: timestamp("unnoticed_changed_at", { precision: 3 }),
    /**
     * Lines a regulation or software page changed since `unnoticedFromHash` that no notice covers
     * yet. The write that moves `contentHash` adds them and the notice for them clears them, so a
     * failed notice run or research storing the page first can't lose a change.
     */
    unnoticedChanges: text("unnoticed_changes"),
    unnoticedFromHash: text("unnoticed_from_hash"),
    /**
     * Moves on with every save that adds to `unnoticedChanges` and every notice that clears them, so
     * a notice clears, and a failed notice run counts against, only the change it read.
     */
    unnoticedRevision: integer("unnoticed_revision").default(0).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    url: text(),
    validUntil: timestamp("valid_until", { precision: 3 }),
    visibility: libraryVisibility().default("public").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "sources_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({ columns: [t.ownerId], foreignColumns: [users.id], name: "sources_owner_id_fkey" })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.replacedById],
      foreignColumns: [t.id],
      name: "sources_replaced_by_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    index("sources_content_hash_idx").on(t.contentHash),
    uniqueIndex("sources_language_identity_key_key").on(t.language, t.identityKey),
    index("sources_next_check_at_idx").on(t.nextCheckAt),
    index("sources_organization_id_idx")
      .on(t.organizationId)
      .where(sql`(organization_id IS NOT NULL)`),
    index("sources_owner_id_idx").on(t.ownerId),
    index("sources_replaced_by_id_idx").on(t.replacedById),
    index("sources_search_idx").using(
      "gin",
      sql`library_search_vector((language)::text, ARRAY[title, publisher, url])`,
    ),
    index("sources_unnoticed_changed_at_idx").on(t.unnoticedChangedAt),
  ],
);
export type Source = typeof sources.$inferSelect;

/**
 * One search for a law's official text or a clinical guideline's current edition answers every
 * lesson and practice set that names it until it's 30 days old, including a null `source` when no
 * acceptable text was found. `issuer` is the law's country code or the guideline's publisher, and
 * it and `name` are normalized.
 */
export const sourceLookups = pgTable(
  "source_lookups",
  {
    checkedAt: timestamp("checked_at", { precision: 3 }).notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    issuer: text().notNull(),
    kind: sourceLookupKind().notNull(),
    /** The document's language, which can differ from the lessons'. */
    language: varchar({ length: 10 }).notNull(),
    name: text().notNull(),
    /**
     * The namer's official domains, queries and terms, so a later check can search for a newer
     * edition. A guideline keeps its first naming's. Null for law lookups carried over from before it
     * was kept.
     */
    searchPlan: jsonb("search_plan"),
    sourceId: uuid("source_id"),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.sourceId],
      foreignColumns: [sources.id],
      name: "source_lookups_source_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    uniqueIndex("source_lookups_kind_issuer_language_name_key").on(
      t.kind,
      t.issuer,
      t.language,
      t.name,
    ),
    index("source_lookups_source_id_idx").on(t.sourceId),
  ],
);
export type SourceLookup = typeof sourceLookups.$inferSelect;

/**
 * What people call an exam ("Concurso do Banco Central", "ENEM"): one row, one public page a language
 * and one line in Admin, whatever language its notices are in and however many jobs, phases or papers
 * it has. Each of those is a reading of its notice (`exam_blueprints`). A private exam is the
 * learner's who uploaded it.
 */
export const exams = pgTable(
  "exams",
  {
    country: varchar({ length: 2 }).notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    /** The country and the normalized name, never a job's. */
    identityKey: text("identity_key").notNull(),
    /** The language its name is in, which search reads the name's words by. */
    language: varchar({ length: 10 }).notNull(),
    /** Another name for that exam, kept so the same words lead there again. It has no readings. */
    mergedIntoId: uuid("merged_into_id"),
    name: text().notNull(),
    ownerId: uuid("owner_id"),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    visibility: libraryVisibility().default("public").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.mergedIntoId],
      foreignColumns: [t.id],
      name: "exams_merged_into_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({ columns: [t.ownerId], foreignColumns: [users.id], name: "exams_owner_id_fkey" })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("exams_identity_key_key").on(t.identityKey),
    index("exams_merged_into_id_idx").on(t.mergedIntoId),
    index("exams_owner_id_idx").on(t.ownerId),
    index("exams_search_idx")
      .using(
        "gin",
        sql`library_search_vector((language)::text, ARRAY[name, replace(identity_key, '-'::text, ' '::text)])`,
      )
      .where(sql`(visibility = 'public'::"LibraryVisibility")`),
  ],
);
export type Exam = typeof exams.$inferSelect;

/**
 * One reading of an exam's notice: the job, phase or paper in `role`, or everything the notice
 * covers when it has none. The current edition is metadata, so lessons and items carry over between
 * editions. A blueprint read from a learner's private uploads is private to that learner and deleted
 * with them.
 */
export const examBlueprints = pgTable(
  "exam_blueprints",
  {
    ...unused({ country: varchar({ length: 2 }), identityKey: text("identity_key"), name: text() }),
    board: text(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    edition: jsonb(),
    examDate: timestamp("exam_date", { precision: 3 }),
    examId: uuid("exam_id").notNull(),
    generatedAt: timestamp("generated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    language: varchar({ length: 10 }).notNull(),
    model: text().notNull(),
    nextCheckAt: timestamp("next_check_at", { precision: 3 }),
    ownerId: uuid("owner_id"),
    promptVersion: text("prompt_version").notNull(),
    registrationEndsAt: timestamp("registration_ends_at", { precision: 3 }),
    /** The job, phase or paper as the notice names it, never as a learner typed it. */
    role: text(),
    /** The normalized role, empty for a reading of the whole notice. */
    roleKey: text("role_key").default("").notNull(),
    runId: text("run_id").notNull(),
    sourceId: uuid("source_id"),
    structure: jsonb().notNull(),
    topicFrequency: jsonb("topic_frequency"),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    validUntil: timestamp("valid_until", { precision: 3 }),
    visibility: libraryVisibility().default("public").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.examId],
      foreignColumns: [exams.id],
      name: "exam_blueprints_exam_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.ownerId],
      foreignColumns: [users.id],
      name: "exam_blueprints_owner_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.sourceId],
      foreignColumns: [sources.id],
      name: "exam_blueprints_source_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    uniqueIndex("exam_blueprints_exam_id_language_role_key_key").on(
      t.examId,
      t.language,
      t.roleKey,
    ),
    index("exam_blueprints_next_check_at_idx").on(t.nextCheckAt),
    index("exam_blueprints_owner_id_idx").on(t.ownerId),
    index("exam_blueprints_source_id_idx").on(t.sourceId),
  ],
);
export type ExamBlueprint = typeof examBlueprints.$inferSelect;

/**
 * `unknown` means the lookup found none, so nothing is shown and nothing is guessed. `targetKey`
 * is the normalized course and institution, or position.
 */
export const targetCutoffs = pgTable(
  "target_cutoffs",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    edition: text(),
    examBlueprintId: uuid("exam_blueprint_id").notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    maxScore: doublePrecision("max_score"),
    model: text().notNull(),
    promptVersion: text("prompt_version").notNull(),
    quota: text(),
    runId: text("run_id").notNull(),
    /** On the exam's own scale, as the source gives it. */
    score: doublePrecision(),
    sourceTitle: text("source_title"),
    sourceUrl: text("source_url"),
    status: targetCutoffStatus().notNull(),
    targetKey: text("target_key").notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    /** The next year looks it up again. */
    year: smallint().notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.examBlueprintId],
      foreignColumns: [examBlueprints.id],
      name: "target_cutoffs_exam_blueprint_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("target_cutoffs_exam_blueprint_id_target_key_year_key").on(
      t.examBlueprintId,
      t.targetKey,
      t.year,
    ),
  ],
);
export type TargetCutoff = typeof targetCutoffs.$inferSelect;

/**
 * `unknown` means the lookup found none, so nothing is weighed and nothing is guessed. It holds no
 * learner link, so it stays when the learner whose research looked it up goes.
 */
export const examCourseWeights = pgTable(
  "exam_course_weights",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    edition: text(),
    examBlueprintId: uuid("exam_blueprint_id").notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    model: text().notNull(),
    promptVersion: text("prompt_version").notNull(),
    runId: text("run_id").notNull(),
    sourceTitle: text("source_title"),
    sourceUrl: text("source_url"),
    status: courseWeightsStatus().notNull(),
    /** In the notice's order; empty when unknown. */
    subjects: jsonb().default([]).notNull(),
    targetKey: text("target_key").notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    /** The next year looks it up again. */
    year: smallint().notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.examBlueprintId],
      foreignColumns: [examBlueprints.id],
      name: "exam_course_weights_exam_blueprint_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("exam_course_weights_exam_blueprint_id_target_key_year_key").on(
      t.examBlueprintId,
      t.targetKey,
      t.year,
    ),
  ],
);
export type ExamCourseWeights = typeof examCourseWeights.$inferSelect;

/**
 * An exam's learner-facing text in one app language, by its official wording
 * (`{ "<official text>": "<translation>" }`). A text is added once and kept; only a staff fix
 * rewords it, renaming what learners' plans stored under the old word.
 */
export const examBlueprintWords = pgTable(
  "exam_blueprint_words",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    examBlueprintId: uuid("exam_blueprint_id").notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    language: varchar({ length: 10 }).notNull(),
    registered: boolean().default(true).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    wordedAt: timestamp("worded_at", { precision: 3 }),
    wordingDue: boolean("wording_due").default(false).notNull(),
    wordingFailedAt: timestamp("wording_failed_at", { precision: 3 }),
    /** Fingerprint of the source lines and known translations used by the claimed attempt. */
    wordingInput: text("wording_input"),
    wordingOwner: uuid("wording_owner"),
    words: jsonb().default({}).notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.examBlueprintId],
      foreignColumns: [examBlueprints.id],
      name: "exam_blueprint_words_exam_blueprint_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("exam_blueprint_words_exam_blueprint_id_language_key").on(
      t.examBlueprintId,
      t.language,
    ),
  ],
);
export type ExamBlueprintWords = typeof examBlueprintWords.$inferSelect;

/**
 * Every later learner of the notice in that language plans from it, whatever prompt version wrote
 * it, with no AI call. It belongs to the exam, so only an admin resets it.
 */
export const examSkillGraphs = pgTable(
  "localized_exam_skill_graphs",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    examBlueprintId: uuid("exam_blueprint_id").notNull(),
    generatedAt: timestamp("generated_at", { precision: 3 }).notNull(),
    /** The graph as plans store it (`PlanGraph`). */
    graph: jsonb().notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    language: varchar({ length: 10 }).notNull(),
    model: text().notNull(),
    promptVersion: text("prompt_version").notNull(),
    runId: text("run_id").notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.examBlueprintId],
      foreignColumns: [examBlueprints.id],
      name: "localized_exam_skill_graphs_exam_blueprint_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("localized_exam_skill_graphs_exam_blueprint_id_language_key").on(
      t.examBlueprintId,
      t.language,
    ),
  ],
);
export type ExamSkillGraph = typeof examSkillGraphs.$inferSelect;

/**
 * The first graph kept for a shared language goal's typed words and shared answers: every later
 * goal with the same ones plans from it, so the same answers give the same plan.
 */
export const languageSkillGraphs = pgTable(
  "language_skill_graphs",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    generatedAt: timestamp("generated_at", { precision: 3 }).notNull(),
    /** The graph as plans store it (`PlanGraph`). */
    graph: jsonb().notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    model: text().notNull(),
    primaryCourseId: uuid("primary_course_id"),
    promptKey: text("prompt_key").notNull(),
    promptVersion: text("prompt_version").notNull(),
    runId: text("run_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.primaryCourseId],
      foreignColumns: [courses.id],
      name: "language_skill_graphs_primary_course_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    index("language_skill_graphs_primary_course_id_idx").on(t.primaryCourseId),
    uniqueIndex("language_skill_graphs_prompt_key_key").on(t.promptKey),
  ],
);
export type LanguageSkillGraph = typeof languageSkillGraphs.$inferSelect;

/**
 * Public uploads are stored once and shared, so this row is how a learner keeps their own material
 * and how uploads are counted per day. The goals it serves are `GoalSource` rows.
 */
export const learnerSources = pgTable(
  "learner_sources",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    /**
     * The companies whose page the learner gave it to, as plain ids. A company's site finds only its
     * own; zoonk.com finds every source of theirs.
     */
    organizationIds: uuid("organization_ids").array().notNull().default([]),
    origin: learnerSourceOrigin().notNull(),
    sourceId: uuid("source_id").notNull(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.sourceId],
      foreignColumns: [sources.id],
      name: "learner_sources_source_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "learner_sources_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("learner_sources_source_id_idx").on(t.sourceId),
    index("learner_sources_user_id_created_at_idx").on(t.userId, t.createdAt),
    uniqueIndex("learner_sources_user_id_source_id_key").on(t.userId, t.sourceId),
  ],
);
export type LearnerSource = typeof learnerSources.$inferSelect;

/**
 * A source a goal reads: the learner's own material (`upload`) or what research found for it. The
 * same source can serve several goals. Written only from the learner's own `LearnerSource` rows.
 */
export const goalSources = pgTable(
  "goal_sources",
  {
    /** When the upload answered this goal's upload request; it answers each goal once. */
    answeredAt: timestamp("answered_at", { precision: 3 }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    goalId: uuid("goal_id").notNull(),
    /** `upload` wins over `research`, never the reverse. */
    origin: learnerSourceOrigin().notNull(),
    sourceId: uuid("source_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.goalId, t.sourceId], name: "goal_sources_pkey" }),
    foreignKey({
      columns: [t.goalId],
      foreignColumns: [goals.id],
      name: "goal_sources_goal_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.sourceId],
      foreignColumns: [sources.id],
      name: "goal_sources_source_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("goal_sources_source_id_idx").on(t.sourceId),
  ],
);
export type GoalSource = typeof goalSources.$inferSelect;

/**
 * A private upload merged into the public copy it matched, so the id clients kept still finds it.
 * Only `userId`, the upload's owner, is led to the copy. One hop: only private uploads merge, and
 * only into public sources.
 */
export const sourceRedirects = pgTable(
  "source_redirects",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    fromId: uuid("from_id").primaryKey(),
    toId: uuid("to_id").notNull(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.toId],
      foreignColumns: [sources.id],
      name: "source_redirects_to_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "source_redirects_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("source_redirects_to_id_idx").on(t.toId),
    index("source_redirects_user_id_idx").on(t.userId),
  ],
);
export type SourceRedirect = typeof sourceRedirects.$inferSelect;

/**
 * One per upload a learner sent: a file by its path, pasted text or a link by its content. `id` is
 * the upload id the allowance claims. It follows the source the upload became through dedupes,
 * merges and newer editions, so sending the same upload again answers with that source, even once
 * its file is gone or its text is no longer stored anywhere.
 */
export const sourceUploads = pgTable(
  "source_uploads",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    id: uuid().primaryKey(),
    sourceId: uuid("source_id").notNull(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.sourceId],
      foreignColumns: [sources.id],
      name: "source_uploads_source_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "source_uploads_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("source_uploads_source_id_idx").on(t.sourceId),
    index("source_uploads_user_id_idx").on(t.userId),
  ],
);
export type SourceUpload = typeof sourceUploads.$inferSelect;

/**
 * Stored once per change, not per learner: Learn reads the notices of the learner's goal. `fields`
 * lists the blueprint paths that changed.
 */
export const sourceChangeNotices = pgTable(
  "source_change_notices",
  {
    contentHash: text("content_hash").notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    examBlueprintId: uuid("exam_blueprint_id"),
    fields: text().array().notNull().default([]),
    generatedAt: timestamp("generated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    language: varchar({ length: 10 }).notNull(),
    message: text().notNull(),
    model: text().notNull(),
    previousHash: text("previous_hash").notNull(),
    promptVersion: text("prompt_version").notNull(),
    runId: text("run_id").notNull(),
    sourceId: uuid("source_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.examBlueprintId],
      foreignColumns: [examBlueprints.id],
      name: "source_change_notices_exam_blueprint_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.sourceId],
      foreignColumns: [sources.id],
      name: "source_change_notices_source_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("source_change_notices_exam_blueprint_id_created_at_idx").on(
      t.examBlueprintId,
      t.createdAt,
    ),
    index("source_change_notices_source_id_created_at_idx").on(t.sourceId, t.createdAt),
  ],
);
export type SourceChangeNotice = typeof sourceChangeNotices.$inferSelect;

/** Exactly one of `lessonId` and `itemId` is set. */
export const contentReviewFlags = pgTable(
  "content_review_flags",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    itemId: uuid("item_id"),
    lessonId: uuid("lesson_id"),
    noticeId: uuid("notice_id").notNull(),
    resolvedAt: timestamp("resolved_at", { precision: 3 }),
    rewriteFailedAt: timestamp("rewrite_failed_at", { precision: 3 }),
    status: contentReviewStatus().default("open").notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.itemId],
      foreignColumns: [items.id],
      name: "content_review_flags_item_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.lessonId],
      foreignColumns: [lessons.id],
      name: "content_review_flags_lesson_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.noticeId],
      foreignColumns: [sourceChangeNotices.id],
      name: "content_review_flags_notice_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("content_review_flags_item_id_status_idx").on(t.itemId, t.status),
    index("content_review_flags_lesson_id_status_idx").on(t.lessonId, t.status),
    uniqueIndex("content_review_flags_notice_id_item_id_key").on(t.noticeId, t.itemId),
    uniqueIndex("content_review_flags_notice_id_lesson_id_key").on(t.noticeId, t.lessonId),
    index("content_review_flags_status_created_at_idx").on(t.status, t.createdAt),
    check("content_review_flags_one_target_check", sql`((lesson_id IS NULL) <> (item_id IS NULL))`),
  ],
);
export type ContentReviewFlag = typeof contentReviewFlags.$inferSelect;
