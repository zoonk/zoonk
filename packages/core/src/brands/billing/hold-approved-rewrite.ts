import "server-only";
import { db, foundRow, jsonAt } from "@zoonk/db";
import { LESSON_HOLD_MICROS, toWorkKey } from "./_utils/bill-amounts";
import { type CompanyWork, holdCompanyWork } from "./hold-company-work";

function toRewriteWork(fixId: string): string {
  return `rewrite:${fixId}`;
}

/**
 * Before a lesson an admin approved to be written again is opened. The company agreed to pay for
 * it, so with a full limit, or once its plan ended, the lesson stays as it is.
 */
export async function holdApprovedRewrite({
  fixId,
  lessonId,
}: {
  fixId: string;
  lessonId: string;
}): Promise<{ holdId: string; status: "ready" } | { status: "waiting" }> {
  const { organizationId } = foundRow(
    await db.query.contentFixes.findFirst({
      columns: { organizationId: true },
      where: { id: fixId, status: "applied" },
    }),
  );

  const work: CompanyWork = organizationId
    ? await holdCompanyWork({
        id: toRewriteWork(fixId),
        lessonId,
        micros: LESSON_HOLD_MICROS,
        organizationId,
      })
    : { status: "unpaid" };

  return work.status === "held" ? { holdId: work.holdId, status: "ready" } : { status: "waiting" };
}

/** Of these approved rewrites, the ones a run already finished with, written or not. */
export async function findEndedRewrites(fixIds: readonly string[]): Promise<Set<string>> {
  const idByKey = new Map(fixIds.map((id) => [toWorkKey("system", toRewriteWork(id)), id]));

  const holds = await db.query.brandHolds.findMany({
    columns: { workKey: true },
    where: { settledAt: { isNotNull: true }, workKey: { in: [...idByKey.keys()] } },
  });

  return new Set(holds.flatMap(({ workKey }) => idByKey.get(workKey) ?? []));
}

/** The lessons a company approved to be written again that no run could start yet. */
export async function listWaitingRewrites(organizationId: string): Promise<string[]> {
  const approved = await db.query.contentFixes.findMany({
    columns: { id: true, unitId: true },
    where: {
      RAW: (row) => jsonAt(row.changes).contains([{ op: "rewrite" }]),
      organizationId,
      status: "applied",
      unit: "lesson",
    },
  });

  const holds = await db.query.brandHolds.findMany({
    columns: { workKey: true },
    where: { workKey: { in: approved.map(({ id }) => toWorkKey("system", toRewriteWork(id))) } },
  });

  const started = new Set(holds.map(({ workKey }) => workKey));

  return approved
    .filter(({ id }) => !started.has(toWorkKey("system", toRewriteWork(id))))
    .map(({ unitId }) => unitId);
}
