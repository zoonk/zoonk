import { sql } from "drizzle-orm";
import {
  foreignKey,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { appNow } from "./column-types";
import { lessons } from "./library";
import { sources } from "./sources";

/**
 * One lookup of an official table answers every lesson and question set that names the same data,
 * including a miss: a row with no `source` found nothing usable and is looked up again once
 * `checkedAt` is 30 days old. A confirmed table is looked up again after 90 days, and a later miss
 * never replaces it. `requestKey` is the normalized request (`toDataTableKey`); the other fields
 * are the confirmed table's, in its publisher's language, or the request's on a miss.
 */
export const dataTables = pgTable(
  "data_tables",
  {
    /** Which table of the artifact, its header cells and each observation's cell (`DataTableCells`). */
    cells: jsonb(),
    checkedAt: timestamp("checked_at", { precision: 3 }).notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    geography: text(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    language: varchar({ length: 10 }).notNull(),
    measure: text().notNull(),
    observations: jsonb(),
    period: text().notNull(),
    population: text(),
    publication: text().notNull(),
    publisher: text().notNull(),
    requestKey: text("request_key").notNull(),
    /** The artifact's `contentHash` when its cells were read, so a changed artifact can be told apart. */
    sourceHash: text("source_hash"),
    /** The artifact the cells were read from (a CSV, a JSON response, an HTML or office table). */
    sourceId: uuid("source_id"),
    title: text(),
    unit: text(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    /** The official page a learner opens from the caption. */
    url: text(),
  },
  (t) => [
    foreignKey({
      columns: [t.sourceId],
      foreignColumns: [sources.id],
      name: "data_tables_source_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    uniqueIndex("data_tables_request_key_key").on(t.requestKey),
    index("data_tables_source_id_idx").on(t.sourceId),
  ],
);
export type DataTable = typeof dataTables.$inferSelect;

/**
 * An official table a lesson was planned and written with. Practice for the lesson's skills reads
 * the tables of the lessons that teach them through these rows.
 */
export const lessonDataTables = pgTable(
  "library_lesson_data_tables",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    dataTableId: uuid("data_table_id").notNull(),
    lessonId: uuid("lesson_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.lessonId, t.dataTableId], name: "library_lesson_data_tables_pkey" }),
    foreignKey({
      columns: [t.dataTableId],
      foreignColumns: [dataTables.id],
      name: "library_lesson_data_tables_data_table_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.lessonId],
      foreignColumns: [lessons.id],
      name: "library_lesson_data_tables_lesson_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("library_lesson_data_tables_data_table_id_idx").on(t.dataTableId),
  ],
);
export type LessonDataTable = typeof lessonDataTables.$inferSelect;
