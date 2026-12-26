import { eq, foundRow, matching, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { seal, unseal } from "../access/seal";
import { listPersonIds } from "./person-ids";

export const MAX_HOME_ADDRESS = 300;

/** The one on the record itself, or on another that turned out to be the same student's. */
export async function readHomeAddress(db: SchoolsDb, personId: string): Promise<string | null> {
  const rows = await db.query.schoolPeople.findMany({
    columns: { homeAddress: true, id: true },
    where: { homeAddress: { isNotNull: true }, id: { in: await listPersonIds(db, personId) } },
  });

  const row = rows.find(({ id }) => id === personId) ?? rows[0];
  return row?.homeAddress ? unseal(row.homeAddress) : null;
}

/** Where a student lives, or null to take it out. */
export const saveHomeAddress = defineSchoolChange({
  area: "contacts",
  input: z.strictObject({
    address: z.string().trim().min(1).max(MAX_HOME_ADDRESS).nullable(),
    personId: uuidSchema(),
  }),
  name: "saveHomeAddress",
  output: z.object({}),
  run: async ({ db, school }, { address, personId }) => {
    if (!school.keepsRecords) {
      return refuse("practiceSpace");
    }

    const before = await readHomeAddress(db, personId);
    const homeAddress = address && seal(address);

    foundRow(
      await db
        .update(tables.schoolPeople)
        .set({ homeAddress })
        .where(eq(tables.schoolPeople.id, personId))
        .returning({ id: tables.schoolPeople.id }),
    );

    // Taken out of the page, it's in none of their records.
    if (!homeAddress) {
      await db
        .update(tables.schoolPeople)
        .set({ homeAddress: null })
        .where(matching.schoolPeople({ id: { in: await listPersonIds(db, personId) } }));
    }

    return { after: { homeAddress }, before: { homeAddress: before && seal(before) }, output: {} };
  },
  target: ({ personId }) => ({ person: personId }),
});
