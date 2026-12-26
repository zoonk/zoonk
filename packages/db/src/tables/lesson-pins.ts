import { index, integer, pgTable, primaryKey, timestamp, uuid } from "drizzle-orm/pg-core";
import { appNow } from "./column-types";

/**
 * A lesson's version somebody still plays outside Zoonk's own learners, such as a class. The nightly sweep
 * keeps its screens until then. The lesson is a plain id.
 */
export const lessonPins = pgTable.withRLS(
  "lesson_pins",
  {
    lessonId: uuid("lesson_id").notNull(),
    version: integer().notNull(),
    until: timestamp({ precision: 3 }).notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    primaryKey({ columns: [t.lessonId, t.version], name: "lesson_pins_pkey" }),
    index("lesson_pins_until_idx").on(t.until),
  ],
);
export type LessonPin = typeof lessonPins.$inferSelect;
