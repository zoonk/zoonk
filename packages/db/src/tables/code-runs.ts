import {
  foreignKey,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./accounts";
import { codeRunStop } from "./enums";

export const codeRuns = pgTable(
  "code_runs",
  {
    errorOutput: text("error_output"),
    finishedAt: timestamp("finished_at", { precision: 3 }),
    id: uuid().primaryKey(),
    input: text().array().notNull().default([]),
    language: text().notNull(),
    output: text(),
    requestId: uuid("request_id").notNull(),
    sandboxName: text("sandbox_name").notNull(),
    startedAt: timestamp("started_at", { precision: 3 }).notNull(),
    stop: codeRunStop(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({ columns: [t.userId], foreignColumns: [users.id], name: "code_runs_user_id_fkey" })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("code_runs_user_id_request_id_key").on(t.userId, t.requestId),
    index("code_runs_user_id_started_at_idx").on(t.userId, t.startedAt),
  ],
);
export type CodeRun = typeof codeRuns.$inferSelect;
