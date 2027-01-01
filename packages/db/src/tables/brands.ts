import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { organizations, subscriptions, users } from "./accounts";
import { appNow, unused } from "./column-types";
import { courses } from "./courses";
import {
  academyCourseKind,
  brandBillNoticeKind,
  brandChargeKind,
  brandChargeWork,
  brandClaimOutcome,
  brandClaimProof,
  brandDocumentAudience,
  brandDocumentOrigin,
  brandDocumentProblem,
  brandDocumentState,
  brandDocumentTopic,
  brandOpeningStatus,
  brandSiteState,
  generationStatus,
  openingEmployment,
  openingPayPeriod,
  openingSection,
  openingWorkMode,
} from "./enums";
import { goals } from "./goals";
import { products } from "./products";
import { skills } from "./skills";
import { sources } from "./sources";

/**
 * A company's page before and after someone claims it. A taken-down page keeps its row, so typing
 * the same address never makes it again.
 */
export const brandSites = pgTable(
  "brand_sites",
  {
    claimProof: brandClaimProof("claim_proof"),
    claimedAt: timestamp("claimed_at", { precision: 3 }),
    /** `#rrggbb`. */
    color: varchar({ length: 7 }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    firstOpenedAt: timestamp("first_opened_at", { precision: 3 }),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    /** The jobs page as it was last read, so an unchanged one is never read by a model again. */
    jobsHash: text("jobs_hash"),
    jobsReadAt: timestamp("jobs_read_at", { precision: 3 }),
    /** When someone last saved the jobs page's address, which starts reading it. */
    jobsSavedAt: timestamp("jobs_saved_at", { precision: 3 }),
    /** The company's jobs page, which openings are read from. */
    jobsUrl: text("jobs_url"),
    /** The first is the main one. */
    languages: text().array().notNull().default([]),
    /** The company's own help center and shop its website links to, which its team is offered to add. */
    linkedSites: text("linked_sites").array().notNull().default([]),
    /** Core's `companyLookSchema`: the colors, corners and typefaces its page wears. Null is our own design. */
    look: jsonb(),
    /** The whole monthly bill, the subscription included. Null when the company set no limit. */
    monthlyLimitMicros: bigint("monthly_limit_micros", { mode: "bigint" }),
    organizationId: uuid("organization_id").notNull(),
    /** The company pays what people preparing for its openings use. */
    paysJobPrep: boolean("pays_job_prep").default(false).notNull(),
    /** Opens an unclaimed page for anyone who holds it. */
    previewKey: text("preview_key").notNull(),
    /** When staff made the page ahead of time for a company that hadn't asked for it. */
    prospectedAt: timestamp("prospected_at", { precision: 3 }),
    removedAt: timestamp("removed_at", { precision: 3 }),
    runId: text("run_id"),
    /** When its owners were reminded, once, that it isn't live yet. */
    setupRemindedAt: timestamp("setup_reminded_at", { precision: 3 }),
    siteKind: text("site_kind"),
    state: brandSiteState().default("reading").notNull(),
    /** The company lets its team's AI tools read and suggest changes to what only its team sees. */
    toolsSeeTeam: boolean("tools_see_team").default(false).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    ...unused({ academyMailedAt: timestamp("academy_mailed_at", { precision: 3 }) }),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "brand_sites_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("brand_sites_organization_id_key").on(t.organizationId),
    uniqueIndex("brand_sites_preview_key_key").on(t.previewKey),
  ],
);
export type BrandSite = typeof brandSites.$inferSelect;

/**
 * A typeface a company's pages can wear, from its own website or its team. It never changes, so what
 * a person approves or brings back with Undo looks as it did.
 */
export const brandFonts = pgTable(
  "brand_fonts",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /** Core's `fontFilesSchema`: where each weight is stored, and the letters it has. */
    files: jsonb().notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    /** Core's `fontMetricsSchema`: what its letters take up, to size the face shown before it. */
    metrics: jsonb().notNull(),
    name: text().notNull(),
    organizationId: uuid("organization_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "brand_fonts_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("brand_fonts_organization_id_created_at_idx").on(t.organizationId, t.createdAt),
  ],
);
export type BrandFont = typeof brandFonts.$inferSelect;

export const brandPages = pgTable(
  "brand_pages",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /** Set by the company's own edit, which nothing Zoonk writes later replaces. */
    editedAt: timestamp("edited_at", { precision: 3 }),
    generatedAt: timestamp("generated_at", { precision: 3 }),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    language: varchar({ length: 10 }).notNull(),
    line: text(),
    model: text(),
    organizationId: uuid("organization_id").notNull(),
    promptVersion: text("prompt_version"),
    runId: text("run_id"),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    ...unused({ example: text() }),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "brand_pages_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("brand_pages_organization_id_language_key").on(t.organizationId, t.language),
  ],
);
export type BrandPage = typeof brandPages.$inferSelect;

