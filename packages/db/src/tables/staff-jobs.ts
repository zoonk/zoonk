import { sql } from "drizzle-orm";
import {
  doublePrecision,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { appNow } from "./column-types";
import { staffJobItemStatus } from "./enums";

/**
 * One staff command that works through many targets, such as lessons to draft. One job runs at a
 * time, and the targets it claims count toward the limit per 24 hours. The
 * proposer is a plain id: the job outlives it.
 */
export const staffJobs = pgTable("staff_jobs", {
  createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
  /** Set once no target is queued or running. */
  endedAt: timestamp("ended_at", { precision: 3 }),
  id: uuid()
    .default(sql`uuidv7()`)
    .primaryKey(),
  /** Identifies the input, so the same command joins this proposer’s running job. */
  key: text().notNull(),
  proposerId: uuid("proposer_id").notNull(),
});
export type StaffJob = typeof staffJobs.$inferSelect;

/** A target of a staff job: its place in the staff person's list, and how working on it ended. */
export const staffJobItems = pgTable(
  "staff_job_items",
  {
    /** What its priced model calls cost. */
    costUsd: doublePrecision("cost_usd"),
    jobId: uuid("job_id").notNull(),
    /** The lane working on it while running. */
    lane: integer(),
    position: integer().notNull(),
    reason: text(),
    /** What its outcome was made from, such as a drafted lesson's fingerprint. */
    source: text(),
    status: staffJobItemStatus().default("queued").notNull(),
    /** The row it works on, such as a lesson. A plain id: the item outlives it. */
    targetId: uuid("target_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.jobId, t.targetId], name: "staff_job_items_pkey" }),
    foreignKey({
      columns: [t.jobId],
      foreignColumns: [staffJobs.id],
      name: "staff_job_items_job_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("staff_job_items_job_id_status_position_idx").on(t.jobId, t.status, t.position),
  ],
);
export type StaffJobItem = typeof staffJobItems.$inferSelect;
