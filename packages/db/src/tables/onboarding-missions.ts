import { foreignKey, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "./accounts";
import { appNow } from "./column-types";

/**
 * The learner's onboarding missions, created with their first study goal (guests included). No
 * row means daily missions. Step and mission keys are core's catalog keys.
 */
export const onboardingMissions = pgTable(
  "onboarding_missions",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /** Steps earned, written only by core's settlement from facts it reads. Never removed. */
    done: text().array().notNull().default([]),
    /**
     * When every mission was done or skipped; set once and never cleared. Daily missions start
     * the learner-local day after it.
     */
    resolvedAt: timestamp("resolved_at", { precision: 3 }),
    /** Mission or step keys the learner skipped. A key in `done` reads as done. */
    skipped: text().array().notNull().default([]),
    userId: uuid("user_id").primaryKey(),
  },
  (t) => [
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "onboarding_missions_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);
export type OnboardingMissions = typeof onboardingMissions.$inferSelect;
