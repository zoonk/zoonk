import { sql } from "drizzle-orm";
import { foreignKey, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { users } from "./accounts";
import { appNow } from "./column-types";

/**
 * A lesson the learner saved to do again. Learner data: `lessonId` and `goalId` are plain ids, so
 * a save outlives the content and goal it came from and still shows its `title`.
 */
export const savedLessons = pgTable(
  "saved_lessons",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /** The goal it was saved from. */
    goalId: uuid("goal_id").notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    lessonId: uuid("lesson_id").notNull(),
    title: text().notNull(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "saved_lessons_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("saved_lessons_user_id_lesson_id_key").on(t.userId, t.lessonId),
  ],
);
export type SavedLesson = typeof savedLessons.$inferSelect;
