import "server-only";
import { prisma } from "@zoonk/db";
import { type Allowance, getReachedCap } from "../../entitlements/contract";
import { ownExplanationItems } from "../../lesson-player/_utils/lesson-rows";
import { canStartStudyBlockOutOfOrder } from "../alternative-study-block";
import { type HeldStart, type NextStartAvailability } from "../completion-queue-contract";
import { type QueueBlock, getPlayableBlocks } from "../day-blocks";

type Candidate = QueueBlock &
  Parameters<typeof canStartStudyBlockOutOfOrder>[0] & { kind: string; lessonId: string | null };

export async function selectNextStudyBlock<Block extends Candidate>({
  allowance,
  blocks,
  userId,
}: {
  allowance: Allowance | null;
  blocks: readonly Block[];
  userId: string;
}): Promise<{ availability: NextStartAvailability; block: Block } | null> {
  const queue = getPlayableBlocks(blocks);
  const first = queue[0];

  if (!first) {
    return null;
  }

  const cap = allowance && getReachedCap({ allowance, kind: "lessonStart" });
  const needsAdmission = (block: Block) => block.kind === "learn";

  if (!cap || !needsAdmission(first)) {
    return { availability: { status: "allowed" }, block: first };
  }

  const lessonIds = queue.flatMap((block) =>
    needsAdmission(block) && block.lessonId ? [block.lessonId] : [],
  );

  const [claims, explanations] =
    lessonIds.length > 0
      ? await Promise.all([
          prisma.usageRecord.findMany({
            select: { targetId: true },
            where: {
              countedAt: { not: null },
              kind: "lessonStart",
              targetId: { in: lessonIds },
              userId,
            },
          }),
          prisma.lesson.findMany({
            select: { id: true },
            where: {
              id: { in: lessonIds },
              planItems: { some: ownExplanationItems(userId).where },
            },
          }),
        ])
      : [[], []];

  const admitted = new Set([
    ...claims.map(({ targetId }) => targetId),
    ...explanations.map(({ id }) => id),
  ]);

  const block = queue.find(
    (entry) =>
      canStartStudyBlockOutOfOrder(entry) &&
      (!needsAdmission(entry) || (entry.lessonId !== null && admitted.has(entry.lessonId))),
  );

  if (block) {
    return { availability: { status: "allowed" }, block };
  }

  return { availability: toHeldStart({ allowance, cap }), block: first };
}

/** The lesson-start cap a learner has reached, as a screen says it: its size and when it frees. */
export function toHeldStart({
  allowance,
  cap,
}: {
  allowance: Allowance;
  cap: NonNullable<ReturnType<typeof getReachedCap>>;
}): HeldStart {
  const item = allowance.items.find(({ kind }) => kind === "lessonStart");

  const limits = {
    day: item?.dailyLimit,
    rolling30Days: item?.rollingLimit,
    total: item?.totalLimit,
  };

  return {
    limit: {
      availableAt:
        (cap.period === "day" ? allowance.resets.day : cap.availableAt)?.toISOString() ?? null,
      limit: limits[cap.period] ?? 0,
      period: cap.period,
      resource: "lessonStart",
      tier: cap.tier,
    },
    status: "limitReached",
  };
}
