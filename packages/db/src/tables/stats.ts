import { sql } from "drizzle-orm";
import {
  date,
  doublePrecision,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./accounts";
import { appNow } from "./column-types";
import { learningEventKind } from "./enums";

/**
 * Stats read it instead of content tables, so content is referenced by plain ids in `contentIds`,
 * never by foreign keys. `localDate`, `hour` and `weekday` are learner-local and describe when the
 * activity ended (or started, while `endedAt` is null).
 */
export const learningEvents = pgTable(
  "learning_events",
  {
    brainPower: integer("brain_power").default(0).notNull(),
    contentIds: jsonb("content_ids").default({}).notNull(),
    correctAnswers: integer("correct_answers").default(0).notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /** Null until a started activity finishes, so completion rates count starts that never ended. */
    endedAt: timestamp("ended_at", { precision: 3 }),
    energyDelta: doublePrecision("energy_delta").default(0).notNull(),
    goalId: uuid("goal_id"),
    hour: smallint().notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    incorrectAnswers: integer("incorrect_answers").default(0).notNull(),
    kind: learningEventKind().notNull(),
    /** The lesson's kind as text (legacy kinds included), so it survives enum changes. */
    lessonKind: text("lesson_kind"),
    localDate: date("local_date", { mode: "date" }).notNull(),
    place: jsonb(),
    seconds: integer().default(0).notNull(),
    startedAt: timestamp("started_at", { precision: 3 }).notNull(),
    titleSnapshot: text("title_snapshot"),
    userId: uuid("user_id").notNull(),
    weekday: smallint().notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "learning_events_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("learning_events_content_ids_idx").using("gin", t.contentIds.op("jsonb_path_ops")),
    index("learning_events_local_date_idx").on(t.localDate),
    index("learning_events_user_id_hour_idx").on(t.userId, t.hour),
    index("learning_events_user_id_lesson_kind_id_idx").on(t.userId, t.lessonKind, t.id),
    index("learning_events_user_id_local_date_idx").on(t.userId, t.localDate),
  ],
);
export type LearningEvent = typeof learningEvents.$inferSelect;
