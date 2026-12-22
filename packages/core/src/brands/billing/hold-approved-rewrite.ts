import "server-only";
import { prisma } from "@zoonk/db";
import { readAiPrice } from "./_utils/ai-price";
import { LESSON_HOLD_MICROS, toWorkKey } from "./_utils/bill-amounts";
import { type CompanyWork, holdCompanyWork } from "./hold-company-work";

function toRewriteWork(fixId: string): string {
  return `rewrite:${fixId}`;
}

/**
 * Before a lesson an admin approved to be written again is opened. The company agreed to pay for
 * it, so with a full limit, or once its plan ended, the lesson stays as it is. `holdId` is null
 * only where AI usage has no price.
 */
export async function holdApprovedRewrite({
  fixId,
  lessonId,
}: {
  fixId: string;
  lessonId: string;
}): Promise<{ holdId: string | null; status: "ready" } | { status: "waiting" }> {
  const price = readAiPrice();

  if (price === null) {
    return { holdId: null, status: "ready" };
  }

  const { organizationId } = await prisma.contentFix.findUniqueOrThrow({
    select: { organizationId: true },
    where: { id: fixId, status: "applied" },
  });

  const work: CompanyWork = organizationId
    ? await holdCompanyWork({
        costMicros: Math.ceil(LESSON_HOLD_MICROS / price),
        id: toRewriteWork(fixId),
        lessonId,
        organizationId,
      })
    : { status: "unpaid" };

  return work.status === "held" ? { holdId: work.holdId, status: "ready" } : { status: "waiting" };
}

/** The lessons a company approved to be written again that no run could start yet. */
export async function listWaitingRewrites(organizationId: string): Promise<string[]> {
  const approved = await prisma.contentFix.findMany({
    select: { id: true, unitId: true },
    where: {
      changes: { array_contains: [{ op: "rewrite" }] },
      organizationId,
      status: "applied",
      unit: "lesson",
    },
  });

  const holds = await prisma.brandHold.findMany({
    select: { workKey: true },
    where: { workKey: { in: approved.map(({ id }) => toWorkKey("system", toRewriteWork(id))) } },
  });

  const started = new Set(holds.map(({ workKey }) => workKey));

  return approved
    .filter(({ id }) => !started.has(toWorkKey("system", toRewriteWork(id))))
    .map(({ unitId }) => unitId);
}
