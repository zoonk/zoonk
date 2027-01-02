import { sql } from "drizzle-orm";
import {
  boolean,
  doublePrecision,
  foreignKey,
  index,
  integer,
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
 * `inputTokens` includes cached reads and writes, and `outputTokens` reasoning. `costUsd` is what
 * our own provider key paid, priced from `@zoonk/ai/pricing` (or, for a call that reports no usage
 * to price, such as a Google transcription, from `gatewayCostUsd`), plus what AI Gateway debited,
 * such as its search fees. Null can mean the provider reported no usage or the model has no price.
 * Rows outlive their learner and goal, so totals stay whole.
 */
export const aiCalls = pgTable(
  "ai_calls",
  {
    audioSeconds: doublePrecision("audio_seconds"),
    cacheReadTokens: integer("cache_read_tokens").default(0).notNull(),
    cacheWriteTokens: integer("cache_write_tokens").default(0).notNull(),
    characters: integer(),
    contentScope: varchar("content_scope", { length: 10 }).notNull(),
    /** The piece of official content it was for. A plain id. */
    contentWritingId: uuid("content_writing_id"),
    costUsd: doublePrecision("cost_usd"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /** `byok` when our provider key paid for the call, `system` when the gateway's credits did. */
    credential: varchar({ length: 10 }),
    /**
     * Null while the call is pending (id matches runId) and on historical rows without an outcome.
     * A failed run keeps any usage its provider reported.
     */
    failed: boolean(),
    gatewayCostUsd: doublePrecision("gateway_cost_usd"),
    goalId: uuid("goal_id"),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    images: integer(),
    inputTokens: integer("input_tokens").default(0).notNull(),
    latencyMs: integer("latency_ms").notNull(),
    model: text().notNull(),
    outputTokens: integer("output_tokens").default(0).notNull(),
    /**
     * The company that pays for the call, decided when its work was admitted and never worked out
     * later. A plain id. Null when Zoonk or the learner's plan pays.
     */
    payerOrganizationId: uuid("payer_organization_id"),
    promptVersion: text("prompt_version").notNull(),
    provider: text().notNull(),
    reasoningTokens: integer("reasoning_tokens").default(0).notNull(),
    requestedModel: text("requested_model").notNull(),
    runId: text("run_id").notNull(),
    /** `flex` or `priority`; null for the standard tier. */
    serviceTier: varchar("service_tier", { length: 10 }),
    task: text().notNull(),
    traceId: text("trace_id"),
    userId: uuid("user_id"),
  },
  (t) => [
    foreignKey({ columns: [t.goalId], foreignColumns: [goals.id], name: "ai_calls_goal_id_fkey" })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({ columns: [t.userId], foreignColumns: [users.id], name: "ai_calls_user_id_fkey" })
      .onUpdate("cascade")
      .onDelete("set null"),
    index("ai_calls_content_writing_id_idx")
      .on(t.contentWritingId)
      .where(sql`(content_writing_id IS NOT NULL)`),
    index("ai_calls_created_at_idx").on(t.createdAt),
    index("ai_calls_goal_id_idx").on(t.goalId),
    index("ai_calls_payer_organization_id_created_at_idx")
      .on(t.payerOrganizationId, t.createdAt)
      .where(sql`(payer_organization_id IS NOT NULL)`),
    index("ai_calls_run_id_idx").on(t.runId),
    index("ai_calls_task_created_at_idx").on(t.task, t.createdAt),
    index("ai_calls_user_id_created_at_idx").on(t.userId, t.createdAt),
  ],
);
export type AiCall = typeof aiCalls.$inferSelect;
