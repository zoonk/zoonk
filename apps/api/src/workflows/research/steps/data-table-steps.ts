import { chooseServiceTier } from "@zoonk/ai/provider-options";
import {
  type DataTableSearchRequest,
  type FoundDataTable,
  findDataTable,
} from "@zoonk/ai/tasks/data-tables/find-data-table";
import { readDataTable } from "@zoonk/ai/tasks/data-tables/read-data-table";
import {
  checkCitedFacts,
  getCitedFactCheckModels,
} from "@zoonk/ai/tasks/research/check-cited-facts";
import {
  type PreparedDataTable,
  acceptedDataTableFacts,
  prepareDataTableConfirmation,
} from "@zoonk/core/library/data-tables/confirm-data-table";
import {
  readDataTableLookup,
  recordDataTableLookup,
} from "@zoonk/core/library/data-tables/data-table-lookups";
import { loadDataTableArtifact } from "@zoonk/core/library/data-tables/load-data-table-artifact";
import { type ResearchAnalytics } from "../_utils/research-analytics";

export type DataTableResearch = {
  analytics: ResearchAnalytics;
  privateInput: boolean;
  request: DataTableSearchRequest;
};

export type ReadDataTableCandidate = { prepared: PreparedDataTable; readerModel: string };

export async function findDataTablesStep(input: DataTableResearch): Promise<FoundDataTable[]> {
  "use step";

  const { data } = await findDataTable({
    ...input,
    serviceTier: chooseServiceTier({ wait: "soon" }),
  });

  return data.tables;
}

export async function readDataTableCandidateStep({
  analytics,
  candidate,
  privateInput,
  request,
}: DataTableResearch & { candidate: FoundDataTable }): Promise<ReadDataTableCandidate | null> {
  "use step";

  const artifact = await loadDataTableArtifact({ candidate, request });

  if (!artifact) {
    return null;
  }

  const { data: reading, provenance } = await readDataTable({
    ...artifact,
    analytics,
    privateInput,
    request,
    serviceTier: chooseServiceTier({ wait: "soon" }),
  });

  const prepared = prepareDataTableConfirmation({ ...artifact, reading, request });

  return prepared ? { prepared, readerModel: provenance.model } : null;
}

export async function checkDataTableStep({
  analytics,
  privateInput,
  read,
}: Pick<DataTableResearch, "analytics" | "privateInput"> & {
  read: ReadDataTableCandidate;
}): Promise<boolean> {
  "use step";

  const { prepared, readerModel } = read;

  const { data } = await checkCitedFacts({
    ...getCitedFactCheckModels(readerModel),
    analytics,
    facts: prepared.facts,
    libraryInput: !privateInput,
    serviceTier: chooseServiceTier({ wait: "soon" }),
  });

  return acceptedDataTableFacts({ prepared, supportedIds: data.supportedIds });
}

export async function readDataTableLookupStep(request: DataTableSearchRequest) {
  "use step";
  return readDataTableLookup(request);
}

export async function recordDataTableLookupStep(
  input: Parameters<typeof recordDataTableLookup>[0],
) {
  "use step";
  await recordDataTableLookup(input);
}
