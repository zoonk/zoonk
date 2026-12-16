import { randomUUID } from "node:crypto";
import { listDataTableLookups } from "@zoonk/core/library/data-tables/data-table-request";
import { describe, expect, it, vi } from "vitest";
import { startOnce, waitForRun } from "../_shared/run-token";
import { findDataTablesForWriter } from "./find-data-tables-for-writer";

vi.mock("../_shared/run-token", { spy: true });

function lookupRequest() {
  const id = randomUUID();

  return {
    country: "US",
    geography: "Regions",
    language: "en",
    measure: "Literacy rate",
    officialDomains: ["census.gov"],
    period: "2022",
    population: "Residents aged 15 or older",
    publication: `Demographic Census ${id}`,
    publisher: "Census Bureau",
    queries: [`literacy by region ${id}`],
  };
}

describe(findDataTablesForWriter, () => {
  it("starts one missing lookup without waiting when a learner is waiting", async () => {
    const request = lookupRequest();
    vi.mocked(startOnce).mockResolvedValue("data-table-lookup-run");

    const tables = await findDataTablesForWriter({
      cachedOnly: true,
      lookups: listDataTableLookups([request, request]),
      privateInput: false,
    });

    expect(tables).toStrictEqual([]);
    expect(startOnce).toHaveBeenCalledOnce();
    expect(waitForRun).not.toHaveBeenCalled();
  });
});
