import "server-only";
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
import { type ResearchAnalytics } from "../sources/research-analytics";
import {
  type PreparedDataTable,
  acceptedDataTableFacts,
  prepareDataTableConfirmation,
} from "./confirm-data-table";
import { loadDataTableArtifact } from "./load-data-table-artifact";

export type DataTableResearch = {
  analytics: ResearchAnalytics;
  privateInput: boolean;
  request: DataTableSearchRequest;
};

export type ReadDataTableCandidate = { prepared: PreparedDataTable; readerModel: string };

export async function findDataTables(input: DataTableResearch): Promise<FoundDataTable[]> {
  const { data } = await findDataTable({
    ...input,
    serviceTier: chooseServiceTier({ wait: "soon" }),
  });

  return data.tables;
}

export async function readDataTableCandidate({
  analytics,
  candidate,
  privateInput,
  request,
}: DataTableResearch & { candidate: FoundDataTable }): Promise<ReadDataTableCandidate | null> {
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

export async function checkDataTable({
  analytics,
  privateInput,
  read,
}: Pick<DataTableResearch, "analytics" | "privateInput"> & {
  read: ReadDataTableCandidate;
}): Promise<boolean> {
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
