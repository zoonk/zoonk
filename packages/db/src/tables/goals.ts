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
import { organizations, users } from "./accounts";
import { brandOpenings, brandProblems } from "./brands";
import { appNow } from "./column-types";
import { courses } from "./courses";
import {
  contentAudience,
  goalAudienceChoice,
  goalKind,
  goalStatus,
  planChangeStatus,
  planItemKind,
  planItemStatus,
  planSetupTask,
  researchUploadReason,
} from "./enums";
import { chapters, lessons } from "./library";
import { onboardingDrafts } from "./onboarding";
import { productReleases, products } from "./products";
import { skills } from "./skills";
import { examBlueprints, exams } from "./sources";

export const goals = pgTable(
  "goals",
  {
    /** The audience the goal's curriculum is built for. Null is general. */
    audience: contentAudience(),
    /** Once opening generation starts, an inferred change needs a replacement curriculum. */
    audienceBuildStartedAt: timestamp("audience_build_started_at", { precision: 3 }),
    audienceChoice: goalAudienceChoice("audience_choice"),
    audienceClaimId: text("audience_claim_id"),
    audienceEvidenceHash: text("audience_evidence_hash"),
    audienceJudgedPractitioner: boolean("audience_judged_practitioner"),
    brandOpeningId: uuid("brand_opening_id"),
    brandProblemId: uuid("brand_problem_id"),
    contentCountry: varchar("content_country", { length: 2 }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /** The running curriculum's gate records which answers it reads, so later edits owe a rebuild. */
    curriculumQuestions: text("curriculum_questions").array().notNull().default([]),
    details: jsonb().default({}).notNull(),
    displayName: text("display_name").notNull(),
    /** The notice it studies, once the job, phase or paper is known. */
    examBlueprintId: uuid("exam_blueprint_id"),
    /** The exam it's for, known before which of its jobs or parts. */
    examId: uuid("exam_id"),
    generationRunId: text("generation_run_id"),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    kind: goalKind().notNull(),
    language: varchar({ length: 10 }).notNull(),
    livingPlanWindow: jsonb("living_plan_window"),
    /**
     * The onboarding card the goal started from and its place on it, written only from a card the
     * learner owns, so confirming that card again returns this goal instead of making another.
     */
    onboardingDraftId: uuid("onboarding_draft_id"),
    onboardingPlace: smallint("onboarding_place"),
    openingLessonId: uuid("opening_lesson_id"),
    /**
     * The goal's run saves its exact opening and lesson once. Retries keep the same skill and
     * course even when the lesson's chapter teaches other skills.
     */
    openingSkill: jsonb("opening_skill"),
    /**
     * When the learner first opened the goal's lesson 1 for this goal, written by that start. Once
     * set, no later plan or answer replaces the goal's lesson 1.
     */
    openingStartedAt: timestamp("opening_started_at", { precision: 3 }),
    /**
     * The company whose site, profile or opening the goal started on, once the learner saw its notice.
     * Only core writes it. A goal started on zoonk.com that uses a company's course has none, so the
     * company never hears of it.
     */
    organizationId: uuid("organization_id"),
    /**
     * When the learner first pressed the plan reveal's action. Until then, resume brings the reveal
     * back. Learners can't write it, unlike `details`.
     */
    planRevealedAt: timestamp("plan_revealed_at", { precision: 3 }),
    primaryCourseId: uuid("primary_course_id"),
    /** When research decided whether the goal is about a product, linked or not; the skill graph waits for it. */
    productCheckedAt: timestamp("product_checked_at", { precision: 3 }),
    /** Written only by research, never from `details`, so a brand can rely on it. */
    productId: uuid("product_id"),
    /** Only an older release the learner named, studied in its pinned course; null follows the main course. */
    productReleaseId: uuid("product_release_id"),
    prompt: text().notNull(),
    /**
     * When the learner chose lesson 1 over the questions that shape the plan, at creation or from
     * the overview; cleared by the next one they answer. While set, the build waits for none of them.
     */
    questionsLaterAt: timestamp("questions_later_at", { precision: 3 }),
    /**
     * The goal this one took over, once: a finished learn goal continued at its course's next level,
     * or a language goal moved to its exam. Learners can't write it, unlike `details`.
     */
    replacesGoalId: uuid("replaces_goal_id"),
    requestedMock: jsonb("requested_mock"),
    /** Asking for research again follows this run instead of paying again, unless it failed. */
    researchRunId: text("research_run_id"),
    /** Cleared when the learner answers or dismisses it, or a later research run needs nothing. */
    researchUploadReason: researchUploadReason("research_upload_reason"),
    sourceCourseId: uuid("source_course_id"),
    /** The shared plan this goal copies, kept when its owner deletes it. */
    sourcePlanId: uuid("source_plan_id"),
    status: goalStatus().default("active").notNull(),
    subjectIsDiscipline: boolean("subject_is_discipline").notNull(),
    /** The exam date. A date on another goal kind is ignored. */
    targetDate: date("target_date", { mode: "date" }),
    targetLanguage: varchar("target_language", { length: 10 }),
    /**
     * A language goal's country (ISO 3166-1 alpha-2), only when the learner asked for one: their
     * buddy and practice calls use its variety, while lessons stay those of `targetLanguage`.
     */
    targetRegion: varchar("target_region", { length: 2 }),
    timezone: text(),
    title: text().notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.brandOpeningId],
      foreignColumns: [brandOpenings.id],
      name: "goals_brand_opening_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.brandProblemId],
      foreignColumns: [brandProblems.id],
      name: "goals_brand_problem_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.examBlueprintId],
      foreignColumns: [examBlueprints.id],
      name: "goals_exam_blueprint_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({ columns: [t.examId], foreignColumns: [exams.id], name: "goals_exam_id_fkey" })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.onboardingDraftId],
      foreignColumns: [onboardingDrafts.id],
      name: "goals_onboarding_draft_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.openingLessonId],
      foreignColumns: [lessons.id],
      name: "goals_opening_lesson_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "goals_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.primaryCourseId],
      foreignColumns: [courses.id],
      name: "goals_primary_course_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.productId],
      foreignColumns: [products.id],
      name: "goals_product_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.productReleaseId],
      foreignColumns: [productReleases.id],
      name: "goals_product_release_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.replacesGoalId],
      foreignColumns: [t.id],
      name: "goals_replaces_goal_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.sourceCourseId],
      foreignColumns: [courses.id],
      name: "goals_source_course_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({ columns: [t.userId], foreignColumns: [users.id], name: "goals_user_id_fkey" })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("goals_brand_opening_id_idx")
      .on(t.brandOpeningId)
      .where(sql`(brand_opening_id IS NOT NULL)`),
    index("goals_brand_problem_id_idx")
      .on(t.brandProblemId)
      .where(sql`(brand_problem_id IS NOT NULL)`),
    index("goals_exam_blueprint_id_idx").on(t.examBlueprintId),
    index("goals_exam_id_idx").on(t.examId),
    index("goals_onboarding_draft_id_onboarding_place_idx").on(
      t.onboardingDraftId,
      t.onboardingPlace,
    ),
    index("goals_opening_lesson_id_idx").on(t.openingLessonId),
    index("goals_organization_id_created_at_idx")
      .on(t.organizationId, t.createdAt)
      .where(sql`(organization_id IS NOT NULL)`),
    index("goals_primary_course_id_idx").on(t.primaryCourseId),
    index("goals_product_id_idx").on(t.productId),
    index("goals_product_release_id_idx").on(t.productReleaseId),
    uniqueIndex("goals_replaces_goal_id_key").on(t.replacesGoalId),
    index("goals_source_course_id_idx").on(t.sourceCourseId),
    index("goals_user_id_status_idx").on(t.userId, t.status),
  ],
);
export type Goal = typeof goals.$inferSelect;

