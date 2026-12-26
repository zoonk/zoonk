import { sql } from "drizzle-orm";
import {
  boolean,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./accounts";
import { appNow } from "./column-types";
import { liveCallEndReason, liveCallPurpose, liveCallState } from "./enums";

/**
 * `costMicros` is the reservation while open and the settled cost once ended. It lives here, not on
 * the learner's usage record, which cascades with their account; the provider's bill doesn't.
 */
export const liveCallConnections = pgTable(
  "live_call_connections",
  {
    /** Admitted inside the call's talk window, so it carries on the call so far instead of starting over. */
    continuesCall: boolean("continues_call").default(false).notNull(),
    conversationId: uuid("conversation_id").notNull(),
    costMicros: integer("cost_micros").notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    deadlineAt: timestamp("deadline_at", { precision: 3 }).notNull(),
    endReason: liveCallEndReason("end_reason"),
    endedAt: timestamp("ended_at", { precision: 3 }),
    heldSeconds: integer("held_seconds").notNull(),
    holdId: uuid("hold_id"),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    /** The last time the call was known to be in use: an objective check, or Google saying an app holds it. */
    lastActiveAt: timestamp("last_active_at", { precision: 3 }),
    /** The model it was reserved for. Null: a GPT-Live call from before the column. */
    liveModel: text("live_model"),
    /**
     * The company that pays, whose calls don't use up the person's own, and the money it set aside for it. Plain
     * ids. Null: Zoonk pays.
     */
    payerOrganizationId: uuid("payer_organization_id"),
    providerSessionId: text("provider_session_id"),
    purpose: liveCallPurpose().default("conversation").notNull(),
    /** When the app got its answer: Google bills nothing before. */
    startedAt: timestamp("started_at", { precision: 3 }),
    state: liveCallState().default("reserved").notNull(),
    userId: uuid("user_id"),
  },
  (t) => [
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "live_call_connections_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    index("live_call_connections_conversation_id_created_at_idx").on(t.conversationId, t.createdAt),
    uniqueIndex("live_call_connections_provider_session_id_key").on(t.providerSessionId),
    index("live_call_connections_state_deadline_at_idx").on(t.state, t.deadlineAt),
    index("live_call_connections_user_id_created_at_idx").on(t.userId, t.createdAt),
    index("live_call_connections_user_id_state_idx").on(t.userId, t.state),
  ],
);
export type LiveCallConnection = typeof liveCallConnections.$inferSelect;
