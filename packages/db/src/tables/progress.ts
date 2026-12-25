import { sql } from "drizzle-orm";
import {
  bigint,
  date,
  doublePrecision,
  foreignKey,
  index,
  integer,
  pgTable,
  smallint,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./accounts";
import { appNow } from "./column-types";

export const userProgress = pgTable(
  "user_progress",
  {
    currentEnergy: doublePrecision("current_energy").default(0).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    lastActiveAt: timestamp("last_active_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull(),
    totalBrainPower: bigint("total_brain_power", { mode: "bigint" }).default(0n).notNull(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "user_progress_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("user_progress_user_id_key").on(t.userId),
  ],
);
export type UserProgress = typeof userProgress.$inferSelect;

export const dailyProgress = pgTable(
  "daily_progress",
  {
    brainPowerEarned: integer("brain_power_earned").default(0).notNull(),
    correctAnswers: integer("correct_answers").default(0).notNull(),
    date: date({ mode: "date" }).notNull(),
    dayOfWeek: smallint("day_of_week").notNull(),
    energyAtEnd: doublePrecision("energy_at_end").default(0).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    incorrectAnswers: integer("incorrect_answers").default(0).notNull(),
    /** Everything the learner finished on this learner-local day (lessons, replays, reviews, practice, calls, mocks and tests), so Activity never reads content tables. */
    lessonsCompleted: integer("lessons_completed").default(0).notNull(),
    timeSpentSeconds: integer("time_spent_seconds").default(0).notNull(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "daily_progress_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("daily_progress_date_idx").on(t.date),
    uniqueIndex("daily_progress_user_id_date_key").on(t.userId, t.date),
    index("daily_progress_user_id_day_of_week_idx").on(t.userId, t.dayOfWeek),
  ],
);
export type DailyProgress = typeof dailyProgress.$inferSelect;
