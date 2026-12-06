import { type ConfirmedDataTable } from "@zoonk/ai/tasks/data-tables/confirmed-data-table";
import { type DataTableSearchRequest } from "@zoonk/ai/tasks/data-tables/find-data-table";
import {
  canLookUpDataTable,
  getDataTableLookupToken,
} from "@zoonk/core/library/data-tables/data-table-request";
import { getWorkflowMetadata } from "workflow";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { startOnce, waitForRun } from "../_shared/run-token";
import {
  type DataTableResearch,
  checkDataTableStep,
  findDataTablesStep,
  readDataTableCandidateStep,
  readDataTableLookupStep,
  recordDataTableLookupStep,
} from "./steps/data-table-steps";

type RequestInput = {
  analytics?: ContentAnalytics;
  privateInput: boolean;
  request: DataTableSearchRequest;
};

async function confirmFirstCandidate(input: DataTableResearch) {
  const candidates = await findDataTablesStep(input);
  let failure: unknown;

  for (const candidate of candidates) {
    try {
      // oxlint-disable-next-line no-await-in-loop -- Try the next address only when this one fails.
      const read = await readDataTableCandidateStep({ ...input, candidate });

      // oxlint-disable-next-line no-await-in-loop -- Each candidate is independently verified.
      if (read && (await checkDataTableStep({ ...input, read }))) {
        return { cells: read.prepared.cells, table: read.prepared.table };
      }
    } catch (error) {
      failure ??= error;
    }
  }

  if (failure) {
    throw failure instanceof Error
      ? failure
      : new Error("Data table confirmation failed", { cause: failure });
  }

  return null;
}

export async function dataTableWorkflow(input: RequestInput): Promise<void> {
  "use workflow";

  if (!canLookUpDataTable(input.request)) {
    return;
  }

  const cached = await readDataTableLookupStep(input.request);

  if (cached.fresh) {
    return;
  }

  const { workflowRunId } = getWorkflowMetadata();

  const [result] = await Promise.allSettled([
    confirmFirstCandidate({
      ...input,
      analytics: { ...input.analytics, contentScope: "shared", traceId: workflowRunId },
    }),
  ]);

  await recordDataTableLookupStep({
    confirmed: result.status === "fulfilled" ? result.value : null,
    request: input.request,
  });

  if (result.status === "rejected") {
    throw result.reason;
  }
}

async function findDataTableForWriter({
  cachedOnly,
  ...input
}: RequestInput & { cachedOnly: boolean }): Promise<ConfirmedDataTable | null> {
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
}: Omit<RequestInput, "request"> & {
  cachedOnly: boolean;
  requests: readonly DataTableSearchRequest[];
}): Promise<ConfirmedDataTable[]> {
  const unique = new Map(requests.map((request) => [getDataTableLookupToken(request), request]));

  const results = await Promise.allSettled(
    [...unique.values()].map((request) => findDataTableForWriter({ ...input, request })),
  );

  return results.flatMap((result) =>
    result.status === "fulfilled" && result.value ? [result.value] : [],
  );
}