export const plans = pgTable(
  "plans",
  {
    /**
     * Set when the last build gave up before it had skills, or an explanation's run before it had an
     * answer, so placement and the plan offer to try again and the next run is paid for; cleared when
     * a new run starts.
     */
    buildFailedAt: timestamp("build_failed_at", { precision: 3 }),
    /**
     * When a run claimed writing why a narrow goal needs each skill on this graph (an all-empty
     * result included). Null while the daily sweep still owes it; a build saving a new graph clears it.
     */
    connectionsCheckedAt: timestamp("connections_checked_at", { precision: 3 }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    generatedAt: timestamp("generated_at", { precision: 3 }),
    goalId: uuid("goal_id").notNull(),
    graph: jsonb().default({}).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    inputVersion: integer("input_version").default(0).notNull(),
    /**
     * A system refresh that would plan from the same inputs writes nothing, so opening the app with
     * nothing new never moves the plan.
     */
    inputsKey: text("inputs_key"),
    /** The highest stage id the plan ever gave its items, so one that left is never given again. */
    lastStage: smallint("last_stage").default(0).notNull(),
    /**
     * When the learner asked for the plan's lessons. The day reads as getting them until its
     * preparation finds none of them to outline or the ask goes stale.
     */
    lessonsAskedAt: timestamp("lessons_asked_at", { precision: 3 }),
    model: text(),
    /** A notice recorded before then is the plan's own, so Learn never shows it as news. */
    noticeWaitEndedAt: timestamp("notice_wait_ended_at", { precision: 3 }),
    /**
     * A plan built before research read the exam's notice waits for that reading until then; past
     * it, the reading arrives as a change the learner applies. Null when nothing is waited for.
     */
    noticeWaitUntil: timestamp("notice_wait_until", { precision: 3 }),
    /** Until then, a skill's missing placement questions are still coming. */
    placementPreparedAt: timestamp("placement_prepared_at", { precision: 3 }),
    promptVersion: text("prompt_version"),
    runId: text("run_id"),
    settings: jsonb().default({}).notNull(),
    /**
     * A task leaves the list in the same transaction as its effect, so a retry or a later request
     * finishes what's left and never repeats one.
     */
    setupTasks: planSetupTask("setup_tasks").array().notNull().default([]),
    /** Full pre-cut skill dependencies, including aliases, for content-writer invalidation. */
    sourceSkillIds: uuid("source_skill_ids").array().notNull().default([]),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    version: integer().default(1).notNull(),
  },
  (t) => [
    foreignKey({ columns: [t.goalId], foreignColumns: [goals.id], name: "plans_goal_id_fkey" })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("plans_goal_id_key").on(t.goalId),
    index("plans_source_skill_ids_idx").using("gin", t.sourceSkillIds),
  ],
);
export type Plan = typeof plans.$inferSelect;

/**
 * A learner's ask to write a topic's lessons ahead of the plan. The topic reads as being written
 * while the ask is fresh and no chapter teaches it yet; the outline run it started deletes it when
 * that run ends.
 */
export const skillOutlineAsks = pgTable(
  "skill_outline_asks",
  {
    askedAt: timestamp("asked_at", { precision: 3 }).notNull(),
    goalId: uuid("goal_id").notNull(),
    skillId: uuid("skill_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.goalId, t.skillId], name: "skill_outline_asks_pkey" }),
    foreignKey({
      columns: [t.goalId],
      foreignColumns: [goals.id],
      name: "skill_outline_asks_goal_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);
export type SkillOutlineAsk = typeof skillOutlineAsks.$inferSelect;

export const planItems = pgTable(
  "plan_items",
  {
    chapterId: uuid("chapter_id"),
    completedAt: timestamp("completed_at", { precision: 3 }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /**
     * What names the item and isn't a column: a stand-in's offset in its skill, the first lesson
     * of the stage a closer follows, a unit call's minutes.
     */
    facts: jsonb(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    kind: planItemKind().notNull(),
    lessonId: uuid("lesson_id"),
    /** A stand-in's size in its skill's lessons; null for every other item. */
    lessons: smallint(),
    /** The previous planner's estimate still used when issuing certificates for lessons it laid out. */
    minutes: doublePrecision(),
    planId: uuid("plan_id").notNull(),
    position: integer().notNull(),
    skillId: uuid("skill_id"),
    /**
     * The stage a lesson is in or a closer follows: up to four lessons of one visit to a chapter. The id
     * never changes or goes to another stage; its number on screen is its place among the stages that
     * hold a lesson. Null outside a stage.
     */
    stageId: smallint("stage_id"),
    status: planItemStatus()
      .default(sql`'todo'`)
      .notNull(),
    titleSnapshot: text("title_snapshot").notNull(),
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
      name: "plan_items_chapter_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.lessonId],
      foreignColumns: [lessons.id],
      name: "plan_items_lesson_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({ columns: [t.planId], foreignColumns: [plans.id], name: "plan_items_plan_id_fkey" })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.skillId],
      foreignColumns: [skills.id],
      name: "plan_items_skill_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    index("plan_items_chapter_id_idx").on(t.chapterId),
    index("plan_items_lesson_id_idx").on(t.lessonId),
    uniqueIndex("plan_items_plan_id_position_key").on(t.planId, t.position),
    index("plan_items_skill_id_idx").on(t.skillId),
  ],
);
export type PlanItem = typeof planItems.$inferSelect;

/**
 * `payload` holds what the planner needs to reverse it. Changes bigger than a lesson start
 * `proposed` and wait for the learner's OK.
 */
export const planChanges = pgTable(
  "plan_changes",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    generatedAt: timestamp("generated_at", { precision: 3 }),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    kind: text().notNull(),
    model: text(),
    payload: jsonb().default({}).notNull(),
    planId: uuid("plan_id").notNull(),
    promptVersion: text("prompt_version"),
    reason: text().notNull(),
    runId: text("run_id"),
    status: planChangeStatus().default("applied").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.planId],
      foreignColumns: [plans.id],
      name: "plan_changes_plan_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("plan_changes_plan_id_created_at_idx").on(t.planId, t.createdAt),
  ],
);
export type PlanChange = typeof planChanges.$inferSelect;

/** Only a plan's latest change can be undone, so every commit deletes the plan's earlier snapshots. A re-plan for lessons written since keeps the open one, and undoing it re-plans after restoring. */
export const planChangeSnapshots = pgTable(
  "plan_change_snapshots",
  {
    changeId: uuid("change_id").notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    plan: jsonb().notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.changeId],
      foreignColumns: [planChanges.id],
      name: "plan_change_snapshots_change_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("plan_change_snapshots_change_id_key").on(t.changeId),
  ],
);
export type PlanChangeSnapshot = typeof planChangeSnapshots.$inferSelect;
