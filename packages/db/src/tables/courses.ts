import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { organizations, users } from "./accounts";
import { brandTopics } from "./brands";
import { appNow, unused } from "./column-types";
import {
  contentAudience,
  contentStage,
  courseFormat,
  generationStatus,
  libraryVisibility,
} from "./enums";
import { productReleases, products } from "./products";
import { exams } from "./sources";

export const courses = pgTable(
  "courses",
  {
    ...unused({ examBlueprintId: uuid("exam_blueprint_id") }),
    /** Its company took it out. It leaves every list at once, and the plans people started keep it. */
    archivedAt: timestamp("archived_at", { precision: 3 }),
    audience: contentAudience(),
    /** Where its brand's page lists it. A company's course in another language stands where its original does. */
    brandTopicId: uuid("brand_topic_id"),
    country: varchar({ length: 2 }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /**
     * The official curriculum it follows, a plain id, with the place's own keys. It's how a class finds
     * its grade's course.
     */
    curriculumId: uuid("curriculum_id"),
    description: text(),
    detailsGeneratedAt: timestamp("details_generated_at", { precision: 3 }),
    detailsModel: text("details_model"),
    detailsPromptVersion: text("details_prompt_version"),
    detailsRunId: text("details_run_id"),
    /**
     * The exam this page is for, on a course with format `exam` and on no other. It has no chapters:
     * what's on the test is read from the exam's notices, and its lessons from its subject courses.
     * An exam merged into another leaves its page without one, listed as the other's (`listedAsId`).
     */
    examId: uuid("exam_id"),
    familyId: uuid("family_id"),
    format: courseFormat().default("core").notNull(),
    generatedAt: timestamp("generated_at", { precision: 3 }),
    gradeKey: text("grade_key"),
    iconGeneratedAt: timestamp("icon_generated_at", { precision: 3 }),
    iconModel: text("icon_model"),
    iconPromptVersion: text("icon_prompt_version"),
    iconRunId: text("icon_run_id"),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    imageUrl: text("image_url"),
    /** The instrument a public course teaches, by core's `InstrumentId`; null for every other course. */
    instrument: varchar({ length: 20 }),
    /** For an older release a learner named; it never moves. A product has one main course per language. */
    isPinned: boolean("is_pinned").default(false).notNull(),
    isPublished: boolean("is_published").default(false).notNull(),
    /** Our team offers it to a school's teachers, who get a certificate from the school at its end. */
    isTraining: boolean("is_training").default(false).notNull(),
    landingPage: jsonb("landing_page"),
    language: varchar({ length: 10 }).notNull(),
    /** Every try at writing a missing level claims one, so a level that keeps failing stops costing. */
    levelsAttempts: integer("levels_attempts").default(0).notNull(),
    /**
     * The course the catalog shows in this one's place, so people find one course per subject: an
     * exam's "Língua Inglesa" is listed as "Inglês". It changes what people find, never which course
     * a goal or an exam uses: this one's page still opens, and its plans and exams keep it. Only a
     * merged exam's page leads to the other for good.
     */
    listedAsId: uuid("listed_as_id"),
    /**
     * The `details*` and `icon*` columns name the runs that wrote those parts. Each is null when
     * people wrote that part, when no model was needed, and for courses made before provenance.
     */
    model: text(),
    normalizedTitle: text("normalized_title").notNull(),
    organizationId: uuid("organization_id"),
    outlineRunId: text("outline_run_id"),
    outlineStatus: generationStatus("outline_status"),
    productId: uuid("product_id"),
    /** The release the course teaches now: a product's main course moves to each new release. */
    productReleaseId: uuid("product_release_id"),
    promptVersion: text("prompt_version"),
    runId: text("run_id"),
    slug: text().notNull(),
    stage: contentStage(),
    subjectKey: text("subject_key"),
    targetLanguage: varchar("target_language", { length: 10 }),
    title: text().notNull(),
    uncomparableNotesHash: text("uncomparable_notes_hash"),
    /**
     * The release whose comparison with the course's lessons failed after its retries (the model
     * refused the release notes or its output kept failing its checks), on the notes page's
     * `uncomparableNotesHash`, so the course keeps its release and that comparison isn't paid for
     * again until those notes change. Not a relation: an id no release has never matches.
     */
    uncomparableReleaseId: uuid("uncomparable_release_id"),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    userId: uuid("user_id"),
    visibility: libraryVisibility().default("public").notNull(),
  },
  (t) => [
    // Deleting an exam would leave its shared page about nothing.
    foreignKey({ columns: [t.examId], foreignColumns: [exams.id], name: "courses_exam_id_fkey" })
      .onUpdate("cascade")
      .onDelete("restrict"),
    foreignKey({
      columns: [t.brandTopicId],
      foreignColumns: [brandTopics.id],
      name: "courses_brand_topic_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.familyId],
      foreignColumns: [courseFamilies.id],
      name: "courses_family_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.listedAsId],
      foreignColumns: [t.id],
      name: "courses_listed_as_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "courses_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.productId],
      foreignColumns: [products.id],
      name: "courses_product_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.productReleaseId],
      foreignColumns: [productReleases.id],
      name: "courses_product_release_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({ columns: [t.userId], foreignColumns: [users.id], name: "courses_user_id_fkey" })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("courses_curriculum_idx")
      .on(t.curriculumId, t.gradeKey, t.subjectKey, t.language)
      .where(sql`(curriculum_id IS NOT NULL)`),
    uniqueIndex("courses_exam_id_language_key").on(t.examId, t.language),
    index("courses_brand_topic_id_idx").on(t.brandTopicId),
    index("courses_family_id_language_idx").on(t.familyId, t.language),
    uniqueIndex("courses_instrument_language_key").on(t.instrument, t.language),
    index("courses_is_published_language_created_at_id_idx").on(
      t.isPublished,
      t.language,
      t.createdAt,
      t.id,
    ),
    index("courses_listed_as_id_idx").on(t.listedAsId),
    index("courses_is_published_normalized_title_idx").on(t.isPublished, t.normalizedTitle),
    index("courses_organization_id_is_published_created_at_idx").on(
      t.organizationId,
      t.isPublished,
      t.createdAt,
    ),
    index("courses_organization_id_normalized_title_idx").on(t.organizationId, t.normalizedTitle),
    uniqueIndex("courses_organization_id_slug_key").on(t.organizationId, t.slug),
    index("courses_product_id_language_idx").on(t.productId, t.language),
    index("courses_product_release_id_idx").on(t.productReleaseId),
    index("courses_search_idx").using(
      "gin",
      sql`library_search_vector((language)::text, ARRAY[title, normalized_title, description])`,
    ),
    index("courses_user_id_format_idx").on(t.userId, t.format),
    uniqueIndex("courses_user_id_slug_key").on(t.userId, t.slug),
    check(
      "courses_exam_page_has_exam",
      // The release this replaces still makes pages by their notice while the new one goes live.
      sql`CASE WHEN format = 'exam'::"CourseFormat" THEN exam_id IS NOT NULL OR listed_as_id IS NOT NULL OR exam_blueprint_id IS NOT NULL ELSE exam_id IS NULL AND exam_blueprint_id IS NULL END`,
    ),
    check(
      "courses_team_teaches_no_language",
      sql`((visibility = 'public'::"LibraryVisibility") OR (user_id IS NOT NULL) OR (target_language IS NULL))`,
    ),
  ],
);
export type Course = typeof courses.$inferSelect;

export const courseFamilies = pgTable("course_families", {
  createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
  id: uuid()
    .default(sql`uuidv7()`)
    .primaryKey(),
});
export type CourseFamily = typeof courseFamilies.$inferSelect;

export const courseCategories = pgTable(
  "course_categories",
  {
    category: varchar({ length: 50 }).notNull(),
    courseId: uuid("course_id").notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
  },
  (t) => [
    foreignKey({
      columns: [t.courseId],
      foreignColumns: [courses.id],
      name: "course_categories_course_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("course_categories_category_idx").on(t.category),
    uniqueIndex("course_categories_course_id_category_key").on(t.courseId, t.category),
  ],
);
export type CourseCategory = typeof courseCategories.$inferSelect;
