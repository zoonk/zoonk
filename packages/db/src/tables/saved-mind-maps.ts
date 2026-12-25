import { sql } from "drizzle-orm";
import { foreignKey, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { users } from "./accounts";
import { appNow } from "./column-types";
import { savedMindMapKind } from "./enums";

/**
 * A map the learner saved to study again. Learner data: `targetId` and `goalId` are plain ids, so
 * a save outlives the content and goal it came from and still shows its `title`.
 */
export const savedMindMaps = pgTable(
  "saved_mind_maps",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /** The goal it was saved from. */
    goalId: uuid("goal_id").notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    kind: savedMindMapKind().notNull(),
    /** The chapter or the lesson whose map was saved. */
    targetId: uuid("target_id").notNull(),
    title: text().notNull(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "saved_mind_maps_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("saved_mind_maps_user_id_kind_target_id_key").on(t.userId, t.kind, t.targetId),
  ],
);
export type SavedMindMap = typeof savedMindMaps.$inferSelect;
