import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { organizations, users } from "./accounts";
import { appNow } from "./column-types";
import { draftAskKind, draftAskProblem, draftAskState } from "./enums";
import { lessons } from "./library";

/** What visitors did with a page's lesson on one UTC day. It says nothing about who they were. */
export const brandLessonDays = pgTable(
  "brand_lesson_days",
  {
    day: date({ mode: "date" }).notNull(),
    /** Of `finished`, `opened` and `wentOn`, those inside another page, such as the company's help. */
    embeddedFinished: integer("embedded_finished").default(0).notNull(),
    embeddedOpened: integer("embedded_opened").default(0).notNull(),
    embeddedWentOn: integer("embedded_went_on").default(0).notNull(),
    finished: integer().default(0).notNull(),
    lessonId: uuid("lesson_id").notNull(),
    opened: integer().default(0).notNull(),
    /** Pressed its last screen's button, into the product. */
    wentOn: integer("went_on").default(0).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.lessonId, t.day], name: "brand_lesson_days_pkey" }),
    foreignKey({
      columns: [t.lessonId],
      foreignColumns: [lessons.id],
      name: "brand_lesson_days_lesson_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);
export type BrandLessonDay = typeof brandLessonDays.$inferSelect;

/** How many visitors got as far as one screen of a page's lesson on one UTC day. */
export const brandScreenDays = pgTable(
  "brand_screen_days",
  {
    day: date({ mode: "date" }).notNull(),
    lessonId: uuid("lesson_id").notNull(),
    reached: integer().default(0).notNull(),
    /** What the screen goes by through every version of the lesson (`Step.originId`). */
    screenId: uuid("screen_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.lessonId, t.screenId, t.day], name: "brand_screen_days_pkey" }),
    foreignKey({
      columns: [t.lessonId],
      foreignColumns: [lessons.id],
      name: "brand_screen_days_lesson_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);
export type BrandScreenDay = typeof brandScreenDays.$inferSelect;

/**
 * The first time a person who shares their progress with a company finished one of its page's
 * lessons. It outlives the lesson, which it keeps the title of.
 */
export const brandFinishes = pgTable(
  "brand_finishes",
  {
    /** The company paid for it. One that wasn't when it happened never is. */
    billed: boolean().default(false).notNull(),
    finishedAt: timestamp("finished_at", { precision: 3 }).notNull(),
    lessonId: uuid("lesson_id").notNull(),
    lessonTitle: text("lesson_title").notNull(),
    organizationId: uuid("organization_id").notNull(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.lessonId], name: "brand_finishes_pkey" }),
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "brand_finishes_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "brand_finishes_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("brand_finishes_organization_id_finished_at_idx").on(t.organizationId, t.finishedAt),
  ],
);
export type BrandFinish = typeof brandFinishes.$inferSelect;

/**
 * A real picture of a company's product, sent before it's on a screen. The files are private and
 * never change, so what a person approves is what goes live. Once a lesson takes it, the media asset
 * with the same id holds a copy.
 */
export const brandAttachments = pgTable(
  "brand_attachments",
  {
    /** The changes that use it, which nothing else can while they wait. */
    batchId: uuid("batch_id"),
    clipDigest: text("clip_digest"),
    clipUrl: text("clip_url"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    digest: text().notNull(),
    durationMs: integer("duration_ms"),
    /** When it's deleted. Null while changes that use it wait. */
    expiresAt: timestamp("expires_at", { precision: 3 }),
    height: integer().notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    uploadedById: uuid("uploaded_by_id"),
    url: text().notNull(),
    width: integer().notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "brand_attachments_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.uploadedById],
      foreignColumns: [users.id],
      name: "brand_attachments_uploaded_by_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    index("brand_attachments_batch_id_idx").on(t.batchId),
    index("brand_attachments_expires_at_idx").on(t.expiresAt),
    index("brand_attachments_organization_id_created_at_idx").on(t.organizationId, t.createdAt),
    index("brand_attachments_uploaded_by_id_idx").on(t.uploadedById),
  ],
);
export type BrandAttachment = typeof brandAttachments.$inferSelect;

/**
 * A page's lesson as its team is making it, before it's live or over the one that is. Only the team
 * reads it, and publishing it deletes it.
 */
export const brandLessonDrafts = pgTable(
  "brand_lesson_drafts",
  {
    /** Core's `lessonDraftSchema`. It names its pictures by the id of their attachment. */
    draft: jsonb().notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    /** The lesson it changes, or the one of a course it writes. Null for a new one by itself. */
    lessonId: uuid("lesson_id"),
    /** What the lesson said as this was started, to tell what changed there since. */
    live: jsonb(),
    organizationId: uuid("organization_id").notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.lessonId],
      foreignColumns: [lessons.id],
      name: "brand_lesson_drafts_lesson_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "brand_lesson_drafts_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("brand_lesson_drafts_lesson_id_idx").on(t.lessonId),
    // A handover puts the last team's draft of a lesson away in a company of its own.
    uniqueIndex("brand_lesson_drafts_organization_id_lesson_id_key").on(
      t.organizationId,
      t.lessonId,
    ),
  ],
);
export type BrandLessonDraft = typeof brandLessonDrafts.$inferSelect;

/** One press for our AI to draft a page's lesson. Nothing it wrote is live until a person publishes it. */
export const brandDraftAsks = pgTable(
  "brand_draft_asks",
  {
    askedById: uuid("asked_by_id"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /** Pictures of a recording's moments, in private storage. Null once they were read. */
    framesUrl: text("frames_url"),
    /**
     * Made on the device of whoever pressed, so a press whose answer got lost asks once. The draft it
     * ends in has the same one, so a draft someone deletes and brings back is still what it asked for.
     */
    id: uuid().primaryKey(),
    /** Core's `draftAskInputSchema`: what to read and where the lesson goes. */
    input: jsonb().notNull(),
    /** The one draft a company without a plan gets. A failed one doesn't count. */
    isFree: boolean("is_free").default(false).notNull(),
    kind: draftAskKind().notNull(),
    /** The lesson of a course it writes. Null for any other. */
    lessonId: uuid("lesson_id"),
    organizationId: uuid("organization_id").notNull(),
    problem: draftAskProblem(),
    /** Core's `draftReportSchema`: what was left out of the material and why, or what's wrong. */
    report: jsonb(),
    state: draftAskState().default("reading").notNull(),
    /** What the model found, until the draft holds it. It can say anything a recording showed. */
    steps: jsonb(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.askedById],
      foreignColumns: [users.id],
      name: "brand_draft_asks_asked_by_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.lessonId],
      foreignColumns: [lessons.id],
      name: "brand_draft_asks_lesson_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "brand_draft_asks_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("brand_draft_asks_asked_by_id_idx").on(t.askedById),
    index("brand_draft_asks_lesson_id_idx").on(t.lessonId),
    // Two people who press at once have one lesson written once.
    uniqueIndex("brand_draft_asks_lesson_id_reading_key")
      .on(t.lessonId)
      .where(sql`(state = 'reading'::"DraftAskState")`),
    index("brand_draft_asks_organization_id_created_at_idx").on(t.organizationId, t.createdAt),
    index("brand_draft_asks_state_updated_at_idx").on(t.state, t.updatedAt),
  ],
);
export type BrandDraftAsk = typeof brandDraftAsks.$inferSelect;
