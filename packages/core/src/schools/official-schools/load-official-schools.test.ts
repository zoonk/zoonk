import { Readable } from "node:stream";
import { db } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { loadOfficialSchools } from "./load-official-schools";

const AUTHORITY = "NCES private";

function load(names: readonly string[]) {
  const rows = names.map((name) => `${name},${name} Academy,Alder,OR,5035550123,3,10`);

  return loadOfficialSchools({
    files: {
      schools: Readable.from([
        ["PPIN,PINST,PCITY,PSTABB,PPHONE,LOGR2024,HIGR2024", ...rows].join("\n"),
      ]),
    },
    name: "pss",
  });
}

async function listNumbers() {
  const schools = await db.query.officialSchools.findMany({
    columns: { number: true },
    orderBy: { number: "asc" },
    where: { authority: AUTHORITY },
  });

  return schools.map(({ number }) => number);
}

describe(loadOfficialSchools, () => {
  it("keeps every school of the newest file, and only them", async () => {
    await load(["A1", "A2", "A3", "A4", "A5", "A6"]);

    await expect(listNumbers()).resolves.toStrictEqual(["A1", "A2", "A3", "A4", "A5", "A6"]);

    await expect(load(["A1", "A2", "A3", "A4", "A5"])).resolves.toStrictEqual({
      loaded: 5,
      removed: 1,
    });

    await expect(listNumbers()).resolves.toStrictEqual(["A1", "A2", "A3", "A4", "A5"]);
  });
});
