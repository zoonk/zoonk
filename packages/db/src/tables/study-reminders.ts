import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  foreignKey,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { sessions, users } from "./accounts";
import { appNow } from "./column-types";
import { pushPlatform } from "./enums";

/** Created when the offer is claimed or settings are saved, never by a read. */
export const studyReminders = pgTable(
  "study_reminders",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    emailOn: boolean("email_on").default(false).notNull(),
    /** The last time a channel was turned on; quiet after 7 days counts from it or the last study day. */
    enabledAt: timestamp("enabled_at", { precision: 3 }),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    locale: varchar({ length: 10 }).notNull(),
    offeredAt: timestamp("offered_at", { precision: 3 }),
    /** The learner-local date the sweep last sent or skipped, so a day is considered once. */
    processedOn: date("processed_on", { mode: "date" }),
    pushLabel: text("push_label"),
    pushOn: boolean("push_on").default(false).notNull(),
    pushPlatform: pushPlatform("push_platform"),
    pushSessionId: uuid("push_session_id"),
    /** The one phone push goes to; a device token belongs to one learner at a time. */
    pushToken: text("push_token"),
    /** Local time, such as "19:00", in the learner's zone (the active goal's). */
    time: varchar({ length: 5 }).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.pushSessionId],
      foreignColumns: [sessions.id],
      name: "study_reminders_push_session_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "study_reminders_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("study_reminders_push_session_id_idx").on(t.pushSessionId),
    uniqueIndex("study_reminders_push_token_key").on(t.pushToken),
    uniqueIndex("study_reminders_user_id_key").on(t.userId),
  ],
);
export type StudyReminder = typeof studyReminders.$inferSelect;
