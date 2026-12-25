import { sql } from "drizzle-orm";
import {
  foreignKey,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { organizations, users } from "./accounts";
import { brandHolds, brandProblems } from "./brands";
import { appNow } from "./column-types";
import { materialIntent, onboardingDraftStatus } from "./enums";

/**
 * The same words typed again by the same learner reuse it for a day, since relative dates ("this
 * year") change. It's theirs alone: never another learner's, and deleted with them.
 */
export const goalUnderstandings = pgTable(
  "goal_understandings",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    generatedAt: timestamp("generated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    language: varchar({ length: 10 }).notNull(),
    model: text(),
    normalizedPrompt: text("normalized_prompt").notNull(),
    promptVersion: text("prompt_version"),
    result: jsonb().notNull(),
    runId: text("run_id"),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "goal_understandings_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("goal_understandings_user_id_language_normalized_prompt_key").on(
      t.userId,
      t.language,
      t.normalizedPrompt,
    ),
  ],
);
export type GoalUnderstanding = typeof goalUnderstandings.$inferSelect;

/** `normalizedInstrument` keeps one entry per instrument per learner. */
export const instrumentWaitlistEntries = pgTable(
  "instrument_waitlist_entries",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    instrument: text().notNull(),
    language: varchar({ length: 10 }).notNull(),
    normalizedInstrument: text("normalized_instrument").notNull(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "instrument_waitlist_entries_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("instrument_waitlist_entries_normalized_instrument_idx").on(t.normalizedInstrument),
    uniqueIndex("instrument_waitlist_entries_user_id_normalized_instrument_key").on(
      t.userId,
      t.normalizedInstrument,
    ),
  ],
);
export type InstrumentWaitlistEntry = typeof instrumentWaitlistEntries.$inferSelect;

/**
 * Kept so a refresh shows the same screen. `understanding` is null while the run reads the words.
 * Goals created from it carry its id as `details.onboardingId`, which is how a draft finds them.
 */
export const onboardingDrafts = pgTable(
  "onboarding_drafts",
  {
    /**
     * What the company set aside to read it, which every run on it carries. Null when the company
     * didn't admit it, so nobody asks again who pays.
     */
    brandHoldId: uuid("brand_hold_id"),
    brandProblemId: uuid("brand_problem_id"),
    /**
     * The questions the reading asked about the words and the learner's answers, in order:
     * `{ question, choices, answer }`. `prompt` stays the learner's own words; models read both.
     */
    clarifications: jsonb().default([]).notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    language: varchar({ length: 10 }).notNull(),
    materialIntent: materialIntent("material_intent"),
    /** The company whose site the learner wrote it on. */
    organizationId: uuid("organization_id"),
    prompt: text().notNull(),
    /**
     * The app language someone read a company's page in, which `language` replaces when the company
     * doesn't offer it.
     */
    readerLanguage: varchar("reader_language", { length: 10 }),
    runId: text("run_id"),
    /**
     * The learner's material sent with the words, in the order they attached it. The reading reads
     * it, and the card's main goal is created with it.
     */
    sourceIds: uuid("source_ids").array().notNull().default([]),
    status: onboardingDraftStatus().default("understanding").notNull(),
    timeZone: text("time_zone").notNull(),
    understanding: jsonb(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.brandHoldId],
      foreignColumns: [brandHolds.id],
      name: "onboarding_drafts_brand_hold_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.brandProblemId],
      foreignColumns: [brandProblems.id],
      name: "onboarding_drafts_brand_problem_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "onboarding_drafts_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "onboarding_drafts_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("onboarding_drafts_brand_problem_id_idx")
      .on(t.brandProblemId)
      .where(sql`(brand_problem_id IS NOT NULL)`),
    index("onboarding_drafts_organization_id_created_at_idx")
      .on(t.organizationId, t.createdAt)
      .where(sql`(organization_id IS NOT NULL)`),
    index("onboarding_drafts_user_id_updated_at_idx").on(t.userId, t.updatedAt),
  ],
);
export type OnboardingDraft = typeof onboardingDrafts.$inferSelect;
