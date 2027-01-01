import "server-only";
import { and, db, eq, foundRow, isNull, jsonAt, matching, sql, tables } from "@zoonk/db";
import { findSubscribedBrands } from "../sites/subscription";
import { LESSON_HOLD_MICROS, toWorkKey } from "./_utils/bill-amounts";
import { findFullCompanies } from "./full-bills";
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

/**
 * Internal, for the hourly bills run: the batches with a lesson no run finished with, because its
 * company had no room for it then or the run died. One without a hold waits until the company pays
 * and has room.
 */
export async function listRewritesToStart(): Promise<string[]> {
  const unfinished = await db
    .select({
      batchId: tables.contentFixes.batchId,
      holdId: tables.brandHolds.id,
      organizationId: tables.contentFixes.organizationId,
    })
    .from(tables.contentFixes)
    .leftJoin(
      tables.brandHolds,
      eq(
        tables.brandHolds.workKey,
        sql`${toWorkKey("system", toRewriteWork(""))}::text || ${tables.contentFixes.id}::text`,
      ),
    )
    .where(
      and(
        matching.contentFixes({
          RAW: (row) => jsonAt(row.changes).contains([{ op: "rewrite" }]),
          organizationId: { isNotNull: true },
          status: "applied",
        }),
        isNull(tables.brandHolds.settledAt),
      ),
    );

  const companies = [...new Set(unfinished.flatMap((fix) => fix.organizationId ?? []))];

  const [paying, full] = await Promise.all([
    findSubscribedBrands(companies),
    findFullCompanies(companies),
  ]);

  const ready = unfinished.filter(
    ({ holdId, organizationId }) =>
      holdId || (organizationId && paying.has(organizationId) && !full.has(organizationId)),
  );

  return [...new Set(ready.map(({ batchId }) => batchId))];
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
