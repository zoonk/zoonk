import "server-only";
import { and, jsonAt, prisma } from "@zoonk/db";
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

  const { organizationId } = await prisma.orm.public.ContentFix.where({
    id: fixId,
    status: "applied",
  })
    .select("organizationId")
    .firstOrThrow();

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
  const approved = await prisma.orm.public.ContentFix.where((row, tools) =>
    and(
      jsonAt(tools, row.changes).contains([{ op: "rewrite" }]),
      row.organizationId.eq(organizationId),
      row.status.eq("applied"),
      row.unit.eq("lesson"),
    ),
  )
    .select("id", "unitId")
    .all();

  const holds = await prisma.orm.public.BrandHold.where((row) =>
    row.workKey.in(approved.map(({ id }) => toWorkKey("system", toRewriteWork(id)))),
  )
    .select("workKey")
    .all();

  const started = new Set(holds.map(({ workKey }) => workKey));

  return approved
    .filter(({ id }) => !started.has(toWorkKey("system", toRewriteWork(id))))
    .map(({ unitId }) => unitId);
}
