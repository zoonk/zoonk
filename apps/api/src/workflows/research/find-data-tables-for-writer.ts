import { type ConfirmedDataTable } from "@zoonk/ai/tasks/data-tables/confirmed-data-table";
import { type DataTableSearchRequest } from "@zoonk/ai/tasks/data-tables/find-data-table";
import {
  canLookUpDataTable,
  getDataTableLookupToken,
  withPublisherDomains,
} from "@zoonk/core/library/data-tables/data-table-request";
import { startOnce, waitForRun } from "../_shared/run-token";
import { settle } from "../_shared/workflow-report";
import { type DataTableRequestInput, dataTableWorkflow } from "./data-table-workflow";
import { readDataTableLookupStep } from "./steps/data-table-steps";

async function findDataTableForWriter({
  cachedOnly,
  ...input
}: DataTableRequestInput & { cachedOnly: boolean }): Promise<ConfirmedDataTable | null> {
  if (!canLookUpDataTable(input.request)) {
    return null;
  }

  const cached = await readDataTableLookupStep(input.request);

  if (cached.fresh) {
    return cached.table;
  }

  const runId = await startOnce(dataTableWorkflow, [input], getDataTableLookupToken(input.request));

  if (cachedOnly || cached.table) {
    return cached.table;
  }

  await waitForRun(runId);
  const lookedUp = await readDataTableLookupStep(input.request);
  return lookedUp.table;
}

export async function findDataTablesForWriter({
  requests,
  ...input
}: Omit<DataTableRequestInput, "request"> & {
  cachedOnly: boolean;
  requests: readonly DataTableSearchRequest[];
}): Promise<ConfirmedDataTable[]> {
  const trusted = requests.map((request) => withPublisherDomains(request));
  const unique = new Map(trusted.map((request) => [getDataTableLookupToken(request), request]));

  const results = await settle(
    "dataTablesForWriter",
    [...unique.values()].map((request) => findDataTableForWriter({ ...input, request })),
  );

  return results.flatMap((result) =>
    result.status === "fulfilled" && result.value ? [result.value] : [],
  );
}
