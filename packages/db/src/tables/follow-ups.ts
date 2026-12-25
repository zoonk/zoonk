import { sql } from "drizzle-orm";
import {
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./accounts";
import { appNow } from "./column-types";
import { followUpKind } from "./enums";

/**
 * Work owed after a learner's write; ended by the run that started it unless asked again since,
 * which `revision` counts.
 */
export const followUps = pgTable(
  "follow_ups",
  {
    /** A terminal failure waits for a new ask; dispatch and sweeps skip it. */
    failedAt: timestamp("failed_at", { precision: 3 }),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    input: jsonb().notNull(),
    key: text().notNull(),
    kind: followUpKind().notNull(),
    requestedAt: timestamp("requested_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull(),
    revision: integer().default(0).notNull(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({ columns: [t.userId], foreignColumns: [users.id], name: "follow_ups_user_id_fkey" })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("follow_ups_requested_at_idx").on(t.requestedAt),
    uniqueIndex("follow_ups_user_id_kind_key_key").on(t.userId, t.kind, t.key),
  ],
);
export type FollowUp = typeof followUps.$inferSelect;
