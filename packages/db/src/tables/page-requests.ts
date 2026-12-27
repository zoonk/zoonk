import { sql } from "drizzle-orm";
import {
  foreignKey,
  index,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { users } from "./accounts";
import { appNow } from "./column-types";
import { courses } from "./courses";
import { pageRequestKind, pageRequestState } from "./enums";

/**
 * A course or exam page staff asked for from Admin, before any learner. It outlives a run that
 * found nothing, since an exam whose notice wasn't read has no other row to say so, and asking
 * again for the same thing runs this one again.
 */
export const pageRequests = pgTable(
  "page_requests",
  {
    country: varchar({ length: 2 }),
    /** The page, once there is one. */
    courseId: uuid("course_id"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    kind: pageRequestKind().notNull(),
    language: varchar({ length: 10 }).notNull(),
    /** What staff typed. It only names the subject: nothing shared is written from it. */
    name: text().notNull(),
    normalizedName: text("normalized_name").notNull(),
    /** The exam's official notice, for one too new for a search to find. */
    noticeUrl: text("notice_url"),
    /** Set with the request and cleared when its run ends; the daily sweep starts what's still owed. */
    owedAt: timestamp("owed_at", { precision: 3 }),
    requestedById: uuid("requested_by_id"),
    runId: text("run_id"),
    state: pageRequestState().default("making").notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.courseId],
      foreignColumns: [courses.id],
      name: "page_requests_course_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.requestedById],
      foreignColumns: [users.id],
      name: "page_requests_requested_by_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    index("page_requests_course_id_idx").on(t.courseId),
    index("page_requests_owed_at_idx").on(t.owedAt),
    index("page_requests_requested_by_id_idx").on(t.requestedById),
    unique("page_requests_kind_language_country_normalized_name_key")
      .on(t.kind, t.language, t.country, t.normalizedName)
      .nullsNotDistinct(),
  ],
);
export type PageRequest = typeof pageRequests.$inferSelect;
