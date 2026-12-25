import { randomUUID } from "node:crypto";
import { db, foundRow, tables } from "@zoonk/db";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { schoolWritingWorkflow } from "./school-writing-workflow";

const read = vi.hoisted(() => vi.fn<(owed: { rowId: string }) => Promise<void>>());

vi.mock("@zoonk/core/schools/writing/read-writing", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  readOwedWriting: read,
}));

async function oweThree() {
  const { id: schoolId } = await organizationFixture({ kind: "school" });

  await db
    .insert(tables.schools)
    .values({ id: schoolId, name: "Riverbend School", place: "US", timeZone: "America/Chicago" });

  const rowIds: string[] = [randomUUID(), randomUUID(), randomUUID()];

  if (rowIds.length > 0) {
    await db
      .insert(tables.schoolDues)
      .values(
        rowIds.map((rowId) => ({ dueAt: new Date(0), kind: "readWriting", rowId, schoolId })),
      );
  }

  return rowIds;
}

describe(schoolWritingWorkflow, () => {
  beforeEach(() => {
    read.mockReset();
    read.mockResolvedValue();
  });

  it("reads every text that's owed once, whoever else starts at the same time and whichever one fails", async () => {
    const rowIds = await oweThree();

    read.mockImplementation(async ({ rowId }) => {
      if (rowId === rowIds[0]) {
        throw new Error("The model didn't answer");
      }
    });

    await Promise.all([schoolWritingWorkflow(), schoolWritingWorkflow()]);

    const asked = read.mock.calls.map(([{ rowId }]) => rowId).filter((id) => rowIds.includes(id));

    expect(new Set(asked)).toStrictEqual(new Set(rowIds));

    // The other two were asked for once. What failed is still owed, for a later run.
    expect(asked.filter((id) => id !== rowIds[0])).toHaveLength(2);

    const [owed] = await db.query.schoolDues.findMany({ where: { rowId: foundRow(rowIds) } });

    expect(owed?.dueAt.getTime()).toBeGreaterThan(Date.now());
  });
});
