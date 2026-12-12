import { type DataTableSearchRequest } from "@zoonk/ai/tasks/data-tables/find-data-table";
import {
  readDataTableLookup,
  recordDataTableLookup,
} from "@zoonk/core/library/data-tables/data-table-lookups";
import {
  checkDataTable,
  findDataTables,
  readDataTableCandidate,
} from "@zoonk/core/library/data-tables/research-data-table";

export async function findDataTablesStep(input: Parameters<typeof findDataTables>[0]) {
  "use step";
  return findDataTables(input);
}

export async function readDataTableCandidateStep(
  input: Parameters<typeof readDataTableCandidate>[0],
) {
  "use step";
  return readDataTableCandidate(input);
}

export async function checkDataTableStep(input: Parameters<typeof checkDataTable>[0]) {
  "use step";
  return checkDataTable(input);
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
