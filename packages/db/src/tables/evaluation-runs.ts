import { sql } from "drizzle-orm";
import {
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { users } from "./accounts";
import { appNow } from "./column-types";
import { goals } from "./goals";

/**
 * `input` holds what the model read only when that text is stored elsewhere anyway; otherwise only
 * `inputHash`. Rows are kept 30 days. A `personal` run goes away with its learner or goal; one
 * about shared Library content is linked to neither.
 */
export const evaluationRuns = pgTable(
  "evaluation_runs",
  {
    answers: jsonb().notNull(),
    contentScope: varchar("content_scope", { length: 10 }).notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    goalId: uuid("goal_id"),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    input: jsonb(),
    inputHash: text("input_hash").notNull(),
    latencyMs: integer("latency_ms").notNull(),
    model: text().notNull(),
    promptVersion: text("prompt_version").notNull(),
    requestedModel: text("requested_model").notNull(),
    runId: text("run_id").notNull(),
    task: text().notNull(),
    traceId: text("trace_id"),
    userId: uuid("user_id"),
  },
  (t) => [
    foreignKey({
      columns: [t.goalId],
      foreignColumns: [goals.id],
      name: "evaluation_runs_goal_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "evaluation_runs_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("evaluation_runs_created_at_idx").on(t.createdAt),
    index("evaluation_runs_goal_id_idx").on(t.goalId),
    index("evaluation_runs_task_created_at_idx").on(t.task, t.createdAt),
    index("evaluation_runs_user_id_idx").on(t.userId),
  ],
);
export type EvaluationRun = typeof evaluationRuns.$inferSelect;
