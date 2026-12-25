import { sql } from "drizzle-orm";
import { foreignKey, index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "./accounts";
import { appNow } from "./column-types";
import { feedbackStatus } from "./enums";

/** Also emailed to the team. The user link is cleared when the account is deleted. */
export const feedback = pgTable(
  "feedback",
  {
    context: jsonb().default({}).notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    email: text(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    message: text().notNull(),
    status: feedbackStatus().default("new").notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    userId: uuid("user_id"),
  },
  (t) => [
    foreignKey({ columns: [t.userId], foreignColumns: [users.id], name: "feedback_user_id_fkey" })
      .onUpdate("cascade")
      .onDelete("set null"),
    index("feedback_status_created_at_idx").on(t.status, t.createdAt),
    index("feedback_user_id_idx").on(t.userId),
  ],
);
export type Feedback = typeof feedback.$inferSelect;