/**
 * Someone proved they run the website of a page that's already someone else's, so staff decide whose
 * it is.
 */
export const brandClaimDisputes = pgTable(
  "brand_claim_disputes",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    outcome: brandClaimOutcome(),
    /** How they proved it, when the dispute was opened. */
    proof: brandClaimProof().notNull(),
    settledAt: timestamp("settled_at", { precision: 3 }),
    settledById: uuid("settled_by_id"),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "brand_claim_disputes_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.settledById],
      foreignColumns: [users.id],
      name: "brand_claim_disputes_settled_by_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "brand_claim_disputes_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("brand_claim_disputes_open_key")
      .on(t.organizationId, t.userId)
      .where(sql`(settled_at IS NULL)`),
    index("brand_claim_disputes_organization_id_idx").on(t.organizationId),
    index("brand_claim_disputes_settled_by_id_idx").on(t.settledById),
    index("brand_claim_disputes_user_id_idx").on(t.userId),
  ],
);
export type BrandClaimDispute = typeof brandClaimDisputes.$inferSelect;

/**
 * A name before `.zoonk.app` that a company's page had before the one in `Organization.slug`. It still
 * opens the page, and no other company can ever have it.
 */
export const brandPastAddresses = pgTable(
  "brand_past_addresses",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    organizationId: uuid("organization_id").notNull(),
    slug: text().primaryKey(),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "brand_past_addresses_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("brand_past_addresses_organization_id_idx").on(t.organizationId),
  ],
);
export type BrandPastAddress = typeof brandPastAddresses.$inferSelect;

/** A guest has one too, with no `consentedAt`, for the goal they're on at that company's site. */
export const brandPeople = pgTable(
  "brand_people",
  {
    /**
     * When they accepted that the company sees their name, email and progress. The company sees
     * nothing that names them before it.
     */
    consentedAt: timestamp("consented_at", { precision: 3 }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    currentGoalId: uuid("current_goal_id"),
    /**
     * When they accepted, while following, that the company sees their name and email, never their
     * progress. Unfollowing the last of the company's pages clears it.
     */
    followAgreedAt: timestamp("follow_agreed_at", { precision: 3 }),
    /** By our clock, and only for someone who shares their progress: a finish is billed after it. */
    lessonOpenedAt: timestamp("lesson_opened_at", { precision: 3 }),
    /** The lesson on the company's page they opened last. */
    openLessonId: uuid("open_lesson_id"),
    organizationId: uuid("organization_id").notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.userId], name: "brand_people_pkey" }),
    foreignKey({
      columns: [t.currentGoalId],
      foreignColumns: [goals.id],
      name: "brand_people_current_goal_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "brand_people_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "brand_people_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("brand_people_current_goal_id_idx").on(t.currentGoalId),
    index("brand_people_user_id_idx").on(t.userId),
  ],
);
export type BrandPerson = typeof brandPeople.$inferSelect;

