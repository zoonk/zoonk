import { type DataTableSearchRequest } from "@zoonk/ai/tasks/data-tables/find-data-table";
import { canLookUpDataTable } from "@zoonk/core/library/data-tables/data-table-request";
import { type DataTableResearch } from "@zoonk/core/library/data-tables/research-data-table";
import { getWorkflowMetadata } from "workflow";
import { type ContentAnalytics } from "../_shared/content-analytics";
import {
  checkDataTableStep,
  findDataTablesStep,
  readDataTableCandidateStep,
  readDataTableLookupStep,
  recordDataTableLookupStep,
} from "./steps/data-table-steps";

export type DataTableRequestInput = {
  analytics?: ContentAnalytics;
  privateInput: boolean;
  request: DataTableSearchRequest;
};

async function confirmFirstCandidate(input: DataTableResearch) {
  const candidates = await findDataTablesStep(input);
  let failure: unknown;

  for (const candidate of candidates) {
    try {
      // oxlint-disable-next-line no-await-in-loop -- Stop at the first confirmed table to avoid extra model calls.
      const read = await readDataTableCandidateStep({ ...input, candidate });

      // oxlint-disable-next-line no-await-in-loop -- Finish checking this candidate before spending on the next.
      if (read && (await checkDataTableStep({ ...input, read }))) {
        return { cells: read.prepared.cells, table: read.prepared.table };
      }
      // oxlint-disable-next-line zoonk/no-silent-catch -- The next candidate is tried; the first failure is rethrown below when none is confirmed.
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

export async function dataTableWorkflow(input: DataTableRequestInput): Promise<void> {
  "use workflow";

  if (!canLookUpDataTable(input.request)) {
    return;
  }

  const cached = await readDataTableLookupStep(input.request);

  if (cached.fresh) {
    return;
  }

  const { workflowRunId } = getWorkflowMetadata();

  const confirmed = await confirmFirstCandidate({
    ...input,
    analytics: { ...input.analytics, contentScope: "shared", traceId: workflowRunId },
  });

  await recordDataTableLookupStep({ confirmed, request: input.request });
}
