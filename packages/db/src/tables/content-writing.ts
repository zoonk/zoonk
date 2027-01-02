import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  doublePrecision,
  index,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { appNow } from "./column-types";
import { contentPayer, contentPiece, contentStage, contentWritingState } from "./enums";

/**
 * One piece of one official item, claimed before anything is paid. There's only one for each language and
 * age (and for each set of questions), so whoever asks second gets the same. It holds no person and no school's record.
 */
export const contentWritings = pgTable(
  "content_writings",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    /** The official item, which belongs to one version of one curriculum, or a school's own lesson. A plain id. */
    itemId: uuid("item_id").notNull(),
    piece: contentPiece().notNull(),
    /** Which set of questions it is, from 1. Everything else is written once. */
    set: smallint().default(1).notNull(),
    /** How many questions this set still needs. Null for everything else. */
    questions: smallint(),
    language: varchar({ length: 10 }).notNull(),
    /** Null for the ages today's lessons are for. */
    stage: contentStage(),
    /** The course it goes in. */
    gradeKey: text("grade_key").notNull(),
    subjectKey: text("subject_key").notNull(),
    /** How long the class that asked first lasts. */
    minutes: smallint().notNull(),
    state: contentWritingState().default("writing").notNull(),
    /** Nobody needs it this week, so it may wait for the cheaper price. */
    canWait: boolean("can_wait").default(false).notNull(),
    /** Runs that were started for it, the first one too. */
    tries: smallint().default(0).notNull(),
    payer: contentPayer().notNull(),
    /** The school that asked first. A plain id. */
    organizationId: uuid("organization_id"),
    /** The plan it counts against. A plain id. */
    subscriptionId: uuid("subscription_id"),
    /** Set aside until it ends. */
    forecastUsd: doublePrecision("forecast_usd").notNull(),
    /** What a run already has, so one that takes over pays for none of it again. */
    saved: jsonb().default({}).notNull(),
    endedAt: timestamp("ended_at", { precision: 3 }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    // `NULLS NOT DISTINCT`, which Drizzle can't say: its migration does.
    uniqueIndex("content_writings_piece_key").on(t.itemId, t.piece, t.language, t.stage, t.set),
    index("content_writings_running_idx")
      .on(t.updatedAt)
      .where(sql`(state = 'writing'::"ContentWritingState")`),
    index("content_writings_subscription_id_idx").on(t.subscriptionId),
  ],
);
export type ContentWriting = typeof contentWritings.$inferSelect;

/**
 * What a school's own use of AI cost on one day, beside what's written for everyone: grading, help, voices,
 * messages. It's added to with each call, so nobody sums the calls to know what a month came to. It holds no person
 * and no school's record.
 */
export const schoolAiDays = pgTable(
  "school_ai_days",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    /** The school. A plain id. */
    organizationId: uuid("organization_id").notNull(),
    /** The `subscriptions` row it counts against, or the school's own id when it has none. A plain id. */
    planId: uuid("plan_id").notNull(),
    payer: contentPayer().notNull(),
    /** UTC. */
    day: date({ mode: "date" }).notNull(),
    /** Calls that ended, and what's set aside for those that haven't. */
    costUsd: doublePrecision("cost_usd").notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    uniqueIndex("school_ai_days_organization_id_plan_id_payer_day_key").on(
      t.organizationId,
      t.planId,
      t.payer,
      t.day,
    ),
    index("school_ai_days_payer_day_idx").on(t.payer, t.day),
    index("school_ai_days_plan_id_day_idx").on(t.planId, t.day),
  ],
);
