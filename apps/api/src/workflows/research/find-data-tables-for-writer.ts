import { type ConfirmedDataTable } from "@zoonk/ai/tasks/data-tables/confirmed-data-table";
import { type DataTableLookup } from "@zoonk/core/library/data-tables/data-table-request";
import { startOnce, waitForRun } from "../_shared/run-token";
import { settle } from "../_shared/workflow-report";
import { type DataTableRequestInput, dataTableWorkflow } from "./data-table-workflow";
import { readDataTableLookupStep } from "./steps/data-table-steps";

async function findDataTableForWriter({
  cachedOnly,
  lookup: { request, token },
  ...input
}: Omit<DataTableRequestInput, "request"> & {
  cachedOnly: boolean;
  lookup: DataTableLookup;
}): Promise<ConfirmedDataTable | null> {
  const cached = await readDataTableLookupStep(request);

  if (cached.fresh) {
    return cached.table;
  }

  const runId = await startOnce(dataTableWorkflow, [{ ...input, request }], token);

  if (cachedOnly || cached.table) {
    return cached.table;
  }

  await waitForRun(runId);
  const lookedUp = await readDataTableLookupStep(request);
  return lookedUp.table;
}

export async function findDataTablesForWriter({
  lookups,
  ...input
}: Omit<DataTableRequestInput, "request"> & {
  cachedOnly: boolean;
  lookups: readonly DataTableLookup[];
}): Promise<ConfirmedDataTable[]> {
  const results = await settle(
    "dataTablesForWriter",
    lookups.map((lookup) => findDataTableForWriter({ ...input, lookup })),
  );

  return results.flatMap((result) =>
    result.status === "fulfilled" && result.value ? [result.value] : [],
  );
}
