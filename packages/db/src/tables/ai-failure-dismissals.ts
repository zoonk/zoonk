import { pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { appNow } from "./column-types";

/**
 * A failed or stuck AI run a staff person dismissed in Admin, so it leaves the failures list and
 * Home's alert. The record it wrote still says it failed, and a later run that fails shows again.
 */
export const aiFailureDismissals = pgTable(
  "ai_failure_dismissals",
  {
    dismissedAt: timestamp("dismissed_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull(),
    /** The attempt dismissed: a library record's run id, or a buddy answer's generation revision. */
    run: text().notNull(),
    /** The lesson, chapter, course or buddy question. */
    targetId: uuid("target_id").notNull(),
    /**
     * What was being written: `lessonContent`, `lessonSpec`, `chapterOutline`, `courseOutline` or
     * `lessonQuestion`.
     */
    workflow: text().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.workflow, t.targetId, t.run], name: "ai_failure_dismissals_pkey" }),
  ],
);
export type AiFailureDismissal = typeof aiFailureDismissals.$inferSelect;
