import { sql } from "drizzle-orm";
import { foreignKey, index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "./accounts";
import { appNow } from "./column-types";
import { sayingSource } from "./enums";
import { goals } from "./goals";

/**
 * A sentence the learner wrote about how they learn, kept word for word: never merged or reworded
 * by us. Only the learner edits or removes one.
 */
export const learnerSayings = pgTable(
  "learner_sayings",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /** Null reaches every goal; set, only that goal. */
    goalId: uuid("goal_id"),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    removedAt: timestamp("removed_at", { precision: 3 }),
    source: sayingSource().notNull(),
    /**
     * Where in its source it was said, such as the onboarding question, the lesson the buddy was
     * asked in or the call; null for settings.
     */
    sourceRef: text("source_ref"),
    text: text().notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.goalId],
      foreignColumns: [goals.id],
      name: "learner_sayings_goal_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "learner_sayings_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("learner_sayings_goal_id_idx").on(t.goalId),
    index("learner_sayings_user_id_removed_at_idx").on(t.userId, t.removedAt),
  ],
);
export type LearnerSaying = typeof learnerSayings.$inferSelect;
