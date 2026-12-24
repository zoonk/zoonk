import "server-only";
import { type ConfirmedDataTable } from "@zoonk/ai/tasks/data-tables/confirmed-data-table";
import { type DataTableSearchRequest } from "@zoonk/ai/tasks/data-tables/find-data-table";
import { prisma } from "@zoonk/db";
import { scheduleFreshnessChecks } from "../exams/freshness-checks";
import { getSourceValidUntil } from "../sources/freshness-schedule";
import { type PreparedDataTable } from "./confirm-data-table";
import { toDataTableKey } from "./data-table-request";
import { DATA_TABLE_COLUMNS, toConfirmedDataTable } from "./load-data-tables";

export async function readDataTableLookup(
  request: DataTableSearchRequest,
): Promise<{ fresh: boolean; table: ConfirmedDataTable | null }> {
  const lookup = await prisma.orm.public.DataTable.where({ requestKey: toDataTableKey(request) })
    .select(...DATA_TABLE_COLUMNS)
    .first();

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

  await prisma.transaction(async (tx) => {
    await tx.orm.public.DataTable.upsert({
      conflictOn: ["requestKey"],
      create: {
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
      },
      update: { checkedAt, ...result },
    });

    if (confirmed) {
      await scheduleFreshnessChecks({
        db: tx,
        targets: [{ kind: "source", sourceId: confirmed.table.sourceId }],
      });
    }
  });
}
