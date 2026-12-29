import { sql } from "drizzle-orm";
import {
  boolean,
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
import {
  cefrLevel,
  contentAudience,
  contentStage,
  courseLevel,
  itemFormat,
  itemSetKind,
  libraryVisibility,
  skillMainMode,
} from "./enums";
import { lessons, mediaAssets, steps } from "./library";
import { examBlueprints, sources } from "./sources";

/**
 * A duplicate that slips through identity search is merged (`mergedIntoId`), never deleted, so
 * learners' mastery follows the surviving skill. A private course's skills are never reused.
 */
export const skills = pgTable(
  "skills",
  {
    audience: contentAudience(),
    cefrAttempts: smallint("cefr_attempts").default(0).notNull(),
    cefrClaimedAt: timestamp("cefr_claimed_at", { precision: 3 }),
    /** A language skill's level within its band (`level`); null until tagged. */
    cefrLevel: cefrLevel("cefr_level"),
    cefrRunId: text("cefr_run_id"),
    country: varchar({ length: 2 }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    description: text().notNull(),
    example: text(),
    generatedAt: timestamp("generated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    identityKey: text("identity_key").notNull(),
    /** Null until the item writer was asked for typed-number questions, false when it found none. */
    isQuantitative: boolean("is_quantitative"),
    language: varchar({ length: 10 }).notNull(),
    /**
     * Its lessons, the ones it needs most first, ordered once its courses hold more of them than a
     * plan asks for: a plan takes its lessons from the top. Empty until then, and a lesson added
     * since is in none of it.
     */
    lessonOrder: uuid("lesson_order").array().notNull().default([]),
    /** The set of lessons a run last ordered or gave up on, so no other run pays for it again. */
    lessonOrderKey: text("lesson_order_key"),
    lessonOrderRunId: text("lesson_order_run_id"),
    level: courseLevel(),
    mainMode: skillMainMode("main_mode"),
    mergedIntoId: uuid("merged_into_id"),
    model: text().notNull(),
    name: text().notNull(),
    normalizedName: text("normalized_name").notNull(),
    /**
     * Only for a company's private material. Every other skill is shared, so what a learner knows is
     * one record wherever they learned it.
     */
    organizationId: uuid("organization_id"),
    /** Private skills are deleted with their owner. */
    ownerId: uuid("owner_id"),
    promptVersion: text("prompt_version").notNull(),
    runId: text("run_id").notNull(),
    targetLanguage: varchar("target_language", { length: 10 }),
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
      name: "skills_merged_into_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "skills_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({ columns: [t.ownerId], foreignColumns: [users.id], name: "skills_owner_id_fkey" })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("skills_language_identity_key_key").on(t.language, t.identityKey),
    index("skills_language_normalized_name_idx").on(t.language, t.normalizedName),
    index("skills_merged_into_id_idx").on(t.mergedIntoId),
    index("skills_organization_id_idx")
      .on(t.organizationId)
      .where(sql`(organization_id IS NOT NULL)`),
    index("skills_owner_id_idx").on(t.ownerId),
    index("skills_search_idx").using(
      "gin",
      sql`library_search_vector((language)::text, ARRAY[name, normalized_name, description])`,
    ),
  ],
);
export type Skill = typeof skills.$inferSelect;

/** `prerequisite` is learned before `skill`. */
export const skillPrerequisites = pgTable(
  "skill_prerequisites",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    prerequisiteId: uuid("prerequisite_id").notNull(),
    skillId: uuid("skill_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.skillId, t.prerequisiteId], name: "skill_prerequisites_pkey" }),
    foreignKey({
      columns: [t.prerequisiteId],
      foreignColumns: [skills.id],
      name: "skill_prerequisites_prerequisite_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.skillId],
      foreignColumns: [skills.id],
      name: "skill_prerequisites_skill_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("skill_prerequisites_prerequisite_id_idx").on(t.prerequisiteId),
  ],
);
export type SkillPrerequisite = typeof skillPrerequisites.$inferSelect;

export const lessonSkills = pgTable(
  "lesson_skills",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    lessonId: uuid("lesson_id").notNull(),
    skillId: uuid("skill_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.lessonId, t.skillId], name: "lesson_skills_pkey" }),
    foreignKey({
      columns: [t.lessonId],
      foreignColumns: [lessons.id],
      name: "lesson_skills_lesson_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.skillId],
      foreignColumns: [skills.id],
      name: "lesson_skills_skill_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("lesson_skills_skill_id_idx").on(t.skillId),
  ],
);
export type LessonSkill = typeof lessonSkills.$inferSelect;

/**
 * Math items store the solution as data so practice can use new numbers. `field` is null for
 * general items. A question about a figure is stored only once its picture is drawn and checked.
 */
export const items = pgTable(
  "items",
  {
    content: jsonb().notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    difficulty: doublePrecision(),
    examBlueprintId: uuid("exam_blueprint_id"),
    field: text(),
    format: itemFormat().notNull(),
    generatedAt: timestamp("generated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    language: varchar({ length: 10 }).notNull(),
    mediaAssetId: uuid("media_asset_id"),
    heldFor: text("held_for", { enum: ["mock", "test"] }),
    ...unused({ mockOnly: boolean("mock_only").default(false).notNull() }),
    model: text().notNull(),
    /** The company whose course it was written for: only its courses ask it. Null for Zoonk's library. */
    organizationId: uuid("organization_id"),
    /**
     * What stays the same once a corrected question takes this one's place: the first one's id, or
     * the name the device of whoever added it gave it. Null while its own id is that.
     */
    originId: uuid("origin_id"),
    promptVersion: text("prompt_version").notNull(),
    /**
     * Set once new picks should skip it: no current lesson screen asks it, or its picture failed its
     * check. What already holds it (an open session, a test, an answer) keeps it.
     */
    retiredAt: timestamp("retired_at", { precision: 3 }),
    runId: text("run_id").notNull(),
    setId: uuid("set_id"),
    /** From 0; a recording's questions follow what is heard. */
    setPosition: integer("set_position"),
    skillId: uuid("skill_id").notNull(),
    sourceCitation: text("source_citation"),
    /** The source's `contentHash` the item was written from; null when it wasn't recorded. */
    sourceHash: text("source_hash"),
    sourceId: uuid("source_id"),
    stage: contentStage(),
    /** Written for a course only the organization's members can open, so only they are asked it. */
    teamOnly: boolean("team_only").default(false).notNull(),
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
      name: "items_exam_blueprint_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.mediaAssetId],
      foreignColumns: [mediaAssets.id],
      name: "items_media_asset_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "items_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({ columns: [t.setId], foreignColumns: [itemSets.id], name: "items_set_id_fkey" })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({ columns: [t.skillId], foreignColumns: [skills.id], name: "items_skill_id_fkey" })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.sourceId],
      foreignColumns: [sources.id],
      name: "items_source_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    index("items_exam_blueprint_id_idx").on(t.examBlueprintId),
    index("items_media_asset_id_idx").on(t.mediaAssetId),
    index("items_organization_id_idx")
      .on(t.organizationId)
      .where(sql`(organization_id IS NOT NULL)`),
    index("items_set_id_idx").on(t.setId),
    index("items_skill_id_format_idx").on(t.skillId, t.format),
    index("items_source_id_idx").on(t.sourceId),
  ],
);
export type Item = typeof items.$inferSelect;

/**
 * Shared Library content: the stimulus never holds a learner's words. `content` follows
 * `library/items/item-set-content.ts` in core.
 */
export const itemSets = pgTable(
  "item_sets",
  {
    content: jsonb().notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    examBlueprintId: uuid("exam_blueprint_id"),
    generatedAt: timestamp("generated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    kind: itemSetKind().notNull(),
    language: varchar({ length: 10 }).notNull(),
    mediaAssetId: uuid("media_asset_id"),
    heldFor: text("held_for", { enum: ["mock", "test"] }),
    ...unused({ mockOnly: boolean("mock_only").default(false).notNull() }),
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
      name: "item_sets_exam_blueprint_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.mediaAssetId],
      foreignColumns: [mediaAssets.id],
      name: "item_sets_media_asset_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    index("item_sets_exam_blueprint_id_idx").on(t.examBlueprintId),
    index("item_sets_media_asset_id_idx").on(t.mediaAssetId),
  ],
);
export type ItemSet = typeof itemSets.$inferSelect;

/** Each row belongs to exactly one item or one step, so each unique key covers one of them. */
export const answerExplanations = pgTable(
  "answer_explanations",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    explanation: text().notNull(),
    generatedAt: timestamp("generated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    itemId: uuid("item_id"),
    language: varchar({ length: 10 }).notNull(),
    model: text().notNull(),
    normalizedAnswer: text("normalized_answer").notNull(),
    promptVersion: text("prompt_version").notNull(),
    runId: text("run_id").notNull(),
    stepId: uuid("step_id"),
  },
  (t) => [
    foreignKey({
      columns: [t.itemId],
      foreignColumns: [items.id],
      name: "answer_explanations_item_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.stepId],
      foreignColumns: [steps.id],
      name: "answer_explanations_step_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("answer_explanations_item_id_normalized_answer_language_key").on(
      t.itemId,
      t.normalizedAnswer,
      t.language,
    ),
    uniqueIndex("answer_explanations_step_id_normalized_answer_language_key").on(
      t.stepId,
      t.normalizedAnswer,
      t.language,
    ),
  ],
);
export type AnswerExplanation = typeof answerExplanations.$inferSelect;

/**
 * A model's grade of a short typed answer, reused for everyone who types it. `questionHash` covers
 * all the model read besides the answer, so a corrected question never finds its old grades.
 */
export const sharedGrades = pgTable(
  "shared_grades",
  {
    answer: text().notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    generatedAt: timestamp("generated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull(),
    grade: jsonb().notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    itemId: uuid("item_id"),
    model: text().notNull(),
    promptVersion: text("prompt_version").notNull(),
    questionHash: text("question_hash").notNull(),
    runId: text("run_id").notNull(),
    stepId: uuid("step_id"),
  },
  (t) => [
    foreignKey({
      columns: [t.itemId],
      foreignColumns: [items.id],
      name: "shared_grades_item_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.stepId],
      foreignColumns: [steps.id],
      name: "shared_grades_step_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("shared_grades_item_id_question_hash_answer_key").on(
      t.itemId,
      t.questionHash,
      t.answer,
    ),
    uniqueIndex("shared_grades_step_id_question_hash_answer_key").on(
      t.stepId,
      t.questionHash,
      t.answer,
    ),
  ],
);
export type SharedGrade = typeof sharedGrades.$inferSelect;
