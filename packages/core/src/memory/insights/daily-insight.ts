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
  setId?: string;
  timeZone: string;
  userId: string;
};

export type InsightClaim = { goalId: string; id: string; setId?: string };

export type WrittenInsight = { provenance: InsightProvenance; tip: InsightTip | null };

function hashInput(input: unknown): string {
  return createHash("sha256").update(JSON.stringify(input)).digest("hex");
}

/** Provenance marks a finished check, including one that found nothing worth saying. */
function toOpenClaim(row: MemoryInsight, setId?: string): InsightClaim | null {
  const savedSetId = isJsonObject(row.payload) ? row.payload.setId : undefined;

  return row.generatedAt === null && row.goalId && savedSetId === setId
    ? { goalId: row.goalId, id: row.id, ...(setId && { setId }) }
    : null;
}

function loadActivity({ endedAt, goalId, setId, timeZone, userId }: Omit<InsightDay, "date">) {
  return loadGoalActivity({ goalId, now: new Date(endedAt), setId, timeZone, userId });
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
  setId,
  userId,
}: {
  activity: GoalActivity;
  localDate: Date;
  setId?: string;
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
        ...(setId && { payload: { setId } }),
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

  return { goalId: activity.goal.id, id: claim.data.id, ...(setId && { setId }) };
}

/**
 * At most one insight a day: the first session's goal claims the day, and a claim whose check
 * never finished is resumed with its own goal. Null when there is nothing to check.
 */
export async function claimDailyInsight(day: InsightDay): Promise<InsightClaim | null> {
  const { date, setId, userId } = day;
  const localDate = parseLocalDate(date);

  const [enabled, claimed] = await Promise.all([
    isMemoryEnabled(userId),
    prisma.memoryInsight.findUnique({ where: { userLocalDate: { localDate, userId } } }),
  ]);

  if (!enabled) {
    return null;
  }

  if (claimed) {
    return toOpenClaim(claimed, setId);
  }

  const activity = await loadActivity(day);

  if (!activity || !hasEnoughActivity(activity.signals, setId)) {
    return null;
  }

  return claimNewDay({ activity, localDate, setId, userId });
}

/** The model call; it saves nothing, so a failure throws and its step retries. */
export async function writeDailyInsight({
  claim,
  endedAt,
  timeZone,
  userId,
}: Omit<InsightDay, "date" | "goalId" | "setId"> & {
  claim: InsightClaim;
}): Promise<WrittenInsight | null> {
  const activity = await loadActivity({
    endedAt,
    goalId: claim.goalId,
    setId: claim.setId,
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
