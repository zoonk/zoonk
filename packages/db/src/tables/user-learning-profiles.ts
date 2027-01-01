import { sql } from "drizzle-orm";
import {
  boolean,
  foreignKey,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { users } from "./accounts";
import { appNow } from "./column-types";
import { addressForm, buddyGlasses, buddyKind, readingScript } from "./enums";
import { goals } from "./goals";

/**
 * The buddy stores only its kind, name and chosen glasses: stage and glow come from the belt and
 * Energy, and earned glasses are `Milestone` rows.
 */
export const userLearningProfiles = pgTable(
  "user_learning_profiles",
  {
    activeGoalId: uuid("active_goal_id"),
    /** Only the learner sets it, never inferred; null means neutral. */
    addressForm: addressForm("address_form"),
    buddyGlasses: buddyGlasses("buddy_glasses")
      .default(sql`'round'`)
      .notNull(),
    buddyKind: buddyKind("buddy_kind"),
    buddyName: text("buddy_name"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    homeCountry: varchar("home_country", { length: 2 }),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    /** Mirrors the drawings of an instrument held in both hands, such as a guitar's neck. */
    leftHanded: boolean("left_handed").default(false).notNull(),
    /** Off stops Zoonk from learning new facts and from using the ones it has, which stay listed. */
    memoryEnabled: boolean("memory_enabled").default(true).notNull(),
    /** Null until the learner chooses; where the law needs a yes, analytics wait for one. */
    shareUsageData: boolean("share_usage_data"),
    /** The device's own mute still wins. */
    soundsEnabled: boolean("sounds_enabled").default(true).notNull(),
    startRevision: uuid("start_revision"),
    startSourceIds: uuid("start_source_ids").array().notNull().default([]),
    suggestedTools: text("suggested_tools").array().notNull().default([]),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.activeGoalId],
      foreignColumns: [goals.id],
      name: "user_learning_profiles_active_goal_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "user_learning_profiles_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("user_learning_profiles_active_goal_id_key").on(t.activeGoalId),
    uniqueIndex("user_learning_profiles_user_id_key").on(t.userId),
  ],
);
export type UserLearningProfile = typeof userLearningProfiles.$inferSelect;

/**
 * How the learner reads one language they study. Only languages shared content can convert have a
 * row (Serbian: stored in Cyrillic, read in either script), and a missing row means they haven't
 * chosen. Only the learner's choice writes one, never a read.
 */
export const learnerLanguages = pgTable(
  "learner_languages",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    /** The bare language code (`sr`), as goals store `targetLanguage`. */
    language: text().notNull(),
    readingScript: readingScript("reading_script").notNull(),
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
      name: "learner_languages_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("learner_languages_user_id_language_key").on(t.userId, t.language),
  ],
);
export type LearnerLanguage = typeof learnerLanguages.$inferSelect;
