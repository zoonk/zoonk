import { Readable } from "node:stream";
import { db, matching, tables } from "@zoonk/db";
import { beforeEach, describe, expect, it } from "vitest";
import { keepHere } from "./keep-official-list";
import { loadOfficialSchools } from "./load-official-schools";
import { type OfficialSchoolLine } from "./official-school";
import { readOfficialList } from "./read-official-list";
import { sendOfficialList } from "./send-official-list";

const AUTHORITY = "NCES private";

function fileOf(numbers: readonly string[], kind = "Academy") {
  const rows = numbers.map((number) => `${number},${number} ${kind},Alder,OR,5035550123,3,10`);

  return {
    schools: Readable.from([
      ["PPIN,PINST,PCITY,PSTABB,PPHONE,LOGR2024,HIGR2024", ...rows].join("\n"),
    ]),
  };
}

function load(numbers: readonly string[], options: { apply?: boolean; kind?: string } = {}) {
  return loadOfficialSchools({
    apply: options.apply,
    files: fileOf(numbers, options.kind),
    name: "pss",
  });
}

async function readLines(numbers: readonly string[], kind?: string) {
  return Array.fromAsync(readOfficialList({ files: fileOf(numbers, kind), name: "pss" }));
}

async function listNames() {
  const schools = await db.query.officialSchools.findMany({
    columns: { name: true },
    orderBy: { number: "asc" },
    where: { authority: AUTHORITY },
  });

  return schools.map(({ name }) => name);
}

const steps = keepHere({ apply: true, list: "pss" });

describe(loadOfficialSchools, () => {
  beforeEach(async () => {
    await db
      .delete(tables.officialSchools)
      .where(matching.officialSchools({ authority: AUTHORITY }));
  });

  it("keeps every school of the newest file, and only them", async () => {
    await expect(load(["A1", "A2", "A3", "A4", "A5", "A6"])).resolves.toMatchObject({ added: 6 });

    await expect(load(["A1", "A2", "A3", "A4", "A5"])).resolves.toStrictEqual({
      added: 0,
      changed: 0,
      removed: 1,
      same: 5,
      total: 5,
    });

    await expect(listNames()).resolves.toStrictEqual([
      "A1 Academy",
      "A2 Academy",
      "A3 Academy",
      "A4 Academy",
      "A5 Academy",
    ]);
  });

  it("says what a file would change without changing it", async () => {
    await load(["B1", "B2", "B3", "B4", "B5"]);

    await expect(
      load(["B1", "B2", "B3", "B4", "B6"], { apply: false, kind: "School" }),
    ).resolves.toStrictEqual({ added: 1, changed: 4, removed: 1, same: 0, total: 5 });

    await expect(listNames()).resolves.toContain("B5 Academy");
    await expect(listNames()).resolves.toHaveLength(5);
  });

  it("removes nothing when a file lost too many schools, was read halfway, or a part of it never arrived", async () => {
    await load(["C1", "C2", "C3", "C4", "C5"]);

    await expect(load(["C1", "C2", "C3"])).rejects.toThrow("looks broken");

    async function* stopHalfway(): AsyncGenerator<OfficialSchoolLine> {
      yield* await readLines(["C1", "C2", "C3", "C4"]);
      throw new Error("The connection dropped");
    }

    await expect(
      sendOfficialList({ apply: true, lines: stopHalfway(), send: steps }),
    ).rejects.toThrow("The connection dropped");

    const { startedAt } = await steps.start();
    await steps.keep({ lines: await readLines(["C1", "C2", "C3", "C4"]), startedAt });

    await expect(steps.finish({ startedAt, total: 5 })).rejects.toThrow("Only 4 of this file's 5");

    await expect(steps.finish({ startedAt: "2999-01-01T00:00:00.000Z", total: 1 })).rejects.toThrow(
      "No school was removed",
    );

    await expect(listNames()).resolves.toHaveLength(5);
    await expect(load(["C1", "C2", "C3", "C4"])).resolves.toMatchObject({ removed: 1 });
  });

  it("lets two loads run at once without either deleting or undoing the other's schools", async () => {
    await load(["D1", "D2", "D3", "D4", "D5"]);

    const older = await steps.start();

    await new Promise((resolve) => {
      setTimeout(resolve, 5);
    });

    const newer = await steps.start();

    const newerLines = await readLines(["D1", "D2", "D3", "D4", "D6"], "School");
    await steps.keep({ lines: newerLines, startedAt: newer.startedAt });

    await steps.keep({
      lines: await readLines(["D1", "D2", "D3", "D4"]),
      startedAt: older.startedAt,
    });

    await steps.finish({ startedAt: older.startedAt, total: 4 });
    await steps.finish({ startedAt: newer.startedAt, total: 5 });

    await expect(listNames()).resolves.toStrictEqual([
      "D1 School",
      "D2 School",
      "D3 School",
      "D4 School",
      "D6 School",
    ]);
  });
});
