import { randomUUID } from "node:crypto";
import { found, prisma } from "@zoonk/db";
import { dataTableFixture } from "@zoonk/testing/fixtures/data-tables";
import { describe, expect, it } from "vitest";
import { readDataTableLookup, recordDataTableLookup } from "./data-table-lookups";
import { toDataTableKey } from "./data-table-request";

function namedData() {
  return {
    country: "BR",
    geography: "Grandes Regiões",
    language: "pt",
    measure: "Taxa de alfabetização",
    officialDomains: ["ibge.gov.br"],
    period: "2022",
    population: "Pessoas de 15 anos ou mais",
    publication: `Censo Demográfico ${randomUUID()}`,
    publisher: "IBGE",
    queries: ["censo 2022 taxa de alfabetização grandes regiões"],
  };
}

describe(readDataTableLookup, () => {
  it("deduplicates repeated and concurrent misses and expires them", async () => {
    const request = namedData();

    await expect(readDataTableLookup(request)).resolves.toStrictEqual({
      fresh: false,
      table: null,
    });

    await Promise.all([
      recordDataTableLookup({ confirmed: null, request }),
      recordDataTableLookup({ confirmed: null, request }),
    ]);

    await expect(readDataTableLookup(request)).resolves.toStrictEqual({ fresh: true, table: null });

    await found(
      prisma.orm.public.DataTable.where({ requestKey: toDataTableKey(request) }).updateAll({
        checkedAt: new Date("2000-01-01T00:00:00Z"),
      }),
    );

    await expect(readDataTableLookup(request)).resolves.toStrictEqual({
      fresh: false,
      table: null,
    });
  });

  it("retains the earlier verified snapshot when a refresh misses", async () => {
    const request = namedData();

    const table = await dataTableFixture({
      checkedAt: new Date("2000-01-01T00:00:00Z"),
      requestKey: toDataTableKey(request),
    });

    await expect(readDataTableLookup(request)).resolves.toMatchObject({
      fresh: false,
      table: { id: table.id, sourceHash: table.sourceHash, sourceId: table.sourceId },
    });

    await recordDataTableLookup({ confirmed: null, request });

    await expect(readDataTableLookup(request)).resolves.toMatchObject({
      fresh: true,
      table: { id: table.id, sourceHash: table.sourceHash, sourceId: table.sourceId },
    });
  });
});
