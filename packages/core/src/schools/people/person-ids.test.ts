import { eq, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { readOwners } from "./person-ids";

const AVA = ["Ava", "Moss"] as const;
/** The same child, typed in twice. */
const AVA_M = ["Ava M.", "Moss"] as const;

describe(readOwners, () => {
  it("reads what a joined record said as its owner's", async () => {
    const school = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [AVA, AVA_M], subjects: ["math"] }],
    });

    const [personId, otherId] = [school.personId(AVA), school.personId(AVA_M)];

    const owners = await school.within(async (db) => {
      await db
        .update(tables.schoolPeople)
        .set({ mergedIntoId: personId })
        .where(eq(tables.schoolPeople.id, otherId));

      return readOwners(db, [personId]);
    });

    expect(owners.ids).toStrictEqual([personId, otherId]);

    expect([personId, otherId].map((id) => owners.toOwner({ personId: id }))).toStrictEqual([
      { personId },
      { personId },
    ]);
  });
});
