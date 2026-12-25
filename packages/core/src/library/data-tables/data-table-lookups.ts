import "server-only";
import { type ConfirmedDataTable } from "@zoonk/ai/tasks/data-tables/confirmed-data-table";
import { type DataTableSearchRequest } from "@zoonk/ai/tasks/data-tables/find-data-table";
import { db, tables } from "@zoonk/db";
import { scheduleFreshnessChecks } from "../exams/freshness-checks";
import { getSourceValidUntil } from "../sources/freshness-schedule";
import { type PreparedDataTable } from "./confirm-data-table";
import { toDataTableKey } from "./data-table-request";
import { toConfirmedDataTable } from "./load-data-tables";

export async function readDataTableLookup(
  request: DataTableSearchRequest,
): Promise<{ fresh: boolean; table: ConfirmedDataTable | null }> {
  const lookup = await db.query.dataTables.findFirst({
    columns: { cells: false },
    where: { requestKey: toDataTableKey(request) },
  });

  if (!lookup) {
    return { fresh: false, table: null };
  }

  const table = toConfirmedDataTable(lookup);

  const expires = getSourceValidUntil({
    fetchedAt: lookup.checkedAt,
    topic: table ? "data" : "regulation",
  });

  return { fresh: expires > new Date(), table };
}

export async function recordDataTableLookup({
  confirmed,
  request,
}: {
  confirmed: Pick<PreparedDataTable, "cells" | "table"> | null;
  request: DataTableSearchRequest;
}): Promise<void> {
  const requestKey = toDataTableKey(request);
  const checkedAt = new Date();
  const { geography, language, measure, period, population, publication, publisher } = request;
  const result = confirmed ? { ...confirmed.table, cells: confirmed.cells } : {};

  await db.transaction(async (tx) => {
    await tx
      .insert(tables.dataTables)
      .values({
        checkedAt,
        geography,
        language,
        measure,
        period,
        population,
        publication,
        publisher,
        requestKey,
        ...result,
      })
      .onConflictDoUpdate({ set: { checkedAt, ...result }, target: tables.dataTables.requestKey });

    if (confirmed) {
      await scheduleFreshnessChecks({
        db: tx,
        targets: [{ kind: "source", sourceId: confirmed.table.sourceId }],
      });
    }
  });
}
