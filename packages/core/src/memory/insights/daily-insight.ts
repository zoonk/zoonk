import "server-only";
import { createHash } from "node:crypto";
import { generateMemoryInsight } from "@zoonk/ai/tasks/memory/memory-insight";
import {
  type MemoryInsight as InsightTip,
  toMemoryInsight,
} from "@zoonk/ai/tasks/memory/memory-insight-rules";
import { type MemoryInsight, isPrismaUniqueConstraintError, prisma } from "@zoonk/db";
import { MS_PER_DAY, parseLocalDate } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { isJsonObject } from "@zoonk/utils/json";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getMemoryCacheTag } from "../../cache/tags";
import { toProvenanceData } from "../../library/_utils/library-rows";
import { isMemoryEnabled } from "../_utils/memory-access";
import { getMemoryForTask } from "../get-memory-for-task";
import { type GoalActivity, hasEnoughActivity, loadGoalActivity } from "./_utils/goal-activity";

const INSIGHT_FACT_CATEGORIES = ["goals", "routine", "learning", "preferences"] as const;

const RECENT_INSIGHT_DAYS = 7;

type InsightProvenance = ReturnType<typeof toProvenanceData>;

export type InsightDay = {
  date: string;
  endedAt: string;
  goalId: string;
  itemId?: string;
  timeZone: string;
  userId: string;
};

export type InsightClaim = { goalId: string; id: string; itemId?: string };

export type WrittenInsight = { provenance: InsightProvenance; tip: InsightTip | null };

function hashInput(input: unknown): string {
  return createHash("sha256").update(JSON.stringify(input)).digest("hex");
}

/** Provenance marks a finished check, including one that found nothing worth saying. */
function toOpenClaim(row: MemoryInsight, itemId?: string): InsightClaim | null {
  const savedItemId = isJsonObject(row.payload) ? row.payload.itemId : undefined;

  return row.generatedAt === null && row.goalId && savedItemId === itemId
    ? { goalId: row.goalId, id: row.id, ...(itemId && { itemId }) }
    : null;
}

function loadActivity({ endedAt, goalId, itemId, timeZone, userId }: Omit<InsightDay, "date">) {
  return loadGoalActivity({ goalId, itemId, now: new Date(endedAt), timeZone, userId });
}

async function loadCoachContext({ activity, userId }: { activity: GoalActivity; userId: string }) {
  const since = new Date(activity.localDate.getTime() - RECENT_INSIGHT_DAYS * MS_PER_DAY);

  const [recent, facts] = await Promise.all([
    prisma.memoryInsight.findMany({
      orderBy: [{ localDate: "desc" }, { createdAt: "desc" }],
      where: { localDate: { gte: since }, userId },
    }),
    getMemoryForTask({ categories: INSIGHT_FACT_CATEGORIES, userId }),
  ]);

  return { facts, recent };
}

async function claimNewDay({
  activity,
  localDate,
  itemId,
  userId,
}: {
  activity: GoalActivity;
  localDate: Date;
  itemId?: string;
  userId: string;
}): Promise<InsightClaim | null> {
  const context = await loadCoachContext({ activity, userId });

  const inputHash = hashInput({
    facts: context.facts.map((fact) => fact.statement),
    signals: activity.signals.text,
  });

  if (context.recent[0]?.inputHash === inputHash) {
    return null;
  }

  const claim = await safeAsync(() =>
    prisma.memoryInsight.create({
      data: {
        goalId: activity.goal.id,
        inputHash,
        localDate,
        ...(itemId && { payload: { itemId } }),
        userId,
      },
    }),
  );

  if (claim.error && isPrismaUniqueConstraintError(claim.error)) {
    return null;
  }

  if (claim.error) {
    throw claim.error;
  }

  return { goalId: activity.goal.id, id: claim.data.id, ...(itemId && { itemId }) };
}

/**
 * At most one insight a day: the first session's goal claims the day, and a claim whose check
 * never finished is resumed with its own goal. Null when there is nothing to check.
 */
export async function claimDailyInsight(day: InsightDay): Promise<InsightClaim | null> {
  const { date, itemId, userId } = day;
  const localDate = parseLocalDate(date);

  const [enabled, claimed] = await Promise.all([
    isMemoryEnabled(userId),
    prisma.memoryInsight.findUnique({ where: { userLocalDate: { localDate, userId } } }),
  ]);

  if (!enabled) {
    return null;
  }

  if (claimed) {
    return toOpenClaim(claimed, itemId);
  }

  const activity = await loadActivity(day);

  if (!activity || !hasEnoughActivity(activity.signals, itemId)) {
    return null;
  }

  return claimNewDay({ activity, itemId, localDate, userId });
}

/** The model call; it saves nothing, so a failure throws and its step retries. */
export async function writeDailyInsight({
  claim,
  endedAt,
  timeZone,
  userId,
}: Omit<InsightDay, "date" | "goalId" | "itemId"> & {
  claim: InsightClaim;
}): Promise<WrittenInsight | null> {
  const activity = await loadActivity({
    endedAt,
    goalId: claim.goalId,
    itemId: claim.itemId,
    timeZone,
    userId,
  });

  if (!activity) {
    return null;
  }

  const { facts, recent } = await loadCoachContext({ activity, userId });
  const { goal, signals } = activity;

  const { data, provenance } = await generateMemoryInsight({
    analytics: { contentScope: "personal", distinctId: userId, goalId: goal.id },
    facts,
    goal: goal.title,
    language: goal.language,
    recentInsights: recent.flatMap((insight) => insight.message ?? []),
    signals: signals.text,
  });

  return { provenance: toProvenanceData(provenance), tip: toMemoryInsight(data) };
}

/** Ends the day's claim with what the coach wrote, or drops it when its goal is gone. */
export async function saveDailyInsight({
  claim,
  userId,
  written,
}: {
  claim: InsightClaim;
  userId: string;
  written: WrittenInsight | null;
}): Promise<void> {
  if (!written) {
    await prisma.memoryInsight.deleteMany({ where: { generatedAt: null, id: claim.id } });
    return;
  }

  const { provenance, tip } = written;

  await prisma.memoryInsight.updateMany({
    data: { ...provenance, kind: tip?.kind ?? null, message: tip?.message ?? null, payload: {} },
    where: { generatedAt: null, id: claim.id },
  });

  revalidateCacheTags([getMemoryCacheTag(userId)]);
}
