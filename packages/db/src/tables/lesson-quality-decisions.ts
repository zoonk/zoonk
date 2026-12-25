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
} from "drizzle-orm/pg-core";
import { appNow } from "./column-types";
import { lessonQualityOutcome, lessonQualityPhase } from "./enums";
import { lessons } from "./library";

export const lessonQualityDecisions = pgTable(
  "lesson_quality_decisions",
  {
    blocking: jsonb().notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    lessonId: uuid("lesson_id").notNull(),
    minor: jsonb().notNull(),
    outcome: lessonQualityOutcome().notNull(),
    phase: lessonQualityPhase().notNull(),
    reviewerRunId: text("reviewer_run_id"),
    writerRunId: text("writer_run_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.lessonId],
      foreignColumns: [lessons.id],
      name: "lesson_quality_decisions_lesson_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("lesson_quality_decisions_lesson_id_writer_run_id_phase_key").on(
      t.lessonId,
      t.writerRunId,
      t.phase,
    ),
    index("lesson_quality_decisions_phase_created_at_idx").on(t.phase, t.createdAt),
  ],
);
export type LessonQualityDecision = typeof lessonQualityDecisions.$inferSelect;