/** A need in general words, never one person's. Its answer is an ordinary course of the company. */
export const brandProblems = pgTable(
  "brand_problems",
  {
    courseId: uuid("course_id"),
    /** Times visitors sent it to the company in the same words. Nobody who did is kept. */
    askCount: integer("ask_count").default(0).notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /**
     * Its words are a visitor's own, as they sent them: for the company's team alone, never for a model
     * of ours. A read whose words reach a prompt starts from `FOR_OUR_MODELS` in core.
     */
    fromVisitor: boolean("from_visitor").default(false).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    identityKey: text("identity_key").notNull(),
    language: varchar({ length: 10 }).notNull(),
    /**
     * The problem it's the same as, which it counts under. Its people, tickets and course stay its own,
     * so emptying this undoes the merge.
     */
    mergedIntoId: uuid("merged_into_id"),
    organizationId: uuid("organization_id").notNull(),
    summary: text().notNull(),
    /** Support tickets the company imported about it. */
    ticketCount: integer("ticket_count").default(0).notNull(),
    title: text().notNull(),
    /** How many of those the company typed itself, which a file it sends later never replaces. */
    typedCount: integer("typed_count").default(0).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    ...unused({
      answerable: boolean(),
      generatedAt: timestamp("generated_at", { precision: 3 }),
      model: text(),
      promptVersion: text("prompt_version"),
      runId: text("run_id"),
    }),
  },
  (t) => [
    foreignKey({
      columns: [t.courseId],
      foreignColumns: [courses.id],
      name: "brand_problems_course_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.mergedIntoId],
      foreignColumns: [t.id],
      name: "brand_problems_merged_into_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "brand_problems_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("brand_problems_course_id_idx").on(t.courseId),
    index("brand_problems_merged_into_id_idx").on(t.mergedIntoId),
    uniqueIndex("brand_problems_organization_id_language_identity_key_key").on(
      t.organizationId,
      t.language,
      t.identityKey,
    ),
  ],
);
export type BrandProblem = typeof brandProblems.$inferSelect;

export const brandProblemProducts = pgTable(
  "brand_problem_products",
  {
    /** Why it helps. */
    line: text().notNull(),
    /** From 0, the product that helps most first. */
    position: smallint().notNull(),
    problemId: uuid("problem_id").notNull(),
    productId: uuid("product_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.problemId, t.productId], name: "brand_problem_products_pkey" }),
    foreignKey({
      columns: [t.problemId],
      foreignColumns: [brandProblems.id],
      name: "brand_problem_products_problem_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.productId],
      foreignColumns: [products.id],
      name: "brand_problem_products_product_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("brand_problem_products_product_id_idx").on(t.productId),
  ],
);
export type BrandProblemProduct = typeof brandProblemProducts.$inferSelect;

/** A closed opening keeps the plans people started from it. */
export const brandOpenings = pgTable(
  "brand_openings",
  {
    /**
     * English. What the posting expects applicants to have already, which the job's lessons start from.
     * Null when anyone could apply, so those lessons start from zero.
     */
    applicantsKnow: text("applicants_know"),
    applyUrl: text("apply_url").notNull(),
    /** The last day to apply. Past it, the daily sweep closes the job. */
    closesOn: date("closes_on"),
    courseId: uuid("course_id"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /** Set by the company's own edit, which no later read replaces. */
    editedAt: timestamp("edited_at", { precision: 3 }),
    employment: openingEmployment(),
    generatedAt: timestamp("generated_at", { precision: 3 }),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    /** The one the company wrote it in, which its lines' own words are in. */
    language: varchar({ length: 10 }),
    /**
     * The text its lines were read from. Another than `sourceHash`, or null, means a reading is owed,
     * which never replaces lines the company edited.
     */
    linesSourceHash: text("lines_source_hash"),
    model: text(),
    organizationId: uuid("organization_id").notNull(),
    /** As the company words it. The amounts beside it are the same pay as numbers. */
    pay: text(),
    /** ISO 4217. */
    payCurrency: varchar("pay_currency", { length: 3 }),
    payMax: numeric("pay_max", { mode: "number", precision: 14, scale: 2 }),
    payMin: numeric("pay_min", { mode: "number", precision: 14, scale: 2 }),
    payPeriod: openingPayPeriod("pay_period"),
    place: text(),
    postedOn: date("posted_on"),
    /**
     * The posting's address on the company's jobs page. Null for an opening added by hand, which no
     * check closes.
     */
    postingUrl: text("posting_url"),
    promptVersion: text("prompt_version"),
    runId: text("run_id"),
    slug: text().notNull(),
    sourceHash: text("source_hash"),
    /** The posting's own text. */
    sourceId: uuid("source_id"),
    status: brandOpeningStatus().default("open").notNull(),
    team: text(),
    title: text().notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    workMode: openingWorkMode("work_mode"),
  },
  (t) => [
    foreignKey({
      columns: [t.courseId],
      foreignColumns: [courses.id],
      name: "brand_openings_course_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "brand_openings_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.sourceId],
      foreignColumns: [sources.id],
      name: "brand_openings_source_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    index("brand_openings_course_id_idx").on(t.courseId),
    uniqueIndex("brand_openings_organization_id_slug_key").on(t.organizationId, t.slug),
    index("brand_openings_source_id_idx").on(t.sourceId),
  ],
);
export type BrandOpening = typeof brandOpenings.$inferSelect;

/** One line of a job's page: a bullet or a paragraph, in the company's own words. */
export const openingLines = pgTable(
  "opening_lines",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    openingId: uuid("opening_id").notNull(),
    /** From 0 in its section. Null once the company took the line out: only an undo brings it back. */
    position: smallint(),
    section: openingSection().notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.openingId],
      foreignColumns: [brandOpenings.id],
      name: "opening_lines_opening_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("opening_lines_opening_id_section_position_key").on(
      t.openingId,
      t.section,
      t.position,
    ),
  ],
);
export type OpeningLine = typeof openingLines.$inferSelect;

/** Copied from the posting in the job's own language, and translated in the others its page is in. */
export const openingLineWords = pgTable(
  "opening_line_words",
  {
    language: varchar({ length: 10 }).notNull(),
    lineId: uuid("line_id").notNull(),
    text: text().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.lineId, t.language], name: "opening_line_words_pkey" }),
    foreignKey({
      columns: [t.lineId],
      foreignColumns: [openingLines.id],
      name: "opening_line_words_line_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);

/**
 * What someone has when they have all of a line's skills in one language is what the line asks for.
 * Only on `asks` and `plus`, once the job's lessons are written.
 */
export const openingLineSkills = pgTable(
  "opening_line_skills",
  { lineId: uuid("line_id").notNull(), skillId: uuid("skill_id").notNull() },
  (t) => [
    primaryKey({ columns: [t.lineId, t.skillId], name: "opening_line_skills_pkey" }),
    foreignKey({
      columns: [t.lineId],
      foreignColumns: [openingLines.id],
      name: "opening_line_skills_line_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.skillId],
      foreignColumns: [skills.id],
      name: "opening_line_skills_skill_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("opening_line_skills_skill_id_idx").on(t.skillId),
  ],
);

/**
 * How work on a job's posting went: reading it, translating it into a language or tying it to the
 * lessons in one. It's about one `revision` of what that work reads, so a changed posting starts over.
 */
export const postingWork = pgTable(
  "posting_work",
  {
    /** Null while it only failed. */
    doneAt: timestamp("done_at", { precision: 3 }),
    /** Runs that failed after their retries. Enough of them and nobody pays for another. */
    failures: smallint().default(0).notNull(),
    /** The work and what it's on, such as `translate:<opening>:pt`. */
    id: text().primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    revision: text().notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "posting_work_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("posting_work_organization_id_idx").on(t.organizationId),
  ],
);

/** The company's products a job works on. */
export const openingProducts = pgTable(
  "opening_products",
  { openingId: uuid("opening_id").notNull(), productId: uuid("product_id").notNull() },
  (t) => [
    primaryKey({ columns: [t.openingId, t.productId], name: "opening_products_pkey" }),
    foreignKey({
      columns: [t.openingId],
      foreignColumns: [brandOpenings.id],
      name: "opening_products_opening_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.productId],
      foreignColumns: [products.id],
      name: "opening_products_product_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("opening_products_product_id_idx").on(t.productId),
  ],
);

/**
 * One row of a company's Docs: a file, or an address or folder with many pages. A reading that fails
 * keeps the pages an earlier one brought.
 */
export const brandDocuments = pgTable(
  "brand_documents",
  {
    /** The company took it out: nothing lists it, reads it or writes from it. */
    archivedAt: timestamp("archived_at", { precision: 3 }),
    audience: brandDocumentAudience().default("public").notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /** What the company can still add to its page from here, as `websiteFindingsSchema` in core. */
    findings: jsonb(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    /** The website the company's page was made from. It can't be taken out. */
    isMain: boolean("is_main").default(false).notNull(),
    /** Null for a file, which only changes when someone sends it again. */
    nextReadAt: timestamp("next_read_at", { precision: 3 }),
    organizationId: uuid("organization_id").notNull(),
    origin: brandDocumentOrigin().notNull(),
    /** How many pages it has, when that's more than we read. */
    pagesFound: integer("pages_found"),
    /**
     * What the other scanned pages say, so the company can use the file without `unreadPages` and
     * not pay to have it read again.
     */
    pagesRead: jsonb("pages_read"),
    /** Why the last reading brought nothing. */
    problem: brandDocumentProblem(),
    proof: brandClaimProof(),
    provedAt: timestamp("proved_at", { precision: 3 }),
    /**
     * The domain the company proved is its own to connect this address. Null under its page's own
     * domain, which needs no proof of its own, and for an address it proved nothing about.
     */
    provedDomain: text("proved_domain"),
    readAt: timestamp("read_at", { precision: 3 }),
    replacementTitle: text("replacement_title"),
    /**
     * A newer file sent in the place of this one. It takes `url` and `title` once it's read whole, or
     * its company uses it without its `unreadPages`.
     */
    replacementUrl: text("replacement_url"),
    runId: text("run_id"),
    state: brandDocumentState().default("owed").notNull(),
    title: text().notNull(),
    topic: brandDocumentTopic().default("product").notNull(),
    /** The page numbers that `pagesUnread` is about; none when it's the whole file. */
    unreadPages: integer("unread_pages").array().notNull().default([]),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    /** Where its pages are read from: an address, or a file's place in our private storage. */
    url: text(),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "brand_documents_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("brand_documents_next_read_at_idx").on(t.nextReadAt),
    index("brand_documents_organization_id_idx").on(t.organizationId),
    index("brand_documents_proved_domain_idx").on(t.provedDomain),
  ],
);
export type BrandDocument = typeof brandDocuments.$inferSelect;

export const brandDocumentSources = pgTable(
  "brand_document_sources",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    documentId: uuid("document_id").notNull(),
    sourceId: uuid("source_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.documentId, t.sourceId], name: "brand_document_sources_pkey" }),
    foreignKey({
      columns: [t.documentId],
      foreignColumns: [brandDocuments.id],
      name: "brand_document_sources_document_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.sourceId],
      foreignColumns: [sources.id],
      name: "brand_document_sources_source_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("brand_document_sources_source_id_idx").on(t.sourceId),
  ],
);
export type BrandDocumentSource = typeof brandDocumentSources.$inferSelect;

/**
 * What admitted work may still cost is in `brandHolds`. A company with a bill can't be deleted.
 */
export const brandPeriods = pgTable(
  "brand_periods",
  {
    /** When its invoice matched it and was sent, or it turned out to owe nothing. */
    billedAt: timestamp("billed_at", { precision: 3 }),
    /** When nothing more could be added to it. */
    closedAt: timestamp("closed_at", { precision: 3 }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /**
     * What it's billed in, and what a dollar was in it the day the month opened, so every page and the invoice
     * turn AI's dollars into the same number. Null: dollars.
     */
    currency: varchar({ length: 3 }),
    endsAt: timestamp("ends_at", { precision: 3 }).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    /**
     * Each time a card that failed closed the plan that month, or our team paused it in Stripe, and each time it
     * opened again, one after the other. The days between are charged to nobody. A week after the month it didn't
     * pay began, so the last one can be still to come, and gone when it's paid in time.
     */
    pauses: timestamp({ precision: 3 }).array().notNull().default([]),
    /**
     * The price of a person that month, in its currency's cents: copied as it opens from what was agreed at
     * checkout or in the contract. Null where people aren't what's paid for.
     */
    personCents: integer("person_cents"),
    /** What finished work cost. What's still going on is counted from its holds. */
    settledMicros: bigint("settled_micros", { mode: "bigint" }).default(0n).notNull(),
    startsAt: timestamp("starts_at", { precision: 3 }).notNull(),
    /** The plan it's a month of. Work a plan admitted is never on another plan's bill. */
    subscriptionId: uuid("subscription_id").notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    usdRate: numeric("usd_rate", { precision: 18, scale: 8 }),
    ...unused({
      reservedMicros: bigint("reserved_micros", { mode: "bigint" }).default(0n).notNull(),
    }),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "brand_periods_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    foreignKey({
      columns: [t.subscriptionId],
      foreignColumns: [subscriptions.id],
      name: "brand_periods_subscription_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    index("brand_periods_organization_id_starts_at_idx").on(t.organizationId, t.startsAt),
    uniqueIndex("brand_periods_subscription_id_starts_at_key").on(t.subscriptionId, t.startsAt),
  ],
);
export type BrandPeriod = typeof brandPeriods.$inferSelect;

/** What the owners are told about a bill, once per period. */
export const brandBillNotices = pgTable(
  "brand_bill_notices",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    kind: brandBillNoticeKind().notNull(),
    periodId: uuid("period_id").notNull(),
    /** Null while the email is owed. */
    sentAt: timestamp("sent_at", { precision: 3 }),
  },
  (t) => [
    primaryKey({ columns: [t.periodId, t.kind], name: "brand_bill_notices_pkey" }),
    foreignKey({
      columns: [t.periodId],
      foreignColumns: [brandPeriods.id],
      name: "brand_bill_notices_period_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    index("brand_bill_notices_sent_at_idx").on(t.sentAt),
  ],
);
export type BrandBillNotice = typeof brandBillNotices.$inferSelect;

/**
 * What's still owed of each month a card pays, by invoice: a month's lines can be on several, and an invoice can have
 * the lines of several months. A row goes once its invoice is paid or taken back.
 */
export const brandUnpaidInvoices = pgTable(
  "brand_unpaid_invoices",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    periodId: uuid("period_id").notNull(),
    /** The day the invoice was sent, however late we hear that its card was refused. */
    since: timestamp({ precision: 3 }).notNull(),
    /** Null when it could never be sent, since the customer was deleted in Stripe. */
    stripeInvoiceId: text("stripe_invoice_id"),
  },
  (t) => [
    foreignKey({
      columns: [t.periodId],
      foreignColumns: [brandPeriods.id],
      name: "brand_unpaid_invoices_period_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    index("brand_unpaid_invoices_stripe_invoice_id_idx").on(t.stripeInvoiceId),
    unique("brand_unpaid_invoices_period_id_stripe_invoice_id_key")
      .on(t.periodId, t.stripeInvoiceId)
      .nullsNotDistinct(),
  ],
);
export type BrandUnpaidInvoice = typeof brandUnpaidInvoices.$inferSelect;

/**
 * Admitted work a company pays for, made before the work starts. The person, goal and lesson are
 * plain ids, so the bill outlives them. Deleting an account clears the person and goal, and the
 * person inside `workKey`.
 */
export const brandHolds = pgTable(
  "brand_holds",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    goalId: uuid("goal_id"),
    heldMicros: integer("held_micros").notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    lessonId: uuid("lesson_id"),
    /** What a law or a date asks for: admitted on a full limit, and billed above it. */
    mustStart: boolean("must_start").default(false).notNull(),
    /**
     * Its calls wait here until the work they're for is there, and then go on the bill together. Never when it isn't:
     * what failed is ours to pay.
     */
    onceMade: boolean("once_made").default(false).notNull(),
    organizationId: uuid("organization_id").notNull(),
    periodId: uuid("period_id").notNull(),
    /** When the work ended and gave back what it didn't use. A late call still adds to the bill. */
    settledAt: timestamp("settled_at", { precision: 3 }),
    /** What its calls and finish cost so far; null until the first. */
    settledMicros: integer("settled_micros"),
    userId: uuid("user_id"),
    /** Names the piece of work, so a retry finds its hold instead of holding twice. */
    workKey: text("work_key").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.periodId],
      foreignColumns: [brandPeriods.id],
      name: "brand_holds_period_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    index("brand_holds_period_id_settled_at_idx").on(t.periodId, t.settledAt),
    index("brand_holds_settled_at_created_at_idx").on(t.settledAt, t.createdAt),
    index("brand_holds_user_id_idx").on(t.userId),
    uniqueIndex("brand_holds_work_key_key").on(t.workKey),
  ],
);
export type BrandHold = typeof brandHolds.$inferSelect;

/**
 * One line of a company's bill, never changed once written, so it never says whose work it was.
 * `sourceKey` is the AI call's run, the hold of a first finish, or made up for one on the page.
 */
export const brandCharges = pgTable(
  "brand_charges",
  {
    /** Of a dollar for AI and lessons, of the month's own currency for `people`. */
    amountMicros: bigint("amount_micros", { mode: "bigint" }).notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    kind: brandChargeKind().notNull(),
    lessonId: uuid("lesson_id"),
    occurredAt: timestamp("occurred_at", { precision: 3 }).notNull(),
    organizationId: uuid("organization_id").notNull(),
    periodId: uuid("period_id").notNull(),
    sourceKey: text("source_key").notNull(),
    /** Null for a public page's company, whose bill doesn't say. */
    work: brandChargeWork(),
  },
  (t) => [
    foreignKey({
      columns: [t.periodId],
      foreignColumns: [brandPeriods.id],
      name: "brand_charges_period_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    uniqueIndex("brand_charges_organization_id_kind_source_key_key").on(
      t.organizationId,
      t.kind,
      t.sourceKey,
    ),
    index("brand_charges_period_id_kind_idx").on(t.periodId, t.kind),
  ],
);
export type BrandCharge = typeof brandCharges.$inferSelect;

/** What guests' AI on one company's site cost Zoonk that day. */
export const brandGuestSpendDays = pgTable(
  "brand_guest_spend_days",
  {
    day: date({ mode: "date" }).notNull(),
    organizationId: uuid("organization_id").notNull(),
    spentMicros: integer("spent_micros").default(0).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.day], name: "brand_guest_spend_days_pkey" }),
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "brand_guest_spend_days_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);
export type BrandGuestSpendDay = typeof brandGuestSpendDays.$inferSelect;

/** What guests' AI cost Zoonk that day on the pages of every company that doesn't pay, together. */
export const brandGuestSharedDays = pgTable("brand_guest_shared_days", {
  day: date({ mode: "date" }).primaryKey(),
  spentMicros: integer("spent_micros").default(0).notNull(),
});
export type BrandGuestSharedDay = typeof brandGuestSharedDays.$inferSelect;

/**
 * A page that went to someone else. What the last team kept to itself, with their plan and bills,
 * moved to a company nobody can open, so staff can bring it back for 30 days.
 */
export const brandHandovers = pgTable(
  "brand_handovers",
  {
    /** The team's plans their learners had archived, or completed, before it. The others come back paused. */
    archivedGoalIds: uuid("archived_goal_ids").array().notNull().default([]),
    /** How the last team had proved the page was theirs. */
    claimProof: brandClaimProof("claim_proof"),
    completedGoalIds: uuid("completed_goal_ids").array().notNull().default([]),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /**
     * The dispute staff settled with it, a plain id so it can be undone after whoever got the page
     * deletes their account. Null when the page was free to take, or was given back.
     */
    disputeId: uuid("dispute_id"),
    hiddenId: uuid("hidden_id").notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    /** When what was left there was deleted. The bills stay. */
    sweptAt: timestamp("swept_at", { precision: 3 }),
    undoneAt: timestamp("undone_at", { precision: 3 }),
  },
  (t) => [
    foreignKey({
      columns: [t.hiddenId],
      foreignColumns: [organizations.id],
      name: "brand_handovers_hidden_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "brand_handovers_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("brand_handovers_dispute_id_key").on(t.disputeId),
    uniqueIndex("brand_handovers_hidden_id_key").on(t.hiddenId),
    index("brand_handovers_organization_id_created_at_idx").on(t.organizationId, t.createdAt),
    index("brand_handovers_swept_at_created_at_idx").on(t.sweptAt, t.createdAt),
  ],
);
export type BrandHandover = typeof brandHandovers.$inferSelect;

/** Who was on the last team, to put back. */
export const brandHandoverPeople = pgTable(
  "brand_handover_people",
  {
    handoverId: uuid("handover_id").notNull(),
    role: text().notNull(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.handoverId, t.userId], name: "brand_handover_people_pkey" }),
    foreignKey({
      columns: [t.handoverId],
      foreignColumns: [brandHandovers.id],
      name: "brand_handover_people_handover_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "brand_handover_people_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("brand_handover_people_user_id_idx").on(t.userId),
  ],
);
export type BrandHandoverPerson = typeof brandHandoverPeople.$inferSelect;

/** What someone agreed to with the last team, to bring back with it. The next one asks for itself. */
export const brandHandoverAgreements = pgTable(
  "brand_handover_agreements",
  {
    consentedAt: timestamp("consented_at", { precision: 3 }),
    followAgreedAt: timestamp("follow_agreed_at", { precision: 3 }),
    handoverId: uuid("handover_id").notNull(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.handoverId, t.userId], name: "brand_handover_agreements_pkey" }),
    foreignKey({
      columns: [t.handoverId],
      foreignColumns: [brandHandovers.id],
      name: "brand_handover_agreements_handover_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "brand_handover_agreements_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("brand_handover_agreements_user_id_idx").on(t.userId),
  ],
);
export type BrandHandoverAgreement = typeof brandHandoverAgreements.$inferSelect;

/** What a brand's customers want to do, which its page groups courses by. */
export const brandTopics = pgTable(
  "brand_topics",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    position: smallint().notNull(),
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
      name: "brand_topics_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("brand_topics_organization_id_position_idx").on(t.organizationId, t.position),
  ],
);
export type BrandTopic = typeof brandTopics.$inferSelect;

export const brandTopicWords = pgTable(
  "brand_topic_words",
  {
    language: varchar({ length: 10 }).notNull(),
    name: text().notNull(),
    topicId: uuid("topic_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.topicId, t.language], name: "brand_topic_words_pkey" }),
    foreignKey({
      columns: [t.topicId],
      foreignColumns: [brandTopics.id],
      name: "brand_topic_words_topic_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);

/**
 * A course on a company's page. Its words are in the course's own language; where it stands comes
 * from `original`, so every language shows one order: ideas by `position`, and how-to courses by
 * their product and then `position`.
 */
export const academyCourses = pgTable(
  "academy_courses",
  {
    courseId: uuid("course_id").primaryKey(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /** Taken off the page by the company, which can put it back. */
    hiddenAt: timestamp("hidden_at", { precision: 3 }),
    /** The icon beside its title, by its name. Null shows its own first picture, for one that opens on a photo. */
    icon: varchar({ length: 40 }),
    kind: academyCourseKind(),
    /** The course's own language. */
    language: varchar({ length: 10 }).notNull(),
    /** What people need before they start it, in a sentence. */
    needs: text(),
    /** The same course in the page's main language. Null for that one, whose place every language takes. */
    originalId: uuid("original_id"),
    /**
     * Null until it's published, so nobody finds a course its team still makes. A translation stands
     * where its original does, and has one only to say it's published too.
     */
    position: smallint(),
    productId: uuid("product_id"),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    ...unused({
      askedId: uuid("asked_id"),
      line: text(),
      pictureAttempts: smallint("picture_attempts").default(0).notNull(),
      plan: jsonb(),
    }),
  },
  (t) => [
    foreignKey({
      columns: [t.courseId],
      foreignColumns: [courses.id],
      name: "academy_courses_course_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.originalId],
      foreignColumns: [t.courseId],
      name: "academy_courses_original_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.productId],
      foreignColumns: [products.id],
      name: "academy_courses_product_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    uniqueIndex("academy_courses_original_id_language_key").on(t.originalId, t.language),
    index("academy_courses_product_id_idx").on(t.productId),
  ],
);
export type AcademyCourse = typeof academyCourses.$inferSelect;

/** Unused. */
export const academyWrites = pgTable(
  "academy_writes",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    language: varchar({ length: 10 }).notNull(),
    productId: uuid("product_id").notNull(),
    runId: text("run_id"),
    status: generationStatus().default("pending").notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    primaryKey({ columns: [t.productId, t.language], name: "academy_writes_pkey" }),
    foreignKey({
      columns: [t.productId],
      foreignColumns: [products.id],
      name: "academy_writes_product_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);
/** What a dollar was that day, from a central bank's public file. A month copies the newest when it opens. */
export const exchangeRates = pgTable(
  "exchange_rates",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    currency: varchar({ length: 3 }).notNull(),
    day: date({ mode: "date" }).notNull(),
    /** How much of `currency` one dollar was. */
    rate: numeric({ precision: 18, scale: 8 }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.currency, t.day], name: "exchange_rates_pkey" })],
);
export type ExchangeRate = typeof exchangeRates.$inferSelect;
